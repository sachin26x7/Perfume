import { sendJson } from "../middleware/errorHandler.mjs";
import { listCategories } from "../models/categoryModel.mjs";
import { findProductByIdOrSlug, listProducts } from "../models/productModel.mjs";
import { getStoreSettings } from "../models/settingsModel.mjs";
import { HttpError } from "../utils/httpError.mjs";

export async function handleGetPublicProducts(req, res, _params, searchParams) {
  let products = listProducts({ includeInactive: false, includeDrafts: false });

  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const category = (searchParams.get("category") || "").trim();
  const brand = (searchParams.get("brand") || "").trim();
  const concentration = (searchParams.get("concentration") || "").trim();
  const family = (searchParams.get("family") || "").trim();
  const maxPrice = Number(searchParams.get("maxPrice") || 0);

  if (search) {
    products = products.filter((p) =>
      `${p.name} ${p.brand} ${p.family} ${p.notes.top} ${p.notes.middle} ${p.notes.base}`
        .toLowerCase()
        .includes(search),
    );
  }
  if (category && category !== "All") {
    products = products.filter((p) => p.category === category);
  }
  if (brand && brand !== "All") {
    products = products.filter((p) => p.brand === brand);
  }
  if (concentration && concentration !== "All") {
    products = products.filter((p) => p.concentration === concentration);
  }
  if (family && family !== "All") {
    products = products.filter((p) => p.family.toLowerCase().includes(family.toLowerCase()));
  }
  if (maxPrice > 0) {
    products = products.filter((p) => p.price <= maxPrice);
  }

  sendJson(res, 200, { products });
}

export async function handleGetPublicProductDetail(_req, res, params) {
  const product = findProductByIdOrSlug(params.id, {
    includeInactive: false,
    includeDrafts: false,
  });
  if (!product) {
    throw new HttpError(404, "Fragrance not found.");
  }
  sendJson(res, 200, { product });
}

export async function handleGetPublicCategories(_req, res) {
  const categories = listCategories({ activeOnly: true });
  sendJson(res, 200, { categories });
}

export async function handleGetPublicSettings(_req, res) {
  const settings = getStoreSettings();
  sendJson(res, 200, { settings });
}
