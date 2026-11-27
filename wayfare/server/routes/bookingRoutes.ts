import { Router } from 'express';
import type Database from 'better-sqlite3';
import {
  BookingError,
  cancelUserBooking,
  createAtomicBooking,
  getBookingTicketByReference,
  getBusSeatLayout,
  getUserBookings,
  searchActiveBuses,
} from '../bookingService';
import { requireAuth } from '../security';
import { calculateFinalFare, type BusType } from '../../src/domain/busModels';

export function createBookingRouter(db: Database.Database): Router {
  const router = Router();

  // Public route discovery & city list (excludes inactive routes & inactive buses)
  router.get('/discovery', (_req, res) => {
    const routes = db
      .prepare(
        `
        SELECT
          r.id,
          r.source,
          r.destination,
          r.duration_minutes,
          r.distance_km,
          COUNT(b.id) AS active_bus_count,
          MIN(b.base_fare) AS min_base_fare,
          (
            SELECT b2.bus_type FROM buses b2
            WHERE b2.route_id = r.id AND b2.is_active = 1
            ORDER BY b2.base_fare ASC LIMIT 1
          ) AS min_bus_type
        FROM routes r
        INNER JOIN buses b ON b.route_id = r.id AND b.is_active = 1
        WHERE r.is_active = 1
        GROUP BY r.id
        ORDER BY active_bus_count DESC, r.source ASC
      `,
      )
      .all() as Array<{
      id: number;
      source: string;
      destination: string;
      duration_minutes: number;
      distance_km: number;
      active_bus_count: number;
      min_base_fare: number;
      min_bus_type: BusType;
    }>;

    const citiesSet = new Set<string>();
    const curated = routes.map((r) => {
      citiesSet.add(r.source);
      citiesSet.add(r.destination);
      const { finalFare } = calculateFinalFare(r.min_bus_type, r.min_base_fare);
      return {
        id: r.id,
        source: r.source,
        destination: r.destination,
        durationMinutes: r.duration_minutes,
        distanceKm: r.distance_km,
        activeBusCount: r.active_bus_count,
        startingFare: finalFare,
      };
    });

    res.json({
      cities: Array.from(citiesSet).sort(),
      routes: curated,
    });
  });

  // Search buses by source, destination, and journey date
  router.get('/buses/search', (req, res) => {
    try {
      const source = typeof req.query.source === 'string' ? req.query.source : '';
      const destination = typeof req.query.destination === 'string' ? req.query.destination : '';
      const journeyDate = typeof req.query.journeyDate === 'string' ? req.query.journeyDate : '';

      const results = searchActiveBuses(db, { source, destination, journeyDate });
      res.json({ results });
    } catch (err) {
      if (err instanceof BookingError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to search buses right now.' });
    }
  });

  // Bus seat availability map for a given date
  router.get('/buses/:busId/seats', (req, res) => {
    try {
      const busId = Number(req.params.busId);
      const journeyDate = typeof req.query.journeyDate === 'string' ? req.query.journeyDate : '';
      const data = getBusSeatLayout(db, busId, journeyDate);
      res.json(data);
    } catch (err) {
      if (err instanceof BookingError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to load seat layout.' });
    }
  });

  // Create atomic booking + simulated payment (authenticated users only)
  router.post('/bookings', requireAuth, (req, res) => {
    try {
      const busId = Number(req.body?.busId);
      const seatId = Number(req.body?.seatId);
      const journeyDate = typeof req.body?.journeyDate === 'string' ? req.body.journeyDate : '';
      const paymentMethod =
        typeof req.body?.paymentMethod === 'string' ? req.body.paymentMethod : '';
      const passenger = {
        fullName:
          typeof req.body?.passenger?.fullName === 'string' ? req.body.passenger.fullName : '',
        age: Number(req.body?.passenger?.age),
        gender: typeof req.body?.passenger?.gender === 'string' ? req.body.passenger.gender : '',
        phone: typeof req.body?.passenger?.phone === 'string' ? req.body.passenger.phone : '',
      };

      const ticket = createAtomicBooking(db, {
        userId: req.user!.id,
        busId,
        seatId,
        journeyDate,
        passenger,
        paymentMethod,
      });

      res.status(201).json({ ticket });
    } catch (err) {
      if (err instanceof BookingError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to complete booking right now.' });
    }
  });

  // Logged-in user's booking history
  router.get('/bookings/my', requireAuth, (req, res) => {
    const bookings = getUserBookings(db, req.user!.id);
    res.json({ bookings });
  });

  // Single e-ticket lookup (owner or admin only)
  router.get('/bookings/:reference', requireAuth, (req, res) => {
    try {
      const ticket = getBookingTicketByReference(db, req.params.reference, {
        userId: req.user!.id,
        isAdmin: req.user!.role === 'admin',
      });
      if (!ticket) {
        res.status(404).json({ error: 'Booking ticket not found.' });
        return;
      }
      res.json({ ticket });
    } catch (err) {
      if (err instanceof BookingError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to retrieve ticket.' });
    }
  });

  // Cancel eligible booking belonging to logged-in passenger
  router.post('/bookings/:bookingId/cancel', requireAuth, (req, res) => {
    try {
      const bookingId = Number(req.params.bookingId);
      const updated = cancelUserBooking(db, bookingId, req.user!.id);
      res.json({ ticket: updated });
    } catch (err) {
      if (err instanceof BookingError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: 'Unable to cancel booking.' });
    }
  });

  return router;
}
