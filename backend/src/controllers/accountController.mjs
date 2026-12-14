import { requireCustomer } from "../middleware/auth.mjs";
import { sendJson } from "../middleware/errorHandler.mjs";
import { createAddress, deleteAddress, listAddressesByUser } from "../models/addressModel.mjs";
import { getUserCart, mergeGuestCartIntoUser, replaceUserCart } from "../models/cartModel.mjs";
import { findOrderDetailsById, listOrdersByUser } from "../models/orderModel.mjs";
import { updateUserProfile } from "../models/userModel.mjs";
import {
  addWishlistItem,
  listWishlistByUser,
  removeWishlistItem,
} from "../models/wishlistModel.mjs";
import { HttpError } from "../utils/httpError.mjs";
import { parseJsonBody } from "../utils/multipart.mjs";

export async function handleGetProfile(req, res) {
  const user = requireCustomer(req);
  const addresses = listAddressesByUser(user.id);
  const orders = listOrdersByUser(user.id, user.email);
  sendJson(res, 200, { user, addresses, orderCount: orders.length });
}

export async function handleUpdateProfile(req, res) {
  const user = requireCustomer(req);
  const body = await parseJsonBody(req);
  const name = String(body?.name || "").trim();
  const phone = String(body?.phone || "").trim();
  if (name.length < 2) throw new HttpError(400, "Name must be at least 2 characters.");
  const updated = updateUserProfile(user.id, { name, phone });
  sendJson(res, 200, { user: updated });
}

export async function handleGetCustomerOrders(req, res) {
  const user = requireCustomer(req);
  const orders = listOrdersByUser(user.id, user.email);
  sendJson(res, 200, { orders });
}

export async function handleGetCustomerOrderDetail(req, res, params) {
  const user = requireCustomer(req);
  const order = findOrderDetailsById(params.id);
  if (!order) {
    throw new HttpError(404, "Order not found.");
  }
  const ownsOrder =
    (order.userId && order.userId === user.id) ||
    (!order.userId && order.customerEmail.toLowerCase() === user.email.toLowerCase());
  if (!ownsOrder) {
    throw new HttpError(403, "Forbidden: You cannot access another customer's order.");
  }
  sendJson(res, 200, { order });
}

export async function handleGetCart(req, res) {
  const user = requireCustomer(req);
  const cart = getUserCart(user.id);
  sendJson(res, 200, cart);
}

export async function handleReplaceCart(req, res) {
  const user = requireCustomer(req);
  const body = await parseJsonBody(req);
  const cart = replaceUserCart(user.id, Array.isArray(body?.items) ? body.items : []);
  sendJson(res, 200, cart);
}

export async function handleMergeCart(req, res) {
  const user = requireCustomer(req);
  const body = await parseJsonBody(req);
  const cart = mergeGuestCartIntoUser(user.id, Array.isArray(body?.items) ? body.items : []);
  sendJson(res, 200, cart);
}

export async function handleListAddresses(req, res) {
  const user = requireCustomer(req);
  const addresses = listAddressesByUser(user.id);
  sendJson(res, 200, { addresses });
}

export async function handleCreateAddress(req, res) {
  const user = requireCustomer(req);
  const body = await parseJsonBody(req);
  if (!body?.fullName || !body?.line1 || !body?.city || !body?.postalCode) {
    throw new HttpError(400, "Full name, street line, city, and postal code are required.");
  }
  const address = createAddress(user.id, body);
  sendJson(res, 201, { address });
}

export async function handleDeleteAddress(req, res, params) {
  const user = requireCustomer(req);
  const deleted = deleteAddress(user.id, params.id);
  if (!deleted) throw new HttpError(404, "Address not found.");
  sendJson(res, 200, { ok: true });
}

export async function handleGetWishlist(req, res) {
  const user = requireCustomer(req);
  const items = listWishlistByUser(user.id);
  sendJson(res, 200, { items });
}

export async function handleAddWishlist(req, res) {
  const user = requireCustomer(req);
  const body = await parseJsonBody(req);
  if (!body?.productId) throw new HttpError(400, "productId is required.");
  const items = addWishlistItem(user.id, body.productId);
  sendJson(res, 201, { items });
}

export async function handleRemoveWishlist(req, res, params) {
  const user = requireCustomer(req);
  const items = removeWishlistItem(user.id, params.productId);
  sendJson(res, 200, { items });
}
