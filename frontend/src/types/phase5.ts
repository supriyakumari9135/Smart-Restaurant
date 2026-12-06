import {
  AddonSelectionType,
  DietaryType,
  ItemAvailabilityStatus,
  MenuItemType,
  MenuItemVariant,
} from './phase4';

export type TableSessionCheckStatus = 'ACTIVE' | 'EXPIRED' | 'MISSING';
export type PublicOrderStatus = 'RECEIVED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';

export interface PublicQrOrderingContext {
  restaurant: {
    displayName: string;
    slug: string;
    logo: string | null;
    coverImage: string | null;
    restaurantType: string;
    description: string | null;
    currency: string;
    address: {
      street: string;
      city: string;
      state: string;
      country: string;
    };
    branding: {
      primaryColor: string;
      secondaryColor: string;
    };
  };
  table: {
    tableNumber: string;
    displayName: string;
    capacity: number;
    floor: string;
    qrVersion: number;
  };
  session: {
    sessionId?: string | null;
    isValid: boolean;
    status: TableSessionCheckStatus;
    guestCount: number | null;
    openedAt: string | null;
    expiresAt: string | null;
  };
  ordering: {
    restaurantStatus: 'OPEN' | 'CLOSED';
    ordersPaused: boolean;
    pauseReason?: string;
    busyMode: boolean;
    dineInEnabled: boolean;
    menuPublished: boolean;
    estimatedPreparationTime: number;
    subscriptionActive?: boolean;
    subscriptionMessage?: string | null;
    canAcceptOrders: boolean;
    qrOrderingReady: boolean;
    canPlaceOrder: boolean;
    requireCustomerInfo: boolean;
    taxRatePercent: number;
    serviceChargePercent: number;
  };
}

export interface CartAddonGroupSelection {
  addonGroupId: string;
  groupName: string;
  options: {
    optionId: string;
    optionName: string;
    optionPrice: number;
  }[];
}

export interface SelectedVariantSnapshot {
  variantId: string;
  name: string;
  size?: string;
  flavour?: string;
  portion?: string;
  price: number;
}

export interface CustomerCartEntry {
  cartKey: string;
  menuItemId: string;
  itemName: string;
  itemImage: string | null;
  dietaryType: DietaryType;
  itemType: MenuItemType;
  basePrice: number;
  selectedVariant?: SelectedVariantSnapshot;
  quantity: number;
  selectedAddons: CartAddonGroupSelection[];
  unitPrice: number;
  specialInstructions?: string;
}

export interface CustomerOrderLineSnapshot {
  menuItemId: string;
  itemName: string;
  itemImage: string | null;
  itemType: MenuItemType;
  basePrice: number;
  selectedVariant?: SelectedVariantSnapshot;
  quantity: number;
  selectedAddons: {
    groupName: string;
    optionName: string;
    optionPrice: number;
  }[];
  unitPrice: number;
  lineTotal: number;
  specialInstructions?: string;
}

export interface CustomerOrderSummary {
  orderNumber: string;
  orderType: 'DINE_IN';
  status: PublicOrderStatus;
  source: 'QR';
  restaurant: {
    name: string;
    slug: string;
    logo: string | null;
    primaryColor: string;
  };
  table: {
    tableNumber: string;
    displayName: string;
  };
  customerName?: string;
  items: CustomerOrderLineSnapshot[];
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  serviceChargePercent: number;
  serviceCharge: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  specialInstructions?: string;
  estimatedPreparationTime: number;
  statusHistory: {
    status: PublicOrderStatus;
    changedAt: string;
    note?: string;
  }[];
  createdAt: string;
  updatedAt: string;
  orderAccessToken?: string;
}

export interface PublicMenuDetailResponse {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  images: { url: string; isPrimary: boolean; displayOrder: number }[];
  primaryImage: string | null;
  price: number;
  compareAtPrice?: number;
  itemType: MenuItemType;
  dietaryType: DietaryType;
  preparationTime: number;
  calories?: number;
  servingSize?: string;
  isBestseller: boolean;
  isFeatured: boolean;
  isAvailable: boolean;
  availabilityStatus: ItemAvailabilityStatus;
  tags: string[];
  averageRating?: number;
  ratingCount?: number;
  subcategory?: string;
  variantRequired?: boolean;
  variants?: MenuItemVariant[];
  addonGroups: {
    id: string;
    name: string;
    description?: string;
    selectionType: AddonSelectionType;
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
    options: {
      id: string;
      name: string;
      description?: string;
      price: number;
      isAvailable: boolean;
    }[];
  }[];
}
