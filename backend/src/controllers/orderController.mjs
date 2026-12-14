import { requireCustomer } from "../middleware/auth.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import {
  confirmOrderPayment,
  initiateOrderPayment,
  placeCustomerOrder,
} from "../services/orderService.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";
import { validateOrderPayload } from "../validators/couponValidator.mjs";

export async function handleCreateOrder(req, res) {
  const customer = requireCustomer(req);
  const body = await parseJsonBody(req);
  const validated = validateOrderPayload(body, customer);

  // Derive identity strictly from verified authenticated session
  const order = placeCustomerOrder({
    ...validated,
    userId: customer.id,
    customerEmail: customer.email,
  });

  sendJson(res, 201, { order });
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
