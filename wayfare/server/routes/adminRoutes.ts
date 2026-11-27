import { Router } from 'express';
import type Database from 'better-sqlite3';
import { requireAdmin } from '../security';
import { generateSeatsForBus } from '../database';
import {
  calculateFinalFare,
  getTodayIsoDate,
  type BusType,
} from '../../src/domain/busModels';

const VALID_BUS_TYPES: BusType[] = ['NonAC_Bus', 'AC_Bus', 'SleeperBus'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function createAdminRouter(db: Database.Database): Router {
  const router = Router();
  router.use(requireAdmin);

  // Overview KPIs
  router.get('/overview', (_req, res) => {
    const today = getTodayIsoDate();

    const bookingStats = db
      .prepare(
        `
        SELECT
          COUNT(*) AS total_bookings,
          SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed_bookings,
          SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_bookings,
          COALESCE(SUM(CASE WHEN status = 'confirmed' THEN fare_amount ELSE 0 END), 0) AS total_revenue
        FROM bookings
      `,
      )
      .get() as {
      total_bookings: number;
      confirmed_bookings: number;
      cancelled_bookings: number;
      total_revenue: number;
    };

    const totalPassengers = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'passenger'`).get() as {
        cnt: number;
      }
    ).cnt;

    const busStats = db
      .prepare(
        `
        SELECT
          COUNT(*) AS total_buses,
          SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS active_buses
        FROM buses
      `,
      )
      .get() as { total_buses: number; active_buses: number };

    const seatStats = db
      .prepare(
        `
        SELECT
          COUNT(s.id) AS total_active_seats,
          SUM(CASE WHEN s.is_available = 1 THEN 1 ELSE 0 END) AS operational_seats
        FROM seats s
        INNER JOIN buses b ON b.id = s.bus_id
        WHERE b.is_active = 1
      `,
      )
      .get() as { total_active_seats: number; operational_seats: number };

    const upcomingBookedSeats = (
      db
        .prepare(
          `
          SELECT COUNT(*) AS cnt
          FROM bookings bk
          INNER JOIN buses b ON b.id = bk.bus_id
          WHERE bk.status = 'confirmed' AND bk.journey_date >= ? AND b.is_active = 1
        `,
        )
        .get(today) as { cnt: number }
    ).cnt;

    const popularRoutes = db
      .prepare(
        `
        SELECT
          r.id,
          r.source || ' to ' || r.destination AS route_label,
          r.source,
          r.destination,
          COUNT(bk.id) AS booking_count,
          COALESCE(SUM(CASE WHEN bk.status = 'confirmed' THEN bk.fare_amount ELSE 0 END), 0) AS revenue
        FROM routes r
        LEFT JOIN buses b ON b.route_id = r.id
        LEFT JOIN bookings bk ON bk.bus_id = b.id AND bk.status = 'confirmed'
        GROUP BY r.id
        ORDER BY booking_count DESC, revenue DESC
        LIMIT 5
      `,
      )
      .all();

    res.json({
      kpis: {
        totalBookings: bookingStats.total_bookings || 0,
        confirmedBookings: bookingStats.confirmed_bookings || 0,
        cancelledBookings: bookingStats.cancelled_bookings || 0,
        totalRevenue: Math.round((bookingStats.total_revenue || 0) * 100) / 100,
        totalPassengers,
        activeBuses: busStats.active_buses || 0,
        totalBuses: busStats.total_buses || 0,
        totalSeats: seatStats.total_active_seats || 0,
        operationalSeats: seatStats.operational_seats || 0,
        upcomingBookedSeats,
      },
      popularRoutes,
    });
  });

  // --- BUS MANAGEMENT ---
  router.get('/buses', (_req, res) => {
    const rows = db
      .prepare(
        `
        SELECT
          b.*,
          r.source,
          r.destination,
          r.duration_minutes,
          (SELECT COUNT(*) FROM bookings bk WHERE bk.bus_id = b.id) AS total_bookings,
          (SELECT COUNT(*) FROM seats s WHERE s.bus_id = b.id AND s.is_available = 1) AS available_seat_count
        FROM buses b
        INNER JOIN routes r ON r.id = b.route_id
        ORDER BY b.is_active DESC, b.id DESC
      `,
      )
      .all() as Array<{
      id: number;
      route_id: number;
      name: string;
      operator: string;
      bus_type: BusType;
      departure_time: string;
      arrival_time: string;
      base_fare: number;
      seat_capacity: number;
      is_active: number;
      source: string;
      destination: string;
      duration_minutes: number;
      total_bookings: number;
      available_seat_count: number;
    }>;

    const buses = rows.map((b) => {
      const { multiplier, finalFare } = calculateFinalFare(b.bus_type, b.base_fare);
      return {
        id: b.id,
        routeId: b.route_id,
        name: b.name,
        operator: b.operator,
        busType: b.bus_type,
        departureTime: b.departure_time,
        arrivalTime: b.arrival_time,
        baseFare: b.base_fare,
        fareMultiplier: multiplier,
        finalFare,
        seatCapacity: b.seat_capacity,
        availableSeatCount: b.available_seat_count,
        isActive: b.is_active === 1,
        source: b.source,
        destination: b.destination,
        durationMinutes: b.duration_minutes,
        totalBookings: b.total_bookings,
      };
    });

    res.json({ buses });
  });

  router.post('/buses', (req, res) => {
    const routeId = Number(req.body?.routeId);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const operator = typeof req.body?.operator === 'string' ? req.body.operator.trim() : '';
    const busType = req.body?.busType as BusType;
    const departureTime =
      typeof req.body?.departureTime === 'string' ? req.body.departureTime.trim() : '';
    const arrivalTime =
      typeof req.body?.arrivalTime === 'string' ? req.body.arrivalTime.trim() : '';
    const baseFare = Number(req.body?.baseFare);
    const seatCapacity = Number(req.body?.seatCapacity);
    const isActive = req.body?.isActive !== false ? 1 : 0;

    if (!Number.isInteger(routeId) || routeId <= 0) {
      res.status(400).json({ error: 'Please select a valid route.' });
      return;
    }
    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Bus name must be 2–80 characters.' });
      return;
    }
    if (operator.length < 2 || operator.length > 80) {
      res.status(400).json({ error: 'Operator name must be 2–80 characters.' });
      return;
    }
    if (!VALID_BUS_TYPES.includes(busType)) {
      res.status(400).json({ error: 'Invalid bus type selected.' });
      return;
    }
    if (!TIME_RE.test(departureTime) || !TIME_RE.test(arrivalTime)) {
      res.status(400).json({ error: 'Departure and arrival times must be in HH:MM format.' });
      return;
    }
    if (!Number.isFinite(baseFare) || baseFare < 50 || baseFare > 25000) {
      res.status(400).json({ error: 'Base fare must be between ₹50 and ₹25,000.' });
      return;
    }
    if (!Number.isInteger(seatCapacity) || seatCapacity < 8 || seatCapacity > 60) {
      res.status(400).json({ error: 'Seat capacity must be between 8 and 60 seats.' });
      return;
    }

    const routeExists = db.prepare(`SELECT id FROM routes WHERE id = ?`).get(routeId);
    if (!routeExists) {
      res.status(404).json({ error: 'Selected route does not exist.' });
      return;
    }

    const createTx = db.transaction(() => {
      const ins = db
        .prepare(
          `
          INSERT INTO buses (route_id, name, operator, bus_type, departure_time, arrival_time, base_fare, seat_capacity, is_active)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        )
        .run(
          routeId,
          name,
          operator,
          busType,
          departureTime,
          arrivalTime,
          baseFare,
          seatCapacity,
          isActive,
        );
      const busId = Number(ins.lastInsertRowid);
      generateSeatsForBus(db, busId, busType, seatCapacity, false);
      return busId;
    });

    const busId = createTx();
    res.status(201).json({ id: busId });
  });

  router.put('/buses/:id', (req, res) => {
    const busId = Number(req.params.id);
    if (!Number.isInteger(busId) || busId <= 0) {
      res.status(400).json({ error: 'Invalid bus ID.' });
      return;
    }

    const existing = db
      .prepare(`SELECT * FROM buses WHERE id = ?`)
      .get(busId) as
      | {
          id: number;
          bus_type: BusType;
          seat_capacity: number;
        }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Bus not found.' });
      return;
    }

    const routeId = Number(req.body?.routeId);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const operator = typeof req.body?.operator === 'string' ? req.body.operator.trim() : '';
    const busType = req.body?.busType as BusType;
    const departureTime =
      typeof req.body?.departureTime === 'string' ? req.body.departureTime.trim() : '';
    const arrivalTime =
      typeof req.body?.arrivalTime === 'string' ? req.body.arrivalTime.trim() : '';
    const baseFare = Number(req.body?.baseFare);
    const seatCapacity = Number(req.body?.seatCapacity);
    const isActive = req.body?.isActive ? 1 : 0;

    if (!Number.isInteger(routeId) || routeId <= 0) {
      res.status(400).json({ error: 'Please select a valid route.' });
      return;
    }
    if (name.length < 2 || operator.length < 2) {
      res.status(400).json({ error: 'Bus name and operator are required.' });
      return;
    }
    if (!VALID_BUS_TYPES.includes(busType)) {
      res.status(400).json({ error: 'Invalid bus type.' });
      return;
    }
    if (!TIME_RE.test(departureTime) || !TIME_RE.test(arrivalTime)) {
      res.status(400).json({ error: 'Times must be in HH:MM format.' });
      return;
    }
    if (!Number.isFinite(baseFare) || baseFare < 50 || baseFare > 25000) {
      res.status(400).json({ error: 'Base fare must be between ₹50 and ₹25,000.' });
      return;
    }
    if (!Number.isInteger(seatCapacity) || seatCapacity < 8 || seatCapacity > 60) {
      res.status(400).json({ error: 'Seat capacity must be between 8 and 60.' });
      return;
    }

    const bookingCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM bookings WHERE bus_id = ?`).get(busId) as {
        cnt: number;
      }
    ).cnt;

    const layoutChanged =
      existing.seat_capacity !== seatCapacity || existing.bus_type !== busType;
    if (layoutChanged && bookingCount > 0) {
      res.status(409).json({
        error:
          'Cannot modify seat capacity or bus type on a bus with existing booking history. Deactivate it and create a new service instead.',
      });
      return;
    }

    const updateTx = db.transaction(() => {
      db.prepare(
        `
        UPDATE buses
        SET route_id = ?, name = ?, operator = ?, bus_type = ?, departure_time = ?, arrival_time = ?, base_fare = ?, seat_capacity = ?, is_active = ?
        WHERE id = ?
      `,
      ).run(
        routeId,
        name,
        operator,
        busType,
        departureTime,
        arrivalTime,
        baseFare,
        seatCapacity,
        isActive,
        busId,
      );

      if (layoutChanged) {
        db.prepare(`DELETE FROM seats WHERE bus_id = ?`).run(busId);
        generateSeatsForBus(db, busId, busType, seatCapacity, false);
      }
    });

    updateTx();
    res.json({ ok: true });
  });

  router.patch('/buses/:id/toggle', (req, res) => {
    const busId = Number(req.params.id);
    const existing = db
      .prepare(`SELECT id, is_active FROM buses WHERE id = ?`)
      .get(busId) as { id: number; is_active: number } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Bus not found.' });
      return;
    }
    const nextState = existing.is_active === 1 ? 0 : 1;
    db.prepare(`UPDATE buses SET is_active = ? WHERE id = ?`).run(nextState, busId);
    res.json({ id: busId, isActive: nextState === 1 });
  });

  router.delete('/buses/:id', (req, res) => {
    const busId = Number(req.params.id);
    const existing = db.prepare(`SELECT id FROM buses WHERE id = ?`).get(busId);
    if (!existing) {
      res.status(404).json({ error: 'Bus not found.' });
      return;
    }
    const bookingCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM bookings WHERE bus_id = ?`).get(busId) as {
        cnt: number;
      }
    ).cnt;
    if (bookingCount > 0) {
      res.status(409).json({
        error: 'Buses with existing booking records cannot be deleted. Deactivate the bus instead.',
      });
      return;
    }
    db.prepare(`DELETE FROM buses WHERE id = ?`).run(busId);
    res.json({ ok: true });
  });

  // --- ROUTE MANAGEMENT ---
  router.get('/routes', (_req, res) => {
    const rows = db
      .prepare(
        `
        SELECT
          r.*,
          (SELECT COUNT(*) FROM buses b WHERE b.route_id = r.id) AS bus_count,
          (SELECT COUNT(*) FROM buses b WHERE b.route_id = r.id AND b.is_active = 1) AS active_bus_count
        FROM routes r
        ORDER BY r.is_active DESC, r.source ASC, r.destination ASC
      `,
      )
      .all() as Array<{
      id: number;
      source: string;
      destination: string;
      duration_minutes: number;
      distance_km: number;
      is_active: number;
      bus_count: number;
      active_bus_count: number;
    }>;

    res.json({
      routes: rows.map((r) => ({
        id: r.id,
        source: r.source,
        destination: r.destination,
        durationMinutes: r.duration_minutes,
        distanceKm: r.distance_km,
        isActive: r.is_active === 1,
        busCount: r.bus_count,
        activeBusCount: r.active_bus_count,
      })),
    });
  });

  router.post('/routes', (req, res) => {
    const source = typeof req.body?.source === 'string' ? req.body.source.trim() : '';
    const destination =
      typeof req.body?.destination === 'string' ? req.body.destination.trim() : '';
    const durationMinutes = Number(req.body?.durationMinutes);
    const distanceKm = Number(req.body?.distanceKm) || 150;
    const isActive = req.body?.isActive !== false ? 1 : 0;

    if (source.length < 2 || destination.length < 2) {
      res.status(400).json({ error: 'Source and destination city names are required.' });
      return;
    }
    if (source.toLowerCase() === destination.toLowerCase()) {
      res.status(400).json({ error: 'Source and destination must be different cities.' });
      return;
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 2880) {
      res.status(400).json({ error: 'Journey duration must be between 15 and 2880 minutes.' });
      return;
    }

    try {
      const ins = db
        .prepare(
          `INSERT INTO routes (source, destination, duration_minutes, distance_km, is_active) VALUES (?, ?, ?, ?, ?)`,
        )
        .run(source, destination, durationMinutes, Math.max(10, Math.round(distanceKm)), isActive);
      res.status(201).json({ id: Number(ins.lastInsertRowid) });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        res.status(409).json({ error: 'A route between these two cities already exists.' });
        return;
      }
      res.status(500).json({ error: 'Unable to create route.' });
    }
  });

  router.put('/routes/:id', (req, res) => {
    const routeId = Number(req.params.id);
    const source = typeof req.body?.source === 'string' ? req.body.source.trim() : '';
    const destination =
      typeof req.body?.destination === 'string' ? req.body.destination.trim() : '';
    const durationMinutes = Number(req.body?.durationMinutes);
    const distanceKm = Number(req.body?.distanceKm) || 150;
    const isActive = req.body?.isActive ? 1 : 0;

    if (!Number.isInteger(routeId) || routeId <= 0) {
      res.status(400).json({ error: 'Invalid route ID.' });
      return;
    }
    if (source.length < 2 || destination.length < 2 || source.toLowerCase() === destination.toLowerCase()) {
      res.status(400).json({ error: 'Please provide distinct source and destination cities.' });
      return;
    }
    if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 2880) {
      res.status(400).json({ error: 'Journey duration must be between 15 and 2880 minutes.' });
      return;
    }

    try {
      const result = db
        .prepare(
          `UPDATE routes SET source = ?, destination = ?, duration_minutes = ?, distance_km = ?, is_active = ? WHERE id = ?`,
        )
        .run(source, destination, durationMinutes, Math.max(10, Math.round(distanceKm)), isActive, routeId);
      if (result.changes === 0) {
        res.status(404).json({ error: 'Route not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE')) {
        res.status(409).json({ error: 'Another route already uses that city pair.' });
        return;
      }
      res.status(500).json({ error: 'Unable to update route.' });
    }
  });

  router.delete('/routes/:id', (req, res) => {
    const routeId = Number(req.params.id);
    const busCount = (
      db.prepare(`SELECT COUNT(*) AS cnt FROM buses WHERE route_id = ?`).get(routeId) as {
        cnt: number;
      }
    ).cnt;
    if (busCount > 0) {
      res.status(409).json({
        error: 'Cannot delete a route that still has buses assigned. Reassign or remove its buses first.',
      });
      return;
    }
    const result = db.prepare(`DELETE FROM routes WHERE id = ?`).run(routeId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Route not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // --- BOOKING MANAGEMENT ---
  router.get('/bookings', (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';

    const whereClauses: string[] = [];
    const params: unknown[] = [];

    if (query) {
      whereClauses.push(
        `(LOWER(bk.booking_reference) LIKE LOWER(?) OR LOWER(p.full_name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?))`,
      );
      const pattern = `%${query}%`;
      params.push(pattern, pattern, pattern);
    }
    if (statusFilter === 'confirmed' || statusFilter === 'cancelled') {
      whereClauses.push(`bk.status = ?`);
      params.push(statusFilter);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `
        SELECT
          bk.id,
          bk.booking_reference,
          bk.journey_date,
          bk.fare_amount,
          bk.status,
          bk.booked_at,
          bk.cancelled_at,
          u.full_name AS account_name,
          u.email AS account_email,
          b.name AS bus_name,
          b.bus_type,
          b.departure_time,
          r.source,
          r.destination,
          s.seat_number,
          p.full_name AS passenger_name,
          p.age AS passenger_age,
          p.gender AS passenger_gender,
          p.phone AS passenger_phone,
          pay.payment_method,
          pay.payment_status,
          pay.transaction_code,
          pay.paid_at,
          pay.refunded_at
        FROM bookings bk
        INNER JOIN users u ON u.id = bk.user_id
        INNER JOIN buses b ON b.id = bk.bus_id
        INNER JOIN routes r ON r.id = b.route_id
        INNER JOIN seats s ON s.id = bk.seat_id
        INNER JOIN passengers p ON p.booking_id = bk.id
        INNER JOIN payments pay ON pay.booking_id = bk.id
        ${whereSql}
        ORDER BY bk.booked_at DESC, bk.id DESC
        LIMIT 200
      `,
      )
      .all(...params);

    res.json({ bookings: rows });
  });

  // --- ANALYTICS (CHART.JS DATA) ---
  router.get('/analytics', (_req, res) => {
    const today = getTodayIsoDate();

    const dailyBookings = db
      .prepare(
        `
        SELECT
          substr(booked_at, 1, 10) AS day,
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
          COALESCE(SUM(CASE WHEN status = 'confirmed' THEN fare_amount ELSE 0 END), 0) AS revenue
        FROM bookings
        GROUP BY substr(booked_at, 1, 10)
        ORDER BY day ASC
        LIMIT 30
      `,
      )
      .all();

    const monthlyBookings = db
      .prepare(
        `
        SELECT
          substr(booked_at, 1, 7) AS month,
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) AS confirmed,
          COALESCE(SUM(CASE WHEN status = 'confirmed' THEN fare_amount ELSE 0 END), 0) AS revenue
        FROM bookings
        GROUP BY substr(booked_at, 1, 7)
        ORDER BY month ASC
        LIMIT 12
      `,
      )
      .all();

    const popularRoutes = db
      .prepare(
        `
        SELECT
          r.source || ' – ' || r.destination AS label,
          COUNT(bk.id) AS bookings,
          COALESCE(SUM(CASE WHEN bk.status = 'confirmed' THEN bk.fare_amount ELSE 0 END), 0) AS revenue
        FROM routes r
        INNER JOIN buses b ON b.route_id = r.id
        LEFT JOIN bookings bk ON bk.bus_id = b.id AND bk.status = 'confirmed'
        GROUP BY r.id
        ORDER BY bookings DESC, revenue DESC
        LIMIT 7
      `,
      )
      .all();

    const popularBuses = db
      .prepare(
        `
        SELECT
          b.name AS label,
          b.bus_type,
          COUNT(bk.id) AS bookings,
          COALESCE(SUM(CASE WHEN bk.status = 'confirmed' THEN bk.fare_amount ELSE 0 END), 0) AS revenue
        FROM buses b
        LEFT JOIN bookings bk ON bk.bus_id = b.id AND bk.status = 'confirmed'
        WHERE b.is_active = 1
        GROUP BY b.id
        ORDER BY bookings DESC, revenue DESC
        LIMIT 7
      `,
      )
      .all();

    const passengerGenderStats = db
      .prepare(
        `
        SELECT p.gender AS label, COUNT(*) AS count
        FROM passengers p
        INNER JOIN bookings bk ON bk.id = p.booking_id
        WHERE bk.status = 'confirmed'
        GROUP BY p.gender
        ORDER BY count DESC
      `,
      )
      .all();

    const passengerAgeGroups = db
      .prepare(
        `
        SELECT
          CASE
            WHEN p.age < 25 THEN 'Under 25'
            WHEN p.age BETWEEN 25 AND 34 THEN '25–34'
            WHEN p.age BETWEEN 35 AND 49 THEN '35–49'
            ELSE '50+'
          END AS label,
          COUNT(*) AS count
        FROM passengers p
        INNER JOIN bookings bk ON bk.id = p.booking_id
        WHERE bk.status = 'confirmed'
        GROUP BY label
        ORDER BY label ASC
      `,
      )
      .all();

    const seatAvailabilityByBus = db
      .prepare(
        `
        SELECT
          b.name AS label,
          b.seat_capacity AS capacity,
          (SELECT COUNT(*) FROM seats s WHERE s.bus_id = b.id AND s.is_available = 1) AS operational,
          (
            SELECT COUNT(*) FROM bookings bk
            WHERE bk.bus_id = b.id AND bk.status = 'confirmed' AND bk.journey_date >= ?
          ) AS booked_upcoming
        FROM buses b
        WHERE b.is_active = 1
        ORDER BY booked_upcoming DESC, b.name ASC
        LIMIT 8
      `,
      )
      .all(today);

    res.json({
      dailyBookings,
      monthlyBookings,
      popularRoutes,
      popularBuses,
      passengerGenderStats,
      passengerAgeGroups,
      seatAvailabilityByBus,
    });
  });

  return router;
}
