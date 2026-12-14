import { HttpError } from "../utils/httpError.mjs";

export function validateCouponPayload(body) {
  if (!body || typeof body !== "object") {
    throw new HttpError(400, "Invalid coupon payload.");
  }
  const code = String(body.code || "").trim().toUpperCase();
  if (!code || !/^[A-Z0-9_-]{3,24}$/.test(code)) {
    throw new HttpError(400, "Coupon code must be 3–24 alphanumeric, dash, or underscore characters.");
  }

  const discountType = body.discountType;
  if (discountType !== "percentage" && discountType !== "fixed") {
    throw new HttpError(400, "Coupon discountType must be percentage or fixed.");
  }

  const discountValue = Number(body.discountValue);
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    throw new HttpError(400, "Discount value must be greater than zero.");
  }
  if (discountType === "percentage" && discountValue > 95) {
    throw new HttpError(400, "Percentage discount cannot exceed 95%.");
  }

  const minOrderAmount = Number(body.minOrderAmount || 0);
  if (!Number.isFinite(minOrderAmount) || minOrderAmount < 0) {
    throw new HttpError(400, "Minimum order amount cannot be negative.");
  }

  return {
    ...body,
    code,
    discountType,
    discountValue,
    minOrderAmount,
  };
}

const ALLOWED_PAYMENT_METHODS = new Set([
  "card",
  "apple_pay",
  "paypal",
  "bank_transfer",
  "storefront_checkout",
]);

export function validateOrderPayload(body, authenticatedUser = null) {
  if (!body || typeof body !== "object") {
    throw new HttpError(400, "Invalid order payload.");
  }
  const customerName = String(body.customerName || authenticatedUser?.name || "").trim();
  const customerEmail = String(
    authenticatedUser?.email || body.customerEmail || "",
  )
    .trim()
    .toLowerCase();
  const shippingAddress = String(body.shippingAddress || "").trim();
  const items = Array.isArray(body.items) ? body.items : [];
  const rawMethod = String(body.paymentMethod || "card").trim().toLowerCase();
  const paymentMethod = ALLOWED_PAYMENT_METHODS.has(rawMethod) ? rawMethod : "card";

  if (customerName.length < 2) throw new HttpError(400, "Customer name is required.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    throw new HttpError(400, "Valid customer email is required.");
  }
  if (shippingAddress.length < 6) {
    throw new HttpError(400, "Complete shipping address is required.");
  }
  if (items.length === 0) {
    throw new HttpError(400, "Order must include at least one fragrance.");
  }

  return {
    customerName,
    customerEmail,
    customerPhone: String(body.customerPhone || authenticatedUser?.phone || "").trim(),
    shippingAddress,
    couponCode: body.couponCode ? String(body.couponCode).trim().toUpperCase() : null,
    paymentMethod,
    deferPayment: Boolean(body.deferPayment),
    items,
  };
}
