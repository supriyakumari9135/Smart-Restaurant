import { ChartPoint } from '@/components/dashboard/chart-card';
import { OrderStatus } from '@/types/domain';

export interface RecentOrderPreview {
  id: string;
  orderNumber: string;
  table: string;
  itemsSummary: string;
  itemCount: number;
  total: number;
  status: OrderStatus;
  timeAgo: string;
}

export interface PopularDishPreview {
  id: string;
  name: string;
  category: string;
  ordersToday: number;
  revenue: number;
  image: string;
  accent: 'orange' | 'blue' | 'purple' | 'pink';
}

export const WEEKLY_SALES_DATA: ChartPoint[] = [
  { label: 'Mon', value: 1840, secondaryValue: 1600 },
  { label: 'Tue', value: 2150, secondaryValue: 1900 },
  { label: 'Wed', value: 2490, secondaryValue: 2100 },
  { label: 'Thu', value: 2890, secondaryValue: 2500 },
  { label: 'Fri', value: 4120, secondaryValue: 3600 },
  { label: 'Sat', value: 4980, secondaryValue: 4400 },
  { label: 'Sun', value: 3860, secondaryValue: 3500 },
];

export const RECENT_ORDERS_PREVIEW: RecentOrderPreview[] = [
  {
    id: 'ord-1',
    orderNumber: '#ORD-1048',
    table: 'Table T-04',
    itemsSummary: 'Cheesy Smash Burger, Yuzu Berry Mocktail',
    itemCount: 3,
    total: 46.5,
    status: 'preparing',
    timeAgo: '4m ago',
  },
  {
    id: 'ord-2',
    orderNumber: '#ORD-1047',
    table: 'Table T-09',
    itemsSummary: 'Wood-Fired Margherita, Truffle Pasta',
    itemCount: 2,
    total: 39.0,
    status: 'ready',
    timeAgo: '9m ago',
  },
  {
    id: 'ord-3',
    orderNumber: '#ORD-1046',
    table: 'Table T-02',
    itemsSummary: 'Avocado Quinoa Bowl, Chocolate Lava Cake',
    itemCount: 4,
    total: 58.0,
    status: 'served',
    timeAgo: '16m ago',
  },
  {
    id: 'ord-4',
    orderNumber: '#ORD-1045',
    table: 'Table T-11',
    itemsSummary: 'Wood-Fired Margherita, Sparkling Mocktail',
    itemCount: 2,
    total: 27.5,
    status: 'new',
    timeAgo: '19m ago',
  },
  {
    id: 'ord-5',
    orderNumber: '#ORD-1044',
    table: 'Table T-07',
    itemsSummary: 'Truffle Mushroom Pasta',
    itemCount: 1,
    total: 21.0,
    status: 'cancelled',
    timeAgo: '28m ago',
  },
];

export const POPULAR_DISHES_PREVIEW: PopularDishPreview[] = [
  {
    id: 'pop-1',
    name: 'Cheesy Smash Burger',
    category: 'Burgers',
    ordersToday: 64,
    revenue: 1152,
    image: '/images/food-burger.jpg',
    accent: 'orange',
  },
  {
    id: 'pop-2',
    name: 'Wood-Fired Margherita',
    category: 'Artisan Pizza',
    ordersToday: 52,
    revenue: 936,
    image: '/images/food-pizza.jpg',
    accent: 'blue',
  },
  {
    id: 'pop-3',
    name: 'Truffle Wild Mushroom Pasta',
    category: 'Pasta & Bowls',
    ordersToday: 41,
    revenue: 861,
    image: '/images/food-pasta.jpg',
    accent: 'purple',
  },
  {
    id: 'pop-4',
    name: 'Molten Berry Lava Cake',
    category: 'Desserts',
    ordersToday: 38,
    revenue: 456,
    image: '/images/food-dessert.jpg',
    accent: 'pink',
  },
];
