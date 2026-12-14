export function isWindowActive(startsAt, endsAt, nowMs = Date.now()) {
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

export function computeSellingPrice(input, nowMs = Date.now()) {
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
    input.discountType === "percentage" ? base * (1 - val / 100) : base - val;

  return Math.max(1, Math.round(raw * 100) / 100);
}

export function getEffectivePrice(product, size) {
  const unitBase = Number(product.price);
  return Math.round((unitBase * Number(size)) / Math.max(Number(product.defaultSize || 100), 1));
}

export function roundCurrency(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

export function calculateShippingCharge(afterDiscountSubtotal) {
  const net = Number(afterDiscountSubtotal || 0);
  if (net <= 0 || net >= 150) return 0;
  return 12;
}

export function evaluateCouponEligibility(
  coupon,
  items,
  customerPastOrderCount,
  customerCouponUseCount,
  nowMs = Date.now(),
) {
  const cartSubtotal = items.reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);

  if (!coupon.isActive) {
    return { valid: false, discountAmount: 0, subtotal: cartSubtotal, reason: "This privilege code is inactive." };
  }
  if (!isWindowActive(coupon.startsAt, coupon.expiresAt, nowMs)) {
    return { valid: false, discountAmount: 0, subtotal: cartSubtotal, reason: "This privilege code is outside its valid dates." };
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, discountAmount: 0, subtotal: cartSubtotal, reason: "This privilege code has reached its usage limit." };
  }
  if (coupon.firstOrderOnly && customerPastOrderCount > 0) {
    return { valid: false, discountAmount: 0, subtotal: cartSubtotal, reason: "Valid exclusively for a client's first acquisition." };
  }
  if (coupon.perCustomerLimit !== null && customerCouponUseCount >= coupon.perCustomerLimit) {
    return { valid: false, discountAmount: 0, subtotal: cartSubtotal, reason: "Maximum uses per client reached for this code." };
  }
  if (cartSubtotal < Number(coupon.minOrderAmount || 0)) {
    return {
      valid: false,
      discountAmount: 0,
      subtotal: cartSubtotal,
      reason: `Minimum order value of ${coupon.minOrderAmount} required.`,
    };
  }

  const eligibleItems = items.filter((item) => {
    const prodMatch =
      !coupon.applicableProductIds?.length ||
      coupon.applicableProductIds.includes(item.product.id);
    const catMatch =
      !coupon.applicableCategories?.length ||
      coupon.applicableCategories.includes(item.product.category);
    return prodMatch && catMatch;
  });

  if (eligibleItems.length === 0) {
    return {
      valid: false,
      discountAmount: 0,
      subtotal: cartSubtotal,
      reason: "None of the fragrances in your bag qualify for this code.",
    };
  }

  const eligibleSubtotal = eligibleItems.reduce((sum, item) => sum + item.lineTotal, 0);
  let discount =
    coupon.discountType === "percentage"
      ? (eligibleSubtotal * coupon.discountValue) / 100
      : Math.min(coupon.discountValue, eligibleSubtotal);

  if (coupon.maxDiscountAmount !== null && coupon.maxDiscountAmount > 0) {
    discount = Math.min(discount, coupon.maxDiscountAmount);
  }

  discount = Math.min(cartSubtotal, Math.round(discount * 100) / 100);
  if (discount <= 0) {
    return { valid: false, discountAmount: 0, subtotal: cartSubtotal, reason: "Coupon yields no discount for this order." };
  }

  return { valid: true, discountAmount: discount, subtotal: cartSubtotal };
}
