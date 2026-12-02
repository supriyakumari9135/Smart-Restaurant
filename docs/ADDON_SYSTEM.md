# Smart Restaurant OS — Add-on & Customization System

## Model Design

Customizations are modeled as reusable tenant-owned groups (`AddonGroup`) linked by reference (`MenuItem.addonGroupIds`) to zero or more `MenuOption` items (`AddonOption`):

- **`AddonGroup`**:
  - `selectionType`: `'SINGLE' | 'MULTIPLE'`
  - `minSelections`, `maxSelections`, `isRequired`
  - Validation rules:
    - `SINGLE` groups enforce `maxSelections === 1`
    - `minSelections <= maxSelections`
    - Required groups enforce `minSelections >= 1`
- **`AddonOption`**:
  - Scoped by both `restaurantId` and `addonGroupId`
  - Numeric `price >= 0` (additional modifier charge)
  - `isAvailable` and `displayOrder`

## Security & Phase 5 Compatibility

- Cross-restaurant `addonGroupIds` references are rejected (`400 INVALID_ADDON_GROUP_REFERENCE`) during food item creation and updates.
- When an `AddonGroup` is deleted, associated `AddonOption` documents are deleted and `addonGroupIds` references are pulled inside a MongoDB transaction.
- Future Phase 5 order creation will snapshot authoritative database prices for both the base dish and each chosen add-on option; frontend-submitted prices are never trusted.
