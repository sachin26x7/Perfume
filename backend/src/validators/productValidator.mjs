import { HttpError } from "../utils/httpError.mjs";
import { computeSellingPrice } from "../services/pricingService.mjs";

const ALLOWED_MODEL_TYPES = new Set(["GLB", "PROCEDURAL", "IMAGE"]);

export function validateProductPayload(body, { isCreate = false } = {}) {
  if (!body || typeof body !== "object") {
    throw new HttpError(400, "Invalid product payload.");
  }

  if (isCreate) {
    if (!body.name || String(body.name).trim().length < 2) {
      throw new HttpError(400, "Product name is required.");
    }
    if (!body.brand || String(body.brand).trim().length < 2) {
      throw new HttpError(400, "Brand name is required.");
    }
    if (!body.category) throw new HttpError(400, "Category is required.");
    if (!body.concentration) throw new HttpError(400, "Concentration is required.");
    if (!body.family) throw new HttpError(400, "Fragrance family is required.");
  }

  if (body.originalPrice !== undefined || isCreate) {
    const originalPrice = Number(body.originalPrice);
    const discountType = body.discountType || "none";
    const discountValue = Number(body.discountValue || 0);
    const saleEnabled = Boolean(body.saleEnabled);

    if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
      throw new HttpError(400, "Original price must be greater than zero.");
    }
    try {
      computeSellingPrice({
        originalPrice,
        discountType,
        discountValue,
        saleEnabled,
        saleStart: body.saleStart || null,
        saleEnd: body.saleEnd || null,
      });
    } catch (e) {
      throw new HttpError(400, e.message);
    }
  }

  if (body.stock !== undefined && (!Number.isFinite(Number(body.stock)) || Number(body.stock) < 0)) {
    throw new HttpError(400, "Stock quantity cannot be negative.");
  }

  if (body.modelType !== undefined && !ALLOWED_MODEL_TYPES.has(body.modelType)) {
    throw new HttpError(400, "modelType must be GLB, PROCEDURAL, or IMAGE.");
  }

  if (body.modelType === "GLB" && isCreate && !body.modelUrl && !body.modelPath) {
    throw new HttpError(400, "A GLB/GLTF model URL is required when modelType is GLB.");
  }

  return body;
}
