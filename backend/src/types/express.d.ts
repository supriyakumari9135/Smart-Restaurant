import { Permission } from '../constants/permissions';
import { RestaurantRole, UserRole } from '../constants/roles';
import { IRestaurant } from '../models/restaurant.model';
import { IRestaurantMembership } from '../models/restaurantMembership.model';
import { IUser } from '../models/user.model';

export interface AuthenticatedRequestContext {
  userId: string;
  user: IUser;
  role: UserRole;
  isSuperAdmin: boolean;
  tokenRestaurantId?: string;
}

export interface ActiveTenantRequestContext {
  restaurantId: string;
  restaurant: IRestaurant;
  membership: IRestaurantMembership;
  role: RestaurantRole;
  permissions: Permission[];
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthenticatedRequestContext;
    tenant?: ActiveTenantRequestContext;
  }
}
