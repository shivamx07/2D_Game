import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NonAC_Bus,
  AC_Bus,
  SleeperBus,
  createBusModel,
  calculateFinalFare,
  isValidFutureOrTodayDate,
  generateBookingReference,
  validatePassengerInput,
  canCancelBooking,
  formatDuration,
} from './busModels';

const baseProps = {
  id: 1,
  name: 'Wayfare Deccan Express',
  operator: 'Wayfare Coach Lines',
  baseFare: 500,
  seatCapacity: 32,
  departureTime: '07:00',
  arrivalTime: '10:30',
  isActive: true,
};

test('Bus subclass fare multipliers and rounding to two decimal places', () => {
  const nonAc = createBusModel('NonAC_Bus', { ...baseProps, baseFare: 455.5 });
  assert.ok(nonAc instanceof NonAC_Bus);
  assert.equal(nonAc.fareMultiplier, 1.0);
  assert.equal(nonAc.calculateFare(), 455.5);

  const ac = createBusModel('AC_Bus', { ...baseProps, baseFare: 499 });
  assert.ok(ac instanceof AC_Bus);
  assert.equal(ac.fareMultiplier, 1.12);
  assert.equal(ac.calculateFare(), 558.88);

  const sleeper = createBusModel('SleeperBus', { ...baseProps, baseFare: 749.33 });
  assert.ok(sleeper instanceof SleeperBus);
  assert.equal(sleeper.fareMultiplier, 1.28);
  assert.equal(sleeper.calculateFare(), 959.14);

  assert.deepEqual(calculateFinalFare('AC_Bus', 600), {
    multiplier: 1.12,
    finalFare: 672,
  });
});

test('Past journey dates are rejected while today and future dates are accepted', () => {
  const refNow = new Date(2026, 10, 23, 9, 0, 0); // 2026-11-23
  assert.equal(isValidFutureOrTodayDate('2026-11-22', refNow), false);
  assert.equal(isValidFutureOrTodayDate('2025-01-01', refNow), false);
  assert.equal(isValidFutureOrTodayDate('2026-11-23', refNow), true);
  assert.equal(isValidFutureOrTodayDate('2026-12-05', refNow), true);
  assert.equal(isValidFutureOrTodayDate('2026-02-30', refNow), false);
  assert.equal(isValidFutureOrTodayDate('invalid', refNow), false);
});

test('Booking reference follows WF-XXXXXXXX uppercase hex format', () => {
  assert.equal(generateBookingReference('1a2b3c4d9999'), 'WF-1A2B3C4D');
  assert.throws(() => generateBookingReference('1234'));
});

test('Passenger input validation catches invalid fields and accepts valid ones', () => {
  assert.equal(
    validatePassengerInput({
      fullName: 'Ananya Sharma',
      age: 29,
      gender: 'Female',
      phone: '9876543210',
    }),
    null,
  );
  assert.ok(
    validatePassengerInput({
      fullName: 'A',
      age: 29,
      gender: 'Female',
      phone: '9876543210',
    }),
  );
  assert.ok(
    validatePassengerInput({
      fullName: 'Ananya Sharma',
      age: 0,
      gender: 'Female',
      phone: '9876543210',
    }),
  );
  assert.ok(
    validatePassengerInput({
      fullName: 'Ananya Sharma',
      age: 29,
      gender: 'Female',
      phone: '12345',
    }),
  );
});

test('Booking cancellation eligibility checks status and journey date', () => {
  const refNow = new Date(2026, 10, 23, 9, 0, 0);
  assert.equal(canCancelBooking('confirmed', '2026-11-24', refNow), true);
  assert.equal(canCancelBooking('confirmed', '2026-11-23', refNow), true);
  assert.equal(canCancelBooking('confirmed', '2026-11-22', refNow), false);
  assert.equal(canCancelBooking('cancelled', '2026-11-24', refNow), false);
  assert.equal(formatDuration(215), '3h 35m');
});
