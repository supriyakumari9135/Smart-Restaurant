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
  ORDER_NEW: 'order:new',
  ORDER_ACCEPTED: 'order:accepted',
  ORDER_PREPARING: 'order:preparing',
  ORDER_READY: 'order:ready',
  WAITER_REQUEST: 'waiter:request',
  TABLE_STATUS: 'table:status',
  PAYMENT_CONFIRMED: 'payment:confirmed',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];
