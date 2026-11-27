import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bus as BusIcon,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Plus,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, ApiError } from '../lib/api';
import {
  BUS_TYPE_LABELS,
  calculateFinalFare,
  formatDuration,
  formatINR,
  type BusType,
} from '../domain/busModels';
import { Logo } from '../components/Logo';
import { AdminAnalyticsCharts } from '../components/AdminAnalyticsCharts';
import type {
  AdminAnalyticsData,
  AdminBookingItem,
  AdminBusItem,
  AdminOverviewData,
  AdminRouteItem,
} from '../types';

interface AdminDashboardPageProps {
  onNavigate: (path: string) => void;
}

type AdminTab = 'overview' | 'buses' | 'routes' | 'bookings' | 'analytics';

export function AdminDashboardPage({ onNavigate }: AdminDashboardPageProps) {
  const { user, loading: authLoading, adminConfigured, adminEmailHint, login, claimAdmin, logout } =
    useAuth();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Admin auth / first-run claim form state
  const [authFullName, setAuthFullName] = useState('Wayfare Administrator');
  const [authEmail, setAuthEmail] = useState(adminEmailHint || 'admin@wayfare.in');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirm, setAuthConfirm] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Admin data states
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [buses, setBuses] = useState<AdminBusItem[]>([]);
  const [routes, setRoutes] = useState<AdminRouteItem[]>([]);
  const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Booking search
  const [bookingQuery, setBookingQuery] = useState('');
  const [bookingStatusFilter, setBookingStatusFilter] = useState<'all' | 'confirmed' | 'cancelled'>(
    'all',
  );

  // Bus form state
  const [showBusForm, setShowBusForm] = useState(false);
  const [editingBusId, setEditingBusId] = useState<number | null>(null);
  const [busForm, setBusForm] = useState({
    routeId: '',
    name: '',
    operator: 'Wayfare Coach Lines',
    busType: 'AC_Bus' as BusType,
    departureTime: '08:00',
    arrivalTime: '11:30',
    baseFare: '500',
    seatCapacity: '32',
    isActive: true,
  });

  // Route form state
  const [showRouteForm, setShowRouteForm] = useState(false);
  const [editingRouteId, setEditingRouteId] = useState<number | null>(null);
  const [routeForm, setRouteForm] = useState({
    source: '',
    destination: '',
    durationMinutes: '210',
    distanceKm: '150',
    isActive: true,
  });

  useEffect(() => {
    if (adminEmailHint) {
      setAuthEmail(adminEmailHint);
    }
  }, [adminEmailHint]);

  const loadAllAdminData = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setDataLoading(true);
    try {
      const [ov, bs, rts, bks, an] = await Promise.all([
        apiRequest<AdminOverviewData>('/api/admin/overview'),
        apiRequest<{ buses: AdminBusItem[] }>('/api/admin/buses'),
        apiRequest<{ routes: AdminRouteItem[] }>('/api/admin/routes'),
        apiRequest<{ bookings: AdminBookingItem[] }>('/api/admin/bookings'),
        apiRequest<AdminAnalyticsData>('/api/admin/analytics'),
      ]);
      setOverview(ov);
      setBuses(bs.buses);
      setRoutes(rts.routes);
      setBookings(bks.bookings);
      setAnalytics(an);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load administrator data.',
      });
    } finally {
      setDataLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAllAdminData();
    }
  }, [user, loadAllAdminData]);

  const searchBookings = async (q: string, status: 'all' | 'confirmed' | 'cancelled') => {
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (status !== 'all') params.set('status', status);
      const data = await apiRequest<{ bookings: AdminBookingItem[] }>(
        `/api/admin/bookings?${params.toString()}`,
      );
      setBookings(data.bookings);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to search bookings.',
      });
    }
  };

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (!adminConfigured) {
        await claimAdmin({
          fullName: authFullName.trim(),
          email: authEmail.trim(),
          password: authPassword,
          confirmPassword: authConfirm,
        });
      } else {
        const loggedIn = await login(authEmail.trim(), authPassword);
        if (loggedIn.role !== 'admin') {
          setAuthError('This account does not have administrator privileges.');
        }
      }
      setAuthPassword('');
      setAuthConfirm('');
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  // --- BUS CRUD ---
  const openNewBusForm = () => {
    setEditingBusId(null);
    setBusForm({
      routeId: routes[0] ? String(routes[0].id) : '',
      name: '',
      operator: 'Wayfare Coach Lines',
      busType: 'AC_Bus',
      departureTime: '08:00',
      arrivalTime: '11:30',
      baseFare: '500',
      seatCapacity: '32',
      isActive: true,
    });
    setShowBusForm(true);
    setFeedback(null);
  };

  const openEditBusForm = (b: AdminBusItem) => {
    setEditingBusId(b.id);
    setBusForm({
      routeId: String(b.routeId),
      name: b.name,
      operator: b.operator,
      busType: b.busType,
      departureTime: b.departureTime,
      arrivalTime: b.arrivalTime,
      baseFare: String(b.baseFare),
      seatCapacity: String(b.seatCapacity),
      isActive: b.isActive,
    });
    setShowBusForm(true);
    setFeedback(null);
  };

  const handleSaveBus = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = {
        routeId: Number(busForm.routeId),
        name: busForm.name.trim(),
        operator: busForm.operator.trim(),
        busType: busForm.busType,
        departureTime: busForm.departureTime,
        arrivalTime: busForm.arrivalTime,
        baseFare: Number(busForm.baseFare),
        seatCapacity: Number(busForm.seatCapacity),
        isActive: busForm.isActive,
      };
      if (editingBusId) {
        await apiRequest(`/api/admin/buses/${editingBusId}`, { method: 'PUT', body: payload });
        setFeedback({ type: 'ok', text: `Updated bus "${payload.name}".` });
      } else {
        await apiRequest('/api/admin/buses', { method: 'POST', body: payload });
        setFeedback({ type: 'ok', text: `Added new bus "${payload.name}" with seats generated.` });
      }
      setShowBusForm(false);
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save bus.',
      });
    }
  };

  const handleToggleBus = async (bus: AdminBusItem) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/buses/${bus.id}/toggle`, { method: 'PATCH' });
      setFeedback({
        type: 'ok',
        text: `${bus.name} is now ${bus.isActive ? 'inactive' : 'active'}.`,
      });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to update bus status.',
      });
    }
  };

  const handleDeleteBus = async (bus: AdminBusItem) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/buses/${bus.id}`, { method: 'DELETE' });
      setFeedback({ type: 'ok', text: `Removed bus "${bus.name}".` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to delete bus.',
      });
    }
  };

  // --- ROUTE CRUD ---
  const openNewRouteForm = () => {
    setEditingRouteId(null);
    setRouteForm({
      source: '',
      destination: '',
      durationMinutes: '210',
      distanceKm: '150',
      isActive: true,
    });
    setShowRouteForm(true);
    setFeedback(null);
  };

  const openEditRouteForm = (r: AdminRouteItem) => {
    setEditingRouteId(r.id);
    setRouteForm({
      source: r.source,
      destination: r.destination,
      durationMinutes: String(r.durationMinutes),
      distanceKm: String(r.distanceKm),
      isActive: r.isActive,
    });
    setShowRouteForm(true);
    setFeedback(null);
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const payload = {
        source: routeForm.source.trim(),
        destination: routeForm.destination.trim(),
        durationMinutes: Number(routeForm.durationMinutes),
        distanceKm: Number(routeForm.distanceKm),
        isActive: routeForm.isActive,
      };
      if (editingRouteId) {
        await apiRequest(`/api/admin/routes/${editingRouteId}`, { method: 'PUT', body: payload });
        setFeedback({
          type: 'ok',
          text: `Updated route ${payload.source} to ${payload.destination}.`,
        });
      } else {
        await apiRequest('/api/admin/routes', { method: 'POST', body: payload });
        setFeedback({
          type: 'ok',
          text: `Created route ${payload.source} to ${payload.destination}.`,
        });
      }
      setShowRouteForm(false);
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to save route.',
      });
    }
  };

  const handleDeleteRoute = async (route: AdminRouteItem) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/admin/routes/${route.id}`, { method: 'DELETE' });
      setFeedback({
        type: 'ok',
        text: `Deleted unused route ${route.source} to ${route.destination}.`,
      });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to delete route.',
      });
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16">
        <div className="h-64 bg-white border border-[#D9D4CB] rounded-lg animate-pulse" />
      </div>
    );
  }

  // Passenger role is strictly forbidden from administrator views
  if (user && user.role !== 'admin') {
    return (
      <div className="max-w-[720px] mx-auto px-5 sm:px-8 py-20">
        <div className="bg-white border border-[#D9D4CB] rounded-lg p-8 sm:p-10">
          <h1 className="font-serif text-[34px] text-[#172238]">
            Administrator access <span className="text-[#C87566]">restricted.</span>
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#77736F]">
            You are currently signed in as a passenger ({user.email}). Fleet management and booking
            analytics are restricted exclusively to Wayfare administrator accounts.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="px-5 py-2.5 bg-[#172238] text-white text-[14px] font-medium rounded-md cursor-pointer"
            >
              Return to homepage
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
              }}
              className="px-5 py-2.5 border border-[#D9D4CB] text-[#172238] text-[14px] font-medium rounded-md hover:border-[#172238] cursor-pointer"
            >
              Sign out to switch account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Unauthenticated Administrator Setup (first-run) or Sign In
  if (!user) {
    return (
      <div className="max-w-[540px] mx-auto px-5 sm:px-8 py-16 sm:py-20">
        <div className="bg-white border border-[#D9D4CB] rounded-lg p-8 sm:p-10">
          <p className="text-[12px] font-medium text-[#C87566] mb-2">Wayfare Operations</p>
          <h1 className="font-serif text-[34px] leading-tight text-[#172238]">
            {adminConfigured ? (
              <>
                Administrator <span className="text-[#C87566]">sign in.</span>
              </>
            ) : (
              <>
                Claim administrator <span className="text-[#C87566]">access.</span>
              </>
            )}
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-[#77736F]">
            {adminConfigured
              ? 'Sign in with your administrator credentials to manage buses, routes, bookings, and analytics.'
              : 'No administrator passcode is configured yet. Complete this one-time setup to create and lock the Wayfare administrator account.'}
          </p>

          {authError && (
            <div
              role="alert"
              className="mt-5 p-3.5 rounded-md border border-[#C87566] bg-[#C87566]/8 text-[13px] text-[#172238]"
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleAdminAuthSubmit} className="mt-6 space-y-4">
            {!adminConfigured && (
              <div>
                <label htmlFor="adm-name" className="block text-[13px] font-medium text-[#172238] mb-1.5">
                  Administrator name
                </label>
                <input
                  id="adm-name"
                  type="text"
                  required
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  className="w-full h-11 px-3.5 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                />
              </div>
            )}

            <div>
              <label htmlFor="adm-email" className="block text-[13px] font-medium text-[#172238] mb-1.5">
                Administrator email
              </label>
              <input
                id="adm-email"
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                className="w-full h-11 px-3.5 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
              />
            </div>

            <div>
              <label htmlFor="adm-pass" className="block text-[13px] font-medium text-[#172238] mb-1.5">
                {adminConfigured ? 'Password' : 'Choose administrator password'}
              </label>
              <input
                id="adm-pass"
                type="password"
                required
                minLength={adminConfigured ? 1 : 8}
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder={adminConfigured ? 'Enter password' : 'Minimum 8 characters'}
                className="w-full h-11 px-3.5 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
              />
            </div>

            {!adminConfigured && (
              <div>
                <label htmlFor="adm-confirm" className="block text-[13px] font-medium text-[#172238] mb-1.5">
                  Confirm password
                </label>
                <input
                  id="adm-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={authConfirm}
                  onChange={(e) => setAuthConfirm(e.target.value)}
                  placeholder="Re-enter administrator password"
                  className="w-full h-11 px-3.5 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full h-11 bg-[#C87566] hover:bg-[#b56455] text-white text-[14px] font-medium rounded-md transition-colors cursor-pointer disabled:opacity-60"
            >
              {authSubmitting
                ? 'Please wait…'
                : adminConfigured
                  ? 'Sign in to console'
                  : 'Complete administrator setup'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'buses', label: 'Bus management', icon: <BusIcon className="w-4 h-4" /> },
    { id: 'routes', label: 'Route management', icon: <MapIcon className="w-4 h-4" /> },
    { id: 'bookings', label: 'Bookings', icon: <Ticket className="w-4 h-4" /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 className="w-4 h-4" /> },
  ];

  const previewFare = calculateFinalFare(busForm.busType, Number(busForm.baseFare) || 0);

  return (
    <div className="min-h-screen bg-[#F7F5F0] flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-[#172238]/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Responsive Sidebar */}
      <aside
        aria-label="Administrator navigation"
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-[260px] bg-[#172238] text-white flex flex-col justify-between p-6 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="flex items-center justify-between">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              aria-label="Return to wayfare passenger site"
            >
              <Logo inverted />
            </a>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1.5 text-[#D9D4CB] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="mt-2 text-[12px] text-[#D9D4CB]/80">Operations & Analytics</p>

          <nav className="mt-9 space-y-1">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setSidebarOpen(false);
                    setFeedback(null);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-md text-[14px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C87566] text-white'
                      : 'text-[#D9D4CB] hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 border-t border-white/15 space-y-3">
          <div className="text-[12px]">
            <p className="text-white font-medium truncate">{user.fullName}</p>
            <p className="text-[#D9D4CB]/80 truncate">{user.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="flex-1 py-2 text-[12px] font-medium border border-white/20 rounded-md text-[#D9D4CB] hover:text-white hover:border-white/50 transition-colors cursor-pointer"
            >
              Passenger site
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('/');
              }}
              aria-label="Sign out"
              className="p-2 border border-white/20 rounded-md text-[#D9D4CB] hover:text-white hover:border-white/50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-[#F7F5F0] border-b border-[#D9D4CB] px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open administrator menu"
              className="lg:hidden p-2 rounded-md border border-[#D9D4CB] text-[#172238] bg-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-serif text-[24px] sm:text-[28px] text-[#172238]">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={loadAllAdminData}
            className="px-3.5 py-2 text-[13px] font-medium bg-white border border-[#D9D4CB] hover:border-[#172238] text-[#172238] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            {dataLoading ? 'Refreshing…' : 'Refresh data'}
          </button>
        </header>

        <main className="p-5 sm:p-8 max-w-[1280px] w-full mx-auto space-y-6">
          {feedback && (
            <div
              role={feedback.type === 'err' ? 'alert' : 'status'}
              className={`p-4 rounded-md bg-white border text-[14px] text-[#172238] ${
                feedback.type === 'err' ? 'border-[#C87566]' : 'border-[#172238]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {tab === 'overview' && overview && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white border border-[#D9D4CB] rounded-lg p-6">
                  <p className="text-[12px] text-[#77736F]">Total bookings</p>
                  <p className="mt-2 font-serif text-[34px] text-[#172238] tabular-nums leading-none">
                    {overview.kpis.totalBookings}
                  </p>
                  <p className="mt-2 text-[12px] text-[#77736F] tabular-nums">
                    {overview.kpis.confirmedBookings} confirmed · {overview.kpis.cancelledBookings}{' '}
                    cancelled
                  </p>
                </div>

                <div className="bg-white border border-[#D9D4CB] rounded-lg p-6">
                  <p className="text-[12px] text-[#77736F]">Total revenue</p>
                  <p className="mt-2 font-serif text-[34px] text-[#C87566] tabular-nums leading-none">
                    {formatINR(overview.kpis.totalRevenue)}
                  </p>
                  <p className="mt-2 text-[12px] text-[#77736F]">Confirmed bookings (INR)</p>
                </div>

                <div className="bg-white border border-[#D9D4CB] rounded-lg p-6">
                  <p className="text-[12px] text-[#77736F]">Registered passengers</p>
                  <p className="mt-2 font-serif text-[34px] text-[#172238] tabular-nums leading-none">
                    {overview.kpis.totalPassengers}
                  </p>
                  <p className="mt-2 text-[12px] text-[#77736F]">Active traveller accounts</p>
                </div>

                <div className="bg-white border border-[#D9D4CB] rounded-lg p-6">
                  <p className="text-[12px] text-[#77736F]">Active coaches & seats</p>
                  <p className="mt-2 font-serif text-[34px] text-[#172238] tabular-nums leading-none">
                    {overview.kpis.activeBuses}
                    <span className="text-[18px] text-[#77736F]">/{overview.kpis.totalBuses}</span>
                  </p>
                  <p className="mt-2 text-[12px] text-[#77736F] tabular-nums">
                    {overview.kpis.operationalSeats - overview.kpis.upcomingBookedSeats} seats open
                    of {overview.kpis.operationalSeats}
                  </p>
                </div>
              </div>

              {/* Popular routes summary */}
              <div className="bg-white border border-[#D9D4CB] rounded-lg overflow-hidden">
                <div className="px-6 py-5 border-b border-[#D9D4CB] flex items-center justify-between">
                  <div>
                    <h2 className="font-serif text-[22px] text-[#172238]">Popular routes</h2>
                    <p className="text-[13px] text-[#77736F]">
                      Top corridors by confirmed passenger reservations
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('analytics')}
                    className="text-[13px] font-medium text-[#C87566] hover:text-[#172238] cursor-pointer"
                  >
                    Open full analytics
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[14px]">
                    <thead>
                      <tr className="border-b border-[#D9D4CB] text-[12px] text-[#77736F] bg-[#F7F5F0]/60">
                        <th className="py-3 px-6 font-medium">Route</th>
                        <th className="py-3 px-6 font-medium text-right">Confirmed bookings</th>
                        <th className="py-3 px-6 font-medium text-right">Revenue (INR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9D4CB]">
                      {overview.popularRoutes.map((r) => (
                        <tr key={r.id} className="hover:bg-[#F7F5F0]/40">
                          <td className="py-3.5 px-6 font-medium text-[#172238]">
                            {r.source} to {r.destination}
                          </td>
                          <td className="py-3.5 px-6 text-right tabular-nums text-[#172238]">
                            {r.booking_count}
                          </td>
                          <td className="py-3.5 px-6 text-right tabular-nums font-medium text-[#172238]">
                            {formatINR(r.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* BUS MANAGEMENT TAB */}
          {tab === 'buses' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-[14px] text-[#77736F]">
                  Manage fleet coaches, seating capacity, fare classes, and active visibility.
                </p>
                <button
                  type="button"
                  onClick={openNewBusForm}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C87566] hover:bg-[#b56455] text-white text-[13px] font-medium rounded-md cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add bus
                </button>
              </div>

              {showBusForm && (
                <form
                  onSubmit={handleSaveBus}
                  className="bg-white border border-[#172238] rounded-lg p-6 space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-[22px] text-[#172238]">
                      {editingBusId ? 'Edit bus service' : 'Add new bus service'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowBusForm(false)}
                      className="text-[13px] text-[#77736F] hover:text-[#172238] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="bus-route" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Route
                      </label>
                      <select
                        id="bus-route"
                        required
                        value={busForm.routeId}
                        onChange={(e) => setBusForm((p) => ({ ...p, routeId: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px]"
                      >
                        {routes.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.source} to {r.destination}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="bus-name" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Coach name
                      </label>
                      <input
                        id="bus-name"
                        type="text"
                        required
                        value={busForm.name}
                        onChange={(e) => setBusForm((p) => ({ ...p, name: e.target.value }))}
                        placeholder="e.g. Wayfare Coastal Express"
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px]"
                      />
                    </div>

                    <div>
                      <label htmlFor="bus-operator" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Operator
                      </label>
                      <input
                        id="bus-operator"
                        type="text"
                        required
                        value={busForm.operator}
                        onChange={(e) => setBusForm((p) => ({ ...p, operator: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px]"
                      />
                    </div>

                    <div>
                      <label htmlFor="bus-type" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Bus class
                      </label>
                      <select
                        id="bus-type"
                        value={busForm.busType}
                        onChange={(e) =>
                          setBusForm((p) => ({ ...p, busType: e.target.value as BusType }))
                        }
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px]"
                      >
                        <option value="NonAC_Bus">Non-AC Seater (1.00×)</option>
                        <option value="AC_Bus">AC Executive (1.12×)</option>
                        <option value="SleeperBus">AC Sleeper (1.28×)</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="bus-dep" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Departure (HH:MM)
                      </label>
                      <input
                        id="bus-dep"
                        type="time"
                        required
                        value={busForm.departureTime}
                        onChange={(e) =>
                          setBusForm((p) => ({ ...p, departureTime: e.target.value }))
                        }
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="bus-arr" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Arrival (HH:MM)
                      </label>
                      <input
                        id="bus-arr"
                        type="time"
                        required
                        value={busForm.arrivalTime}
                        onChange={(e) => setBusForm((p) => ({ ...p, arrivalTime: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="bus-fare" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Base fare (INR)
                      </label>
                      <input
                        id="bus-fare"
                        type="number"
                        required
                        min={50}
                        step="1"
                        value={busForm.baseFare}
                        onChange={(e) => setBusForm((p) => ({ ...p, baseFare: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="bus-seats" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Seat capacity (8–60)
                      </label>
                      <input
                        id="bus-seats"
                        type="number"
                        required
                        min={8}
                        max={60}
                        value={busForm.seatCapacity}
                        onChange={(e) =>
                          setBusForm((p) => ({ ...p, seatCapacity: e.target.value }))
                        }
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] tabular-nums"
                      />
                    </div>

                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-[13px] text-[#172238] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={busForm.isActive}
                          onChange={(e) =>
                            setBusForm((p) => ({ ...p, isActive: e.target.checked }))
                          }
                          className="accent-[#C87566]"
                        />
                        Active in search results
                      </label>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#D9D4CB] flex flex-wrap items-center justify-between gap-4">
                    <p className="text-[13px] text-[#77736F] tabular-nums">
                      Calculated final fare:{' '}
                      <strong className="text-[#172238]">{formatINR(previewFare.finalFare)}</strong>{' '}
                      (multiplier {previewFare.multiplier.toFixed(2)}×)
                    </p>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[#172238] hover:bg-[#223150] text-white text-[13px] font-medium rounded-md cursor-pointer"
                    >
                      {editingBusId ? 'Save changes' : 'Create bus'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-[#D9D4CB] rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-[#D9D4CB] text-[#77736F] bg-[#F7F5F0]/60">
                        <th className="py-3 px-4 font-medium">Coach</th>
                        <th className="py-3 px-4 font-medium">Route</th>
                        <th className="py-3 px-4 font-medium">Class</th>
                        <th className="py-3 px-4 font-medium">Timing</th>
                        <th className="py-3 px-4 font-medium text-right">Final fare</th>
                        <th className="py-3 px-4 font-medium text-right">Seats</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9D4CB]">
                      {buses.map((b) => (
                        <tr key={b.id} className="hover:bg-[#F7F5F0]/40">
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-[#172238]">{b.name}</p>
                            <p className="text-[12px] text-[#77736F]">{b.operator}</p>
                          </td>
                          <td className="py-3.5 px-4 text-[#172238]">
                            {b.source} – {b.destination}
                          </td>
                          <td className="py-3.5 px-4 text-[#77736F]">
                            {BUS_TYPE_LABELS[b.busType]}
                          </td>
                          <td className="py-3.5 px-4 tabular-nums text-[#172238]">
                            {b.departureTime} – {b.arrivalTime}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#172238]">
                            {formatINR(b.finalFare)}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-[#77736F]">
                            {b.seatCapacity}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-medium ${
                                b.isActive ? 'text-[#172238]' : 'text-[#C87566]'
                              }`}
                            >
                              {b.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => openEditBusForm(b)}
                              className="text-[#172238] hover:text-[#C87566] underline underline-offset-2 cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBus(b)}
                              className="text-[#77736F] hover:text-[#172238] underline underline-offset-2 cursor-pointer"
                            >
                              {b.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            {b.totalBookings === 0 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteBus(b)}
                                className="text-[#C87566] hover:text-[#172238] underline underline-offset-2 cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ROUTE MANAGEMENT TAB */}
          {tab === 'routes' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-[14px] text-[#77736F]">
                  Configure intercity corridors, travel durations, and route availability.
                </p>
                <button
                  type="button"
                  onClick={openNewRouteForm}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C87566] hover:bg-[#b56455] text-white text-[13px] font-medium rounded-md cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add route
                </button>
              </div>

              {showRouteForm && (
                <form
                  onSubmit={handleSaveRoute}
                  className="bg-white border border-[#172238] rounded-lg p-6 space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-serif text-[22px] text-[#172238]">
                      {editingRouteId ? 'Edit route' : 'Add new route'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowRouteForm(false)}
                      className="text-[13px] text-[#77736F] hover:text-[#172238] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label htmlFor="rt-source" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Source city
                      </label>
                      <input
                        id="rt-source"
                        type="text"
                        required
                        value={routeForm.source}
                        onChange={(e) => setRouteForm((p) => ({ ...p, source: e.target.value }))}
                        placeholder="e.g. Kochi"
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px]"
                      />
                    </div>

                    <div>
                      <label htmlFor="rt-dest" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Destination city
                      </label>
                      <input
                        id="rt-dest"
                        type="text"
                        required
                        value={routeForm.destination}
                        onChange={(e) =>
                          setRouteForm((p) => ({ ...p, destination: e.target.value }))
                        }
                        placeholder="e.g. Coimbatore"
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px]"
                      />
                    </div>

                    <div>
                      <label htmlFor="rt-dur" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Duration (minutes)
                      </label>
                      <input
                        id="rt-dur"
                        type="number"
                        required
                        min={15}
                        max={2880}
                        value={routeForm.durationMinutes}
                        onChange={(e) =>
                          setRouteForm((p) => ({ ...p, durationMinutes: e.target.value }))
                        }
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="rt-dist" className="block text-[12px] font-medium text-[#172238] mb-1">
                        Distance (km)
                      </label>
                      <input
                        id="rt-dist"
                        type="number"
                        required
                        min={10}
                        value={routeForm.distanceKm}
                        onChange={(e) =>
                          setRouteForm((p) => ({ ...p, distanceKm: e.target.value }))
                        }
                        className="w-full h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#D9D4CB] flex items-center justify-between gap-4">
                    <label className="inline-flex items-center gap-2 text-[13px] text-[#172238] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={routeForm.isActive}
                        onChange={(e) =>
                          setRouteForm((p) => ({ ...p, isActive: e.target.checked }))
                        }
                        className="accent-[#C87566]"
                      />
                      Active corridor
                    </label>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-[#172238] hover:bg-[#223150] text-white text-[13px] font-medium rounded-md cursor-pointer"
                    >
                      {editingRouteId ? 'Save route' : 'Create route'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-[#D9D4CB] rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-[#D9D4CB] text-[#77736F] bg-[#F7F5F0]/60">
                        <th className="py-3 px-4 font-medium">Source</th>
                        <th className="py-3 px-4 font-medium">Destination</th>
                        <th className="py-3 px-4 font-medium">Duration</th>
                        <th className="py-3 px-4 font-medium text-right">Distance</th>
                        <th className="py-3 px-4 font-medium text-right">Assigned buses</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9D4CB]">
                      {routes.map((r) => (
                        <tr key={r.id} className="hover:bg-[#F7F5F0]/40">
                          <td className="py-3.5 px-4 font-medium text-[#172238]">{r.source}</td>
                          <td className="py-3.5 px-4 font-medium text-[#172238]">
                            {r.destination}
                          </td>
                          <td className="py-3.5 px-4 tabular-nums text-[#77736F]">
                            {formatDuration(r.durationMinutes)}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-[#77736F]">
                            {r.distanceKm} km
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums text-[#172238]">
                            {r.activeBusCount}/{r.busCount}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-medium ${
                                r.isActive ? 'text-[#172238]' : 'text-[#C87566]'
                              }`}
                            >
                              {r.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-3">
                            <button
                              type="button"
                              onClick={() => openEditRouteForm(r)}
                              className="text-[#172238] hover:text-[#C87566] underline underline-offset-2 cursor-pointer"
                            >
                              Edit
                            </button>
                            {r.busCount === 0 && (
                              <button
                                type="button"
                                onClick={() => handleDeleteRoute(r)}
                                className="text-[#C87566] hover:text-[#172238] underline underline-offset-2 cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* BOOKING MANAGEMENT TAB */}
          {tab === 'bookings' && (
            <div className="space-y-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  searchBookings(bookingQuery, bookingStatusFilter);
                }}
                className="bg-white border border-[#D9D4CB] rounded-lg p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#77736F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={bookingQuery}
                    onChange={(e) => setBookingQuery(e.target.value)}
                    placeholder="Search by booking reference (e.g. WF-1A2B3C01), passenger name, or email…"
                    aria-label="Search bookings"
                    className="w-full h-10 pl-10 pr-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[14px] text-[#172238] focus:outline-none focus:border-[#172238]"
                  />
                </div>
                <select
                  aria-label="Filter bookings by status"
                  value={bookingStatusFilter}
                  onChange={(e) => {
                    const next = e.target.value as 'all' | 'confirmed' | 'cancelled';
                    setBookingStatusFilter(next);
                    searchBookings(bookingQuery, next);
                  }}
                  className="h-10 px-3 bg-[#F7F5F0]/60 border border-[#D9D4CB] rounded-md text-[13px] text-[#172238]"
                >
                  <option value="all">All statuses</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <button
                  type="submit"
                  className="h-10 px-4 bg-[#172238] text-white text-[13px] font-medium rounded-md cursor-pointer"
                >
                  Search
                </button>
              </form>

              <div className="bg-white border border-[#D9D4CB] rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="border-b border-[#D9D4CB] text-[#77736F] bg-[#F7F5F0]/60">
                        <th className="py-3 px-4 font-medium">Reference</th>
                        <th className="py-3 px-4 font-medium">Passenger</th>
                        <th className="py-3 px-4 font-medium">Journey</th>
                        <th className="py-3 px-4 font-medium">Seat</th>
                        <th className="py-3 px-4 font-medium text-right">Fare</th>
                        <th className="py-3 px-4 font-medium">Payment</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Ticket</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D9D4CB]">
                      {bookings.map((bk) => (
                        <tr key={bk.id} className="hover:bg-[#F7F5F0]/40">
                          <td className="py-3.5 px-4 font-semibold text-[#172238] tabular-nums">
                            {bk.booking_reference}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-medium text-[#172238]">{bk.passenger_name}</p>
                            <p className="text-[12px] text-[#77736F] tabular-nums">
                              {bk.passenger_age} · {bk.passenger_gender} · {bk.passenger_phone}
                            </p>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="text-[#172238]">
                              {bk.source} – {bk.destination}
                            </p>
                            <p className="text-[12px] text-[#77736F] tabular-nums">
                              {bk.journey_date} · {bk.bus_name}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 font-medium text-[#C87566] tabular-nums">
                            {bk.seat_number}
                          </td>
                          <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#172238]">
                            {formatINR(bk.fare_amount)}
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="capitalize text-[#172238]">{bk.payment_status}</p>
                            <p className="text-[11px] text-[#77736F]">{bk.payment_method}</p>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`capitalize font-medium ${
                                bk.status === 'confirmed' ? 'text-[#172238]' : 'text-[#C87566]'
                              }`}
                            >
                              {bk.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                onNavigate(`/ticket/${encodeURIComponent(bk.booking_reference)}`)
                              }
                              className="text-[#172238] hover:text-[#C87566] underline underline-offset-2 cursor-pointer"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                      {bookings.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-[#77736F]">
                            No bookings matched your filter.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ANALYTICS TAB */}
          {tab === 'analytics' && analytics && <AdminAnalyticsCharts data={analytics} />}
        </main>
      </div>
    </div>
  );
}
