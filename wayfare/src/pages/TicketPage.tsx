import React, { useEffect, useState } from 'react';
import { Printer, ArrowLeft } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { formatDuration, formatINR } from '../domain/busModels';
import { Logo } from '../components/Logo';
import type { TicketRecord } from '../types';

interface TicketPageProps {
  reference: string;
  onNavigate: (path: string) => void;
}

export function TicketPage({ reference, onNavigate }: TicketPageProps) {
  const [ticket, setTicket] = useState<TicketRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<{ ticket: TicketRecord }>(`/api/bookings/${encodeURIComponent(reference)}`)
      .then((data) => {
        if (active) setTicket(data.ticket);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Unable to load e-ticket.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reference]);

  if (loading) {
    return (
      <div className="max-w-[820px] mx-auto px-5 sm:px-8 py-16">
        <div className="h-[460px] bg-white border border-[#D9D4CB] rounded-lg animate-pulse" />
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="max-w-[820px] mx-auto px-5 sm:px-8 py-16">
        <div className="bg-white border border-[#D9D4CB] rounded-lg p-8">
          <h1 className="font-serif text-[32px] text-[#172238]">Ticket unavailable</h1>
          <p className="mt-2 text-[14px] text-[#77736F]">{error || 'Booking not found.'}</p>
          <button
            type="button"
            onClick={() => onNavigate('/my-travels')}
            className="mt-6 px-5 py-2.5 bg-[#172238] text-white text-[14px] font-medium rounded-md cursor-pointer"
          >
            Go to My travels
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[860px] mx-auto px-5 sm:px-8 py-12 sm:py-16">
      <div className="no-print flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('/my-travels')}
            className="inline-flex items-center gap-2 text-[13px] font-medium text-[#77736F] hover:text-[#172238] mb-4 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            All travels
          </button>
          <h1 className="font-serif text-[38px] sm:text-[48px] font-medium leading-[1.08] tracking-[-0.02em] text-[#172238]">
            Your ticket is <span className="text-[#C87566]">ready.</span>
          </h1>
          <p className="mt-2 text-[15px] text-[#77736F]">
            Present this booking reference and a valid photo ID while boarding.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#C87566] hover:bg-[#b56455] text-white text-[14px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Printer className="w-4 h-4" />
          Print ticket
        </button>
      </div>

      {/* Printable E-Ticket */}
      <article className="print-only-ticket bg-white border border-[#D9D4CB] rounded-lg overflow-hidden">
        {/* Ticket header band */}
        <div className="bg-[#172238] text-white px-7 sm:px-9 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Logo inverted />
            <span className="text-[12px] text-[#D9D4CB] border-l border-white/20 pl-4">
              Electronic Boarding Pass
            </span>
          </div>
          <div className="sm:text-right">
            <p className="text-[11px] text-[#D9D4CB]">Booking reference</p>
            <p className="text-[20px] font-semibold tracking-wider tabular-nums text-white">
              {ticket.bookingReference}
            </p>
          </div>
        </div>

        {/* Route and timing band */}
        <div className="px-7 sm:px-9 py-8 border-b border-dashed border-[#D9D4CB]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 items-center">
            <div>
              <p className="text-[12px] text-[#77736F]">Departure</p>
              <p className="font-serif text-[28px] text-[#172238] mt-0.5">{ticket.route.source}</p>
              <p className="text-[16px] font-semibold text-[#172238] tabular-nums mt-1">
                {ticket.bus.departureTime}
              </p>
            </div>

            <div className="sm:text-center">
              <p className="text-[12px] text-[#77736F]">Journey date</p>
              <p className="text-[16px] font-medium text-[#172238] tabular-nums mt-1">
                {ticket.journeyDate}
              </p>
              <p className="text-[12px] text-[#C87566] mt-1 tabular-nums">
                {formatDuration(ticket.route.durationMinutes)}
              </p>
            </div>

            <div className="sm:text-right">
              <p className="text-[12px] text-[#77736F]">Arrival</p>
              <p className="font-serif text-[28px] text-[#172238] mt-0.5">
                {ticket.route.destination}
              </p>
              <p className="text-[16px] font-semibold text-[#172238] tabular-nums mt-1">
                {ticket.bus.arrivalTime}
              </p>
            </div>
          </div>
        </div>

        {/* Details grid */}
        <div className="px-7 sm:px-9 py-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-y-6 gap-x-8">
          <div>
            <p className="text-[12px] text-[#77736F]">Passenger</p>
            <p className="text-[15px] font-medium text-[#172238] mt-1">
              {ticket.passenger.fullName}
            </p>
            <p className="text-[13px] text-[#77736F] tabular-nums">
              {ticket.passenger.age} yrs · {ticket.passenger.gender} · {ticket.passenger.phone}
            </p>
          </div>

          <div>
            <p className="text-[12px] text-[#77736F]">Coach service</p>
            <p className="text-[15px] font-medium text-[#172238] mt-1">{ticket.bus.name}</p>
            <p className="text-[13px] text-[#77736F]">
              {ticket.bus.busTypeLabel} · {ticket.bus.operator}
            </p>
          </div>

          <div>
            <p className="text-[12px] text-[#77736F]">Reserved seat</p>
            <p className="text-[22px] font-semibold text-[#C87566] tabular-nums mt-0.5">
              Seat {ticket.seat.seatNumber}
            </p>
            <p className="text-[12px] text-[#77736F] capitalize">{ticket.seat.deck} deck</p>
          </div>

          <div>
            <p className="text-[12px] text-[#77736F]">Booking status</p>
            <p
              className={`text-[15px] font-medium mt-1 capitalize ${
                ticket.status === 'confirmed' ? 'text-[#172238]' : 'text-[#C87566]'
              }`}
            >
              {ticket.status}
            </p>
          </div>

          <div>
            <p className="text-[12px] text-[#77736F]">Payment status</p>
            <p className="text-[15px] font-medium text-[#172238] mt-1 capitalize">
              {ticket.payment.paymentStatus} · {ticket.payment.paymentMethod}
            </p>
            <p className="text-[12px] text-[#77736F] tabular-nums">
              Txn {ticket.payment.transactionCode}
            </p>
          </div>

          <div>
            <p className="text-[12px] text-[#77736F]">Total fare paid</p>
            <p className="text-[22px] font-semibold text-[#172238] tabular-nums mt-0.5">
              {formatINR(ticket.fareAmount)}
            </p>
          </div>
        </div>

        {/* Footer note */}
        <div className="px-7 sm:px-9 py-4 bg-[#F7F5F0] border-t border-[#D9D4CB] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px] text-[#77736F]">
          <span>Please arrive at the boarding point at least 15 minutes before departure.</span>
          <span className="tabular-nums">Issued {ticket.bookedAt.slice(0, 16)}</span>
        </div>
      </article>
    </div>
  );
}
