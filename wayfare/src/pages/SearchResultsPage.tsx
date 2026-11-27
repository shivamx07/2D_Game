import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Calendar, MapPin, SlidersHorizontal } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  BUS_TYPE_LABELS,
  formatDuration,
  formatINR,
  getTodayIsoDate,
  type BusType,
} from '../domain/busModels';
import type { BusSearchItem, DiscoveryRoute } from '../types';

interface SearchResultsPageProps {
  queryString: string;
  onNavigate: (path: string) => void;
}

type SortKey = 'departure' | 'price_asc' | 'price_desc' | 'seats';

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return getTodayIsoDate(d);
}

export function SearchResultsPage({ queryString, onNavigate }: SearchResultsPageProps) {
  const initialParams = useMemo(() => new URLSearchParams(queryString), [queryString]);
  const [source, setSource] = useState(initialParams.get('source') || 'Mumbai');
  const [destination, setDestination] = useState(initialParams.get('destination') || 'Pune');
  const [journeyDate, setJourneyDate] = useState(initialParams.get('date') || getTomorrowIso());

  const [cities, setCities] = useState<string[]>([
    'Bengaluru',
    'Chennai',
    'Delhi',
    'Goa',
    'Hyderabad',
    'Jaipur',
    'Mumbai',
    'Mysuru',
    'Pondicherry',
    'Pune',
    'Udaipur',
    'Vijayawada',
  ]);
  const [results, setResults] = useState<BusSearchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<'ALL' | BusType>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('departure');

  const todayIso = getTodayIsoDate();

  useEffect(() => {
    const p = new URLSearchParams(queryString);
    const qSource = p.get('source') || 'Mumbai';
    const qDest = p.get('destination') || 'Pune';
    const qDate = p.get('date') || getTomorrowIso();
    setSource(qSource);
    setDestination(qDest);
    setJourneyDate(qDate);

    let active = true;
    setLoading(true);
    setError(null);

    apiRequest<{ results: BusSearchItem[] }>(
      `/api/buses/search?source=${encodeURIComponent(qSource)}&destination=${encodeURIComponent(
        qDest,
      )}&journeyDate=${encodeURIComponent(qDate)}`,
    )
      .then((data) => {
        if (!active) return;
        setResults(data.results);
      })
      .catch((err) => {
        if (!active) return;
        setResults([]);
        setError(err instanceof ApiError ? err.message : 'Unable to load bus services.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [queryString]);

  useEffect(() => {
    apiRequest<{ cities: string[]; routes: DiscoveryRoute[] }>('/api/discovery')
      .then((data) => {
        if (data.cities.length > 0) setCities(data.cities);
      })
      .catch(() => {});
  }, []);

  const handleModifySearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({
      source: source.trim(),
      destination: destination.trim(),
      date: journeyDate,
    });
    onNavigate(`/search?${params.toString()}`);
  };

  const filteredAndSorted = useMemo(() => {
    const list =
      typeFilter === 'ALL' ? results : results.filter((bus) => bus.busType === typeFilter);
    return [...list].sort((a, b) => {
      if (sortBy === 'price_asc') return a.finalFare - b.finalFare;
      if (sortBy === 'price_desc') return b.finalFare - a.finalFare;
      if (sortBy === 'seats') return b.availableSeats - a.availableSeats;
      return a.departureTime.localeCompare(b.departureTime);
    });
  }, [results, typeFilter, sortBy]);

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 sm:py-16">
      <div className="max-w-2xl">
        <h1 className="font-serif text-[38px] sm:text-[50px] font-medium leading-[1.08] tracking-[-0.02em] text-[#172238]">
          Find your <span className="text-[#C87566]">ride.</span>
        </h1>
        <p className="mt-3 text-[15px] text-[#77736F]">
          Showing active departures from <strong className="font-medium text-[#172238]">{source}</strong> to{' '}
          <strong className="font-medium text-[#172238]">{destination}</strong> on{' '}
          <span className="tabular-nums text-[#172238] font-medium">{journeyDate}</span>.
        </p>
      </div>

      {/* Inline search refinement bar */}
      <form
        onSubmit={handleModifySearch}
        aria-label="Modify bus search"
        className="mt-8 bg-white border border-[#D9D4CB] rounded-lg p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
          <div className="lg:col-span-3">
            <label htmlFor="res-from" className="block text-[12px] text-[#77736F] mb-1.5">
              From
            </label>
            <div className="relative flex items-center">
              <MapPin className="w-4 h-4 text-[#77736F] absolute left-3 pointer-events-none" />
              <select
                id="res-from"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="w-full h-11 pl-9 pr-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
              >
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="res-to" className="block text-[12px] text-[#77736F] mb-1.5">
              Going to
            </label>
            <div className="relative flex items-center">
              <MapPin className="w-4 h-4 text-[#C87566] absolute left-3 pointer-events-none" />
              <select
                id="res-to"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full h-11 pl-9 pr-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
              >
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label htmlFor="res-date" className="block text-[12px] text-[#77736F] mb-1.5">
              Journey date
            </label>
            <div className="relative flex items-center">
              <Calendar className="w-4 h-4 text-[#77736F] absolute left-3 pointer-events-none" />
              <input
                id="res-date"
                type="date"
                min={todayIso}
                value={journeyDate}
                onChange={(e) => setJourneyDate(e.target.value)}
                className="w-full h-11 pl-9 pr-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] tabular-nums focus:outline-none focus:border-[#172238]"
              />
            </div>
          </div>

          <div className="lg:col-span-3">
            <button
              type="submit"
              className="w-full h-11 px-5 bg-[#172238] hover:bg-[#223150] text-white text-[14px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Update search
            </button>
          </div>
        </div>
      </form>

      {/* Filter & Sort toolbar */}
      <div className="mt-8 flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#D9D4CB]">
        <div
          role="group"
          aria-label="Filter by coach class"
          className="flex flex-wrap items-center gap-1.5"
        >
          {(['ALL', 'NonAC_Bus', 'AC_Bus', 'SleeperBus'] as const).map((key) => {
            const label = key === 'ALL' ? 'All classes' : BUS_TYPE_LABELS[key];
            const active = typeFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTypeFilter(key)}
                className={`px-3.5 py-2 text-[13px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#172238] text-white'
                    : 'bg-white border border-[#D9D4CB] text-[#77736F] hover:text-[#172238] hover:border-[#172238]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <SlidersHorizontal className="w-4 h-4 text-[#77736F] shrink-0" aria-hidden="true" />
          <label htmlFor="sort-buses" className="text-[13px] text-[#77736F] whitespace-nowrap">
            Sort by
          </label>
          <select
            id="sort-buses"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-9 px-3 bg-white border border-[#D9D4CB] rounded-md text-[13px] text-[#172238] focus:outline-none focus:border-[#172238]"
          >
            <option value="departure">Earliest departure</option>
            <option value="price_asc">Lowest fare</option>
            <option value="price_desc">Highest fare</option>
            <option value="seats">Most seats available</option>
          </select>
        </div>
      </div>

      {/* Results list */}
      <div className="mt-6 space-y-4">
        {loading && (
          <div className="space-y-4" aria-label="Loading bus results">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-36 bg-white border border-[#D9D4CB] rounded-lg animate-pulse"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="bg-white border border-[#C87566] rounded-lg p-6 text-[#172238]"
          >
            <h2 className="font-serif text-[22px] text-[#172238]">Unable to load journeys</h2>
            <p className="mt-1.5 text-[14px] text-[#77736F]">{error}</p>
          </div>
        )}

        {!loading && !error && filteredAndSorted.length === 0 && (
          <div className="bg-white border border-[#D9D4CB] rounded-lg p-10 text-center">
            <h2 className="font-serif text-[26px] text-[#172238]">
              No matching coaches found.
            </h2>
            <p className="mt-2 text-[14px] text-[#77736F] max-w-md mx-auto">
              There are no active bus services matching {source} to {destination} with your current
              filter. Try selecting all classes or exploring another corridor.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              {typeFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setTypeFilter('ALL')}
                  className="px-4 py-2.5 text-[13px] font-medium border border-[#D9D4CB] rounded-md text-[#172238] hover:border-[#172238] cursor-pointer"
                >
                  Show all classes
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="px-4 py-2.5 text-[13px] font-medium bg-[#C87566] text-white rounded-md hover:bg-[#b56455] cursor-pointer"
              >
                Explore popular routes
              </button>
            </div>
          </div>
        )}

        {!loading &&
          !error &&
          filteredAndSorted.map((bus) => {
            const soldOut = bus.availableSeats <= 0;
            return (
              <article
                key={bus.id}
                className="bg-white border border-[#D9D4CB] hover:border-[#172238]/60 rounded-lg p-6 transition-colors"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  {/* Coach identity */}
                  <div className="lg:col-span-4">
                    <h2 className="font-serif text-[22px] text-[#172238] leading-snug">
                      {bus.name}
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] text-[#77736F]">
                      <span>{bus.operator}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#172238] font-medium">{bus.busTypeLabel}</span>
                    </div>
                  </div>

                  {/* Departure -> Duration -> Arrival */}
                  <div className="lg:col-span-4 flex items-center justify-between sm:justify-start sm:gap-6">
                    <div>
                      <p className="text-[20px] font-semibold text-[#172238] tabular-nums">
                        {bus.departureTime}
                      </p>
                      <p className="text-[13px] text-[#77736F]">{bus.source}</p>
                    </div>
                    <div className="flex flex-col items-center px-2">
                      <span className="text-[12px] text-[#77736F] tabular-nums">
                        {formatDuration(bus.durationMinutes)}
                      </span>
                      <div className="w-16 h-[1px] bg-[#D9D4CB] my-1.5 relative flex items-center justify-end">
                        <ArrowRight className="w-3 h-3 text-[#C87566]" aria-hidden="true" />
                      </div>
                      <span className="text-[11px] text-[#77736F] tabular-nums">
                        {bus.distanceKm} km
                      </span>
                    </div>
                    <div>
                      <p className="text-[20px] font-semibold text-[#172238] tabular-nums">
                        {bus.arrivalTime}
                      </p>
                      <p className="text-[13px] text-[#77736F]">{bus.destination}</p>
                    </div>
                  </div>

                  {/* Fare & CTA */}
                  <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center justify-between lg:justify-end gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 border-[#D9D4CB]">
                    <div className="sm:text-right">
                      <p className="text-[22px] font-semibold text-[#172238] tabular-nums">
                        {formatINR(bus.finalFare)}
                      </p>
                      <p className="text-[12px] text-[#77736F] tabular-nums">
                        Base {formatINR(bus.baseFare)} × {bus.fareMultiplier.toFixed(2)}
                      </p>
                      <p
                        className={`mt-1 text-[12px] font-medium tabular-nums ${
                          soldOut ? 'text-[#77736F]' : 'text-[#C87566]'
                        }`}
                      >
                        {soldOut
                          ? 'Sold out for this date'
                          : `${bus.availableSeats} of ${bus.seatCapacity} seats available`}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={soldOut}
                      onClick={() =>
                        onNavigate(
                          `/seats/${bus.id}?date=${encodeURIComponent(bus.journeyDate)}`,
                        )
                      }
                      className={`px-5 py-2.5 text-[14px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        soldOut
                          ? 'bg-[#D9D4CB] text-[#77736F] cursor-not-allowed'
                          : 'bg-[#C87566] hover:bg-[#b56455] text-white cursor-pointer'
                      }`}
                    >
                      View seats
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
      </div>
    </div>
  );
}
