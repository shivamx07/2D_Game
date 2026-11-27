export type BusType = 'NonAC_Bus' | 'AC_Bus' | 'SleeperBus';

export const BUS_TYPE_LABELS: Record<BusType, string> = {
  NonAC_Bus: 'Non-AC Seater',
  AC_Bus: 'AC Executive',
  SleeperBus: 'AC Sleeper',
};

export interface BusConstructorProps {
  id: number;
  name: string;
  operator: string;
  baseFare: number;
  seatCapacity: number;
  departureTime: string;
  arrivalTime: string;
  isActive: boolean;
}

/**
 * Abstract Bus domain model enforcing subtype-specific fare multipliers.
 */
export abstract class Bus {
  public readonly id: number;
  public readonly name: string;
  public readonly operator: string;
  public readonly baseFare: number;
  public readonly seatCapacity: number;
  public readonly departureTime: string;
  public readonly arrivalTime: string;
  public readonly isActive: boolean;

  constructor(props: BusConstructorProps) {
    if (props.baseFare < 0 || !Number.isFinite(props.baseFare)) {
      throw new Error('Base fare must be a valid non-negative number.');
    }
    this.id = props.id;
    this.name = props.name;
    this.operator = props.operator;
    this.baseFare = props.baseFare;
    this.seatCapacity = props.seatCapacity;
    this.departureTime = props.departureTime;
    this.arrivalTime = props.arrivalTime;
    this.isActive = props.isActive;
  }

  public abstract get busType(): BusType;
  public abstract get fareMultiplier(): number;
  public abstract get displayLabel(): string;

  /**
   * Final Fare = Base Fare * Fare Multiplier, rounded to two decimal places.
   */
  public calculateFare(): number {
    const raw = this.baseFare * this.fareMultiplier;
    return Math.round((raw + Number.EPSILON) * 100) / 100;
  }
}

export class NonAC_Bus extends Bus {
  public get busType(): BusType {
    return 'NonAC_Bus';
  }
  public get fareMultiplier(): number {
    return 1.0;
  }
  public get displayLabel(): string {
    return 'Non-AC Seater';
  }
}

export class AC_Bus extends Bus {
  public get busType(): BusType {
    return 'AC_Bus';
  }
  public get fareMultiplier(): number {
    return 1.12;
  }
  public get displayLabel(): string {
    return 'AC Executive';
  }
}

export class SleeperBus extends Bus {
  public get busType(): BusType {
    return 'SleeperBus';
  }
  public get fareMultiplier(): number {
    return 1.28;
  }
  public get displayLabel(): string {
    return 'AC Sleeper';
  }
}

export function createBusModel(busType: BusType, props: BusConstructorProps): Bus {
  switch (busType) {
    case 'NonAC_Bus':
      return new NonAC_Bus(props);
    case 'AC_Bus':
      return new AC_Bus(props);
    case 'SleeperBus':
      return new SleeperBus(props);
    default:
      throw new Error(`Unsupported bus type: ${String(busType)}`);
  }
}

export function calculateFinalFare(busType: BusType, baseFare: number): {
  multiplier: number;
  finalFare: number;
} {
  const model = createBusModel(busType, {
    id: 0,
    name: '',
    operator: '',
    baseFare,
    seatCapacity: 32,
    departureTime: '00:00',
    arrivalTime: '00:00',
    isActive: true,
  });
  return {
    multiplier: model.fareMultiplier,
    finalFare: model.calculateFare(),
  };
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidFutureOrTodayDate(dateStr: string, now: Date = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return false;
  }
  const todayStr = getTodayIsoDate(now);
  return dateStr >= todayStr;
}

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function generateBookingReference(randomHex: string): string {
  const cleaned = randomHex.replace(/[^a-fA-F0-9]/g, '').toUpperCase().slice(0, 8);
  if (cleaned.length < 8) {
    throw new Error('Random hex must contain at least 8 hexadecimal characters.');
  }
  return `WF-${cleaned}`;
}

export interface PassengerValidationInput {
  fullName: string;
  age: number;
  gender: string;
  phone: string;
}

export const ALLOWED_GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'] as const;
export const ALLOWED_PAYMENT_METHODS = [
  'UPI (demo)',
  'Debit card (demo)',
  'Credit card (demo)',
] as const;

export type PaymentMethod = (typeof ALLOWED_PAYMENT_METHODS)[number];

export function validatePassengerInput(input: PassengerValidationInput): string | null {
  const name = (input.fullName || '').trim();
  if (name.length < 2 || name.length > 80) {
    return 'Please enter a valid passenger full name (2–80 characters).';
  }
  if (!Number.isInteger(input.age) || input.age < 1 || input.age > 110) {
    return 'Please enter a valid passenger age between 1 and 110.';
  }
  if (!ALLOWED_GENDERS.includes(input.gender as (typeof ALLOWED_GENDERS)[number])) {
    return 'Please select a valid gender option.';
  }
  const digits = (input.phone || '').replace(/[\s\-+()]/g, '');
  if (!/^\d{10,13}$/.test(digits)) {
    return 'Please enter a valid 10-digit phone number.';
  }
  return null;
}

export function canCancelBooking(status: string, journeyDate: string, now: Date = new Date()): boolean {
  if (status !== 'confirmed') return false;
  return journeyDate >= getTodayIsoDate(now);
}
