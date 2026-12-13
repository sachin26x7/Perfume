import crypto from "node:crypto";
import { getDb } from "../config/db.mjs";
import { computeSellingPrice } from "../services/pricingService.mjs";

function safeParseJson(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function mapProductRow(row) {
  const sellingPrice = computeSellingPrice({
    originalPrice: Number(row.original_price),
    discountType: row.discount_type || "none",
    discountValue: Number(row.discount_value || 0),
    saleEnabled: Boolean(row.sale_enabled),
    saleStart: row.sale_start,
    saleEnd: row.sale_end,
  });

  const images = safeParseJson(row.images_json, {});
  const modelUrl = row.model_url || row.model_path || null;
  const animConfig = safeParseJson(row.animation_config_json, {
    supportsCapAnimation: Boolean(row.has_removable_cap),
    supportsSprayAnimation: true,
    capNodeName: "cap",
    nozzleNodeName: "nozzle",
    initialScale: 1,
    initialPosition: [0, 0, 0],
    initialRotation: [0, 0, 0],
  });

  return {
    id: row.id,
    slug: row.slug,
    sku: row.sku,
    name: row.name,
    brand: row.brand,
    category: row.category,
    concentration: row.concentration,
    family: row.family,
    price: sellingPrice,
    originalPrice: Number(row.original_price),
    discountType: row.discount_type || "none",
    discountValue: Number(row.discount_value || 0),
    saleEnabled: Boolean(row.sale_enabled),
    saleStart: row.sale_start || null,
    saleEnd: row.sale_end || null,
    defaultSize: Number(row.default_size),
    sizes: safeParseJson(row.sizes_json, [100]),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    popularity: Number(row.popularity),
    isNewArrival: Boolean(row.is_new_arrival),
    isActive: Boolean(row.is_active),
    isPublished: row.is_published === undefined ? true : Boolean(row.is_published),
    stock: Number(row.stock),
    longevity: row.longevity,
    sillage: row.sillage,
    descriptor: row.descriptor,
    description: row.description,
    notes: {
      top: row.notes_top,
      middle: row.notes_middle,
      base: row.notes_base,
    },
    modelPath: modelUrl || row.model_path || "",
    modelType: row.model_type || "GLB",
    modelUrl,
    modelVersion: Number(row.model_version || 1),
    modelConfiguration: safeParseJson(row.model_config_json, null),
    animationConfiguration: animConfig,
    imagePath: row.image_path || images.main || null,
    images: {
      main: images.main || row.image_path || null,
      front: images.front || null,
      side: images.side || null,
      gallery: Array.isArray(images.gallery) ? images.gallery : [],
    },
    mistTint: row.mist_tint,
    accentColor: row.accent_color,
    hasRemovableCap: Boolean(animConfig.supportsCapAnimation ?? row.has_removable_cap),
    labelTheme: safeParseJson(row.label_theme_json, {
      mode: "gold-plaque",
      title: String(row.name || "").toUpperCase(),
      subtitle: String(row.brand || "").toUpperCase(),
      footer: String(row.concentration || "").toUpperCase(),
      bgColor: "#241d15",
      textColor: "#f2dec0",
      accentColor: "#d9b97e",
    }),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listProducts({ includeInactive = false, includeDrafts = false } = {}) {
  const db = getDb();
  const clauses = [];
  if (!includeInactive) clauses.push("is_active = 1");
  if (!includeDrafts) clauses.push("is_published = 1");
  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  return db
    .prepare(`SELECT * FROM products ${where} ORDER BY popularity DESC, created_at DESC`)
    .all()
    .map(mapProductRow);
}

export function findProductByIdOrSlug(idOrSlug, { includeInactive = false, includeDrafts = false } = {}) {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM products WHERE id = ? OR slug = ?")
    .get(idOrSlug, idOrSlug);
  if (!row) return null;
  if (!includeInactive && !row.is_active) return null;
  if (!includeDrafts && !row.is_published) return null;
  return mapProductRow(row);
}

export function createProduct(payload) {
  const db = getDb();
  const now = new Date().toISOString();
  const cleanSlugBase = String(payload.slug || `${payload.brand}-${payload.name}`)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const slug = cleanSlugBase || `fragrance-${Date.now()}`;
  const existing = db.prepare("SELECT id FROM products WHERE id = ? OR slug = ?").get(slug, slug);
  const id = existing ? `${slug}-${crypto.randomBytes(2).toString("hex")}` : slug;
  const finalSlug = existing ? id : slug;

  const sku =
    payload.sku?.trim() ||
    `MA-${id.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8)}-${payload.defaultSize || 100}`;

  const originalPrice = Number(payload.originalPrice);
  const discountType = payload.discountType || "none";
  const discountValue = Number(payload.discountValue || 0);
  const saleEnabled = Boolean(payload.saleEnabled);

  const sellingPrice = computeSellingPrice({
    originalPrice,
    discountType,
    discountValue,
    saleEnabled,
    saleStart: payload.saleStart || null,
    saleEnd: payload.saleEnd || null,
  });

  const modelType = payload.modelType || "GLB";
  const modelUrl = modelType === "GLB" ? (payload.modelUrl || payload.modelPath || "/models/tom-ford-oud-wood.glb") : null;
  const imagesObj = {
    main: payload.images?.main || payload.imagePath || null,
    front: payload.images?.front || null,
    side: payload.images?.side || null,
    gallery: Array.isArray(payload.images?.gallery) ? payload.images.gallery : [],
  };

  const animCfg = payload.animationConfiguration || {
    supportsCapAnimation: payload.hasRemovableCap ?? (modelType !== "IMAGE"),
    supportsSprayAnimation: modelType !== "IMAGE",
    capNodeName: "cap",
    nozzleNodeName: "nozzle",
    initialScale: 1,
    initialPosition: [0, 0, 0],
    initialRotation: [0, 0, 0],
  };

  const labelTheme = payload.labelTheme || {
    mode: "gold-plaque",
    title: String(payload.name).toUpperCase(),
    subtitle: String(payload.brand).toUpperCase(),
    footer: String(payload.concentration || "EAU DE PARFUM").toUpperCase(),
    bgColor: "#241d15",
    textColor: "#f2dec0",
    accentColor: "#d9b97e",
    borderColor: "#c9a462",
  };

  db.prepare(`
    INSERT INTO products (
      id, slug, sku, name, brand, category, concentration, family,
      original_price, discount_type, discount_value, sale_enabled, sale_start, sale_end, selling_price,
      default_size, sizes_json, rating, review_count, popularity,
      is_new_arrival, is_active, is_published, stock, longevity, sillage, descriptor, description,
      notes_top, notes_middle, notes_base,
      model_path, model_type, model_url, model_version, model_config_json, animation_config_json,
      image_path, images_json, mist_tint, accent_color, has_removable_cap, label_theme_json, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, 1, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?
    )
  `).run(
    id,
    finalSlug,
    sku,
    payload.name.trim(),
    payload.brand.trim(),
    payload.category,
    payload.concentration,
    payload.family,
    originalPrice,
    discountType,
    discountValue,
    saleEnabled ? 1 : 0,
    payload.saleStart || null,
    payload.saleEnd || null,
    sellingPrice,
    Number(payload.defaultSize || 100),
    JSON.stringify(payload.sizes?.length ? payload.sizes : [Number(payload.defaultSize || 100)]),
    Number(payload.rating ?? 4.8),
    Number(payload.reviewCount ?? 0),
    Number(payload.popularity ?? 75),
    payload.isNewArrival ? 1 : 0,
    payload.isActive === false ? 0 : 1,
    payload.isPublished === false ? 0 : 1,
    Math.max(0, Math.floor(Number(payload.stock ?? 20))),
    payload.longevity || "8–10 hours",
    payload.sillage || "Moderate",
    payload.descriptor || "Signature Maison composition.",
    payload.description || "",
    payload.notes?.top || "",
    payload.notes?.middle || "",
    payload.notes?.base || "",
    modelUrl || "",
    modelType,
    modelUrl,
    payload.modelConfiguration ? JSON.stringify(payload.modelConfiguration) : null,
    JSON.stringify(animCfg),
    imagesObj.main,
    JSON.stringify(imagesObj),
    payload.mistTint || "#e2b26e",
    payload.accentColor || "#cfa660",
    animCfg.supportsCapAnimation ? 1 : 0,
    JSON.stringify(labelTheme),
    now,
    now,
  );

  return findProductByIdOrSlug(id, { includeInactive: true, includeDrafts: true });
}

export function updateProduct(id, patch) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
  if (!row) return null;

  const current = mapProductRow(row);
  const originalPrice = patch.originalPrice !== undefined ? Number(patch.originalPrice) : current.originalPrice;
  const discountType = patch.discountType !== undefined ? patch.discountType : current.discountType;
  const discountValue = patch.discountValue !== undefined ? Number(patch.discountValue) : current.discountValue;
  const saleEnabled = patch.saleEnabled !== undefined ? Boolean(patch.saleEnabled) : current.saleEnabled;
  const saleStart = patch.saleStart !== undefined ? patch.saleStart : current.saleStart;
  const saleEnd = patch.saleEnd !== undefined ? patch.saleEnd : current.saleEnd;

  const sellingPrice = computeSellingPrice({
    originalPrice,
    discountType,
    discountValue,
    saleEnabled,
    saleStart,
    saleEnd,
  });

  const modelChanged =
    patch.modelType !== undefined ||
    patch.modelUrl !== undefined ||
    patch.modelPath !== undefined ||
    patch.modelConfiguration !== undefined ||
    patch.animationConfiguration !== undefined;

  const nextModelVersion = modelChanged ? current.modelVersion + 1 : current.modelVersion;
  const nextModelType = patch.modelType || current.modelType;
  const nextModelUrl =
    nextModelType === "GLB"
      ? (patch.modelUrl !== undefined ? patch.modelUrl : patch.modelPath !== undefined ? patch.modelPath : current.modelUrl)
      : null;

  const nextImages = patch.images
    ? {
        main: patch.images.main ?? current.images.main,
        front: patch.images.front ?? current.images.front,
        side: patch.images.side ?? current.images.side,
        gallery: patch.images.gallery ?? current.images.gallery,
      }
    : {
        ...current.images,
        main: patch.imagePath !== undefined ? patch.imagePath : current.images.main,
      };

  const nextAnim = patch.animationConfiguration
    ? { ...current.animationConfiguration, ...patch.animationConfiguration }
    : patch.hasRemovableCap !== undefined
      ? { ...current.animationConfiguration, supportsCapAnimation: Boolean(patch.hasRemovableCap) }
      : current.animationConfiguration;

  const nextModelConfig =
    patch.modelConfiguration !== undefined ? patch.modelConfiguration : current.modelConfiguration;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE products SET
      sku = ?, name = ?, brand = ?, category = ?, concentration = ?, family = ?,
      original_price = ?, discount_type = ?, discount_value = ?, sale_enabled = ?,
      sale_start = ?, sale_end = ?, selling_price = ?,
      default_size = ?, sizes_json = ?, is_new_arrival = ?, is_active = ?, is_published = ?,
      stock = ?, longevity = ?, sillage = ?, descriptor = ?, description = ?,
      notes_top = ?, notes_middle = ?, notes_base = ?,
      model_path = ?, model_type = ?, model_url = ?, model_version = ?, model_config_json = ?, animation_config_json = ?,
      image_path = ?, images_json = ?, mist_tint = ?, accent_color = ?, has_removable_cap = ?, label_theme_json = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    (patch.sku ?? current.sku).trim(),
    (patch.name ?? current.name).trim(),
    (patch.brand ?? current.brand).trim(),
    patch.category ?? current.category,
    patch.concentration ?? current.concentration,
    patch.family ?? current.family,
    originalPrice,
    discountType,
    discountValue,
    saleEnabled ? 1 : 0,
    saleStart,
    saleEnd,
    sellingPrice,
    Number(patch.defaultSize ?? current.defaultSize),
    JSON.stringify(patch.sizes ?? current.sizes),
    (patch.isNewArrival ?? current.isNewArrival) ? 1 : 0,
    (patch.isActive ?? current.isActive) ? 1 : 0,
    (patch.isPublished ?? current.isPublished) ? 1 : 0,
    Math.max(0, Math.floor(Number(patch.stock ?? current.stock))),
    patch.longevity ?? current.longevity,
    patch.sillage ?? current.sillage,
    patch.descriptor ?? current.descriptor,
    patch.description ?? current.description,
    patch.notes?.top ?? current.notes.top,
    patch.notes?.middle ?? current.notes.middle,
    patch.notes?.base ?? current.notes.base,
    nextModelUrl || "",
    nextModelType,
    nextModelUrl,
    nextModelVersion,
    nextModelConfig ? JSON.stringify(nextModelConfig) : null,
    JSON.stringify(nextAnim),
    nextImages.main,
    JSON.stringify(nextImages),
    patch.mistTint ?? current.mistTint,
    patch.accentColor ?? current.accentColor,
    nextAnim.supportsCapAnimation ? 1 : 0,
    JSON.stringify(patch.labelTheme ?? current.labelTheme),
    now,
    id,
  );

  return findProductByIdOrSlug(id, { includeInactive: true, includeDrafts: true });
}

export function deleteProduct(id) {
  const db = getDb();
  const res = db.prepare("DELETE FROM products WHERE id = ?").run(id);
  return res.changes > 0;
}
