# Smart Restaurant OS — Authorization & RBAC

## 1. Roles Overview

| Role | Scope | Primary Capabilities |
| :--- | :--- | :--- |
| `SUPER_ADMIN` | Platform | View/manage all restaurants & users, suspend/reactivate accounts, audit monitoring |
| `OWNER` | Restaurant | Full restaurant profile, settings, team management, invite `MANAGER` / `KITCHEN` / `WAITER`, assign roles |
| `MANAGER` | Restaurant | Operations dashboard, view staff, invite `KITCHEN` / `WAITER` (per policy) |
| `KITCHEN` | Restaurant | Kitchen panel & authorized KDS/order views |
| `WAITER` | Restaurant | Staff floor panel & authorized table/service views |

`SUPER_ADMIN` is provisioned strictly via the backend CLI script (`npm run seed:super-admin`) and cannot be registered publicly or invited as restaurant staff.

---

## 2. Centralized Permission Registry

Defined in `backend/src/constants/permissions.ts` and mirrored for UI visibility in `frontend/src/constants/permissions.ts`:

- Restaurant: `restaurant:read`, `restaurant:update`, `restaurant:settings:update`
- Users & Invitations: `users:read`, `users:invite`, `users:update`, `users:remove`, `users:assign_roles`
- Operational Foundations: `dashboard:read`, `tables:read`, `menu:read`, `orders:read`, `kitchen:read`, `staff:read`
- Platform Admin: `admin:dashboard:read`, `admin:restaurants:read`, `admin:restaurants:manage`, `admin:users:read`, `admin:users:manage`, `admin:settings:manage`

Restaurant memberships never permit `admin:*` privilege escalation even if explicit permission arrays are customized.

---

## 3. Reusable Backend Middleware (`auth.middleware.ts`)

1. `authenticate`: Validates Bearer access token, loads the live `User`, enforces `accountStatus === 'ACTIVE'` and `emailVerified === true`.
2. `requireSuperAdmin`: Verifies `req.auth.isSuperAdmin === true` and `role === 'SUPER_ADMIN'`.
3. `requireRestaurantMembership`: Resolves active restaurant context from database `RestaurantMembership` (`status === 'ACTIVE'`) and `Restaurant` (`status === 'ACTIVE'`).
4. `requireRole(...roles)`: Checks server-resolved membership role (`req.tenant.role`) or `SUPER_ADMIN`.
5. `requirePermission(...permissions)`: Checks server-resolved effective permissions (`req.tenant.permissions`).

---

## 4. Staff Invitation Policy

- `OWNER` may invite `MANAGER`, `KITCHEN`, and `WAITER`.
- `MANAGER` may invite `KITCHEN` and `WAITER` only (blocked from creating `MANAGER` or `OWNER`).
- Neither `OWNER` nor `MANAGER` can modify their own role/status or reassign the `OWNER` role via staff controls.
- Frontend checks (`useAuth().hasPermission(...)`, `<ProtectedRoute />`) control UI visibility only; the backend independently enforces every authorization decision.
