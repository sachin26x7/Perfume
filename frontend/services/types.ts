export type PerfumeCategory = "Men's" | "Women's" | "Unisex" | (string & {});
export type PerfumeConcentration =
  | "Eau de Parfum"
  | "Eau de Toilette"
  | "Eau de Cologne"
  | "Parfum"
  | (string & {});

export type ModelType = "GLB" | "PROCEDURAL" | "IMAGE";

export interface ProceduralModelConfiguration {
  bottleShape: "rectangle" | "cylinder" | "amphora" | "faceted" | "flask";
  bottleColor: string;
  glassType: "clear" | "smoked" | "frosted" | "lacquered";
  liquidColor: string;
  capStyle: "cylinder" | "crown" | "minimal" | "sphere";
  capColor: string;
  labelText: string;
  brandName: string;
}

export interface AnimationConfiguration {
  supportsCapAnimation: boolean;
  supportsSprayAnimation: boolean;
  capNodeName?: string;
  nozzleNodeName?: string;
  initialScale?: number;
  initialPosition?: [number, number, number];
  initialRotation?: [number, number, number];
  cameraDistance?: number;
}

export interface ProductImages {
  main?: string | null;
  front?: string | null;
  side?: string | null;
  gallery?: string[];
}

export interface PerfumeLabelTheme {
  mode: "transparent-print" | "white-paper" | "gold-plaque" | "silver-plaque" | "obsidian-plaque" | "ingot-stamp";
  title: string;
  subtitle: string;
  footer: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
  borderColor?: string;
}

export interface PerfumeProduct {
  id: string;
  slug: string;
  sku?: string;
  name: string;
  brand: string;
  category: PerfumeCategory;
  concentration: PerfumeConcentration;
  family: string;
  price: number;
  originalPrice?: number;
  discountType?: "none" | "percentage" | "fixed";
  discountValue?: number;
  saleEnabled?: boolean;
  saleStart?: string | null;
  saleEnd?: string | null;
  defaultSize: number;
  sizes: number[];
  rating: number;
  reviewCount: number;
  popularity: number;
  isNewArrival: boolean;
  isActive?: boolean;
  isPublished?: boolean;
  stock: number;
  longevity: string;
  sillage: string;
  descriptor: string;
  description: string;
  notes: {
    top: string;
    middle: string;
    base: string;
  };
  modelPath: string;
  modelType?: ModelType;
  modelUrl?: string | null;
  modelVersion?: number;
  modelConfiguration?: ProceduralModelConfiguration | null;
  animationConfiguration?: AnimationConfiguration | null;
  imagePath?: string | null;
  images?: ProductImages;
  mistTint: string;
  accentColor: string;
  hasRemovableCap: boolean;
  labelTheme: PerfumeLabelTheme;
}

export interface CategoryRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
}

export interface CouponRecord {
  id: string;
  code: string;
  description: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  usageLimit: number | null;
  usedCount: number;
  perCustomerLimit: number | null;
  firstOrderOnly: boolean;
  applicableProductIds: string[];
  applicableCategories: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  brand: string;
  sku: string;
  size: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ShippingAddressDetails {
  houseFlat: string;
  streetArea: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId?: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  alternatePhone?: string;
  deliveryInstructions?: string;
  shippingAddress: string;
  shippingAddressDetails?: ShippingAddressDetails | null;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  shippingCharge?: number;
  taxAmount?: number;
  couponCode: string | null;
  total: number;
  status: string;
  paymentStatus: string;
  paymentMethod?: string;
  transactionRef?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone?: string;
  role: "USER" | "ADMIN";
}

export interface CustomerAddress {
  id: string;
  userId: string;
  label: string;
  fullName: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
  isDefault: boolean;
}

export interface CustomerSummary {
  id: string;
  email: string;
  name: string;
  phone: string;
  orderCount: number;
  totalSpent: number;
  lastOrderAt: string | null;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  currencyCode: string;
  currencySymbol: string;
  lowStockThreshold: number;
  storefrontTagline: string;
}

export interface CouponRedemptionRecord {
  id: string;
  couponId: string;
  couponCode: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  discountAmount: number;
  orderTotal: number;
  orderStatus: string;
  status: string;
  redeemedAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  paymentMethod: string;
  amount: number;
  currency: string;
  status: string;
  transactionRef: string;
  recordedAt: string;
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  previousStatus: string | null;
  nextStatus: string;
  changedByName: string;
  changedByEmail: string | null;
  note: string;
  changedAt: string;
}

export interface OrderDetailsRecord extends OrderRecord {
  statusHistory: OrderStatusHistoryEntry[];
  paymentRecords: PaymentRecord[];
}

export interface SalesReport {
  currencySymbol: string;
  currencyCode: string;
  orderCount: number;
  cancelledCount: number;
  grossSubtotal: number;
  discountTotal: number;
  netRevenue: number;
  averageOrderValue: number;
  paymentSummary: Record<string, number>;
  dailySales: Array<{ date: string; orders: number; revenue: number; discounts: number }>;
  revenueByCategory: Array<{ category: string; units: number; revenue: number }>;
  topSellingProducts: Array<{
    productId: string;
    brand: string;
    name: string;
    category: string;
    units: number;
    revenue: number;
  }>;
}

export interface AdminSecurityEvent {
  id: string;
  eventType: string;
  email: string;
  ipAddress: string;
  userAgent: string;
  portal: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminActiveSession {
  id: string;
  role: string;
  expiresAt: string;
  createdAt: string;
  userAgent: string;
  ipAddress: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export interface AdminSecurityOverview {
  twoFactorEnabled: boolean;
  recoveryCodesRemaining: number;
  lastLoginAt: string | null;
  activeSessions: AdminActiveSession[];
  loginHistory: AdminSecurityEvent[];
  failedAttempts: AdminSecurityEvent[];
  recentEvents: AdminSecurityEvent[];
}

export interface AdminOverview {
  totalProducts: number;
  activeProducts: number;
  draftProducts: number;
  outOfStockProducts: number;
  lowStockProducts: number;
  totalCustomers: number;
  totalOrders: number;
  pendingOrders: number;
  totalRevenue: number;
  totalDiscountsGranted?: number;
  averageOrderValue?: number;
  totalCoupons: number;
  activeCoupons: number;
  activeDiscounts: number;
  lowStockThreshold: number;
  currencySymbol: string;
  recentOrders: OrderRecord[];
  revenueByCategory?: Array<{ category: string; units: number; revenue: number }>;
  topSellingProducts?: Array<{
    productId: string;
    brand: string;
    name: string;
    category: string;
    units: number;
    revenue: number;
  }>;
}
