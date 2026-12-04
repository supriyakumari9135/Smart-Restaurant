export type PaymentStatus =
  | 'UNPAID'
  | 'PENDING'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'FAILED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type OrderLifecycleStatus = 'RECEIVED' | 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED';
export type KitchenPriority = 'NORMAL' | 'HIGH' | 'URGENT';
export type ServiceRequestType =
  | 'CALL_WAITER'
  | 'WATER'
  | 'CUTLERY'
  | 'TISSUE'
  | 'EXTRA_PLATE'
  | 'BILL'
  | 'ASSISTANCE';
export type ServiceRequestStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';
export type StaffTaskType = 'SERVING' | 'CLEANING' | 'ASSISTANCE' | 'OTHER';
export type StaffTaskPriority = 'NORMAL' | 'HIGH';
export type OnlineGatewayProvider = 'RAZORPAY' | 'CASHFREE';
export type PaymentProvider = 'CASH' | OnlineGatewayProvider;

export interface StaffOrderItemSnapshot {
  menuItemId: string;
  itemName: string;
  itemImage?: string | null;
  itemType: string;
  basePrice: number;
  selectedVariant?: {
    variantId: string;
    name: string;
    size?: string;
    flavour?: string;
    portion?: string;
    price: number;
  };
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

export interface StaffOrderRecord {
  id: string;
  orderNumber: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  tableDisplayName: string;
  tableSessionId: string;
  customerName?: string;
  customerPhone?: string;
  orderType: string;
  status: OrderLifecycleStatus;
  paymentStatus: PaymentStatus;
  billId?: string;
  kitchen: {
    acceptedAt?: string;
    acceptedBy?: string;
    startedAt?: string;
    readyAt?: string;
    servedAt?: string;
    cancelledAt?: string;
    cancelReason?: string;
    priority: KitchenPriority;
    isDelayed: boolean;
    delayMinutes?: number;
    delayReason?: string;
    internalNotes?: string;
  };
  items: StaffOrderItemSnapshot[];
  subtotal: number;
  taxRatePercent: number;
  taxAmount: number;
  serviceChargePercent: number;
  serviceCharge: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  specialInstructions?: string;
  source: string;
  statusHistory: {
    status: OrderLifecycleStatus;
    changedAt: string;
    note?: string;
    changedBy?: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface KdsQueueData {
  columns: {
    NEW: StaffOrderRecord[];
    PREPARING: StaffOrderRecord[];
    READY: StaffOrderRecord[];
  };
  counts: {
    NEW: number;
    PREPARING: number;
    READY: number;
    delayed: number;
    urgent: number;
  };
  serverTime: string;
}

export interface ServiceRequestRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  tableSessionId: string;
  requestType: ServiceRequestType;
  description?: string | null;
  status: ServiceRequestStatus;
  assignedToUserId?: string | null;
  assignedToName?: string | null;
  acceptedAt?: string | null;
  inProgressAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StaffTaskRecord {
  id: string;
  restaurantId: string;
  tableId?: string | null;
  tableNumber?: string | null;
  tableSessionId?: string | null;
  taskType: StaffTaskType;
  title: string;
  description?: string | null;
  assignedToUserId?: string | null;
  assignedToName?: string | null;
  status: ServiceRequestStatus;
  priority: StaffTaskPriority;
  createdBy?: string | null;
  acceptedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServingQueueData {
  readyOrders: StaffOrderRecord[];
  cleaningTables: {
    id: string;
    tableNumber: string;
    displayName: string;
    floor: string;
    sectionId?: string | null;
  }[];
  myAssignments: {
    assignedSectionIds: string[];
    assignedTableIds: string[];
  };
}

export interface WifiSettingsData {
  networkName: string;
  password?: string;
  hasPassword?: boolean;
  instructions?: string;
  isEnabled: boolean;
  updatedAt?: string | null;
}

export interface PublicWifiData {
  isEnabled: boolean;
  networkName: string | null;
  password: string | null;
  instructions: string | null;
  hasActiveSession?: boolean;
}

export interface BillLineItem {
  orderId: string;
  orderNumber: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface BillRecord {
  id: string;
  billNumber: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  tableDisplayName: string;
  tableSessionId: string;
  orderIds: string[];
  orderNumbers: string[];
  lineItems: BillLineItem[];
  subtotal: number;
  subtotalMinor: number;
  taxRatePercent: number;
  taxAmount: number;
  taxAmountMinor: number;
  serviceChargePercent: number;
  serviceCharge: number;
  serviceChargeMinor: number;
  discountAmount: number;
  discountAmountMinor: number;
  totalAmount: number;
  totalAmountMinor: number;
  paidAmount: number;
  paidAmountMinor: number;
  balanceDue: number;
  balanceDueMinor: number;
  refundedAmount: number;
  currency: string;
  paymentStatus: PaymentStatus;
  status: 'OPEN' | 'PAID' | 'VOID';
  notes?: string | null;
  settledAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  restaurantId: string;
  billId: string;
  tableSessionId: string;
  orderIds: string[];
  provider: PaymentProvider;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  amount: number;
  amountMinor: number;
  refundedAmount: number;
  refundedAmountMinor: number;
  refundReason?: string | null;
  currency: string;
  status: PaymentStatus;
  idempotencyKey: string;
  failureReason?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentGatewayConfigStatus {
  cashEnabled: boolean;
  defaultOnlineProvider: string;
  providers: {
    RAZORPAY: { configured: boolean };
    CASHFREE: { configured: boolean };
  };
}

export interface ReviewRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  tableSessionId: string;
  orderId?: string | null;
  customerName: string;
  overallRating: number;
  foodRating?: number | null;
  serviceRating?: number | null;
  cleanlinessRating?: number | null;
  ambienceRating?: number | null;
  comment?: string | null;
  ownerResponse?: {
    text: string;
    respondedAt: string;
  } | null;
  createdAt: string;
}

export interface ReviewsSummary {
  totalReviews: number;
  averageOverall: number;
  averageFood: number;
  averageService: number;
  averageCleanliness: number;
  averageAmbience: number;
}

export interface NotificationRecord {
  _id: string;
  id?: string;
  restaurantId: string;
  targetRoles: string[];
  type: string;
  title: string;
  message: string;
  targetType?: string;
  targetId?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export type AnalyticsRange = 'today' | 'yesterday' | '7d' | '30d' | 'custom';

export interface AnalyticsOverviewData {
  range: AnalyticsRange;
  period: { start: string; end: string };
  currency: string;
  kpis: {
    collectedPaidRevenue: number;
    grossOrderValue: number;
    unpaidOrdersValue: number;
    totalOrders: number;
    cancelledOrders: number;
    averageOrderValue: number;
    averagePrepMinutes: number;
    activeTablesCount: number;
    occupiedTablesCount: number;
    activeSessionsCount: number;
    pendingServiceRequestsCount: number;
    averageRating: number;
    totalReviews: number;
  };
  orderStatusBreakdown: Record<OrderLifecycleStatus, number>;
  dailySeries: {
    date: string;
    collectedRevenue: number;
    grossOrderValue: number;
    orderCount: number;
  }[];
  topItems: {
    menuItemId: string;
    itemName: string;
    quantitySold: number;
    grossSales: number;
  }[];
  recentOrders: {
    id: string;
    orderNumber: string;
    tableNumber: string;
    status: OrderLifecycleStatus;
    paymentStatus: PaymentStatus;
    totalAmount: number;
    createdAt: string;
  }[];
  onboardingChecklist: {
    steps: {
      key: string;
      label: string;
      completed: boolean;
    }[];
    completedCount: number;
    totalCount: number;
    percentage: number;
  };
}

export type SaasPlanCode =
  | 'MONTHLY'
  | 'SIX_MONTHS'
  | 'TRIAL'
  | 'STARTER'
  | 'GROWTH'
  | 'ENTERPRISE';

export interface SubscriptionPlanRecord {
  id: string;
  code: SaasPlanCode;
  name: string;
  description?: string;
  amount: number;
  amountPaise: number;
  effectiveMonthlyAmount: number;
  effectiveMonthlyPaise: number;
  billingDurationMonths: number;
  billingInterval: 'MONTHLY' | 'SIX_MONTHS' | 'TRIAL';
  monthlyPrice: number;
  yearlyPrice: number;
  currency: string;
  isBestValue?: boolean;
  limits?: {
    maxStaffAccounts: number;
    maxTables: number;
    maxMenuItems: number;
    maxBranches: number;
    maxMonthlyOrders?: number;
    analyticsEnabled: boolean;
    onlinePaymentsEnabled: boolean;
  };
  features: string[];
  isActive: boolean;
}

export interface RestaurantEntitlementsData {
  subscription: {
    id: string;
    planCode: SaasPlanCode;
    planName?: string;
    amount?: number;
    currency?: string;
    billingDurationMonths?: number;
    billingCycle: 'MONTHLY' | 'SIX_MONTHS' | 'TRIAL' | 'YEARLY';
    status:
      | 'TRIALING'
      | 'ACTIVE'
      | 'EXPIRING'
      | 'PAST_DUE'
      | 'GRACE_PERIOD'
      | 'CANCELLED'
      | 'EXPIRED';
    startDate: string;
    expiryDate?: string;
    endDate?: string;
    trialStartDate?: string;
    trialEndDate?: string;
    gracePeriodEndsAt?: string;
  } | null;
  limits?: SubscriptionPlanRecord['limits'];
  canCreateNewResources: boolean;
  inGracePeriod: boolean;
}
