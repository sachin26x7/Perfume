import type { PerfumeCategory, PerfumeProduct } from "@/data/perfumes";

export type DiscountType = "none" | "percentage" | "fixed";

export interface PriceInput {
  originalPrice: number;
  discountType: DiscountType;
  discountValue: number;
  saleEnabled: boolean;
  saleStart?: string | null;
  saleEnd?: string | null;
}

export function isWindowActive(
  startsAt?: string | null,
  endsAt?: string | null,
  nowMs = Date.now(),
): boolean {
  if (startsAt) {
    const startMs = Date.parse(startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (endsAt) {
    const endMs = Date.parse(endsAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function computeSellingPrice(input: PriceInput, nowMs = Date.now()): number {
  const base = Number(input.originalPrice);
  if (!Number.isFinite(base) || base <= 0) {
    throw new Error("Original price must be greater than zero.");
  }

  const val = Number(input.discountValue || 0);
  if (!Number.isFinite(val) || val < 0) {
    throw new Error("Discount value cannot be negative.");
  }

  if (input.discountType === "percentage" && val > 95) {
    throw new Error("Percentage discount cannot exceed 95%.");
  }
  if (input.discountType === "fixed" && val >= base) {
    throw new Error("Fixed discount must be less than original price.");
  }

  if (!input.saleEnabled || input.discountType === "none" || val === 0) {
    return Math.round(base * 100) / 100;
  }

  if (!isWindowActive(input.saleStart, input.saleEnd, nowMs)) {
    return Math.round(base * 100) / 100;
  }

  const raw =
    input.discountType === "percentage"
      ? base * (1 - val / 100)
      : base - val;

  return Math.max(1, Math.round(raw * 100) / 100);
}

export function getEffectivePrice(product: PerfumeProduct, size: number): number {
  const unitBase = product.price;
  return Math.round((unitBase * size) / Math.max(product.defaultSize, 1));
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
  applicableCategories: PerfumeCategory[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface EvaluableCartItem {
  product: PerfumeProduct;
  size: number;
  quantity: number;
  lineTotal: number;
}

export function evaluateCouponEligibility(
  coupon: CouponRecord,
  items: EvaluableCartItem[],
  customerPastOrderCount: number,
  customerCouponUsageCount: number,
  nowMs = Date.now(),
): { valid: true; discountAmount: number } | { valid: false; reason: string } {
  if (!coupon.isActive) {
    return { valid: false, reason: "This coupon is currently inactive." };
  }

  if (!isWindowActive(coupon.startsAt, coupon.expiresAt, nowMs)) {
    return { valid: false, reason: "This coupon is expired or not yet active." };
  }

  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, reason: "This coupon has reached its usage limit." };
  }

  if (
    coupon.perCustomerLimit !== null &&
    customerCouponUsageCount >= coupon.perCustomerLimit
  ) {
    return { valid: false, reason: "You have already reached the usage limit for this coupon." };
  }

  if (coupon.firstOrderOnly && customerPastOrderCount > 0) {
    return { valid: false, reason: "This coupon is valid on first orders only." };
  }

  const totalOrderSubtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  if (totalOrderSubtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      reason: `Minimum order of €${coupon.minOrderAmount} required for this coupon.`,
    };
  }

  const eligibleItems = items.filter((item) => {
    const productOk =
      coupon.applicableProductIds.length === 0 ||
      coupon.applicableProductIds.includes(item.product.id);
    const categoryOk =
      coupon.applicableCategories.length === 0 ||
      coupon.applicableCategories.includes(item.product.category);
    return productOk && categoryOk;
  });

  if (eligibleItems.length === 0) {
    return { valid: false, reason: "This coupon does not apply to items in your bag." };
  }

  const eligibleSubtotal = eligibleItems.reduce((sum, item) => sum + item.lineTotal, 0);
  let discount =
    coupon.discountType === "percentage"
      ? (eligibleSubtotal * coupon.discountValue) / 100
      : Math.min(coupon.discountValue, eligibleSubtotal);

  if (coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount > 0) {
    discount = Math.min(discount, coupon.maxDiscountAmount);
  }

  discount = Math.min(discount, totalOrderSubtotal);
  discount = Math.round(discount * 100) / 100;

  if (discount <= 0) {
    return { valid: false, reason: "No discount applicable for this selection." };
  }

  return { valid: true, discountAmount: discount };
}
