import crypto from 'crypto';
import type Database from 'better-sqlite3';
import {
  ALLOWED_PAYMENT_METHODS,
  calculateFinalFare,
  canCancelBooking,
  createBusModel,
  generateBookingReference,
  isValidFutureOrTodayDate,
  validatePassengerInput,
  type BusType,
  type PaymentMethod,
} from '../src/domain/busModels';

export interface SearchBusResult {
  id: number;
  routeId: number;
  name: string;
  operator: string;
  busType: BusType;
  busTypeLabel: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  distanceKm: number;
  source: string;
  destination: string;
  baseFare: number;
  fareMultiplier: number;
  finalFare: number;
  seatCapacity: number;
  availableSeats: number;
  journeyDate: string;
}

export interface SeatStatusItem {
  id: number;
  seatNumber: string;
  rowNum: number;
  colNum: number;
  deck: 'lower' | 'upper';
  status: 'available' | 'booked' | 'unavailable';
}

export interface BookingTicketView {
  id: number;
  bookingReference: string;
  status: 'confirmed' | 'cancelled';
  journeyDate: string;
  bookedAt: string;
  cancelledAt: string | null;
  fareAmount: number;
  canCancel: boolean;
  bus: {
    id: number;
    name: string;
    operator: string;
    busType: BusType;
    busTypeLabel: string;
    departureTime: string;
    arrivalTime: string;
  };
  route: {
    source: string;
    destination: string;
    durationMinutes: number;
  };
  seat: {
    id: number;
    seatNumber: string;
    deck: string;
  };
  passenger: {
    fullName: string;
    age: number;
    gender: string;
    phone: string;
  };
  payment: {
    amount: number;
    paymentMethod: string;
    paymentStatus: 'paid' | 'refunded';
    transactionCode: string;
    paidAt: string;
    refundedAt: string | null;
  };
}

export class BookingError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function searchActiveBuses(
  db: Database.Database,
  params: { source: string; destination: string; journeyDate: string },
): SearchBusResult[] {
  const source = params.source.trim();
  const destination = params.destination.trim();
  const journeyDate = params.journeyDate.trim();

  if (!source || !destination) {
    throw new BookingError('Please enter both departure and destination cities.', 400);
  }
  if (source.toLowerCase() === destination.toLowerCase()) {
    throw new BookingError('Departure and destination cities must be different.', 400);
  }
  if (!isValidFutureOrTodayDate(journeyDate)) {
    throw new BookingError('Past journey dates cannot be booked. Please pick today or a future date.', 400);
  }

  const rows = db
    .prepare(
      `
      SELECT
        b.id,
        b.route_id,
        b.name,
        b.operator,
        b.bus_type,
        b.departure_time,
        b.arrival_time,
        b.base_fare,
        b.seat_capacity,
        r.source,
        r.destination,
        r.duration_minutes,
        r.distance_km,
        (
          SELECT COUNT(*)
          FROM seats s
          WHERE s.bus_id = b.id
            AND s.is_available = 1
            AND s.id NOT IN (
              SELECT bk.seat_id
              FROM bookings bk
              WHERE bk.bus_id = b.id
                AND bk.journey_date = ?
                AND bk.status = 'confirmed'
            )
        ) AS available_seats
      FROM buses b
      INNER JOIN routes r ON r.id = b.route_id
      WHERE b.is_active = 1
        AND r.is_active = 1
        AND LOWER(r.source) = LOWER(?)
        AND LOWER(r.destination) = LOWER(?)
      ORDER BY b.departure_time ASC
    `,
    )
    .all(journeyDate, source, destination) as Array<{
    id: number;
    route_id: number;
    name: string;
    operator: string;
    bus_type: BusType;
    departure_time: string;
    arrival_time: string;
    base_fare: number;
    seat_capacity: number;
    source: string;
    destination: string;
    duration_minutes: number;
    distance_km: number;
    available_seats: number;
  }>;

  return rows.map((row) => {
    const busModel = createBusModel(row.bus_type, {
      id: row.id,
      name: row.name,
      operator: row.operator,
      baseFare: row.base_fare,
      seatCapacity: row.seat_capacity,
      departureTime: row.departure_time,
      arrivalTime: row.arrival_time,
      isActive: true,
    });

    return {
      id: row.id,
      routeId: row.route_id,
      name: row.name,
      operator: row.operator,
      busType: row.bus_type,
      busTypeLabel: busModel.displayLabel,
      departureTime: row.departure_time,
      arrivalTime: row.arrival_time,
      durationMinutes: row.duration_minutes,
      distanceKm: row.distance_km,
      source: row.source,
      destination: row.destination,
      baseFare: row.base_fare,
      fareMultiplier: busModel.fareMultiplier,
      finalFare: busModel.calculateFare(),
      seatCapacity: row.seat_capacity,
      availableSeats: row.available_seats,
      journeyDate,
    };
  });
}

