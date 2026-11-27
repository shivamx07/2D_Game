import Database from 'better-sqlite3';
import crypto from 'crypto';
import path from 'path';
import { calculateFinalFare, type BusType } from '../src/domain/busModels';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, original);
}

export function generateSeatsForBus(
  db: Database.Database,
  busId: number,
  busType: BusType,
  seatCapacity: number,
  markOneUnavailable = false,
): void {
  const insertSeat = db.prepare(`
    INSERT INTO seats (bus_id, seat_number, row_num, col_num, deck, is_available)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const cols = busType === 'SleeperBus' ? 3 : 4;
  const colLetters = busType === 'SleeperBus' ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D'];
  const half = Math.ceil(seatCapacity / 2);

  for (let i = 0; i < seatCapacity; i++) {
    let deck = 'lower';
    let rowNum: number;
    let colIdx: number;
    let seatNumber: string;

    if (busType === 'SleeperBus') {
      const isUpper = i >= half;
      deck = isUpper ? 'upper' : 'lower';
      const idxInDeck = isUpper ? i - half : i;
      rowNum = Math.floor(idxInDeck / cols) + 1;
      colIdx = idxInDeck % cols;
      const prefix = isUpper ? 'U' : 'L';
      seatNumber = `${prefix}${rowNum}${colLetters[colIdx]}`;
    } else {
      rowNum = Math.floor(i / cols) + 1;
      colIdx = i % cols;
      seatNumber = `${rowNum}${colLetters[colIdx]}`;
    }

    const isAvailable = markOneUnavailable && i === seatCapacity - 1 ? 0 : 1;
    insertSeat.run(busId, seatNumber, rowNum, colIdx + 1, deck, isAvailable);
  }
}

export function initializeDatabase(dbPath?: string): Database.Database {
  const resolvedPath = dbPath ?? path.resolve(process.cwd(), 'wayfare.db');
  const db = new Database(resolvedPath);

  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS routes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      destination TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
      distance_km INTEGER NOT NULL DEFAULT 150 CHECK (distance_km > 0),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(source, destination)
    );

    CREATE TABLE IF NOT EXISTS buses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      route_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      operator TEXT NOT NULL,
      bus_type TEXT NOT NULL CHECK (bus_type IN ('NonAC_Bus', 'AC_Bus', 'SleeperBus')),
      departure_time TEXT NOT NULL,
      arrival_time TEXT NOT NULL,
      base_fare REAL NOT NULL CHECK (base_fare > 0),
      seat_capacity INTEGER NOT NULL CHECK (seat_capacity >= 8 AND seat_capacity <= 60),
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (route_id) REFERENCES routes(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS seats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bus_id INTEGER NOT NULL,
      seat_number TEXT NOT NULL,
      row_num INTEGER NOT NULL,
      col_num INTEGER NOT NULL,
      deck TEXT NOT NULL DEFAULT 'lower' CHECK (deck IN ('lower', 'upper')),
      is_available INTEGER NOT NULL DEFAULT 1 CHECK (is_available IN (0, 1)),
      FOREIGN KEY (bus_id) REFERENCES buses(id) ON DELETE CASCADE,
      UNIQUE(bus_id, seat_number)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_reference TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      bus_id INTEGER NOT NULL,
      seat_id INTEGER NOT NULL,
      journey_date TEXT NOT NULL,
      fare_amount REAL NOT NULL CHECK (fare_amount >= 0),
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
      booked_at TEXT NOT NULL DEFAULT (datetime('now')),
      cancelled_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT,
      FOREIGN KEY (bus_id) REFERENCES buses(id) ON DELETE RESTRICT,
      FOREIGN KEY (seat_id) REFERENCES seats(id) ON DELETE RESTRICT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_confirmed_seat
      ON bookings(bus_id, seat_id, journey_date)
      WHERE status = 'confirmed';

    CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(journey_date);
    CREATE INDEX IF NOT EXISTS idx_bookings_bus_date ON bookings(bus_id, journey_date);

    CREATE TABLE IF NOT EXISTS passengers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      age INTEGER NOT NULL CHECK (age >= 1 AND age <= 110),
      gender TEXT NOT NULL,
      phone TEXT NOT NULL,
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL UNIQUE,
      amount REAL NOT NULL CHECK (amount >= 0),
      payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI (demo)', 'Debit card (demo)', 'Credit card (demo)')),
      payment_status TEXT NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid', 'refunded')),
      transaction_code TEXT NOT NULL UNIQUE,
      paid_at TEXT NOT NULL DEFAULT (datetime('now')),
      refunded_at TEXT,
      FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  seedInitialData(db);
  return db;
}

function formatOffsetDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function seedInitialData(db: Database.Database): void {
  const seeded = db.prepare(`SELECT value FROM app_meta WHERE key = 'seed_version'`).get() as
    | { value: string }
    | undefined;
  if (seeded?.value === '1.0') {
    return;
  }

  const seedTx = db.transaction(() => {
    const insertRoute = db.prepare(`
      INSERT OR IGNORE INTO routes (source, destination, duration_minutes, distance_km, is_active)
      VALUES (?, ?, ?, ?, ?)
    `);

    const routeSpecs: Array<[string, string, number, number, number]> = [
      ['Mumbai', 'Pune', 210, 149, 1],
      ['Pune', 'Mumbai', 215, 149, 1],
      ['Bengaluru', 'Mysuru', 180, 145, 1],
      ['Jaipur', 'Udaipur', 390, 395, 1],
      ['Delhi', 'Jaipur', 310, 280, 1],
      ['Mumbai', 'Goa', 660, 585, 1],
      ['Chennai', 'Pondicherry', 195, 162, 1],
      ['Hyderabad', 'Vijayawada', 285, 275, 1],
      ['Pune', 'Nashik', 300, 210, 0], // Inactive route for filter verification
    ];

    for (const r of routeSpecs) {
      insertRoute.run(...r);
    }

    const getRouteId = (source: string, destination: string): number => {
      const row = db
        .prepare(`SELECT id FROM routes WHERE source = ? AND destination = ?`)
        .get(source, destination) as { id: number };
      return row.id;
    };

    const insertBus = db.prepare(`
      INSERT INTO buses (route_id, name, operator, bus_type, departure_time, arrival_time, base_fare, seat_capacity, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const busSpecs: Array<{
      source: string;
      destination: string;
      name: string;
      operator: string;
      busType: BusType;
      dep: string;
      arr: string;
      baseFare: number;
      capacity: number;
      active: number;
      markUnavailable?: boolean;
    }> = [
      {
        source: 'Mumbai',
        destination: 'Pune',
        name: 'Wayfare Deccan Morning',
        operator: 'Wayfare Coach Lines',
        busType: 'AC_Bus',
        dep: '06:45',
        arr: '10:15',
        baseFare: 520,
        capacity: 32,
        active: 1,
        markUnavailable: true,
      },
      {
        source: 'Mumbai',
        destination: 'Pune',
        name: 'Sahyadri Direct Liner',
        operator: 'Sahyadri Travels',
        busType: 'NonAC_Bus',
        dep: '09:30',
        arr: '13:00',
        baseFare: 380,
        capacity: 36,
        active: 1,
      },
      {
        source: 'Mumbai',
        destination: 'Pune',
        name: 'Wayfare Evening Sleeper',
        operator: 'Wayfare Coach Lines',
        busType: 'SleeperBus',
        dep: '21:15',
        arr: '00:45',
        baseFare: 640,
        capacity: 24,
        active: 1,
      },
      {
        source: 'Mumbai',
        destination: 'Pune',
        name: 'Retired Ghat Shuttle',
        operator: 'Sahyadri Travels',
        busType: 'NonAC_Bus',
        dep: '14:00',
        arr: '17:30',
        baseFare: 340,
        capacity: 32,
        active: 0, // Inactive bus excluded from search
      },
      {
        source: 'Pune',
        destination: 'Mumbai',
        name: 'Wayfare Coastal Return',
        operator: 'Wayfare Coach Lines',
        busType: 'AC_Bus',
        dep: '07:30',
        arr: '11:05',
        baseFare: 540,
        capacity: 32,
        active: 1,
      },
      {
        source: 'Bengaluru',
        destination: 'Mysuru',
        name: 'Kaveri Heritage Coach',
        operator: 'Wayfare South',
        busType: 'AC_Bus',
        dep: '07:15',
        arr: '10:15',
        baseFare: 440,
        capacity: 32,
        active: 1,
        markUnavailable: true,
      },
      {
        source: 'Bengaluru',
        destination: 'Mysuru',
        name: 'Mysuru Courtyard Express',
        operator: 'Deccan Mobility',
        busType: 'NonAC_Bus',
        dep: '11:00',
        arr: '14:00',
        baseFare: 310,
        capacity: 36,
        active: 1,
      },
      {
        source: 'Jaipur',
        destination: 'Udaipur',
        name: 'Mewar Sandstone Sleeper',
        operator: 'Wayfare Heritage',
        busType: 'SleeperBus',
        dep: '22:00',
        arr: '04:30',
        baseFare: 890,
        capacity: 24,
        active: 1,
      },
      {
        source: 'Jaipur',
        destination: 'Udaipur',
        name: 'Aravalli Day Executive',
        operator: 'Rajputana Coach',
        busType: 'AC_Bus',
        dep: '08:00',
        arr: '14:30',
        baseFare: 720,
        capacity: 32,
        active: 1,
      },
      {
        source: 'Delhi',
        destination: 'Jaipur',
        name: 'Pink City Morning Liner',
        operator: 'Wayfare North',
        busType: 'AC_Bus',
        dep: '06:30',
        arr: '11:40',
        baseFare: 680,
        capacity: 32,
        active: 1,
      },
      {
        source: 'Delhi',
        destination: 'Jaipur',
        name: 'Amber Overnight Sleeper',
        operator: 'Wayfare North',
        busType: 'SleeperBus',
        dep: '22:45',
        arr: '03:55',
        baseFare: 820,
        capacity: 24,
        active: 1,
      },
      {
        source: 'Mumbai',
        destination: 'Goa',
        name: 'Konkan Coast Night Sleeper',
        operator: 'Wayfare Coach Lines',
        busType: 'SleeperBus',
        dep: '20:30',
        arr: '07:30',
        baseFare: 1250,
        capacity: 24,
        active: 1,
      },
      {
        source: 'Chennai',
        destination: 'Pondicherry',
        name: 'East Coast Promenade',
        operator: 'Wayfare South',
        busType: 'AC_Bus',
        dep: '08:15',
        arr: '11:30',
        baseFare: 420,
        capacity: 32,
        active: 1,
      },
      {
        source: 'Hyderabad',
        destination: 'Vijayawada',
        name: 'Krishna Valley Executive',
        operator: 'Deccan Mobility',
        busType: 'AC_Bus',
        dep: '09:00',
        arr: '13:45',
        baseFare: 560,
        capacity: 32,
        active: 1,
      },
    ];

    const busIds: Array<{ id: number; busType: BusType; baseFare: number }> = [];
    for (const spec of busSpecs) {
      const routeId = getRouteId(spec.source, spec.destination);
      const res = insertBus.run(
        routeId,
        spec.name,
        spec.operator,
        spec.busType,
        spec.dep,
        spec.arr,
        spec.baseFare,
        spec.capacity,
        spec.active,
      );
      const busId = Number(res.lastInsertRowid);
      generateSeatsForBus(db, busId, spec.busType, spec.capacity, Boolean(spec.markUnavailable));
      if (spec.active === 1) {
        busIds.push({ id: busId, busType: spec.busType, baseFare: spec.baseFare });
      }
    }

    // Seed sample passengers for realistic analytics and occupied seat preview
    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (full_name, email, password_hash, role)
      VALUES (?, ?, ?, 'passenger')
    `);

    const samplePassengers = [
      { name: 'Meera Kulkarni', email: 'meera.kulkarni@example.in', age: 31, gender: 'Female', phone: '9820112233' },
      { name: 'Rohan Deshmukh', email: 'rohan.deshmukh@example.in', age: 27, gender: 'Male', phone: '9845223344' },
      { name: 'Kavya Nair', email: 'kavya.nair@example.in', age: 34, gender: 'Female', phone: '9811334455' },
      { name: 'Arjun Mehta', email: 'arjun.mehta@example.in', age: 42, gender: 'Male', phone: '9898445566' },
      { name: 'Priya Subramanian', email: 'priya.subramanian@example.in', age: 25, gender: 'Female', phone: '9769556677' },
    ];

    const passengerUserIds: number[] = [];
    for (const p of samplePassengers) {
      // Sample non-privileged analytics accounts use unique random hashes
      const randomNonce = crypto.randomBytes(24).toString('hex');
      insertUser.run(p.name, p.email, hashPassword(randomNonce));
      const row = db.prepare(`SELECT id FROM users WHERE email = ?`).get(p.email) as { id: number };
      passengerUserIds.push(row.id);
    }

    // Seed realistic historical & upcoming bookings for analytics + realistic seat occupancy
    const insertBooking = db.prepare(`
      INSERT INTO bookings (booking_reference, user_id, bus_id, seat_id, journey_date, fare_amount, status, booked_at, cancelled_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPassenger = db.prepare(`
      INSERT INTO passengers (booking_id, full_name, age, gender, phone)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertPayment = db.prepare(`
      INSERT INTO payments (booking_id, amount, payment_method, payment_status, transaction_code, paid_at, refunded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const paymentMethods = ['UPI (demo)', 'Debit card (demo)', 'Credit card (demo)'] as const;

    const historicalSpecs: Array<{
      busIdx: number;
      seatOffset: number;
      passengerIdx: number;
      journeyDayOffset: number;
      bookedDayOffset: number;
      status: 'confirmed' | 'cancelled';
    }> = [
      // Tomorrow & upcoming seats (so seat selection shows real booked seats!)
      { busIdx: 0, seatOffset: 0, passengerIdx: 0, journeyDayOffset: 1, bookedDayOffset: -1, status: 'confirmed' },
      { busIdx: 0, seatOffset: 1, passengerIdx: 1, journeyDayOffset: 1, bookedDayOffset: -1, status: 'confirmed' },
      { busIdx: 0, seatOffset: 4, passengerIdx: 2, journeyDayOffset: 1, bookedDayOffset: 0, status: 'confirmed' },
      { busIdx: 0, seatOffset: 7, passengerIdx: 3, journeyDayOffset: 1, bookedDayOffset: 0, status: 'confirmed' },
      { busIdx: 1, seatOffset: 2, passengerIdx: 4, journeyDayOffset: 1, bookedDayOffset: -2, status: 'confirmed' },
      { busIdx: 2, seatOffset: 0, passengerIdx: 0, journeyDayOffset: 1, bookedDayOffset: -1, status: 'confirmed' },
      { busIdx: 4, seatOffset: 3, passengerIdx: 1, journeyDayOffset: 2, bookedDayOffset: -1, status: 'confirmed' },
      { busIdx: 6, seatOffset: 1, passengerIdx: 2, journeyDayOffset: 2, bookedDayOffset: 0, status: 'confirmed' },
      { busIdx: 8, seatOffset: 2, passengerIdx: 3, journeyDayOffset: 3, bookedDayOffset: 0, status: 'confirmed' },
      { busIdx: 10, seatOffset: 0, passengerIdx: 4, journeyDayOffset: 3, bookedDayOffset: -2, status: 'confirmed' },
      // Recent 10-day & multi-month history for rich Chart.js trends
      { busIdx: 0, seatOffset: 2, passengerIdx: 0, journeyDayOffset: -1, bookedDayOffset: -3, status: 'confirmed' },
      { busIdx: 4, seatOffset: 0, passengerIdx: 1, journeyDayOffset: -2, bookedDayOffset: -4, status: 'confirmed' },
      { busIdx: 6, seatOffset: 2, passengerIdx: 2, journeyDayOffset: -3, bookedDayOffset: -5, status: 'confirmed' },
      { busIdx: 8, seatOffset: 0, passengerIdx: 3, journeyDayOffset: -4, bookedDayOffset: -6, status: 'confirmed' },
      { busIdx: 10, seatOffset: 1, passengerIdx: 4, journeyDayOffset: -5, bookedDayOffset: -7, status: 'cancelled' },
      { busIdx: 2, seatOffset: 3, passengerIdx: 0, journeyDayOffset: -6, bookedDayOffset: -8, status: 'confirmed' },
      { busIdx: 7, seatOffset: 1, passengerIdx: 1, journeyDayOffset: -9, bookedDayOffset: -12, status: 'confirmed' },
      { busIdx: 11, seatOffset: 2, passengerIdx: 2, journeyDayOffset: -12, bookedDayOffset: -15, status: 'confirmed' },
      { busIdx: 0, seatOffset: 5, passengerIdx: 3, journeyDayOffset: -28, bookedDayOffset: -32, status: 'confirmed' },
      { busIdx: 6, seatOffset: 4, passengerIdx: 4, journeyDayOffset: -35, bookedDayOffset: -38, status: 'confirmed' },
      { busIdx: 10, seatOffset: 3, passengerIdx: 0, journeyDayOffset: -58, bookedDayOffset: -62, status: 'confirmed' },
      { busIdx: 8, seatOffset: 5, passengerIdx: 1, journeyDayOffset: -65, bookedDayOffset: -69, status: 'confirmed' },
      { busIdx: 4, seatOffset: 6, passengerIdx: 2, journeyDayOffset: -92, bookedDayOffset: -95, status: 'confirmed' },
      { busIdx: 2, seatOffset: 5, passengerIdx: 3, journeyDayOffset: -120, bookedDayOffset: -124, status: 'confirmed' },
    ];

    historicalSpecs.forEach((h, idx) => {
      const bus = busIds[h.busIdx % busIds.length];
      const seats = db
        .prepare(`SELECT id FROM seats WHERE bus_id = ? AND is_available = 1 ORDER BY id ASC`)
        .all(bus.id) as Array<{ id: number }>;
      const seat = seats[h.seatOffset % seats.length];
      if (!seat) return;

      const { finalFare } = calculateFinalFare(bus.busType, bus.baseFare);
      const refHex = (0x1a2b3c00 + idx + 1).toString(16).toUpperCase().padStart(8, '0');
      const bookingRef = `WF-${refHex}`;
      const journeyDate = formatOffsetDate(h.journeyDayOffset);
      const bookedAt = `${formatOffsetDate(h.bookedDayOffset)} 10:${String((idx * 7) % 60).padStart(2, '0')}:00`;
      const cancelledAt = h.status === 'cancelled' ? `${formatOffsetDate(h.bookedDayOffset + 1)} 14:15:00` : null;

      const bRes = insertBooking.run(
        bookingRef,
        passengerUserIds[h.passengerIdx],
        bus.id,
        seat.id,
        journeyDate,
        finalFare,
        h.status,
        bookedAt,
        cancelledAt,
      );
      const bookingId = Number(bRes.lastInsertRowid);
      const p = samplePassengers[h.passengerIdx];
      insertPassenger.run(bookingId, p.name, p.age, p.gender, p.phone);

      const method = paymentMethods[idx % paymentMethods.length];
      const payStatus = h.status === 'cancelled' ? 'refunded' : 'paid';
      insertPayment.run(
        bookingId,
        finalFare,
        method,
        payStatus,
        `DEMO-TXN-${refHex}`,
        bookedAt,
        cancelledAt,
      );
    });

    db.prepare(`
      INSERT INTO app_meta (key, value) VALUES ('seed_version', '1.0')
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `).run();
  });

  seedTx();
}
