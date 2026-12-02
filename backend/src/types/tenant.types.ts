import { Types } from 'mongoose';
import { UserRole } from '../constants/roles';

/**
 * Multi-tenant isolation contract.
 * Every restaurant-owned document in Phase 2+ must carry a required, indexed `restaurantId`.
 */
export interface BaseTenantDocument {
  restaurantId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Server-derived request tenant context extracted exclusively from verified
 * authentication tokens or signed table QR sessions — never from untrusted client headers/body.
 */
export interface TenantContext {
  restaurantId: string;
  actorId: string;
  role: UserRole;
}