export function getBusSeatLayout(
  db: Database.Database,
  busId: number,
  journeyDate: string,
): { bus: SearchBusResult; seats: SeatStatusItem[] } {
  if (!Number.isInteger(busId) || busId <= 0) {
    throw new BookingError('Invalid bus identifier.', 400);
  }
  if (!isValidFutureOrTodayDate(journeyDate)) {
    throw new BookingError('Past journey dates are not accepted.', 400);
  }

  const row = db
    .prepare(
      `
      SELECT
        b.id,
        b.route_id,
        b.name,
        b.operator,
        b.bus_type,
        b.departure_time,
        b.arrival_time,
        b.base_fare,
        b.seat_capacity,
        b.is_active AS bus_active,
        r.source,
        r.destination,
        r.duration_minutes,
        r.distance_km,
        r.is_active AS route_active
      FROM buses b
      INNER JOIN routes r ON r.id = b.route_id
      WHERE b.id = ?
    `,
    )
    .get(busId) as
    | {
        id: number;
        route_id: number;
        name: string;
        operator: string;
        bus_type: BusType;
        departure_time: string;
        arrival_time: string;
        base_fare: number;
        seat_capacity: number;
        bus_active: number;
        source: string;
        destination: string;
        duration_minutes: number;
        distance_km: number;
        route_active: number;
      }
    | undefined;

  if (!row || row.bus_active !== 1 || row.route_active !== 1) {
    throw new BookingError('This bus service is currently unavailable.', 404);
  }

  const seatRows = db
    .prepare(
      `
      SELECT
        s.id,
        s.seat_number,
        s.row_num,
        s.col_num,
        s.deck,
        s.is_available,
        CASE
          WHEN EXISTS (
            SELECT 1 FROM bookings bk
            WHERE bk.bus_id = s.bus_id
              AND bk.seat_id = s.id
              AND bk.journey_date = ?
              AND bk.status = 'confirmed'
          ) THEN 1
          ELSE 0
        END AS is_booked
      FROM seats s
      WHERE s.bus_id = ?
      ORDER BY CASE WHEN s.deck = 'lower' THEN 0 ELSE 1 END, s.row_num ASC, s.col_num ASC
    `,
    )
    .all(journeyDate, busId) as Array<{
    id: number;
    seat_number: string;
    row_num: number;
    col_num: number;
    deck: 'lower' | 'upper';
    is_available: number;
    is_booked: number;
  }>;

  const seats: SeatStatusItem[] = seatRows.map((s) => ({
    id: s.id,
    seatNumber: s.seat_number,
    rowNum: s.row_num,
    colNum: s.col_num,
    deck: s.deck,
    status: s.is_available === 0 ? 'unavailable' : s.is_booked === 1 ? 'booked' : 'available',
  }));

  const availableSeats = seats.filter((s) => s.status === 'available').length;
  const busModel = createBusModel(row.bus_type, {
    id: row.id,
    name: row.name,
    operator: row.operator,
    baseFare: row.base_fare,
    seatCapacity: row.seat_capacity,
    departureTime: row.departure_time,
    arrivalTime: row.arrival_time,
    isActive: true,
  });

  return {
    bus: {
      id: row.id,
      routeId: row.route_id,
      name: row.name,
      operator: row.operator,
      busType: row.bus_type,
      busTypeLabel: busModel.displayLabel,
      departureTime: row.departure_time,
      arrivalTime: row.arrival_time,
      durationMinutes: row.duration_minutes,
      distanceKm: row.distance_km,
      source: row.source,
      destination: row.destination,
      baseFare: row.base_fare,
      fareMultiplier: busModel.fareMultiplier,
      finalFare: busModel.calculateFare(),
      seatCapacity: row.seat_capacity,
      availableSeats,
      journeyDate,
    },
    seats,
  };
}

