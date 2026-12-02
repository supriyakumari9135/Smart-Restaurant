# Smart Restaurant OS — Menu Availability & Realtime Controls

## Authoritative Evaluation (`menuAvailabilityService`)

Instead of duplicating open/closed logic across frontend widgets, `evaluateAvailabilityState` computes a single authoritative state from `Restaurant` and `MenuSettings`:

- **`restaurantStatus` (`OPEN` | `CLOSED`)**: Effective operational status combining `Restaurant.status === 'ACTIVE'`, manual `MenuSettings.restaurantStatus`, and timezone-aware `Restaurant.operatingHours` checks when `respectOperatingHours` is enabled.
- **`ordersPaused`**: Halts incoming orders while allowing the restaurant to remain `OPEN` (optional `pauseReason`).
- **`busyMode`**: Adds `busyModePrepAdjustment` minutes to `defaultPreparationTime` and item prep estimates without marking the restaurant closed.
- **`dineInEnabled`**: Independently controls dine-in ordering status.
- **`menuPublished`**: Gates public visibility across `/api/v1/public/restaurants/:slug/menu*`.
- **`canAcceptOrders`**: True only when `restaurantStatus === 'OPEN' && menuPublished && !ordersPaused`.

## Item-Level Availability

Each dish maintains:
- `AVAILABLE`: Orderable by guests.
- `SOLD_OUT`: Marked out of stock (`isAvailable: false`); shown with a sold-out badge if `showSoldOutItemsInPublicMenu` is enabled.
- `TEMPORARILY_UNAVAILABLE`: Disabled (`isAvailable: false`) with optional audit reason.

Every change records `lastChangedBy`, `lastChangedAt`, writes an `AuditLog`, invalidates `menuCacheService`, and emits Socket.IO events.
