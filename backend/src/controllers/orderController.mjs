import { requireCustomer } from "../middleware/auth.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import {
  cancelOrderPayment,
  confirmOrderPayment,
  initiateOrderPayment,
  placeCustomerOrder,
  quoteCustomerOrder,
} from "../services/orderService.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";
import {
  validateCheckoutContactAndShipping,
  validateOrderPayload,
} from "../validators/couponValidator.mjs";

export async function handleValidateCheckout(req, res) {
  const customer = requireCustomer(req);
  const body = await parseJsonBody(req);
  const validatedContact = validateCheckoutContactAndShipping(body, customer);
  const couponCode = body?.couponCode
    ? String(body.couponCode).trim().toUpperCase()
    : null;

  const summary = quoteCustomerOrder({
    customerEmail: customer.email,
    couponCode,
    items: Array.isArray(body?.items) ? body.items : [],
  });

  sendJson(res, 200, {
    valid: true,
    validatedDetails: validatedContact,
    summary,
  });
}

export async function handleCreateOrder(req, res) {
  const customer = requireCustomer(req);
  const body = await parseJsonBody(req);
  const validated = validateOrderPayload(body, customer);

  // Derive identity strictly from verified authenticated session
  const result = placeCustomerOrder({
    ...validated,
    userId: customer.id,
    customerEmail: customer.email,
  });

  sendJson(res, result.deduplicated ? 200 : 201, {
    order: result.order,
    deduplicated: result.deduplicated,
  });
}

export async function handleInitiatePayment(req, res) {
  const customer = requireCustomer(req);
  const body = await parseJsonBody(req);
  const intent = initiateOrderPayment({
    orderId: body?.orderId,
    userId: customer.id,
    userEmail: customer.email,
    paymentMethod: body?.paymentMethod || "card",
  });
  sendJson(res, 200, { payment: intent });
}

export async function handleConfirmPayment(req, res) {
  const customer = requireCustomer(req);
  const body = await parseJsonBody(req);
  const order = confirmOrderPayment({
    orderId: body?.orderId,
    userId: customer.id,
    userEmail: customer.email,
    paymentIntentId: body?.paymentIntentId,
    simulateOutcome: body?.simulateOutcome || "succeeded",
  });
  sendJson(res, 200, { order });
}

export async function handleCancelPayment(req, res) {
  const customer = requireCustomer(req);
  const body = await parseJsonBody(req);
  const order = cancelOrderPayment({
    orderId: body?.orderId,
    userId: customer.id,
    userEmail: customer.email,
    paymentIntentId: body?.paymentIntentId || "",
  });
  sendJson(res, 200, { order });
}