export interface CreateBookingInput {
  userId: number;
  busId: number;
  seatId: number;
  journeyDate: string;
  passenger: {
    fullName: string;
    age: number;
    gender: string;
    phone: string;
  };
  paymentMethod: string;
}

export function createAtomicBooking(
  db: Database.Database,
  input: CreateBookingInput,
): BookingTicketView {
  if (!Number.isInteger(input.busId) || input.busId <= 0) {
    throw new BookingError('Invalid bus selected.', 400);
  }
  if (!Number.isInteger(input.seatId) || input.seatId <= 0) {
    throw new BookingError('Please select a seat before continuing.', 400);
  }
  if (!isValidFutureOrTodayDate(input.journeyDate)) {
    throw new BookingError('Past journey dates are not accepted.', 400);
  }

  const passengerError = validatePassengerInput(input.passenger);
  if (passengerError) {
    throw new BookingError(passengerError, 400);
  }

  if (!ALLOWED_PAYMENT_METHODS.includes(input.paymentMethod as PaymentMethod)) {
    throw new BookingError('Please select a valid demo payment method.', 400);
  }

  // Immediate transaction locks write access atomically to prevent concurrent double-booking
  const runBookingTx = db.transaction((): string => {
    const bus = db
      .prepare(
        `
        SELECT b.id, b.bus_type, b.base_fare, b.is_active AS bus_active, r.is_active AS route_active
        FROM buses b
        INNER JOIN routes r ON r.id = b.route_id
        WHERE b.id = ?
      `,
      )
      .get(input.busId) as
      | { id: number; bus_type: BusType; base_fare: number; bus_active: number; route_active: number }
      | undefined;

    if (!bus || bus.bus_active !== 1 || bus.route_active !== 1) {
      throw new BookingError('This bus service is no longer active.', 404);
    }

    const seat = db
      .prepare(`SELECT id, is_available FROM seats WHERE id = ? AND bus_id = ?`)
      .get(input.seatId, input.busId) as { id: number; is_available: number } | undefined;

    if (!seat) {
      throw new BookingError('Selected seat does not belong to this bus.', 400);
    }
    if (seat.is_available !== 1) {
      throw new BookingError('This seat is unavailable for booking. Please choose another seat.', 409);
    }

    const existingConfirmed = db
      .prepare(
        `
        SELECT id FROM bookings
        WHERE bus_id = ? AND seat_id = ? AND journey_date = ? AND status = 'confirmed'
      `,
      )
      .get(input.busId, input.seatId, input.journeyDate);

    if (existingConfirmed) {
      throw new BookingError(
        'That seat has just been booked by another traveller. Please select a different available seat.',
        409,
      );
    }

    const { finalFare } = calculateFinalFare(bus.bus_type, bus.base_fare);

    // Generate unique WF-XXXXXXXX booking reference
    let bookingRef = '';
    for (let attempt = 0; attempt < 6; attempt++) {
      const candidate = generateBookingReference(crypto.randomBytes(4).toString('hex'));
      const exists = db
        .prepare(`SELECT 1 FROM bookings WHERE booking_reference = ?`)
        .get(candidate);
      if (!exists) {
        bookingRef = candidate;
        break;
      }
    }
    if (!bookingRef) {
      throw new BookingError('Could not allocate booking reference. Please retry.', 500);
    }

    const bookingInsert = db.prepare(`
      INSERT INTO bookings (booking_reference, user_id, bus_id, seat_id, journey_date, fare_amount, status)
      VALUES (?, ?, ?, ?, ?, ?, 'confirmed')
    `);

    let bookingId: number;
    try {
      const res = bookingInsert.run(
        bookingRef,
        input.userId,
        input.busId,
        input.seatId,
        input.journeyDate,
        finalFare,
      );
      bookingId = Number(res.lastInsertRowid);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE constraint failed')) {
        throw new BookingError(
          'That seat is already occupied for this date. Please select another available seat.',
          409,
        );
      }
      throw err;
    }

    db.prepare(
      `
      INSERT INTO passengers (booking_id, full_name, age, gender, phone)
      VALUES (?, ?, ?, ?, ?)
    `,
    ).run(
      bookingId,
      input.passenger.fullName.trim(),
      input.passenger.age,
      input.passenger.gender,
      input.passenger.phone.trim(),
    );

    const txnCode = `DEMO-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    db.prepare(
      `
      INSERT INTO payments (booking_id, amount, payment_method, payment_status, transaction_code)
      VALUES (?, ?, ?, 'paid', ?)
    `,
    ).run(bookingId, finalFare, input.paymentMethod, txnCode);

    return bookingRef;
  });

  const bookingRef = runBookingTx.immediate();
  const ticket = getBookingTicketByReference(db, bookingRef, {
    userId: input.userId,
    isAdmin: false,
  });
  if (!ticket) {
    throw new BookingError('Booking was created but ticket could not be retrieved.', 500);
  }
  return ticket;
}

function mapBookingRow(row: {
  id: number;
  booking_reference: string;
  status: 'confirmed' | 'cancelled';
  journey_date: string;
  booked_at: string;
  cancelled_at: string | null;
  fare_amount: number;
  bus_id: number;
  bus_name: string;
  bus_operator: string;
  bus_type: BusType;
  departure_time: string;
  arrival_time: string;
  source: string;
  destination: string;
  duration_minutes: number;
  seat_id: number;
  seat_number: string;
  seat_deck: string;
  passenger_name: string;
  passenger_age: number;
  passenger_gender: string;
  passenger_phone: string;
  payment_amount: number;
  payment_method: string;
  payment_status: 'paid' | 'refunded';
  transaction_code: string;
  paid_at: string;
  refunded_at: string | null;
}): BookingTicketView {
  const model = createBusModel(row.bus_type, {
    id: row.bus_id,
    name: row.bus_name,
    operator: row.bus_operator,
    baseFare: row.fare_amount,
    seatCapacity: 32,
    departureTime: row.departure_time,
    arrivalTime: row.arrival_time,
    isActive: true,
  });

  return {
    id: row.id,
    bookingReference: row.booking_reference,
    status: row.status,
    journeyDate: row.journey_date,
    bookedAt: row.booked_at,
    cancelledAt: row.cancelled_at,
    fareAmount: row.fare_amount,
    canCancel: canCancelBooking(row.status, row.journey_date),
    bus: {
      id: row.bus_id,
      name: row.bus_name,
      operator: row.bus_operator,
      busType: row.bus_type,
      busTypeLabel: model.displayLabel,
      departureTime: row.departure_time,
      arrivalTime: row.arrival_time,
    },
    route: {
      source: row.source,
      destination: row.destination,
      durationMinutes: row.duration_minutes,
    },
    seat: {
      id: row.seat_id,
      seatNumber: row.seat_number,
      deck: row.seat_deck,
    },
    passenger: {
      fullName: row.passenger_name,
      age: row.passenger_age,
      gender: row.passenger_gender,
      phone: row.passenger_phone,
    },
    payment: {
      amount: row.payment_amount,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      transactionCode: row.transaction_code,
      paidAt: row.paid_at,
      refundedAt: row.refunded_at,
    },
  };
}

const BOOKING_SELECT_SQL = `
  SELECT
    bk.id,
    bk.booking_reference,
    bk.user_id,
    bk.status,
    bk.journey_date,
    bk.booked_at,
    bk.cancelled_at,
    bk.fare_amount,
    b.id AS bus_id,
    b.name AS bus_name,
    b.operator AS bus_operator,
    b.bus_type,
    b.departure_time,
    b.arrival_time,
    r.source,
    r.destination,
    r.duration_minutes,
    s.id AS seat_id,
    s.seat_number,
    s.deck AS seat_deck,
    p.full_name AS passenger_name,
    p.age AS passenger_age,
    p.gender AS passenger_gender,
    p.phone AS passenger_phone,
    pay.amount AS payment_amount,
    pay.payment_method,
    pay.payment_status,
    pay.transaction_code,
    pay.paid_at,
    pay.refunded_at
  FROM bookings bk
  INNER JOIN buses b ON b.id = bk.bus_id
  INNER JOIN routes r ON r.id = b.route_id
  INNER JOIN seats s ON s.id = bk.seat_id
  INNER JOIN passengers p ON p.booking_id = bk.id
  INNER JOIN payments pay ON pay.booking_id = bk.id
`;

export function getBookingTicketByReference(
  db: Database.Database,
  reference: string,
  requester: { userId: number; isAdmin: boolean },
): BookingTicketView | null {
  const row = db
    .prepare(`${BOOKING_SELECT_SQL} WHERE bk.booking_reference = ?`)
    .get(reference.trim().toUpperCase()) as
    | (Parameters<typeof mapBookingRow>[0] & { user_id: number })
    | undefined;

  if (!row) return null;
  if (!requester.isAdmin && row.user_id !== requester.userId) {
    throw new BookingError('You do not have permission to view this ticket.', 403);
  }
  return mapBookingRow(row);
}

export function getUserBookings(db: Database.Database, userId: number): BookingTicketView[] {
  const rows = db
    .prepare(`${BOOKING_SELECT_SQL} WHERE bk.user_id = ? ORDER BY bk.booked_at DESC, bk.id DESC`)
    .all(userId) as Array<Parameters<typeof mapBookingRow>[0]>;

  return rows.map(mapBookingRow);
}

export function cancelUserBooking(
  db: Database.Database,
  bookingId: number,
  userId: number,
): BookingTicketView {
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    throw new BookingError('Invalid booking identifier.', 400);
  }

  const cancelTx = db.transaction((): string => {
    const existing = db
      .prepare(
        `SELECT id, booking_reference, user_id, journey_date, status FROM bookings WHERE id = ?`,
      )
      .get(bookingId) as
      | {
          id: number;
          booking_reference: string;
          user_id: number;
          journey_date: string;
          status: string;
        }
      | undefined;

    if (!existing) {
      throw new BookingError('Booking not found.', 404);
    }
    if (existing.user_id !== userId) {
      throw new BookingError('You can only cancel your own bookings.', 403);
    }
    if (!canCancelBooking(existing.status, existing.journey_date)) {
      throw new BookingError('This booking is no longer eligible for cancellation.', 400);
    }

    db.prepare(
      `
      UPDATE bookings
      SET status = 'cancelled', cancelled_at = datetime('now')
      WHERE id = ?
    `,
    ).run(bookingId);

    db.prepare(
      `
      UPDATE payments
      SET payment_status = 'refunded', refunded_at = datetime('now')
      WHERE booking_id = ?
    `,
    ).run(bookingId);

    return existing.booking_reference;
  });

  const ref = cancelTx.immediate();
  const updated = getBookingTicketByReference(db, ref, { userId, isAdmin: false });
  if (!updated) {
    throw new BookingError('Cancelled booking could not be loaded.', 500);
  }
  return updated;
}
