import { OrderStatus } from '@/types/domain';

export const ORDER_STATUS_SEQUENCE: readonly OrderStatus[] = [
  'new',
  'preparing',
  'ready',
  'served',
] as const;
