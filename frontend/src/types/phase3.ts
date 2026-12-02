export type Weekday =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY';

export const WEEKDAYS: readonly Weekday[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;

export interface OperatingInterval {
  open: string;
  close: string;
}

export interface DayOperatingHours {
  day: Weekday;
  isClosed: boolean;
  intervals: OperatingInterval[];
}

export interface FullRestaurantProfile {
  _id: string;
  name: string;
  displayName?: string;
  slug: string;
  logo?: string;
  coverImage?: string;
  email: string;
  phone: string;
  website?: string;
  restaurantType: string;
  description?: string;
  tableCount?: number;
  operatingTimezone: string;
  address: {
    street: string;
    line2?: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    latitude?: number;
    longitude?: number;
  };
  businessInfo?: {
    openingDate?: string;
    seatingAreasCount?: number;
    contactPerson?: string;
    taxRegistrationNumber?: string;
  };
  operatingHours: DayOperatingHours[];
  branding: {
    primaryColor: string;
    secondaryColor: string;
    displayName?: string;
    logoUrl?: string;
    coverImageUrl?: string;
  };
  status: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
  onboardingStatus: 'INCOMPLETE' | 'COMPLETED';
  subscription: {
    plan: string;
    status: string;
    startDate: string;
    expiryDate?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export type QrPrintLayout = 'MINIMAL_WHITE' | 'BRANDED_COLOR' | 'TENT_CARD';

export interface RestaurantSettingsData {
  _id: string;
  restaurantId: string;
  general: {
    displayName?: string;
    timezone: string;
    currency: string;
    language: string;
    defaultCountry: string;
  };
  dining: {
    defaultTableCapacity: number;
    reservationsEnabled: boolean;
    qrOrderingReady: boolean;
    allowMultipleActiveSessions: boolean;
    sessionExpiryMinutes: number;
    cleaningWorkflowEnabled: boolean;
  };
  qr: {
    showRestaurantName: boolean;
    showTableNumber: boolean;
    printLayout: QrPrintLayout;
    customBaseUrl?: string;
  };
  notifications: {
    onNewTableSession: boolean;
    onTableReservation: boolean;
    onSessionClosure: boolean;
    onTableStatusChange: boolean;
  };
}

export interface DiningSectionItem {
  id: string;
  name: string;
  description?: string;
  floor: string;
  color: string;
  displayOrder: number;
  isActive: boolean;
  tableCount: number;
  activeTableCount: number;
}

export type TableStatusEnum =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'OCCUPIED'
  | 'ORDERING'
  | 'SERVING'
  | 'BILL_REQUESTED'
  | 'CLEANING'
  | 'INACTIVE';

export const TABLE_STATUS_VALUES: readonly TableStatusEnum[] = [
  'AVAILABLE',
  'RESERVED',
  'OCCUPIED',
  'ORDERING',
  'SERVING',
  'BILL_REQUESTED',
  'CLEANING',
  'INACTIVE',
] as const;

export interface DiningTableItem {
  id: string;
  tableNumber: string;
  displayName: string;
  capacity: number;
  sectionId: string | null;
  section: {
    id: string;
    name: string;
    color: string;
    floor: string;
  } | null;
  floor: string;
  qrVersion: number;
  status: TableStatusEnum;
  isActive: boolean;
  description?: string;
  activeSession?: {
    id: string;
    guestCount: number;
    openedAt: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface TableSessionRecord {
  _id: string;
  id?: string;
  tableId: string;
  tableNumber?: string;
  tableDisplayName?: string;
  floor?: string;
  status: 'ACTIVE' | 'CLOSED' | 'EXPIRED';
  guestCount: number;
  guestName?: string;
  notes?: string;
  openedAt: string;
  closedAt?: string;
  expiresAt: string;
}

export type ReservationStatusEnum =
  | 'PENDING'
  | 'CONFIRMED'
  | 'SEATED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW';

export interface TableReservationItem {
  _id?: string;
  id: string;
  tableId: string | null;
  tableNumber?: string;
  tableDisplayName?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  partySize: number;
  reservedFor: string;
  durationMinutes: number;
  status: ReservationStatusEnum;
  notes?: string;
  createdAt: string;
}

export interface TableActivityItem {
  _id: string;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  details?: Record<string, unknown>;
  timestamp: string;
}

export interface QrTableItem extends DiningTableItem {
  qrUrl: string | null;
  qrPngDataUrl: string | null;
}

export interface PublicQrResolution {
  restaurant: {
    displayName: string;
    slug: string;
    logo: string | null;
    coverImage: string | null;
    restaurantType: string;
    description: string | null;
    address: {
      street: string;
      city: string;
      state: string;
      country: string;
    };
    branding: {
      primaryColor: string;
      secondaryColor: string;
    };
  };
  table: {
    tableNumber: string;
    displayName: string;
    capacity: number;
    floor: string;
    qrVersion: number;
  };
  settings: {
    qrOrderingReady: boolean;
    showRestaurantName: boolean;
    showTableNumber: boolean;
  };
}
