import { getCustomerSession } from "../middleware/auth.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import { placeCustomerOrder } from "../services/orderService.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";
import { validateOrderPayload } from "../validators/couponValidator.mjs";

export async function handleCreateOrder(req, res) {
  const customer = getCustomerSession(req);
  const body = await parseJsonBody(req);
  const validated = validateOrderPayload(body);

  const order = placeCustomerOrder({
    userId: customer ? customer.id : null,
    ...validated,
  });

  sendJson(res, 201, { order });
}
