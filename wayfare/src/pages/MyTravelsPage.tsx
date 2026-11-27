import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiRequest, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../domain/busModels';
import type { TicketRecord } from '../types';

interface MyTravelsPageProps {
  onNavigate: (path: string) => void;
}

export function MyTravelsPage({ onNavigate }: MyTravelsPageProps) {
  const { user, loading: authLoading } = useAuth();
  const [bookings, setBookings] = useState<TicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'confirmed' | 'cancelled'>('all');
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ bookings: TicketRecord[] }>('/api/bookings/my');
      setBookings(data.bookings);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load booking history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      loadBookings();
    } else if (!authLoading && !user) {
      setLoading(false);
    }
  }, [authLoading, user, loadBookings]);

  const handleCancelBooking = async (bookingId: number) => {
    setCancellingId(bookingId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ ticket: TicketRecord }>(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
      });
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? res.ticket : b)));
      setConfirmCancelId(null);
      setNotice(
        `Booking ${res.ticket.bookingReference} has been cancelled. Seat ${res.ticket.seat.seatNumber} has been released and the simulated payment marked as refunded.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to cancel booking.');
    } finally {
      setCancellingId(null);
    }
  };

  const visibleBookings = useMemo(() => {
    if (filter === 'all') return bookings;
    return bookings.filter((b) => b.status === filter);
  }, [bookings, filter]);

  if (!authLoading && !user) {
    return (
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16">
        <h1 className="font-serif text-[40px] sm:text-[50px] font-medium leading-[1.08] tracking-[-0.02em] text-[#172238]">
          Every trip, <span className="text-[#C87566]">kept.</span>
        </h1>
        <div className="mt-8 bg-white border border-[#D9D4CB] rounded-lg p-8 max-w-xl">
          <p className="text-[15px] leading-relaxed text-[#77736F]">
            Sign in to view your upcoming reservations, print electronic tickets, or manage
            cancellations.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/login?next=%2Fmy-travels')}
              className="px-5 py-2.5 bg-[#C87566] hover:bg-[#b56455] text-white text-[14px] font-medium rounded-md cursor-pointer"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register?next=%2Fmy-travels')}
              className="px-5 py-2.5 border border-[#D9D4CB] hover:border-[#172238] text-[#172238] text-[14px] font-medium rounded-md cursor-pointer"
            >
              Create account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 sm:py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#D9D4CB]">
        <div>
          <h1 className="font-serif text-[40px] sm:text-[50px] font-medium leading-[1.08] tracking-[-0.02em] text-[#172238]">
            Every trip, <span className="text-[#C87566]">kept.</span>
          </h1>
          <p className="mt-2 text-[15px] text-[#77736F]">
            Your confirmed reservations, printable e-tickets, and past journeys.
          </p>
        </div>

        <div role="group" aria-label="Filter bookings by status" className="flex items-center gap-1.5">
          {(['all', 'confirmed', 'cancelled'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-2 text-[13px] font-medium rounded-md capitalize transition-colors cursor-pointer ${
                filter === key
                  ? 'bg-[#172238] text-white'
                  : 'bg-white border border-[#D9D4CB] text-[#77736F] hover:text-[#172238]'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-6 p-4 rounded-md bg-white border border-[#172238] text-[14px] text-[#172238]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-6 p-4 rounded-md bg-white border border-[#C87566] text-[14px] text-[#172238]"
        >
          {error}
        </div>
      )}

      <div className="mt-8 space-y-4">
        {loading && (
          <div className="space-y-4">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-36 bg-white border border-[#D9D4CB] rounded-lg animate-pulse"
              />
            ))}
          </div>
        )}

        {!loading && visibleBookings.length === 0 && (
          <div className="bg-white border border-[#D9D4CB] rounded-lg p-12 text-center">
            <h2 className="font-serif text-[26px] text-[#172238]">No journeys recorded yet.</h2>
            <p className="mt-2 text-[14px] text-[#77736F] max-w-md mx-auto">
              {filter === 'all'
                ? 'When you reserve a seat with Wayfare, your booking reference and printable e-ticket will appear right here.'
                : `You have no ${filter} bookings at the moment.`}
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="mt-6 px-5 py-2.5 bg-[#C87566] hover:bg-[#b56455] text-white text-[14px] font-medium rounded-md cursor-pointer"
            >
              Plan a journey
            </button>
          </div>
        )}

        {!loading &&
          visibleBookings.map((booking) => (
            <article
              key={booking.id}
              className="bg-white border border-[#D9D4CB] rounded-lg p-6"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5">
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#77736F] tabular-nums">
                    <span className="font-semibold text-[#172238] tracking-wide">
                      {booking.bookingReference}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Booked {booking.bookedAt.slice(0, 10)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-medium capitalize ${
                        booking.status === 'confirmed' ? 'text-[#172238]' : 'text-[#C87566]'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>
                  <h2 className="mt-2 font-serif text-[24px] text-[#172238]">
                    {booking.route.source} to {booking.route.destination}
                  </h2>
                  <p className="mt-1 text-[13px] text-[#77736F]">
                    {booking.bus.name} ({booking.bus.busTypeLabel}) · Passenger:{' '}
                    {booking.passenger.fullName}
                  </p>
                </div>

                <div className="lg:col-span-4 grid grid-cols-3 gap-4 text-[13px]">
                  <div>
                    <p className="text-[#77736F]">Travel date</p>
                    <p className="mt-0.5 font-medium text-[#172238] tabular-nums">
                      {booking.journeyDate}
                    </p>
                    <p className="text-[12px] text-[#77736F] tabular-nums">
                      {booking.bus.departureTime} – {booking.bus.arrivalTime}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#77736F]">Seat</p>
                    <p className="mt-0.5 font-semibold text-[#C87566] tabular-nums">
                      {booking.seat.seatNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#77736F]">Fare</p>
                    <p className="mt-0.5 font-semibold text-[#172238] tabular-nums">
                      {formatINR(booking.fareAmount)}
                    </p>
                    <p className="text-[12px] text-[#77736F] capitalize">
                      {booking.payment.paymentStatus}
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-3 flex flex-wrap lg:justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(`/ticket/${encodeURIComponent(booking.bookingReference)}`)
                    }
                    className="px-4 py-2 text-[13px] font-medium bg-[#172238] hover:bg-[#223150] text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    View ticket
                  </button>

                  {booking.canCancel && confirmCancelId !== booking.id && (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(booking.id)}
                      className="px-4 py-2 text-[13px] font-medium border border-[#C87566] text-[#C87566] hover:bg-[#C87566] hover:text-white rounded-md transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Cancel booking
                    </button>
                  )}
                </div>
              </div>

              {confirmCancelId === booking.id && (
                <div className="mt-5 pt-4 border-t border-[#D9D4CB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-[13px] text-[#172238]">
                    Confirm cancellation of <strong className="tabular-nums">{booking.bookingReference}</strong>?
                    Seat {booking.seat.seatNumber} will be released immediately and payment marked refunded.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={cancellingId === booking.id}
                      onClick={() => handleCancelBooking(booking.id)}
                      className="px-4 py-2 text-[13px] font-medium bg-[#C87566] hover:bg-[#b56455] text-white rounded-md cursor-pointer disabled:opacity-60"
                    >
                      {cancellingId === booking.id ? 'Cancelling…' : 'Confirm cancel'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmCancelId(null)}
                      className="px-4 py-2 text-[13px] font-medium border border-[#D9D4CB] text-[#172238] rounded-md cursor-pointer"
                    >
                      Keep booking
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
      </div>
    </div>
  );
}
