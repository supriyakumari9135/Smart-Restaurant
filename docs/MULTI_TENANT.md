# Smart Restaurant OS — Multi-Tenant Isolation Architecture

## 1. Core Principle

Smart Restaurant OS uses a **shared-database, shared-schema multi-tenant model** where every restaurant-owned record is isolated by a mandatory `restaurantId` reference.

No client-supplied `restaurantId`, role, or permission header/body is ever trusted as authorization proof.

---

## 2. Membership-Backed Tenant Context Resolution

Because a single user may hold memberships across multiple restaurants (for example, `KITCHEN` at Restaurant A and `MANAGER` at Restaurant B):

1. `RestaurantMembership` links `(userId, restaurantId)` with a restaurant-specific `role`, `permissions`, and `status`.
2. On every tenant-protected request, `requireRestaurantMembership` performs:
   - Reads target `restaurantId` from `X-Restaurant-Id` header or the verified JWT `restaurantId` claim.
   - Queries `RestaurantMembership` in MongoDB for `{ userId: req.auth.user._id, restaurantId, status: 'ACTIVE' }`.
   - Rejects forged or unauthorized `restaurantId` values with `403 MEMBERSHIP_INACTIVE_OR_MISSING`.
   - Queries `Restaurant` and verifies `status === 'ACTIVE'` (rejecting `SUSPENDED` or `INACTIVE` restaurants).
   - Populates `req.tenant` exclusively from these database records.

---

## 3. Repository & Query Scoping

All tenant-owned queries must filter by `req.tenant.restaurantId` (using `scopeByTenant(req.tenant.restaurantId, filter)` from `backend/src/utils/tenantRepository.ts`):

- Staff listings, invitations, resend, revoke, role updates, and status updates all include `restaurantId: req.tenant.restaurantId` in their Mongoose query predicates.
- Cross-tenant resource IDs therefore return `404` or `403` without leaking existence or data from other restaurants.

---

## 4. Restaurant Onboarding & Workspace Switching

- **Onboarding (`POST /api/v1/onboarding/restaurant`)**: Executed inside a Mongoose transaction creating the `Restaurant` (with unique `slug`) and the `OWNER` `RestaurantMembership` together. Duplicate onboarding by the same owner is rejected (`409`).
- **Workspace Switching (`POST /api/v1/memberships/switch`)**: Verifies an `ACTIVE` membership and `ACTIVE` restaurant in MongoDB, revokes the previous refresh token, and issues a newly scoped access + refresh session.
