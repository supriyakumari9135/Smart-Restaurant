export type DietaryType = 'veg' | 'non-veg' | 'vegan';

export type OrderStatus = 'new' | 'preparing' | 'ready' | 'served' | 'cancelled';

export type TableStatus = 'available' | 'occupied' | 'reserved' | 'cleaning';

export interface MenuItemPreview {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  rating: number;
  reviewCount: number;
  prepTimeMinutes: number;
  dietary: DietaryType;
  image: string;
  popular?: boolean;
}

export interface KitchenOrderItem {
  id: string;
  name: string;
  quantity: number;
  notes?: string;
  dietary: DietaryType;
}

export interface KitchenOrderPreview {
  id: string;
  orderNumber: string;
  tableNumber: string;
  waiterName: string;
  status: Extract<OrderStatus, 'new' | 'preparing' | 'ready'>;
  elapsedMinutes: number;
  priority: 'normal' | 'urgent';
  items: KitchenOrderItem[];
}

export interface TablePreview {
  id: string;
  tableNumber: string;
  zone: string;
  capacity: number;
  status: TableStatus;
  activeGuests?: number;
  currentOrderTotal?: number;
  occupiedMinutes?: number;
  qrCodeId: string;
  qrReady: boolean;
}
