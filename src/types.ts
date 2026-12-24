export type Category = 'phone' | 'laptop';
export type MethodId = 'studio' | 'popup' | 'postal';
export type StudentDiscountStatus = 'verified' | 'pending-id-check' | 'not-student';

export interface Repair {
  id: string;
  category: Category;
  name: string;
  tagline: string;
  price: number;
  duration: string;
  includes: string[];
  popular: boolean;
}

export interface MethodInfo {
  id: MethodId;
  name: string;
  shortName: string;
  tag: string;
  description: string;
  bookingNote: string;
  nextStep: string;
}

export interface ImpactAssumptions {
  ewasteKgPerRepair: number;
  co2eKgPerRepair: number;
  note: string;
}

export interface Catalog {
  discountPercent: number;
  plannedRepairs: number;
  impactAssumptions: ImpactAssumptions;
  methods: MethodInfo[];
  brands: Record<Category, string[]>;
  repairs: Repair[];
}

export interface Quote {
  repairId: string;
  basePence: number;
  discountPercent: number;
  discountPence: number;
  totalPence: number;
  studentDiscountApplied: boolean;
}

export interface SlotOption {
  time: string;
  available: boolean;
  remaining: number | null;
}

export interface AvailabilityDay {
  date: string;
  dayOfWeek: number;
  slots: SlotOption[];
}

export interface AvailabilityResponse {
  method: MethodId;
  label: string;
  days: AvailabilityDay[];
}

export interface BookingRequest {
  repairId: string;
  method: MethodId;
  date: string;
  slot: string;
  isStudent: boolean;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  brand: string;
  model: string;
  notes: string;
  addressLine: string;
  postcode: string;
  termsAccepted: boolean;
}

export interface Booking {
  reference: string;
  status: 'confirmed' | 'cancelled';
  repairId: string;
  repairName: string;
  category: Category;
  duration: string;
  quote: Quote;
  method: MethodId;
  methodLabel: string;
  date: string;
  slot: string;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  device: {
    brand: string;
    model: string;
    notes: string;
  };
  address: {
    addressLine: string;
    postcode: string;
  } | null;
  studentDiscountStatus: StudentDiscountStatus;
  createdAt: string;
  cancelledAt: string | null;
}

export interface Stats {
  activeBookings: number;
  plannedRepairs: number;
  progressPercent: number;
  impact: {
    logged: {
      ewasteKg: number;
      co2eKg: number;
    };
    yearOneTarget: {
      ewasteKg: number;
      co2eKg: number;
    };
    assumptions: ImpactAssumptions;
  };
}

export interface FieldError {
  field: string;
  message: string;
  targetId: string;
}

/* ==========================================================================
   Accounts, exchange and used-parts marketplace
   ========================================================================== */

export type UserRole = 'student' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type StudentAccountStatus = 'verified' | 'pending-id-check' | 'not-student';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  studentStatus: StudentAccountStatus;
  phone: string | null;
  createdAt: string;
}

export type PartCategory = 'phone' | 'laptop' | 'tablet' | 'other';
export type PartCondition = 'like-new' | 'good' | 'fair' | 'for-parts';
export type StockCondition = 'new' | 'refurbished';
export type FulfilmentMethod = 'collection' | 'postage';

export interface Part {
  id: string;
  slug: string;
  category: PartCategory;
  brand: string;
  model: string;
  title: string;
  condition: StockCondition;
  spec: string;
  pricePence: number;
  stock: number;
  featured: boolean;
  active: boolean;
  imageIds: string[];
  createdAt: string;
  updatedAt: string;
}

export type TradeInStatus = 'pending' | 'under_review' | 'approved' | 'rejected' | 'completed';

export interface ExchangePricing {
  partPricePence: number;
  tradeInValuePence: number;
  appliedCreditPence: number;
  unusedCreditPence: number;
  serviceFeePence: number;
  postagePence: number;
  payablePence: number;
  currency: string;
}

export interface TradeInValuation {
  assessedValuePence: number | null;
  assessedBy: string;
  assessedAt: string;
  notes: string;
  rejectionReason: string | null;
}

export interface TradeInPayment {
  status: 'unpaid' | 'pending' | 'paid';
  provider: string | null;
  sessionId: string | null;
  paidAt: string | null;
}

export interface TradeInHistoryEntry {
  status: TradeInStatus;
  at: string;
  by: string | null;
  note: string;
}

export interface TradeIn {
  id: string;
  reference: string;
  userId: string;
  partId: string;
  partSlug: string;
  oldPart: {
    category: PartCategory;
    brand: string;
    model: string;
    condition: PartCondition;
    ageMonths: number;
    specs: string;
    defects: string;
  };
  imageIds: string[];
  contact: { name: string; email: string; phone: string };
  fulfilment: FulfilmentMethod;
  address: { addressLine: string; postcode: string } | null;
  estimatePence: number;
  valuation: TradeInValuation | null;
  pricing: ExchangePricing;
  status: TradeInStatus;
  payment: TradeInPayment;
  history: TradeInHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  student?: { id: string; displayName: string; email: string; studentStatus: string | null } | null;
}

export interface TradeInEstimate {
  estimatePence: number;
  rawPence?: number;
  capped?: boolean;
  cappedPence?: number;
  basePence?: number;
  factors?: Record<string, unknown>;
  currency: string;
  indicative: boolean;
}

