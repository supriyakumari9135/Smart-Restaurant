# Smart Restaurant OS — Menu Management System

## Overview

The Digital Menu Management System enables restaurant owners and authorized managers to configure categories, dishes, pricing, food photography, add-on customizations, item availability, and live menu publishing without developer intervention.

## Key Modules & Collections

- `menuCategories` (`backend/src/models/menuCategory.model.ts`)
- `menuItems` (`backend/src/models/menuItem.model.ts`)
- `addonGroups` (`backend/src/models/addonGroup.model.ts`)
- `addonOptions` (`backend/src/models/addonOption.model.ts`)
- `menuSettings` (`backend/src/models/menuSettings.model.ts`)
- `menuImages` (`backend/src/models/menuImage.model.ts`)

## Category Lifecycle & Safety

- Unique compound index `{ restaurantId: 1, slug: 1 }` prevents duplicate category slugs within a single restaurant.
- `PATCH /api/v1/menu/categories/reorder` performs an atomic `bulkWrite` reordering categories owned by the authenticated tenant.
- Deleting a category with assigned items is blocked (`409 CATEGORY_HAS_ITEMS`) unless the owner specifies `?reassignCategoryId=<id>` or `?archiveItems=true`, preventing accidental silent deletion of dishes.

## Frontend Dashboards

- `/owner/menu` — Menu Studio overview with live statistics (`MenuStatisticsCard`), filters, and quick availability toggles.
- `/owner/menu/categories` — Category CRUD, ordering controls, publish/active toggles, and safe delete reassignment modal.
- `/owner/menu/items` — Grid/list food catalog with multi-section creation/editing (`FoodItemForm`).
- `/owner/menu/addons` — Add-on group and option editor with interactive `AddonSelectorPreview`.
- `/owner/menu/settings` — Open/Closed switch, Pause Orders, Kitchen Busy Mode, Dine-In toggle, and prep buffers.
- `/owner/menu/preview` — Real-time read-only customer digital menu preview.
