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

function normalizePhoneDigits(raw, country) {
  const digitsOnly = String(raw || "").replace(/\D/g, "");
  if (country.toLowerCase() === "india" && digitsOnly.length === 12 && digitsOnly.startsWith("91")) {
    return digitsOnly.slice(2);
  }
  if (country.toLowerCase() === "india" && digitsOnly.length === 11 && digitsOnly.startsWith("0")) {
    return digitsOnly.slice(1);
  }
  return digitsOnly;
}

function isValidPhoneForCountry(raw, country) {
  const digits = normalizePhoneDigits(raw, country);
  if (country.toLowerCase() === "india") {
    return /^[6-9]\d{9}$/.test(digits);
  }
  return /^\d{7,15}$/.test(digits);
}

function isValidPostalForCountry(raw, country) {
  const clean = String(raw || "").trim();
  if (country.toLowerCase() === "india") {
    return /^[1-9]\d{5}$/.test(clean);
  }
  return /^[A-Za-z0-9][A-Za-z0-9\s-]{1,8}[A-Za-z0-9]$/.test(clean);
}

export function validateCheckoutContactAndShipping(body, authenticatedUser = null) {
  if (!body || typeof body !== "object") {
    throw new HttpError(400, "Invalid checkout details.");
  }

  const fieldErrors = {};
  const customerName = String(body.customerName || "").trim();
  const customerEmail = String(
    body.customerEmail || authenticatedUser?.email || "",
  )
    .trim()
    .toLowerCase();

  const sd =
    body.shippingDetails && typeof body.shippingDetails === "object"
      ? body.shippingDetails
      : {};

  const houseFlat = String(sd.houseFlat ?? body.houseFlat ?? "").trim();
  const streetArea = String(sd.streetArea ?? body.streetArea ?? "").trim();
  const city = String(sd.city ?? body.city ?? "").trim();
  const state = String(sd.state ?? body.state ?? "").trim();
  const country = String(sd.country ?? body.country ?? "India").trim();
  const postalCode = String(sd.postalCode ?? body.postalCode ?? "").trim();
  const deliveryInstructions = String(
    body.deliveryInstructions ?? sd.deliveryInstructions ?? "",
  )
    .trim()
    .slice(0, 300);

  const rawPhone = String(body.customerPhone || "").trim();
  const rawAltPhone = String(body.alternatePhone || "").trim();
  const cleanPhone = normalizePhoneDigits(rawPhone, country);
  const cleanAltPhone = rawAltPhone ? normalizePhoneDigits(rawAltPhone, country) : "";

  if (customerName.length < 2 || !/[A-Za-zÀ-ÿ]/.test(customerName)) {
    fieldErrors.customerName = "Full name is required (at least 2 letters).";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    fieldErrors.customerEmail = "Enter a valid email address.";
  } else if (
    authenticatedUser?.email &&
    customerEmail !== authenticatedUser.email.trim().toLowerCase()
  ) {
    fieldErrors.customerEmail = "Email must match your signed-in account.";
  }

  if (!rawPhone) {
    fieldErrors.customerPhone = "Mobile number is required.";
  } else if (!isValidPhoneForCountry(rawPhone, country)) {
    fieldErrors.customerPhone =
      country.toLowerCase() === "india"
        ? "Enter a valid 10-digit Indian mobile number starting with 6–9."
        : "Enter a valid mobile number (7–15 digits).";
  }

  if (rawAltPhone && !isValidPhoneForCountry(rawAltPhone, country)) {
    fieldErrors.alternatePhone =
      country.toLowerCase() === "india"
        ? "Alternate phone must be a valid 10-digit mobile number."
        : "Alternate phone must be 7–15 digits.";
  }

  if (!houseFlat) {
    fieldErrors.houseFlat = "House / Flat number is required.";
  }
  if (streetArea.length < 3) {
    fieldErrors.streetArea = "Street / Area is required.";
  }
  if (city.length < 2 || /^\d+$/.test(city)) {
    fieldErrors.city = "Valid city name is required.";
  }
  if (state.length < 2 || /^\d+$/.test(state)) {
    fieldErrors.state = "Valid state is required.";
  }
  if (country.length < 2) {
    fieldErrors.country = "Country is required.";
  }
  if (!postalCode) {
    fieldErrors.postalCode = "PIN / ZIP code is required.";
  } else if (!isValidPostalForCountry(postalCode, country)) {
    fieldErrors.postalCode =
      country.toLowerCase() === "india"
        ? "Enter a valid 6-digit Indian PIN code."
        : "Enter a valid postal / ZIP code.";
  }

  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    throw new HttpError(400, firstError, { fieldErrors });
  }

  const formattedAddress = `${houseFlat}, ${streetArea}, ${city}, ${state} ${postalCode}, ${country}`;

  return {
    customerName,
    customerEmail,
    customerPhone: cleanPhone,
    alternatePhone: cleanAltPhone,
    deliveryInstructions,
    shippingAddress: formattedAddress,
    shippingDetails: {
      houseFlat,
      streetArea,
      city,
      state,
      postalCode,
      country,
    },
  };
}

export function validateOrderPayload(body, authenticatedUser = null) {
  if (!body || typeof body !== "object") {
    throw new HttpError(400, "Invalid order payload.");
  }

  const contactAndShipping = validateCheckoutContactAndShipping(body, authenticatedUser);
  const items = Array.isArray(body.items) ? body.items : [];
  const rawMethod = String(body.paymentMethod || "card").trim().toLowerCase();
  const paymentMethod = ALLOWED_PAYMENT_METHODS.has(rawMethod) ? rawMethod : "card";
  const idempotencyKey = String(body.idempotencyKey || "").trim().slice(0, 100);

  if (items.length === 0) {
    throw new HttpError(400, "Order must include at least one fragrance.");
  }

  return {
    ...contactAndShipping,
    couponCode: body.couponCode ? String(body.couponCode).trim().toUpperCase() : null,
    paymentMethod,
    deferPayment: Boolean(body.deferPayment),
    idempotencyKey,
    items,
  };
}