export type ListingStatus = 'draft' | 'active' | 'reserved' | 'sold' | 'removed';
export type ReportReason = 'misleading' | 'prohibited' | 'fraud' | 'counterfeit' | 'other';
export type ReportStatus = 'open' | 'actioned' | 'dismissed';
export type MarketSort = 'newest' | 'price-asc' | 'price-desc';

export interface ListingSeller {
  id: string;
  displayName: string;
  memberSince: string | null;
  studentStatus: string | null;
}

export interface Listing {
  id: string;
  sellerId: string;
  title: string;
  description: string;
  defects: string;
  compatibility: string;
  category: PartCategory;
  brand: string;
  model: string;
  condition: PartCondition;
  pricePence: number;
  imageIds: string[];
  status: ListingStatus;
  moderation: {
    state: 'none' | 'flagged' | 'removed';
    reason: string | null;
    by: string | null;
    at: string | null;
  };
  views: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string;
  seller?: ListingSeller;
}

export interface ListingQuery {
  category?: string;
  brand?: string;
  model?: string;
  condition?: string;
  minPrice?: number;
  maxPrice?: number;
  q?: string;
  sort?: MarketSort;
  page?: number;
}

export interface ListingPageMeta {
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

export interface MarketFacets {
  categories: PartCategory[];
  conditions: PartCondition[];
  brands: string[];
  models: string[];
  priceRange: { minPence: number; maxPence: number } | null;
}

export interface SavedSearchFilters {
  category?: PartCategory;
  brand?: string;
  model?: string;
  condition?: PartCondition;
  minPrice?: number;
  maxPrice?: number;
  q?: string;
}

export interface SavedSearch {
  id: string;
  filters: SavedSearchFilters;
  summary: string;
  createdAt: string;
}

export interface ListingInput {
  title: string;
  category: PartCategory;
  brand: string;
  model: string;
  condition: PartCondition;
  pricePence: number;
  description: string;
  defects: string;
  compatibility?: string;
  imageIds: string[];
}

export interface ImageRecord {
  id: string;
  width: number;
  height: number;
  mime: string;
  bytes: number;
  purpose: 'listing' | 'tradein';
  visibility: 'public' | 'private';
  createdAt: string;
}

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'dispatched'
  | 'received'
  | 'completed'
  | 'cancelled'
  | 'refunded'
  | 'disputed';

export interface Order {
  id: string;
  reference: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  item: {
    title: string;
    pricePence: number;
    condition: PartCondition;
    imageId: string | null;
  };
  amount: {
    itemPence: number;
    postagePence: number;
    totalPence: number;
    currency: string;
  };
  fulfilment: FulfilmentMethod;
  address: { addressLine: string; postcode: string } | null;
  status: OrderStatus;
  payment: {
    provider: string | null;
    sessionId: string | null;
    paymentIntentId: string | null;
    status: 'unpaid' | 'pending' | 'paid';
    paidAt: string | null;
  };
  payout: {
    status: 'held' | 'released' | 'void';
    amountPence: number;
    releasedAt: string | null;
  };
  history: Array<{ status: OrderStatus | 'paid'; at: string; by: string | null; note: string }>;
  createdAt: string;
  updatedAt: string;
  buyer?: { id: string; displayName: string; email: string };
  seller?: { id: string; displayName: string; email: string };
}

export interface PaymentMode {
  mode: 'stripe' | 'recorded';
}

export interface CheckoutResult {
  payments: PaymentMode;
  checkoutUrl: string | null;
  order?: Order;
  request?: TradeIn;
}

export interface CheckoutSessionResult {
  payments: PaymentMode;
  checkoutUrl: string | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface Report {
  id: string;
  targetType: 'listing' | 'user';
  targetId: string;
  reporterId: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  createdAt: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolution: string | null;
  target?: { id: string; title: string; sellerId: string; status: ListingStatus; pricePence: number } | null;
  reporter?: { id: string; displayName: string; email: string } | null;
}

export interface AuditEntry {
  id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: AccountStatus;
  studentStatus: StudentAccountStatus;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AccountSummary {
  exchanges: number;
  activeListings: number;
  purchases: number;
  sales: number;
  unreadNotifications: number;
  history: number;
  payments: number;
}

export interface PaymentLedgerEntry {
  id: string;
  subjectType: 'order' | 'tradeIn';
  subjectId: string;
  provider: string;
  sessionId: string | null;
  eventId: string | null;
  amountPence: number;
  currency: string;
  status: string;
  createdAt: string;
}

export interface RepairOrReplacePart {
  slug: string;
  title: string;
  category: PartCategory;
  brand: string;
  model: string;
  condition: PartCondition;
  spec: string;
  pricePence: number;
}

export interface RepairOrReplaceAdvice {
  repairId: string;
  repairName: string;
  repairPricePence: number;
  standardPricePence: number;
  thresholdPence: number;
  studentDiscountApplied: boolean;
  part: RepairOrReplacePart | null;
  creditPence: number;
  appliedCreditPence: number;
  netPence: number | null;
  postagePence: number;
  exchangeHref: string;
  partHref: string;
  browseHref: string;
  marketHref: string;
}
