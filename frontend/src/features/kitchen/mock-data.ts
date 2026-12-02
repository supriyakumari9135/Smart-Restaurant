import { KitchenOrderPreview } from '@/types/domain';

export const KITCHEN_ORDERS_PREVIEW: KitchenOrderPreview[] = [
  {
    id: 'kds-1',
    orderNumber: '#ORD-1048',
    tableNumber: 'Table T-04',
    waiterName: 'Rohan S.',
    status: 'new',
    elapsedMinutes: 2,
    priority: 'normal',
    items: [
      { id: 'i1', name: 'Cheesy Smash Burger', quantity: 2, notes: 'Extra crisp fries', dietary: 'non-veg' },
      { id: 'i2', name: 'Sparkling Yuzu Mocktail', quantity: 2, dietary: 'vegan' },
    ],
  },
  {
    id: 'kds-2',
    orderNumber: '#ORD-1049',
    tableNumber: 'Table T-12',
    waiterName: 'Maya K.',
    status: 'new',
    elapsedMinutes: 5,
    priority: 'urgent',
    items: [
      { id: 'i3', name: 'Wood-Fired Margherita', quantity: 1, notes: 'Gluten-sensitive crust', dietary: 'veg' },
      { id: 'i4', name: 'Avocado Quinoa Power Bowl', quantity: 1, dietary: 'vegan' },
    ],
  },
  {
    id: 'kds-3',
    orderNumber: '#ORD-1044',
    tableNumber: 'Table T-07',
    waiterName: 'Kabir M.',
    status: 'preparing',
    elapsedMinutes: 11,
    priority: 'normal',
    items: [
      { id: 'i5', name: 'Truffle Wild Mushroom Pasta', quantity: 2, notes: 'Light garlic', dietary: 'veg' },
      { id: 'i6', name: 'Wood-Fired Margherita', quantity: 1, dietary: 'veg' },
    ],
  },
  {
    id: 'kds-4',
    orderNumber: '#ORD-1045',
    tableNumber: 'Table T-03',
    waiterName: 'Rohan S.',
    status: 'preparing',
    elapsedMinutes: 16,
    priority: 'urgent',
    items: [
      { id: 'i7', name: 'Cheesy Smash Burger', quantity: 3, notes: 'No onions on 1 burger', dietary: 'non-veg' },
      { id: 'i8', name: 'Molten Berry Lava Cake', quantity: 2, dietary: 'veg' },
    ],
  },
  {
    id: 'kds-5',
    orderNumber: '#ORD-1041',
    tableNumber: 'Table T-09',
    waiterName: 'Maya K.',
    status: 'ready',
    elapsedMinutes: 14,
    priority: 'normal',
    items: [
      { id: 'i9', name: 'Wood-Fired Margherita', quantity: 2, dietary: 'veg' },
      { id: 'i10', name: 'Truffle Wild Mushroom Pasta', quantity: 1, dietary: 'veg' },
    ],
  },
  {
    id: 'kds-6',
    orderNumber: '#ORD-1042',
    tableNumber: 'Table T-01',
    waiterName: 'Kabir M.',
    status: 'ready',
    elapsedMinutes: 9,
    priority: 'normal',
    items: [
      { id: 'i11', name: 'Avocado Quinoa Power Bowl', quantity: 2, dietary: 'vegan' },
      { id: 'i12', name: 'Sparkling Yuzu Berry Mocktail', quantity: 2, dietary: 'vegan' },
    ],
  },
];
