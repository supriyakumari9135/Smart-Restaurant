/**
 * Standardized Socket.IO event names for Smart Restaurant OS.
 * Actual business event broadcasting will be enabled in Phase 2+
 * alongside socket authentication and restaurant room authorization.
 */
export const SOCKET_EVENTS = {
  CONNECTION: 'connection',
  DISCONNECT: 'disconnect',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  MENU_CATEGORY_CREATED: 'menu:category_created',
  MENU_CATEGORY_UPDATED: 'menu:category_updated',
  MENU_CATEGORY_DELETED: 'menu:category_deleted',
  MENU_ITEM_CREATED: 'menu:item_created',
  MENU_ITEM_UPDATED: 'menu:item_updated',
  MENU_ITEM_DELETED: 'menu:item_deleted',
  MENU_ITEM_AVAILABILITY_CHANGED: 'menu:item_availability_changed',
  MENU_ITEM_PUBLISHED: 'menu:item_published',
  RESTAURANT_AVAILABILITY_CHANGED: 'restaurant:availability_changed',
  RESTAURANT_ORDERS_PAUSED: 'restaurant:orders_paused',
  RESTAURANT_BUSY_MODE_CHANGED: 'restaurant:busy_mode_changed',
  RESTAURANT_DINE_IN_CHANGED: 'restaurant:dine_in_changed',
  CUSTOMER_ORDER_CREATED: 'customer:order-created',
  CUSTOMER_ORDER_STATUS_UPDATED: 'customer:order-status-updated',
  ORDER_CREATED_CONTRACT: 'order.created',
  ORDER_ACCEPTED_CONTRACT: 'order.accepted',
  ORDER_PREPARING_CONTRACT: 'order.preparing',
  ORDER_READY_CONTRACT: 'order.ready',
  ORDER_SERVED_CONTRACT: 'order.served',
  ORDER_CANCELLED_CONTRACT: 'order.cancelled',
  ORDER_STATUS_UPDATED_CONTRACT: 'order.status.updated',
  SERVICE_REQUEST_CREATED: 'service-request.created',
  SERVICE_REQUEST_ACCEPTED: 'service-request.accepted',
  SERVICE_REQUEST_COMPLETED: 'service-request.completed',
  SERVICE_REQUEST_UPDATED: 'service-request.updated',
  TABLE_SESSION_CLOSED: 'table.session-closed',
  PAYMENT_COMPLETED: 'payment.completed',
  PAYMENT_FAILED: 'payment.failed',
  NOTIFICATION_CREATED: 'notification.created',
  ORDER_NEW: 'order:new',
  ORDER_ACCEPTED: 'order:accepted',
  ORDER_PREPARING: 'order:preparing',
  ORDER_READY: 'order:ready',
  WAITER_REQUEST: 'waiter:request',
  TABLE_STATUS: 'table:status',
  PAYMENT_CONFIRMED: 'payment:confirmed',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];
