# Smart Restaurant OS — Food Item & Image Management

## Food Item Data Model

Every `MenuItem` is scoped to `restaurantId` and validated to belong to a `MenuCategory` and `AddonGroup[]` within the same restaurant:

- **Item Types**: `FOOD`, `BEVERAGE`, `DESSERT`, `COMBO`, `OTHER`
- **Dietary Classification**: `VEG`, `NON_VEG`, `EGG`
- **Numeric Pricing**: Stored as plain non-negative numbers (`price`, optional `compareAtPrice >= price`) paired with the restaurant's ISO currency code from `RestaurantSettings`.
- **Preparation & Tags**: `preparationTime` (minutes, `0..360`), `servingSize`, `calories`, and `tags`.
- **Flags**: `isBestseller`, `isFeatured`, `isPublished`, `isAvailable`, plus structured `availabilitySettings` (`status`, `reason`, `lastChangedBy`, `lastChangedAt`).
- **Duplication**: `POST /api/v1/menu/items/:id/duplicate` clones an existing dish as an unpublished draft (`(Copy)`) so owners can rapidly author variations.

## Secure Food Image Upload (`mediaService`)

Uploads pass through `uploadSingleMenuImage` (`multer` memory storage, 5 MB cap) and `mediaService.uploadMenuImage`:

1. Validates authenticated tenant context and `menu:images:upload` permission.
2. Enforces allowed MIME types (`image/jpeg`, `image/png`, `image/webp`) AND inspects binary magic bytes (`FF D8 FF`, `89 50 4E 47 ...`, `RIFF....WEBP`) so spoofed file extensions or headers are rejected (`400 INVALID_IMAGE_CONTENT`).
3. When Cloudinary environment variables (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) are set: uploads directly via stream into `smart-restaurant-os/<restaurantId>/menu/<folder>` with WebP optimization; signed direct upload params are also available via `GET /api/v1/menu/images/signature` without exposing `CLOUDINARY_API_SECRET`.
4. When Cloudinary is unconfigured: fails closed in production (`503 MEDIA_STORAGE_UNCONFIGURED`) and records a tracked local development placeholder in dev/test environments.
5. `DELETE /api/v1/menu/images/:imageId` queries strictly by `{ _id, restaurantId }` so no tenant can delete another restaurant's uploaded assets.
