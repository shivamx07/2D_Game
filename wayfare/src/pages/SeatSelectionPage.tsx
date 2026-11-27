import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  ALLOWED_GENDERS,
  ALLOWED_PAYMENT_METHODS,
  formatDuration,
  formatINR,
  getTodayIsoDate,
  validatePassengerInput,
  type PaymentMethod,
} from '../domain/busModels';
import type { BusSearchItem, SeatItem, TicketRecord } from '../types';

interface SeatSelectionPageProps {
  busId: number;
  queryString: string;
  onNavigate: (path: string) => void;
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return getTodayIsoDate(d);
}

export function SeatSelectionPage({ busId, queryString, onNavigate }: SeatSelectionPageProps) {
  const { user } = useAuth();
  const journeyDate = useMemo(
    () => new URLSearchParams(queryString).get('date') || getTomorrowIso(),
    [queryString],
  );

  const [bus, setBus] = useState<BusSearchItem | null>(null);
  const [seats, setSeats] = useState<SeatItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedSeatId, setSelectedSeatId] = useState<number | null>(null);
  const [activeDeck, setActiveDeck] = useState<'lower' | 'upper'>('lower');

  // Passenger & demo payment form state
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<string>(ALLOWED_GENDERS[0]);
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI (demo)');

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user?.fullName && !fullName) {
      setFullName(user.fullName);
    }
  }, [user, fullName]);

  const fetchSeatMap = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiRequest<{ bus: BusSearchItem; seats: SeatItem[] }>(
        `/api/buses/${busId}/seats?journeyDate=${encodeURIComponent(journeyDate)}`,
      );
      setBus(data.bus);
      setSeats(data.seats);
      // Clear selection if previously selected seat is no longer available
      setSelectedSeatId((prev) => {
        if (!prev) return null;
        const stillAvailable = data.seats.some((s) => s.id === prev && s.status === 'available');
        return stillAvailable ? prev : null;
      });
    } catch (err) {
      setLoadError(err instanceof ApiError ? err.message : 'Unable to load bus seat map.');
    } finally {
      setLoading(false);
    }
  }, [busId, journeyDate]);

  useEffect(() => {
    fetchSeatMap();
  }, [fetchSeatMap]);

  const hasUpperDeck = useMemo(() => seats.some((s) => s.deck === 'upper'), [seats]);
  const visibleSeats = useMemo(
    () => (hasUpperDeck ? seats.filter((s) => s.deck === activeDeck) : seats),
    [seats, hasUpperDeck, activeDeck],
  );

  const rows = useMemo(() => {
    const map = new Map<number, SeatItem[]>();
    for (const s of visibleSeats) {
      const arr = map.get(s.rowNum) ?? [];
      arr.push(s);
      map.set(s.rowNum, arr);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, list]) => list.sort((a, b) => a.colNum - b.colNum));
  }, [visibleSeats]);

  const selectedSeat = useMemo(
    () => seats.find((s) => s.id === selectedSeatId) ?? null,
    [seats, selectedSeatId],
  );

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!user) {
      const returnPath = `/seats/${busId}?date=${encodeURIComponent(journeyDate)}`;
      onNavigate(`/login?next=${encodeURIComponent(returnPath)}`);
      return;
    }

    if (!selectedSeat) {
      setSubmitError('Please select an available seat on the coach layout first.');
      return;
    }

    const parsedAge = Number(age);
    const validationErr = validatePassengerInput({
      fullName,
      age: parsedAge,
      gender,
      phone,
    });
    if (validationErr) {
      setSubmitError(validationErr);
      return;
    }

    setSubmitting(true);
    try {
      const data = await apiRequest<{ ticket: TicketRecord }>('/api/bookings', {
        method: 'POST',
        body: {
          busId,
          seatId: selectedSeat.id,
          journeyDate,
          paymentMethod,
          passenger: {
            fullName: fullName.trim(),
            age: parsedAge,
            gender,
            phone: phone.trim(),
          },
        },
      });
      onNavigate(`/ticket/${encodeURIComponent(data.ticket.bookingReference)}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to confirm booking.';
      setSubmitError(msg);
      if (err instanceof ApiError && err.status === 409) {
        await fetchSeatMap();
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14">
        <div className="h-12 w-72 bg-[#D9D4CB]/50 rounded animate-pulse" />
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 h-[460px] bg-white border border-[#D9D4CB] rounded-lg animate-pulse" />
          <div className="lg:col-span-6 h-[460px] bg-white border border-[#D9D4CB] rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError || !bus) {
    return (
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16">
        <div className="bg-white border border-[#D9D4CB] rounded-lg p-8 max-w-xl">
          <h1 className="font-serif text-[32px] text-[#172238]">Seat layout unavailable</h1>
          <p className="mt-2 text-[14px] text-[#77736F]">
            {loadError || 'We could not load this coach service.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="mt-6 px-5 py-2.5 bg-[#172238] text-white text-[14px] font-medium rounded-md cursor-pointer"
          >
            Back to journey planner
          </button>
        </div>
      </div>
    );
  }

  const returnToHere = `/seats/${busId}?date=${encodeURIComponent(journeyDate)}`;
  const isSleeper = bus.busType === 'SleeperBus';

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-10 sm:py-14">
      <button
        type="button"
        onClick={() =>
          onNavigate(
            `/search?source=${encodeURIComponent(bus.source)}&destination=${encodeURIComponent(
              bus.destination,
            )}&date=${encodeURIComponent(journeyDate)}`,
          )
        }
        className="inline-flex items-center gap-2 text-[13px] font-medium text-[#77736F] hover:text-[#172238] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to search results
      </button>

      <div className="mt-5 flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#D9D4CB]">
        <div>
          <h1 className="font-serif text-[38px] sm:text-[48px] font-medium leading-[1.08] tracking-[-0.02em] text-[#172238]">
            Make it <span className="text-[#C87566]">yours.</span>
          </h1>
          <p className="mt-2 text-[16px] text-[#77736F]">Pick your spot.</p>
        </div>
        <div className="text-[14px] text-[#77736F] md:text-right">
          <p className="font-medium text-[#172238]">
            {bus.source} to {bus.destination} · <span className="tabular-nums">{journeyDate}</span>
          </p>
          <p className="tabular-nums mt-0.5">
            {bus.name} ({bus.busTypeLabel}) · {bus.departureTime} – {bus.arrivalTime} (
            {formatDuration(bus.durationMinutes)})
          </p>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left: Visual Bus Seat Layout */}
        <section aria-label="Coach seat map" className="lg:col-span-6">
          <div className="bg-white border border-[#D9D4CB] rounded-lg p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#D9D4CB]">
              <div>
                <h2 className="font-serif text-[22px] text-[#172238]">Coach deck</h2>
                <p className="text-[13px] text-[#77736F] tabular-nums mt-0.5">
                  {bus.availableSeats} available of {bus.seatCapacity} seats
                </p>
              </div>

              {hasUpperDeck && (
                <div
                  role="tablist"
                  aria-label="Select sleeper deck"
                  className="inline-flex bg-[#F7F5F0] p-1 rounded-md border border-[#D9D4CB]"
                >
                  {(['lower', 'upper'] as const).map((deck) => (
                    <button
                      key={deck}
                      role="tab"
                      type="button"
                      aria-selected={activeDeck === deck}
                      onClick={() => setActiveDeck(deck)}
                      className={`px-3.5 py-1.5 text-[12px] font-medium rounded transition-colors cursor-pointer capitalize ${
                        activeDeck === deck
                          ? 'bg-[#172238] text-white'
                          : 'text-[#77736F] hover:text-[#172238]'
                      }`}
                    >
                      {deck} deck
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Legend */}
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2.5 text-[12px] text-[#77736F]">
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-sm bg-[#F7F5F0] border border-[#D9D4CB] inline-block" />
                Available
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-sm bg-[#C87566] border border-[#C87566] inline-block" />
                Selected
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-sm bg-[#D9D4CB] border border-[#D9D4CB] inline-block" />
                Booked
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-sm bg-[#EBE8E1] border border-dashed border-[#77736F]/50 inline-block" />
                Unavailable
              </span>
            </div>

            {/* Coach outline with Driver & Aisle */}
            <div className="mt-7 max-w-[340px] mx-auto bg-[#F7F5F0]/70 border border-[#D9D4CB] rounded-xl p-5">
              {/* Front of bus: Door + Driver */}
              <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#D9D4CB]">
                <span className="text-[11px] font-medium text-[#77736F] tracking-wide">
                  Front entrance
                </span>
                <div className="inline-flex items-center gap-2 text-[11px] font-medium text-[#172238]">
                  <span>Driver</span>
                  <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className="text-[#172238]"
                  >
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
                    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                    <path d="M12 12V20.5M4.5 9.5L12 12L19.5 9.5" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                </div>
              </div>

              {/* Seat Rows */}
              <div className="space-y-3" data-testid="seat-grid">
                {rows.map((rowSeats, rowIdx) => {
                  const leftCount = isSleeper ? 1 : 2;
                  const leftSeats = rowSeats.slice(0, leftCount);
                  const rightSeats = rowSeats.slice(leftCount);

                  const renderSeatButton = (seat: SeatItem) => {
                    const isSelected = selectedSeatId === seat.id;
                    const isAvailable = seat.status === 'available';
                    const isBooked = seat.status === 'booked';

                    let seatClasses =
                      'bg-white border-[#D9D4CB] text-[#172238] hover:border-[#C87566] cursor-pointer';
                    if (isSelected) {
                      seatClasses = 'bg-[#C87566] border-[#C87566] text-white cursor-pointer';
                    } else if (isBooked) {
                      seatClasses =
                        'bg-[#D9D4CB] border-[#D9D4CB] text-[#77736F] cursor-not-allowed';
                    } else if (!isAvailable) {
                      seatClasses =
                        'bg-[#EBE8E1] border-dashed border-[#77736F]/40 text-[#77736F]/70 cursor-not-allowed';
                    }

                    const statusLabel = isSelected
                      ? 'selected'
                      : seat.status;

                    return (
                      <button
                        key={seat.id}
                        type="button"
                        disabled={!isAvailable}
                        aria-pressed={isSelected}
                        aria-label={`Seat ${seat.seatNumber}, ${statusLabel}`}
                        onClick={() => {
                          setSelectedSeatId(isSelected ? null : seat.id);
                          setSubmitError(null);
                        }}
                        className={`${
                          isSleeper ? 'h-14 w-16' : 'h-11 w-12'
                        } rounded-md border text-[12px] font-medium tabular-nums transition-colors duration-150 flex flex-col items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#172238] ${seatClasses}`}
                      >
                        <span>{seat.seatNumber}</span>
                        {seat.status === 'unavailable' && (
                          <span className="text-[10px] leading-none mt-0.5">×</span>
                        )}
                      </button>
                    );
                  };

                  return (
                    <div key={rowIdx} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">{leftSeats.map(renderSeatButton)}</div>
                      <div className="flex-1 text-center text-[10px] text-[#77736F]/60 select-none">
                        {rowIdx === Math.floor(rows.length / 2) ? 'Aisle' : ''}
                      </div>
                      <div className="flex items-center gap-2">
                        {rightSeats.map(renderSeatButton)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Right: Booking Summary, Passenger Details & Demo Payment */}
        <section aria-label="Booking summary and checkout" className="lg:col-span-6 space-y-6">
          {/* Journey & Dynamic Fare Summary */}
          <div className="bg-white border border-[#D9D4CB] rounded-lg p-6 sm:p-7">
            <h2 className="font-serif text-[22px] text-[#172238]">Booking summary</h2>

            <dl className="mt-5 space-y-3 text-[14px]">
              <div className="flex justify-between gap-4">
                <dt className="text-[#77736F]">Coach</dt>
                <dd className="text-[#172238] font-medium text-right">
                  {bus.name} · {bus.busTypeLabel}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#77736F]">Route</dt>
                <dd className="text-[#172238] text-right">
                  {bus.source} to {bus.destination}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#77736F]">Journey date</dt>
                <dd className="text-[#172238] tabular-nums text-right">{journeyDate}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#77736F]">Schedule</dt>
                <dd className="text-[#172238] tabular-nums text-right">
                  {bus.departureTime} – {bus.arrivalTime}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#77736F]">Selected seat</dt>
                <dd className="text-[#172238] font-semibold tabular-nums text-right">
                  {selectedSeat ? (
                    <span className="text-[#C87566]">
                      Seat {selectedSeat.seatNumber}
                      {hasUpperDeck ? ` (${selectedSeat.deck} deck)` : ''}
                    </span>
                  ) : (
                    <span className="text-[#77736F] font-normal">None selected</span>
                  )}
                </dd>
              </div>
              <div className="pt-3 border-t border-[#D9D4CB] flex justify-between gap-4">
                <dt className="text-[#77736F]">Fare calculation</dt>
                <dd className="text-[#77736F] tabular-nums text-right">
                  {formatINR(bus.baseFare)} × {bus.fareMultiplier.toFixed(2)}
                </dd>
              </div>
              <div className="flex justify-between items-baseline gap-4">
                <dt className="font-medium text-[#172238]">Total fare</dt>
                <dd className="text-[24px] font-semibold text-[#172238] tabular-nums">
                  {selectedSeat ? formatINR(bus.finalFare) : formatINR(0)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Auth gate OR Passenger Details + Simulated Payment */}
          {!user ? (
            <div className="bg-white border border-[#D9D4CB] rounded-lg p-6 sm:p-7">
              <h2 className="font-serif text-[22px] text-[#172238]">Sign in to reserve your seat</h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#77736F]">
                Passengers must sign in or create an account before confirming a reservation so
                e-tickets and cancellations stay linked to your travel history.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(`/login?next=${encodeURIComponent(returnToHere)}`)}
                  className="px-5 py-2.5 bg-[#C87566] hover:bg-[#b56455] text-white text-[14px] font-medium rounded-md transition-colors cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(`/register?next=${encodeURIComponent(returnToHere)}`)}
                  className="px-5 py-2.5 border border-[#D9D4CB] hover:border-[#172238] text-[#172238] text-[14px] font-medium rounded-md transition-colors cursor-pointer"
                >
                  Create account
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleConfirmBooking}
              className="bg-white border border-[#D9D4CB] rounded-lg p-6 sm:p-7 space-y-6"
            >
              <div>
                <h2 className="font-serif text-[22px] text-[#172238]">Passenger details</h2>
                <p className="mt-1 text-[13px] text-[#77736F]">
                  Enter the traveller information to appear on your printable e-ticket.
                </p>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-md border border-[#C87566] bg-[#C87566]/8 text-[13px] text-[#172238]"
                >
                  {submitError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="pax-name"
                    className="block text-[13px] font-medium text-[#172238] mb-1.5"
                  >
                    Full name
                  </label>
                  <input
                    id="pax-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name as on ID"
                    className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pax-age"
                    className="block text-[13px] font-medium text-[#172238] mb-1.5"
                  >
                    Age
                  </label>
                  <input
                    id="pax-age"
                    type="number"
                    required
                    min={1}
                    max={110}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Years"
                    className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] tabular-nums focus:outline-none focus:border-[#172238]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pax-gender"
                    className="block text-[13px] font-medium text-[#172238] mb-1.5"
                  >
                    Gender
                  </label>
                  <select
                    id="pax-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                  >
                    {ALLOWED_GENDERS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="pax-phone"
                    className="block text-[13px] font-medium text-[#172238] mb-1.5"
                  >
                    Phone number
                  </label>
                  <input
                    id="pax-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full h-11 px-3.5 bg-[#F7F5F0]/50 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] tabular-nums focus:outline-none focus:border-[#172238]"
                  />
                </div>
              </div>

              {/* Clearly labelled Simulated Payment */}
              <div className="pt-5 border-t border-[#D9D4CB]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-serif text-[19px] text-[#172238]">
                      Simulated payment (demo)
                    </h3>
                    <p className="mt-1 text-[12px] text-[#77736F]">
                      Demonstration checkout only. No real card numbers or bank credentials are
                      collected or stored.
                    </p>
                  </div>
                  <ShieldCheck className="w-5 h-5 text-[#C87566] shrink-0 mt-0.5" aria-hidden="true" />
                </div>

                <fieldset className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <legend className="sr-only">Choose a simulated payment method</legend>
                  {ALLOWED_PAYMENT_METHODS.map((method) => {
                    const checked = paymentMethod === method;
                    return (
                      <label
                        key={method}
                        className={`flex items-center gap-2.5 px-3.5 py-3 rounded-md border text-[13px] font-medium transition-colors cursor-pointer ${
                          checked
                            ? 'border-[#C87566] bg-[#C87566]/8 text-[#172238]'
                            : 'border-[#D9D4CB] bg-[#F7F5F0]/50 text-[#77736F] hover:border-[#172238]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="paymentMethod"
                          value={method}
                          checked={checked}
                          onChange={() => setPaymentMethod(method)}
                          className="accent-[#C87566]"
                        />
                        <span>{method}</span>
                      </label>
                    );
                  })}
                </fieldset>
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedSeat}
                className="w-full h-12 bg-[#C87566] hover:bg-[#b56455] disabled:bg-[#D9D4CB] disabled:text-[#77736F] text-white text-[14px] font-medium rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                {submitting
                  ? 'Confirming reservation…'
                  : selectedSeat
                    ? `Confirm booking · ${formatINR(bus.finalFare)}`
                    : 'Select a seat to continue'}
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
