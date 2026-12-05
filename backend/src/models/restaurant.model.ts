import mongoose, { Document, Schema } from 'mongoose';
import { COLLECTIONS } from '../constants/collections';

export const RESTAURANT_STATUSES = ['ACTIVE', 'SUSPENDED', 'INACTIVE'] as const;
export type RestaurantStatus = (typeof RESTAURANT_STATUSES)[number];

export const ONBOARDING_STATUSES = ['INCOMPLETE', 'COMPLETED'] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

export const SUBSCRIPTION_PLANS = [
  'NONE',
  'TRIAL',
  'MONTHLY',
  'SIX_MONTHS',
  'STARTER',
  'GROWTH',
  'ENTERPRISE',
] as const;
export type SubscriptionPlan = (typeof SUBSCRIPTION_PLANS)[number];

export const SUBSCRIPTION_STATUSES = [
  'TRIALING',
  'ACTIVE',
  'EXPIRING',
  'EXPIRED',
  'PAST_DUE',
  'CANCELLED',
] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const WEEKDAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface IOperatingInterval {
  open: string;
  close: string;
}

export interface IDayOperatingHours {
  day: Weekday;
  isClosed: boolean;
  intervals: IOperatingInterval[];
}

export interface IRestaurantAddress {
  street: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  latitude?: number;
  longitude?: number;
}

export interface IRestaurantBusinessInfo {
  openingDate?: Date;
  seatingAreasCount?: number;
  contactPerson?: string;
  taxRegistrationNumber?: string;
}

export interface IRestaurantBranding {
  primaryColor: string;
  secondaryColor: string;
  displayName?: string;
  logoUrl?: string;
  coverImageUrl?: string;
}

export interface IRestaurantSubscription {
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  startDate: Date;
  expiryDate?: Date;
}

export interface IRestaurant extends Document {
  _id: mongoose.Types.ObjectId;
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
  address: IRestaurantAddress;
  businessInfo?: IRestaurantBusinessInfo;
  operatingHours: IDayOperatingHours[];
  operatingTimezone: string;
  branding: IRestaurantBranding;
  ownerId: mongoose.Types.ObjectId;
  trackingId?: string;
  status: RestaurantStatus;
  onboardingStatus: OnboardingStatus;
  subscription: IRestaurantSubscription;
  createdAt: Date;
  updatedAt: Date;
}

const DEFAULT_OPERATING_HOURS: IDayOperatingHours[] = WEEKDAYS.map((day) => ({
  day,
  isClosed: false,
  intervals: [{ open: '09:00', close: '22:00' }],
}));

const operatingIntervalSchema = new Schema<IOperatingInterval>(
  {
    open: { type: String, required: true, trim: true },
    close: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const dayOperatingHoursSchema = new Schema<IDayOperatingHours>(
  {
    day: { type: String, enum: WEEKDAYS, required: true },
    isClosed: { type: Boolean, default: false, required: true },
    intervals: { type: [operatingIntervalSchema], default: [] },
  },
  { _id: false }
);

const addressSchema = new Schema<IRestaurantAddress>(
  {
    street: { type: String, required: true, trim: true, maxlength: 200 },
    line2: { type: String, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    state: { type: String, required: true, trim: true, maxlength: 100 },
    postalCode: { type: String, required: true, trim: true, maxlength: 30 },
    country: { type: String, required: true, trim: true, maxlength: 100 },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
  },
  { _id: false }
);

const businessInfoSchema = new Schema<IRestaurantBusinessInfo>(
  {
    openingDate: { type: Date },
    seatingAreasCount: { type: Number, min: 1, max: 100 },
    contactPerson: { type: String, trim: true, maxlength: 120 },
    taxRegistrationNumber: { type: String, trim: true, maxlength: 80 },
  },
  { _id: false }
);

const brandingSchema = new Schema<IRestaurantBranding>(
  {
    primaryColor: { type: String, default: '#2563EB', trim: true },
    secondaryColor: { type: String, default: '#8B5CF6', trim: true },
    displayName: { type: String, trim: true, maxlength: 140 },
    logoUrl: { type: String, trim: true },
    coverImageUrl: { type: String, trim: true },
  },
  { _id: false }
);

const subscriptionSchema = new Schema<IRestaurantSubscription>(
  {
    plan: {
      type: String,
      enum: SUBSCRIPTION_PLANS,
      default: 'TRIAL',
      required: true,
    },
    status: {
      type: String,
      enum: SUBSCRIPTION_STATUSES,
      default: 'TRIALING',
      required: true,
    },
    startDate: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    expiryDate: {
      type: Date,
    },
  },
  { _id: false }
);

const restaurantSchema = new Schema<IRestaurant>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    displayName: {
      type: String,
      trim: true,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    logo: {
      type: String,
      trim: true,
    },
    coverImage: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    website: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    restaurantType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 600,
    },
    tableCount: {
      type: Number,
      min: 1,
      max: 1000,
    },
    address: {
      type: addressSchema,
      required: true,
    },
    businessInfo: {
      type: businessInfoSchema,
      default: () => ({}),
    },
    operatingHours: {
      type: [dayOperatingHoursSchema],
      default: () => DEFAULT_OPERATING_HOURS,
    },
    operatingTimezone: {
      type: String,
      default: 'America/New_York',
      trim: true,
    },
    branding: {
      type: brandingSchema,
      default: () => ({
        primaryColor: '#2563EB',
        secondaryColor: '#8B5CF6',
      }),
    },
    ownerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    trackingId: {
      type: String,
      trim: true,
      uppercase: true,
      unique: true,
      sparse: true,
    },
    status: {
      type: String,
      enum: RESTAURANT_STATUSES,
      default: 'ACTIVE',
      required: true,
    },
    onboardingStatus: {
      type: String,
      enum: ONBOARDING_STATUSES,
      default: 'COMPLETED',
      required: true,
    },
    subscription: {
      type: subscriptionSchema,
      default: () => ({
        plan: 'TRIAL',
        status: 'TRIALING',
        startDate: new Date(),
      }),
      required: true,
    },
  },
  {
    timestamps: true,
    collection: COLLECTIONS.RESTAURANTS,
  }
);

restaurantSchema.index({ status: 1 });
restaurantSchema.index({ ownerId: 1, status: 1 });

export const Restaurant = mongoose.model<IRestaurant>('Restaurant', restaurantSchema);
