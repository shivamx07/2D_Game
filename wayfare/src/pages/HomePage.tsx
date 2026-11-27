import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeftRight, Calendar, MapPin } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDuration, formatINR, getTodayIsoDate } from '../domain/busModels';
import type { DiscoveryRoute } from '../types';

interface HomePageProps {
  onNavigate: (path: string) => void;
}

const EDITORIAL_COACH_IMG = '/src/assets/images/wayfare_scenic_coach_1795440940865.jpg';

const ROUTE_IMAGES: Record<string, { src: string; caption: string }> = {
  'Mumbai-Pune': {
    src: '/src/assets/images/route_western_ghats_1795440974636.jpg',
    caption: 'Across the Sahyadri ridges and morning mist of the Western Ghats.',
  },
  'Bengaluru-Mysuru': {
    src: '/src/assets/images/route_mysuru_boulevard_1795440969575.jpg',
    caption: 'Tree-lined avenues leading south into heritage gardens and quiet palaces.',
  },
  'Jaipur-Udaipur': {
    src: '/src/assets/images/route_rajasthan_heritage_1795440935974.jpg',
    caption: 'Warm sandstone corridors stretching across the Aravalli hills.',
  },
};

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return getTodayIsoDate(d);
}

export function HomePage({ onNavigate }: HomePageProps) {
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
  const [routes, setRoutes] = useState<DiscoveryRoute[]>([]);
  const [loadingRoutes, setLoadingRoutes] = useState(true);

  const [source, setSource] = useState('Mumbai');
  const [destination, setDestination] = useState('Pune');
  const [journeyDate, setJourneyDate] = useState(getTomorrowIso());
  const [formError, setFormError] = useState<string | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const todayIso = getTodayIsoDate();

  useEffect(() => {
    let active = true;
    apiRequest<{ cities: string[]; routes: DiscoveryRoute[] }>('/api/discovery')
      .then((data) => {
        if (!active) return;
        if (data.cities.length > 0) setCities(data.cities);
        setRoutes(data.routes);
      })
      .catch(() => {
        // Keep default city suggestions
      })
      .finally(() => {
        if (active) setLoadingRoutes(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSwap = () => {
    setSource(destination);
    setDestination(source);
    setFormError(null);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!source.trim() || !destination.trim()) {
      setFormError('Please choose both your departure and destination cities.');
      return;
    }
    if (source.trim().toLowerCase() === destination.trim().toLowerCase()) {
      setFormError('Departure and destination cities must be different.');
      return;
    }
    if (!journeyDate || journeyDate < todayIso) {
      setFormError('Please select today or a future journey date.');
      return;
    }

    const params = new URLSearchParams({
      source: source.trim(),
      destination: destination.trim(),
      date: journeyDate,
    });
    onNavigate(`/search?${params.toString()}`);
  };

  const openRouteSearch = (from: string, to: string) => {
    const params = new URLSearchParams({
      source: from,
      destination: to,
      date: journeyDate >= todayIso ? journeyDate : getTomorrowIso(),
    });
    onNavigate(`/search?${params.toString()}`);
  };

  const featuredRoutes = routes.filter((r) => ROUTE_IMAGES[`${r.source}-${r.destination}`]);
  const additionalRoutes = routes.filter((r) => !ROUTE_IMAGES[`${r.source}-${r.destination}`]);

  return (
    <div className="bg-[#F7F5F0]">
      {/* Hero section */}
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-14 sm:pt-20 pb-16 sm:pb-24">
        <div className="max-w-[780px]">
          <h1 className="font-serif text-[42px] sm:text-[58px] lg:text-[68px] font-medium leading-[1.06] tracking-[-0.02em] text-[#172238] [text-wrap:balance]">
            Your next stop <span className="text-[#C87566]">starts here.</span>
          </h1>
          <p className="mt-6 text-[16px] sm:text-[18px] leading-[1.65] text-[#77736F] max-w-[580px]">
            A better way to travel. Discover your route, pick your seat and find the right journey
            for you.
          </p>
        </div>

        {/* Prominent journey search form */}
        <form
          onSubmit={handleSearchSubmit}
          aria-label="Search bus journeys"
          className="mt-10 sm:mt-12 bg-white border border-[#D9D4CB] rounded-lg p-5 sm:p-6"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-4">
              <label
                htmlFor="home-from"
                className="block text-[12px] font-medium text-[#77736F] mb-2"
              >
                From
              </label>
              <div className="relative flex items-center">
                <MapPin className="w-4 h-4 text-[#77736F] absolute left-3.5 pointer-events-none" />
                <select
                  id="home-from"
                  value={source}
                  onChange={(e) => {
                    setSource(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full h-12 pl-10 pr-4 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[15px] text-[#172238] focus:outline-none focus:border-[#172238] transition-colors"
                >
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="hidden md:flex md:col-span-1 justify-center pb-1">
              <button
                type="button"
                onClick={handleSwap}
                aria-label="Swap departure and destination cities"
                className="w-10 h-10 flex items-center justify-center rounded-md border border-[#D9D4CB] text-[#77736F] hover:text-[#172238] hover:border-[#172238] transition-colors cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <div className="md:col-span-3">
              <label
                htmlFor="home-to"
                className="block text-[12px] font-medium text-[#77736F] mb-2"
              >
                Going to
              </label>
              <div className="relative flex items-center">
                <MapPin className="w-4 h-4 text-[#C87566] absolute left-3.5 pointer-events-none" />
                <select
                  id="home-to"
                  value={destination}
                  onChange={(e) => {
                    setDestination(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full h-12 pl-10 pr-4 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[15px] text-[#172238] focus:outline-none focus:border-[#172238] transition-colors"
                >
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="home-date"
                className="block text-[12px] font-medium text-[#77736F] mb-2"
              >
                Journey date
              </label>
              <div className="relative flex items-center">
                <Calendar className="w-4 h-4 text-[#77736F] absolute left-3.5 pointer-events-none" />
                <input
                  id="home-date"
                  type="date"
                  min={todayIso}
                  value={journeyDate}
                  onChange={(e) => {
                    setJourneyDate(e.target.value);
                    setFormError(null);
                  }}
                  className="w-full h-12 pl-10 pr-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] tabular-nums focus:outline-none focus:border-[#172238] transition-colors"
                />
              </div>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full h-12 px-5 bg-[#C87566] hover:bg-[#b56455] text-white text-[14px] font-medium rounded-md transition-colors duration-150 whitespace-nowrap cursor-pointer"
              >
                Search buses
              </button>
            </div>
          </div>

          {formError && (
            <p role="alert" className="mt-4 text-[13px] text-[#C87566] font-medium">
              {formError}
            </p>
          )}
        </form>

        {/* Wide editorial hero photograph */}
        <div className="mt-12 sm:mt-16 overflow-hidden rounded-lg border border-[#D9D4CB] bg-[#EBE8E1]">
          {!imgErrors.hero ? (
            <img
              src={EDITORIAL_COACH_IMG}
              alt="A Wayfare dark navy touring coach curving along a scenic coastal highway at morning light"
              referrerPolicy="no-referrer"
              onError={() => setImgErrors((prev) => ({ ...prev, hero: true }))}
              className="w-full aspect-[16/7] object-cover object-center"
            />
          ) : (
            <div className="w-full aspect-[16/7] flex items-center justify-center bg-[#172238] text-[#F7F5F0] px-6">
              <span className="font-serif text-2xl">Quiet departures across India</span>
            </div>
          )}
        </div>
      </section>

      {/* Editorial story + Route Discovery */}
      <section className="border-t border-[#D9D4CB] bg-white">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-end pb-14 border-b border-[#D9D4CB]">
            <div className="lg:col-span-6">
              <h2 className="font-serif text-[34px] sm:text-[44px] font-medium leading-[1.12] tracking-[-0.02em] text-[#172238] [text-wrap:balance]">
                Good journeys <span className="text-[#C87566]">feel simple.</span>
              </h2>
            </div>
            <div className="lg:col-span-6">
              <p className="text-[15px] sm:text-[16px] leading-[1.7] text-[#77736F]">
                From early morning coaches across the Western Ghats to overnight sleepers through
                Rajasthan, Wayfare brings together dependable operators, transparent fares in Indian
                Rupees, and exact seat selection—without the clutter of conventional portals.
              </p>
            </div>
          </div>

          {/* Three calm editorial principles */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 py-14 border-b border-[#D9D4CB]">
            <div>
              <p className="text-[12px] text-[#C87566] font-medium mb-2 tabular-nums">01</p>
              <h3 className="font-serif text-[21px] text-[#172238] mb-2">Clear fare structure</h3>
              <p className="text-[14px] leading-[1.65] text-[#77736F]">
                Every coach lists its base fare and class multiplier upfront—Non-AC Seater, AC
                Executive, or AC Sleeper—with zero hidden booking surprises.
              </p>
            </div>
            <div>
              <p className="text-[12px] text-[#C87566] font-medium mb-2 tabular-nums">02</p>
              <h3 className="font-serif text-[21px] text-[#172238] mb-2">Exact seat reservation</h3>
              <p className="text-[14px] leading-[1.65] text-[#77736F]">
                Inspect the cabin deck, see real-time availability for your travel date, and reserve
                your spot with atomic duplicate-booking protection.
              </p>
            </div>
            <div>
              <p className="text-[12px] text-[#C87566] font-medium mb-2 tabular-nums">03</p>
              <h3 className="font-serif text-[21px] text-[#172238] mb-2">Every trip, kept</h3>
              <p className="text-[14px] leading-[1.65] text-[#77736F]">
                Print-ready e-tickets live neatly in your travel ledger, with straightforward
                cancellation that immediately releases your seat.
              </p>
            </div>
          </div>

          {/* Route Discovery Section */}
          <div className="pt-14">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <h2 className="font-serif text-[28px] sm:text-[34px] text-[#172238]">
                  Popular corridors
                </h2>
                <p className="mt-1.5 text-[14px] text-[#77736F]">
                  Select a route below to browse departures for {journeyDate}.
                </p>
              </div>
              <span className="text-[13px] text-[#77736F] tabular-nums">
                {routes.length} active routes available
              </span>
            </div>

            {loadingRoutes ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-80 rounded-lg border border-[#D9D4CB] bg-[#F7F5F0] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  {featuredRoutes.map((route) => {
                    const key = `${route.source}-${route.destination}`;
                    const meta = ROUTE_IMAGES[key];
                    return (
                      <button
                        key={route.id}
                        type="button"
                        onClick={() => openRouteSearch(route.source, route.destination)}
                        className="group text-left bg-[#F7F5F0] border border-[#D9D4CB] rounded-lg overflow-hidden hover:border-[#172238] transition-colors duration-150 cursor-pointer flex flex-col"
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden bg-[#EBE8E1]">
                          {!imgErrors[key] && meta ? (
                            <img
                              src={meta.src}
                              alt={`${route.source} to ${route.destination} scenic route`}
                              referrerPolicy="no-referrer"
                              onError={() => setImgErrors((prev) => ({ ...prev, [key]: true }))}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#77736F] font-serif text-lg">
                              {route.source} — {route.destination}
                            </div>
                          )}
                        </div>
                        <div className="p-6 flex-1 flex flex-col justify-between">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-serif text-[22px] text-[#172238]">
                                {route.source} to {route.destination}
                              </h3>
                              <ArrowRight className="w-4 h-4 text-[#C87566] shrink-0 transition-transform duration-150 group-hover:translate-x-1" />
                            </div>
                            {meta && (
                              <p className="mt-2 text-[13px] leading-relaxed text-[#77736F]">
                                {meta.caption}
                              </p>
                            )}
                          </div>
                          <div className="mt-5 pt-4 border-t border-[#D9D4CB] flex items-center justify-between text-[13px]">
                            <span className="text-[#77736F] tabular-nums">
                              {formatDuration(route.durationMinutes)} · {route.activeBusCount}{' '}
                              {route.activeBusCount === 1 ? 'coach' : 'coaches'}
                            </span>
                            <span className="font-medium text-[#172238] tabular-nums">
                              From {formatINR(route.startingFare)}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {additionalRoutes.length > 0 && (
                  <div className="mt-12 pt-10 border-t border-[#D9D4CB]">
                    <h3 className="font-serif text-[20px] text-[#172238] mb-5">
                      More daily departures
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {additionalRoutes.map((route) => (
                        <button
                          key={route.id}
                          type="button"
                          onClick={() => openRouteSearch(route.source, route.destination)}
                          className="group text-left p-5 bg-[#F7F5F0]/70 hover:bg-[#F7F5F0] border border-[#D9D4CB] hover:border-[#172238] rounded-md transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif text-[17px] text-[#172238]">
                              {route.source} – {route.destination}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-[#C87566] shrink-0" />
                          </div>
                          <div className="mt-2 text-[12px] text-[#77736F] tabular-nums flex items-center justify-between">
                            <span>{formatDuration(route.durationMinutes)}</span>
                            <span className="text-[#172238] font-medium">
                              {formatINR(route.startingFare)}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
