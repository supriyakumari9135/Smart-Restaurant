import { Permission } from '@/constants/permissions';
import { UserRole } from '@/constants/roles';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  emailVerified: boolean;
  accountStatus: 'ACTIVE' | 'PENDING_VERIFICATION' | 'REJECTED' | 'SUSPENDED' | 'DISABLED';
  registrationTrackingId?: string;
  restaurantNameHint?: string;
  adminReviewStatus?: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  adminReviewNote?: string;
  reviewedAt?: string;
  isSuperAdmin: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface RegistrationTrackingResult {
  trackingId: string | null;
  name: string;
  email: string;
  phone: string | null;
  restaurantNameHint: string | null;
  accountStatus: string;
  reviewStatus: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
  reviewNote: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  canLogin: boolean;
}

export interface RestaurantMembershipSummary {
  id: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  restaurantStatus: 'ACTIVE' | 'SUSPENDED' | 'INACTIVE';
  onboardingStatus: 'INCOMPLETE' | 'COMPLETED';
  role: Exclude<UserRole, 'SUPER_ADMIN'>;
  permissions: Permission[];
  status: 'INVITED' | 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
  joinedAt?: string;
}

export interface AuthSessionPayload {
  accessToken: string;
  refreshToken?: string;
  refreshExpiresAt?: string;
  user: AuthUser;
  memberships: RestaurantMembershipSummary[];
  activeMembership: RestaurantMembershipSummary | null;
  requiresRestaurantSelection: boolean;
  requiresOnboarding: boolean;
}

export interface DevEmailPreview {
  to: string;
  subject: string;
  template: string;
  actionUrl?: string;
  createdAt: string;
}

export interface RestaurantProfile {
  _id: string;
  id?: string;
  name: string;
  slug: string;
  email: string;
  phone: string;
  restaurantType: string;
  description?: string;
  tableCount?: number;
  logo?: string;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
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
}
