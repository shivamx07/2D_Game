import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeDatabase, hashPassword } from './database';
import {
  searchActiveBuses,
  getBusSeatLayout,
  createAtomicBooking,
  cancelUserBooking,
  BookingError,
} from './bookingService';

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

test('SQLite schema contains all 8 required tables and enforces foreign keys', () => {
  const db = initializeDatabase(':memory:');
  const tables = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
    .all() as Array<{ name: string }>;
  const tableNames = new Set(tables.map((t) => t.name));

  for (const required of [
    'users',
    'routes',
    'buses',
    'seats',
    'bookings',
    'passengers',
    'payments',
    'app_meta',
  ]) {
    assert.ok(tableNames.has(required), `Missing required table: ${required}`);
  }

  const fkRow = db.pragma('foreign_keys', { simple: true });
  assert.equal(fkRow, 1);
  db.close();
});

test('Search excludes inactive buses and inactive routes, and rejects past dates', () => {
  const db = initializeDatabase(':memory:');
  const tomorrow = getTomorrowIso();

  // Mumbai -> Pune has 3 active buses and 1 inactive ("Retired Ghat Shuttle")
  const results = searchActiveBuses(db, {
    source: 'Mumbai',
    destination: 'Pune',
    journeyDate: tomorrow,
  });
  assert.equal(results.length, 3);
  assert.ok(!results.some((b) => b.name.includes('Retired')));

  // Inactive route Pune -> Nashik returns empty
  const inactiveRouteResults = searchActiveBuses(db, {
    source: 'Pune',
    destination: 'Nashik',
    journeyDate: tomorrow,
  });
  assert.equal(inactiveRouteResults.length, 0);

  // Past date rejected
  assert.throws(
    () =>
      searchActiveBuses(db, {
        source: 'Mumbai',
        destination: 'Pune',
        journeyDate: '2020-01-01',
      }),
    BookingError,
  );

  db.close();
});

test('Atomic booking prevents duplicate seat reservation, cancellation releases seat and refunds payment', () => {
  const db = initializeDatabase(':memory:');
  const tomorrow = getTomorrowIso();

  // Create two test passengers
  const u1 = Number(
    db
      .prepare(`INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'passenger')`)
      .run('Aarav Patel', 'aarav@test.in', hashPassword('testpass123')).lastInsertRowid,
  );
  const u2 = Number(
    db
      .prepare(`INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, 'passenger')`)
      .run('Diya Sen', 'diya@test.in', hashPassword('testpass456')).lastInsertRowid,
  );

  const buses = searchActiveBuses(db, {
    source: 'Mumbai',
    destination: 'Pune',
    journeyDate: tomorrow,
  });
  const targetBus = buses[0];
  const layout = getBusSeatLayout(db, targetBus.id, tomorrow);
  const freeSeat = layout.seats.find((s) => s.status === 'available');
  assert.ok(freeSeat, 'Expected at least one available seat');

  // First booking succeeds
  const ticket1 = createAtomicBooking(db, {
    userId: u1,
    busId: targetBus.id,
    seatId: freeSeat.id,
    journeyDate: tomorrow,
    passenger: {
      fullName: 'Aarav Patel',
      age: 30,
      gender: 'Male',
      phone: '9876543210',
    },
    paymentMethod: 'UPI (demo)',
  });

  assert.match(ticket1.bookingReference, /^WF-[A-F0-9]{8}$/);
  assert.equal(ticket1.status, 'confirmed');
  assert.equal(ticket1.payment.paymentStatus, 'paid');
  assert.equal(ticket1.fareAmount, targetBus.finalFare);

  // Second booking on the exact same seat & date MUST fail with 409
  assert.throws(
    () =>
      createAtomicBooking(db, {
        userId: u2,
        busId: targetBus.id,
        seatId: freeSeat.id,
        journeyDate: tomorrow,
        passenger: {
          fullName: 'Diya Sen',
          age: 26,
          gender: 'Female',
          phone: '9812345678',
        },
        paymentMethod: 'Debit card (demo)',
      }),
    (err: unknown) => err instanceof BookingError && err.statusCode === 409,
  );

  // User 2 cannot cancel User 1's booking
  assert.throws(
    () => cancelUserBooking(db, ticket1.id, u2),
    (err: unknown) => err instanceof BookingError && err.statusCode === 403,
  );

  // User 1 cancels booking -> status cancelled, payment refunded, seat released
  const cancelled = cancelUserBooking(db, ticket1.id, u1);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.payment.paymentStatus, 'refunded');

  // Now User 2 can book the released seat!
  const ticket2 = createAtomicBooking(db, {
    userId: u2,
    busId: targetBus.id,
    seatId: freeSeat.id,
    journeyDate: tomorrow,
    passenger: {
      fullName: 'Diya Sen',
      age: 26,
      gender: 'Female',
      phone: '9812345678',
    },
    paymentMethod: 'Credit card (demo)',
  });

  assert.equal(ticket2.status, 'confirmed');
  assert.equal(ticket2.seat.id, freeSeat.id);
  assert.notEqual(ticket2.bookingReference, ticket1.bookingReference);

  db.close();
});
