# Authorization Matrix (RBAC)

Access control is enforced exclusively on the backend (`authenticate`, `requireSuperAdmin`, `resolveTenantContext`, `requirePermission` in `backend/src/middleware/auth.middleware.ts` and `backend/src/constants/permissions.ts`). Frontend visibility checks never grant server authorization.

| Capability / Resource | SUPER_ADMIN | OWNER | MANAGER (Custom) | KITCHEN | WAITER / STAFF | CUSTOMER (QR) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Platform Dashboard, Audit Logs, Plans, Users** | ✅ (`ADMIN_*`) | ❌ (`403`) | ❌ (`403`) | ❌ (`403`) | ❌ (`403`) | ❌ (`401/403`) |
| **Approve / Reject Restaurant Accounts** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Restaurant Settings & Branding** | Platform Control | ✅ | Assigned only | ❌ | ❌ | Read public subset |
| **Menu Categories, Items, Variants, Add-ons** | Read | ✅ | Assigned (`MENU_*`) | ❌ | ❌ | Read published only |
| **Food Image Upload / Signed Cloudinary** | ❌ | ✅ (`MENU_*`) | Assigned (`MENU_*`) | ❌ | ❌ | ❌ |
| **Tables & Permanent QR Management / Rotation** | Read | ✅ | Assigned (`TABLES_*`/`QR_*`) | ❌ | Read / Assigned | Resolve QR only |
| **Table Sessions Open / Close** | ❌ | ✅ | Assigned (`SESSIONS_MANAGE`) | ❌ | Assigned (`SESSIONS_MANAGE`) | ❌ |
| **KDS Queue & Order Prep Transitions** | ❌ | ✅ | Assigned (`KITCHEN_*`) | ✅ (`KITCHEN_*`) | ❌ (`403`) | ❌ |
| **Service Requests & Floor Tasks** | ❌ | ✅ | Assigned (`STAFF_*`) | ❌ | ✅ (own/restaurant) | Create request in active session |
| **Billing, Settlement & Refunds** | View platform bills | ✅ | Assigned (`BILLING_*`/`PAYMENTS_*`) | ❌ | ❌ | View session bill / Pay intent |
| **Staff Invitations & Permission Edits** | ❌ | ✅ | Assigned (`STAFF_MANAGE`) | ❌ | ❌ | ❌ |
| **Restaurant Analytics & Exports** | Platform Analytics | ✅ | Assigned (`ANALYTICS_READ`) | ❌ | ❌ | ❌ |

## Escalation Protections

- Users cannot modify their own roles or assign `SUPER_ADMIN`.
- No public Super Admin registration route exists (`seedSuperAdmin.ts` is CLI-only).
- Custom `x-restaurant-id` headers are verified against active `RestaurantMembership` documents (`status: 'ACTIVE'`); unauthorized restaurant IDs fail with `403`.
