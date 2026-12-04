export type DietaryType = 'VEG' | 'NON_VEG' | 'EGG';
export type MenuItemType = 'FOOD' | 'BEVERAGE' | 'DESSERT' | 'COMBO' | 'OTHER';
export type ItemAvailabilityStatus = 'AVAILABLE' | 'SOLD_OUT' | 'TEMPORARILY_UNAVAILABLE';
export type AddonSelectionType = 'SINGLE' | 'MULTIPLE';
export type RestaurantAvailabilityStatus = 'OPEN' | 'CLOSED';

export interface MenuCategoryItem {
  id: string;
  restaurantId: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  icon?: string;
  displayOrder: number;
  isActive: boolean;
  isPublished: boolean;
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MenuItemImage {
  url: string;
  publicId?: string;
  storageMode: 'cloudinary' | 'placeholder';
  isPrimary: boolean;
  displayOrder: number;
}

export interface UploadedMenuImage {
  id: string;
  url: string;
  publicId: string;
  storageMode: 'cloudinary' | 'placeholder';
  mimeType: string;
  sizeBytes: number;
  originalName?: string;
  createdAt?: string;
}

export interface AddonOptionItem {
  id: string;
  addonGroupId: string;
  name: string;
  description?: string;
  price: number;
  isAvailable: boolean;
  displayOrder: number;
}

export interface AddonGroupItem {
  id: string;
  restaurantId: string;
  name: string;
  description?: string;
  selectionType: AddonSelectionType;
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  isActive: boolean;
  displayOrder: number;
  options: AddonOptionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface MenuItemVariant {
  id?: string;
  name: string;
  size?: string;
  flavour?: string;
  portion?: string;
  description?: string;
  price: number;
  isAvailable: boolean;
  isDefault: boolean;
}

export interface MenuItemSummary {
  id: string;
  restaurantId: string;
  categoryId: string;
  subcategory?: string;
  category: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
  } | null;
  name: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  images: MenuItemImage[];
  primaryImage?: string;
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
  isPublished: boolean;
  displayOrder: number;
  tags: string[];
  variants?: MenuItemVariant[];
  variantRequired?: boolean;
  addonGroupIds: string[];
  addonGroups: {
    id: string;
    name: string;
    selectionType: AddonSelectionType;
    isRequired: boolean;
    options?: AddonOptionItem[];
    description?: string;
    minSelections?: number;
    maxSelections?: number;
  }[];
  availabilitySettings: {
    status: ItemAvailabilityStatus;
    reason?: string;
    lastChangedBy?: string;
    lastChangedAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface MenuStats {
  totalItems: number;
  publishedItems: number;
  availableItems: number;
  soldOutItems: number;
  bestsellers: number;
  totalCategories: number;
}

export interface AuthoritativeMenuAvailability {
  restaurantStatus: RestaurantAvailabilityStatus;
  manualStatus: RestaurantAvailabilityStatus;
  withinOperatingHours: boolean;
  ordersPaused: boolean;
  pauseReason?: string;
  busyMode: boolean;
  dineInEnabled: boolean;
  menuPublished: boolean;
  defaultPreparationTime: number;
  busyModePrepAdjustment: number;
  customPrepAdjustment: number;
  estimatedPreparationTime: number;
  respectOperatingHours: boolean;
  showSoldOutItemsInPublicMenu: boolean;
  canAcceptOrders: boolean;
  timezone: string;
  lastAvailabilityChangedBy?: string;
  lastAvailabilityChangedAt?: string;
}

export interface MenuPreviewPayload {
  restaurant: {
    displayName: string;
    slug: string;
    logo: string | null;
    coverImage: string | null;
    restaurantType: string;
    description: string | null;
    currency: string;
    branding: {
      primaryColor: string;
      secondaryColor: string;
    };
  };
  availability: {
    restaurantStatus: RestaurantAvailabilityStatus;
    ordersPaused: boolean;
    pauseReason?: string;
    busyMode: boolean;
    dineInEnabled: boolean;
    menuPublished: boolean;
    estimatedPreparationTime: number;
    canAcceptOrders: boolean;
  };
  categories: {
    id: string;
    name: string;
    slug: string;
    description?: string;
    image?: string;
    icon?: string;
    displayOrder: number;
  }[];
  items: {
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
  }[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
