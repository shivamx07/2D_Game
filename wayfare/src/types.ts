import type { BusType } from './domain/busModels';

export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  role: 'passenger' | 'admin';
}

export interface DiscoveryRoute {
  id: number;
  source: string;
  destination: string;
  durationMinutes: number;
  distanceKm: number;
  activeBusCount: number;
  startingFare: number;
}

export interface BusSearchItem {
  id: number;
  routeId: number;
  name: string;
  operator: string;
  busType: BusType;
  busTypeLabel: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  distanceKm: number;
  source: string;
  destination: string;
  baseFare: number;
  fareMultiplier: number;
  finalFare: number;
  seatCapacity: number;
  availableSeats: number;
  journeyDate: string;
}

export interface SeatItem {
  id: number;
  seatNumber: string;
  rowNum: number;
  colNum: number;
  deck: 'lower' | 'upper';
  status: 'available' | 'booked' | 'unavailable';
}

export interface TicketRecord {
  id: number;
  bookingReference: string;
  status: 'confirmed' | 'cancelled';
  journeyDate: string;
  bookedAt: string;
  cancelledAt: string | null;
  fareAmount: number;
  canCancel: boolean;
  bus: {
    id: number;
    name: string;
    operator: string;
    busType: BusType;
    busTypeLabel: string;
    departureTime: string;
    arrivalTime: string;
  };
  route: {
    source: string;
    destination: string;
    durationMinutes: number;
  };
  seat: {
    id: number;
    seatNumber: string;
    deck: string;
  };
  passenger: {
    fullName: string;
    age: number;
    gender: string;
    phone: string;
  };
  payment: {
    amount: number;
    paymentMethod: string;
    paymentStatus: 'paid' | 'refunded';
    transactionCode: string;
    paidAt: string;
    refundedAt: string | null;
  };
}

export interface AdminOverviewData {
  kpis: {
    totalBookings: number;
    confirmedBookings: number;
    cancelledBookings: number;
    totalRevenue: number;
    totalPassengers: number;
    activeBuses: number;
    totalBuses: number;
    totalSeats: number;
    operationalSeats: number;
    upcomingBookedSeats: number;
  };
  popularRoutes: Array<{
    id: number;
    route_label: string;
    source: string;
    destination: string;
    booking_count: number;
    revenue: number;
  }>;
}

export interface AdminBusItem {
  id: number;
  routeId: number;
  name: string;
  operator: string;
  busType: BusType;
  departureTime: string;
  arrivalTime: string;
  baseFare: number;
  fareMultiplier: number;
  finalFare: number;
  seatCapacity: number;
  availableSeatCount: number;
  isActive: boolean;
  source: string;
  destination: string;
  durationMinutes: number;
  totalBookings: number;
}

export interface AdminRouteItem {
  id: number;
  source: string;
  destination: string;
  durationMinutes: number;
  distanceKm: number;
  isActive: boolean;
  busCount: number;
  activeBusCount: number;
}

export interface AdminBookingItem {
  id: number;
  booking_reference: string;
  journey_date: string;
  fare_amount: number;
  status: 'confirmed' | 'cancelled';
  booked_at: string;
  cancelled_at: string | null;
  account_name: string;
  account_email: string;
  bus_name: string;
  bus_type: BusType;
  departure_time: string;
  source: string;
  destination: string;
  seat_number: string;
  passenger_name: string;
  passenger_age: number;
  passenger_gender: string;
  passenger_phone: string;
  payment_method: string;
  payment_status: 'paid' | 'refunded';
  transaction_code: string;
  paid_at: string;
  refunded_at: string | null;
}

export interface AdminAnalyticsData {
  dailyBookings: Array<{ day: string; total: number; confirmed: number; revenue: number }>;
  monthlyBookings: Array<{ month: string; total: number; confirmed: number; revenue: number }>;
  popularRoutes: Array<{ label: string; bookings: number; revenue: number }>;
  popularBuses: Array<{ label: string; bus_type: BusType; bookings: number; revenue: number }>;
  passengerGenderStats: Array<{ label: string; count: number }>;
  passengerAgeGroups: Array<{ label: string; count: number }>;
  seatAvailabilityByBus: Array<{
    label: string;
    capacity: number;
    operational: number;
    booked_upcoming: number;
  }>;
}
