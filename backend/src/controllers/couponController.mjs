import { sendJson } from "../middleware/errorHandler.mjs";
import { validateCouponForBag } from "../services/couponService.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";

export async function handleValidateCoupon(req, res) {
  const body = await parseJsonBody(req);
  const result = validateCouponForBag({
    code: body.code,
    customerEmail: body.customerEmail || "",
    items: body.items || [],
  });
  sendJson(res, 200, result);
}
