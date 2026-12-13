"use client";

import { RotateCcw, Upload, ZoomIn, ZoomOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { PerfumeViewer, type PerfumeViewerHandle } from "@/components/3d/PerfumeViewer";
import { usePerfumeInteraction } from "@/components/3d/usePerfumeInteraction";
import { computeSellingPrice, type DiscountType } from "@/lib/pricing";
import { apiFetch, resolveAssetUrl } from "@/services/api";
import type {
  AnimationConfiguration,
  CategoryRecord,
  ModelType,
  PerfumeProduct,
  ProceduralModelConfiguration,
} from "@/services/types";
import styles from "./Admin.module.css";

interface ProductEditor3DProps {
  initialProduct?: PerfumeProduct;
  availableModels: string[];
  categories: CategoryRecord[];
  onSaved?: (saved: PerfumeProduct) => void;
  onCancel?: () => void;
}

const DEFAULT_PROCEDURAL: ProceduralModelConfiguration = {
  bottleShape: "rectangle",
  bottleColor: "#ebe2d3",
  glassType: "clear",
  liquidColor: "#dfad5c",
  capStyle: "cylinder",
  capColor: "#c9a66b",
  labelText: "EAU DE PARFUM",
  brandName: "MAISON AMBRE",
};

const DEFAULT_ANIM: AnimationConfiguration = {
  supportsCapAnimation: true,
  supportsSprayAnimation: true,
  capNodeName: "cap_assembly",
  nozzleNodeName: "nozzle_tip",
  initialScale: 1,
};

export function ProductEditor3D({
  initialProduct,
  availableModels: initialModels,
  categories,
  onSaved,
  onCancel,
}: ProductEditor3DProps) {
  const router = useRouter();
  const viewerRef = useRef<PerfumeViewerHandle>(null);

  const [models, setModels] = useState<string[]>(initialModels);
  const [name, setName] = useState(initialProduct?.name ?? "");
  const [brand, setBrand] = useState(initialProduct?.brand ?? "Maison Ambre");
  const [sku, setSku] = useState(initialProduct?.sku ?? "");
  const [slug, setSlug] = useState(initialProduct?.slug ?? "");
  const [category, setCategory] = useState(
    initialProduct?.category ?? categories[0]?.name ?? "Unisex",
  );
  const [concentration, setConcentration] = useState(
    initialProduct?.concentration ?? "Eau de Parfum",
  );
  const [family, setFamily] = useState(initialProduct?.family ?? "Amber · Woody");
  const [originalPrice, setOriginalPrice] = useState(
    String(initialProduct?.originalPrice ?? initialProduct?.price ?? "185"),
  );
  const [discountType, setDiscountType] = useState<DiscountType>(
    initialProduct?.discountType ?? "none",
  );
  const [discountValue, setDiscountValue] = useState(
    String(initialProduct?.discountValue ?? "0"),
  );
  const [saleEnabled, setSaleEnabled] = useState(Boolean(initialProduct?.saleEnabled));
  const [saleStart, setSaleStart] = useState(
    initialProduct?.saleStart ? initialProduct.saleStart.slice(0, 16) : "",
  );
  const [saleEnd, setSaleEnd] = useState(
    initialProduct?.saleEnd ? initialProduct.saleEnd.slice(0, 16) : "",
  );
  const [defaultSize, setDefaultSize] = useState(
    String(initialProduct?.defaultSize ?? "100"),
  );
  const [sizesText, setSizesText] = useState(
    initialProduct?.sizes?.join(", ") ?? "50, 100",
  );
  const [stock, setStock] = useState(String(initialProduct?.stock ?? "25"));
  const [longevity, setLongevity] = useState(initialProduct?.longevity ?? "8–10 hours");
  const [sillage, setSillage] = useState(initialProduct?.sillage ?? "Moderate to Strong");
  const [descriptor, setDescriptor] = useState(
    initialProduct?.descriptor ?? "Sculpted resin and warm ambergris.",
  );
  const [description, setDescription] = useState(initialProduct?.description ?? "");
  const [notesTop, setNotesTop] = useState(initialProduct?.notes.top ?? "Calabrian bergamot");
  const [notesMiddle, setNotesMiddle] = useState(initialProduct?.notes.middle ?? "Damask rose");
  const [notesBase, setNotesBase] = useState(initialProduct?.notes.base ?? "Oud, amber, sandalwood");
  const [isActive, setIsActive] = useState(initialProduct?.isActive !== false);
  const [isNewArrival, setIsNewArrival] = useState(
    initialProduct?.isNewArrival ?? true,
  );

  // 3D Model & Images state
  const [modelType, setModelType] = useState<ModelType>(
    initialProduct?.modelType ?? "GLB",
  );
  const [modelUrl, setModelUrl] = useState(
    initialProduct?.modelUrl || initialProduct?.modelPath || "/models/tom-ford-oud-wood.glb",
  );
  const [mistTint, setMistTint] = useState(initialProduct?.mistTint ?? "#e2b26e");
  const [accentColor, setAccentColor] = useState(initialProduct?.accentColor ?? "#cfa660");
  const [proceduralCfg, setProceduralCfg] = useState<ProceduralModelConfiguration>(
    initialProduct?.modelConfiguration ?? {
      ...DEFAULT_PROCEDURAL,
      labelText: (initialProduct?.name || "OUVRE").toUpperCase(),
      brandName: (initialProduct?.brand || "MAISON AMBRE").toUpperCase(),
    },
  );
  const [animCfg, setAnimCfg] = useState<AnimationConfiguration>(
    initialProduct?.animationConfiguration ?? DEFAULT_ANIM,
  );

  const [mainImage, setMainImage] = useState(
    initialProduct?.images?.main ?? initialProduct?.imagePath ?? "",
  );
  const [frontImage, setFrontImage] = useState(initialProduct?.images?.front ?? "");
  const [sideImage, setSideImage] = useState(initialProduct?.images?.side ?? "");
  const [galleryImages, setGalleryImages] = useState<string[]>(
    initialProduct?.images?.gallery ?? [],
  );

  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sellingPrice = useMemo(() => {
    try {
      return computeSellingPrice({
        originalPrice: Number(originalPrice),
        discountType,
        discountValue: Number(discountValue || 0),
        saleEnabled,
        saleStart: saleStart || null,
        saleEnd: saleEnd || null,
      });
    } catch {
      return Number(originalPrice) || 0;
    }
  }, [originalPrice, discountType, discountValue, saleEnabled, saleStart, saleEnd]);

  const previewProduct: PerfumeProduct = useMemo(() => {
    const parsedSizes = sizesText
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    return {
      id: initialProduct?.id || "admin-preview",
      slug: slug || "admin-preview",
      sku: sku || "PREVIEW",
      name: name || "Untitled Fragrance",
      brand: brand || "Maison Ambre",
      category,
      concentration,
      family,
      price: sellingPrice,
      originalPrice: Number(originalPrice) || sellingPrice,
      discountType,
      discountValue: Number(discountValue || 0),
      saleEnabled,
      defaultSize: Number(defaultSize) || 100,
      sizes: parsedSizes.length ? parsedSizes : [100],
      rating: 4.9,
      reviewCount: 0,
      popularity: 80,
      isNewArrival,
      isActive,
      isPublished: true,
      stock: Number(stock) || 10,
      longevity,
      sillage,
      descriptor,
      description,
      notes: { top: notesTop, middle: notesMiddle, base: notesBase },
      modelPath: modelType === "GLB" ? modelUrl : "",
      modelType,
      modelUrl: modelType === "GLB" ? modelUrl : null,
      modelVersion: Date.now(),
      modelConfiguration: modelType === "PROCEDURAL" ? proceduralCfg : null,
      animationConfiguration: animCfg,
      imagePath: mainImage || null,
      images: {
        main: mainImage || null,
        front: frontImage || null,
        side: sideImage || null,
        gallery: galleryImages,
      },
      mistTint,
      accentColor,
      hasRemovableCap: animCfg.supportsCapAnimation,
      labelTheme: initialProduct?.labelTheme ?? {
        mode: "gold-plaque",
        title: (name || "MAISON AMBRE").toUpperCase(),
        subtitle: (brand || "PARIS").toUpperCase(),
        footer: concentration.toUpperCase(),
        bgColor: "#241d15",
        textColor: "#f2dec0",
        accentColor,
        borderColor: accentColor,
      },
    };
  }, [
    initialProduct,
    slug,
    sku,
    name,
    brand,
    category,
    concentration,
    family,
    sellingPrice,
    originalPrice,
    discountType,
    discountValue,
    saleEnabled,
    defaultSize,
    sizesText,
    isNewArrival,
    isActive,
    stock,
    longevity,
    sillage,
    descriptor,
    description,
    notesTop,
    notesMiddle,
    notesBase,
    modelType,
    modelUrl,
    proceduralCfg,
    animCfg,
    mainImage,
    frontImage,
    sideImage,
    galleryImages,
    mistTint,
    accentColor,
  ]);

  const {
    sprayKey,
    capOpen,
    isSwinging,
    handleBottleInteract,
    resetInteraction,
  } = usePerfumeInteraction(
    `editor-${modelType}-${modelUrl}-${proceduralCfg.bottleShape}-${proceduralCfg.glassType}`,
    {
      supportsCapAnimation: modelType !== "IMAGE" && animCfg.supportsCapAnimation,
      supportsSprayAnimation: modelType !== "IMAGE" && animCfg.supportsSprayAnimation,
    },
  );

  const handleFileUpload = async (
    file: File,
    kind: "model" | "image",
    slot: "model" | "main" | "front" | "side" | "gallery",
  ) => {
    setUploading(slot);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("kind", kind);
      fd.append("file", file);
      const res = await apiFetch<{ url?: string; error?: string }>("/api/admin/uploads", {
        method: "POST",
        body: fd,
      });
      if (!res.ok || !res.data.url) {
        setError(res.data.error ?? "Upload failed.");
        return;
      }
      const uploadedUrl = res.data.url;
      if (slot === "model") {
        setModels((prev) => Array.from(new Set([uploadedUrl, ...prev])));
        setModelUrl(uploadedUrl);
        setModelType("GLB");
      } else if (slot === "main") {
        setMainImage(uploadedUrl);
      } else if (slot === "front") {
        setFrontImage(uploadedUrl);
      } else if (slot === "side") {
        setSideImage(uploadedUrl);
      } else if (slot === "gallery") {
        setGalleryImages((prev) => [...prev, uploadedUrl]);
      }
    } finally {
      setUploading(null);
    }
  };

  const submitProduct = async (publishNow: boolean) => {
    setBusy(true);
    setError(null);
    const parsedSizes = sizesText
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);

    const payload = {
      name,
      brand,
      sku: sku || undefined,
      slug: slug || undefined,
      category,
      concentration,
      family,
      originalPrice: Number(originalPrice),
      discountType,
      discountValue: Number(discountValue || 0),
      saleEnabled,
      saleStart: saleStart || null,
      saleEnd: saleEnd || null,
      defaultSize: Number(defaultSize || 100),
      sizes: parsedSizes.length ? parsedSizes : [Number(defaultSize || 100)],
      stock: Math.max(0, Math.floor(Number(stock || 0))),
      longevity,
      sillage,
      descriptor,
      description,
      notes: { top: notesTop, middle: notesMiddle, base: notesBase },
      modelType,
      modelUrl: modelType === "GLB" ? modelUrl : null,
      modelPath: modelType === "GLB" ? modelUrl : "",
      modelConfiguration: modelType === "PROCEDURAL" ? proceduralCfg : null,
      animationConfiguration: animCfg,
      imagePath: mainImage || null,
      images: {
        main: mainImage || null,
        front: frontImage || null,
        side: sideImage || null,
        gallery: galleryImages,
      },
      mistTint,
      accentColor,
      hasRemovableCap: animCfg.supportsCapAnimation,
      isActive,
      isPublished: publishNow,
      isNewArrival,
    };

    try {
      const isEdit = Boolean(initialProduct?.id);
      const res = await apiFetch<{ product?: PerfumeProduct; error?: string }>(
        isEdit ? `/api/admin/products/${initialProduct!.id}` : "/api/admin/products",
        {
          method: isEdit ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok || !res.data.product) {
        setError(res.data.error ?? "Unable to save fragrance.");
        return;
      }
      if (onSaved) {
        onSaved(res.data.product);
      } else {
        router.push("/admin/products");
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitProduct(true);
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
        gap: "24px",
        alignItems: "start",
      }}
    >
      {/* Left: Form Inputs */}
      <div className={styles.panel} style={{ padding: "24px", display: "grid", gap: "18px" }}>
        <div className={styles.formGrid}>
          <div className={styles.field}>
            <label>Fragrance Name *</label>
            <input
              className={styles.input}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Oud Royale"
            />
          </div>
          <div className={styles.field}>
            <label>Brand / House *</label>
            <input
              className={styles.input}
              required
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Category *</label>
            <select
              className={styles.select}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
              {!categories.some((c) => c.name === category) && (
                <option value={category}>{category}</option>
              )}
            </select>
          </div>
          <div className={styles.field}>
            <label>Concentration *</label>
            <select
              className={styles.select}
              value={concentration}
              onChange={(e) => setConcentration(e.target.value)}
            >
              <option value="Eau de Parfum">Eau de Parfum</option>
              <option value="Eau de Toilette">Eau de Toilette</option>
              <option value="Eau de Cologne">Eau de Cologne</option>
              <option value="Parfum">Parfum</option>
            </select>
          </div>
          <div className={styles.field}>
            <label>Fragrance Family *</label>
            <input
              className={styles.input}
              required
              value={family}
              onChange={(e) => setFamily(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>SKU (auto if blank)</label>
            <input
              className={styles.input}
              value={sku}
              onChange={(e) => setSku(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Original Price ($) *</label>
            <input
              className={styles.input}
              type="number"
              min={1}
              step="0.01"
              required
              value={originalPrice}
              onChange={(e) => setOriginalPrice(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Stock Quantity *</label>
            <input
              className={styles.input}
              type="number"
              min={0}
              required
              value={stock}
              onChange={(e) => setStock(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Discount Type</label>
            <select
              className={styles.select}
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as DiscountType)}
            >
              <option value="none">None</option>
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed ($)</option>
            </select>
          </div>
          <div className={styles.field}>
            <label>Discount Value (Selling: ${sellingPrice})</label>
            <input
              className={styles.input}
              type="number"
              min={0}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Default Volume (ml)</label>
            <input
              className={styles.input}
              type="number"
              min={5}
              value={defaultSize}
              onChange={(e) => setDefaultSize(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Available Volumes (comma separated)</label>
            <input
              className={styles.input}
              value={sizesText}
              onChange={(e) => setSizesText(e.target.value)}
            />
          </div>
          <div className={`${styles.field} ${styles.fieldFull}`}>
            <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={saleEnabled}
                onChange={(e) => setSaleEnabled(e.target.checked)}
              />
              Enable active discount / sale price
            </label>
          </div>
        </div>

        {/* Olfactory Notes & Copy */}
        <div className={styles.formGrid}>
          <div className={styles.field}>
            <label>Top Notes</label>
            <input
              className={styles.input}
              value={notesTop}
              onChange={(e) => setNotesTop(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Heart / Middle Notes</label>
            <input
              className={styles.input}
              value={notesMiddle}
              onChange={(e) => setNotesMiddle(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Base Notes</label>
            <input
              className={styles.input}
              value={notesBase}
              onChange={(e) => setNotesBase(e.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label>Short Editorial Descriptor</label>
            <input
              className={styles.input}
              value={descriptor}
              onChange={(e) => setDescriptor(e.target.value)}
            />
          </div>
          <div className={`${styles.field} ${styles.fieldFull}`}>
            <label>Full Story Description</label>
            <textarea
              className={styles.textarea}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>

        {/* Product Images Upload */}
        <div style={{ borderTop: "1px solid rgba(232,226,215,0.12)", paddingTop: "16px" }}>
          <p className={styles.pageEyebrow}>PRODUCT IMAGES (PNG / JPG / WEBP)</p>
          <div className={styles.formGrid}>
            {(
              [
                { slot: "main", label: "Main Image", val: mainImage, set: setMainImage },
                { slot: "front", label: "Front Angle", val: frontImage, set: setFrontImage },
                { slot: "side", label: "Side Profile", val: sideImage, set: setSideImage },
              ] as const
            ).map((item) => (
              <div key={item.slot} className={styles.field}>
                <label>{item.label}</label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    className={styles.input}
                    value={item.val}
                    onChange={(e) => item.set(e.target.value)}
                    placeholder="Upload or paste URL"
                  />
                  <label className={styles.secondaryBtn} style={{ cursor: "pointer", flexShrink: 0 }}>
                    <Upload size={13} />
                    {uploading === item.slot ? "..." : "Upload"}
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(f, "image", item.slot);
                      }}
                    />
                  </label>
                </div>
              </div>
            ))}

            <div className={styles.field}>
              <label>Gallery Additions ({galleryImages.length})</label>
              <label className={styles.secondaryBtn} style={{ cursor: "pointer", width: "fit-content" }}>
                <Upload size={13} />
                {uploading === "gallery" ? "Uploading..." : "Add Gallery Image"}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileUpload(f, "image", "gallery");
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* Dynamic 3D Representation Mode */}
        <div style={{ borderTop: "1px solid rgba(232,226,215,0.12)", paddingTop: "16px" }}>
          <p className={styles.pageEyebrow}>3D MODEL ARCHITECTURE</p>
          <div className={styles.toolbar}>
            {(["GLB", "PROCEDURAL", "IMAGE"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={modelType === mode ? styles.primaryBtn : styles.secondaryBtn}
                onClick={() => setModelType(mode)}
              >
                {mode === "GLB"
                  ? "Mode A · Uploaded GLB/GLTF"
                  : mode === "PROCEDURAL"
                    ? "Mode B · Procedural Bottle"
                    : "Mode C · Image Fallback"}
              </button>
            ))}
          </div>

          {modelType === "GLB" && (
            <div className={styles.formGrid}>
              <div className={styles.field}>
                <label>Assigned GLB / GLTF Asset</label>
                <select
                  className={styles.select}
                  value={modelUrl}
                  onChange={(e) => setModelUrl(e.target.value)}
                >
                  {models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                  {!models.includes(modelUrl) && modelUrl && (
                    <option value={modelUrl}>{modelUrl}</option>
                  )}
                </select>
              </div>
              <div className={styles.field}>
                <label>Upload New GLB / GLTF File</label>
                <label className={styles.secondaryBtn} style={{ cursor: "pointer", width: "fit-content" }}>
                  <Upload size={14} />
                  {uploading === "model" ? "Uploading 3D Model..." : "Upload .glb / .gltf"}
                  <input
                    type="file"
                    accept=".glb,.gltf"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleFileUpload(f, "model", "model");
                    }}
                  />
                </label>
              </div>
            </div>
          )}

          {modelType === "PROCEDURAL" && (
            <div style={{ display: "grid", gap: "12px" }}>
              <p style={{ fontSize: "11px", color: "#d9b87a", margin: 0 }}>
                Procedural Mode generates an approximate Three.js studio bottle from geometry parameters (not an official manufacturer CAD scan).
              </p>
              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label>Bottle Shape</label>
                  <select
                    className={styles.select}
                    value={proceduralCfg.bottleShape}
                    onChange={(e) =>
                      setProceduralCfg({
                        ...proceduralCfg,
                        bottleShape: e.target.value as ProceduralModelConfiguration["bottleShape"],
                      })
                    }
                  >
                    <option value="rectangle">Architectural Rectangle</option>
                    <option value="cylinder">Classic Column Cylinder</option>
                    <option value="amphora">Sculpted Amphora</option>
                    <option value="faceted">Octagonal Crystal</option>
                    <option value="flask">Curved Pocket Flask</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label>Glass Finish</label>
                  <select
                    className={styles.select}
                    value={proceduralCfg.glassType}
                    onChange={(e) =>
                      setProceduralCfg({
                        ...proceduralCfg,
                        glassType: e.target.value as ProceduralModelConfiguration["glassType"],
                      })
                    }
                  >
                    <option value="clear">Crystal Clear</option>
                    <option value="smoked">Smoked Noir</option>
                    <option value="frosted">Frosted Satin</option>
                    <option value="lacquered">Lacquered Opaque</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label>Cap Style</label>
                  <select
                    className={styles.select}
                    value={proceduralCfg.capStyle}
                    onChange={(e) =>
                      setProceduralCfg({
                        ...proceduralCfg,
                        capStyle: e.target.value as ProceduralModelConfiguration["capStyle"],
                      })
                    }
                  >
                    <option value="cylinder">Metallic Cylinder</option>
                    <option value="minimal">Monolith Square</option>
                    <option value="crown">Faceted Crown</option>
                    <option value="sphere">Sculpted Sphere</option>
                  </select>
                </div>
                <div className={styles.field}>
                  <label>Bottle Tint / Liquid / Cap Color</label>
                  <div style={{ display: "flex", gap: "10px" }}>
                    <input
                      type="color"
                      title="Glass tint"
                      value={proceduralCfg.bottleColor}
                      onChange={(e) =>
                        setProceduralCfg({ ...proceduralCfg, bottleColor: e.target.value })
                      }
                    />
                    <input
                      type="color"
                      title="Liquid color"
                      value={proceduralCfg.liquidColor}
                      onChange={(e) =>
                        setProceduralCfg({ ...proceduralCfg, liquidColor: e.target.value })
                      }
                    />
                    <input
                      type="color"
                      title="Cap finish"
                      value={proceduralCfg.capColor}
                      onChange={(e) =>
                        setProceduralCfg({ ...proceduralCfg, capColor: e.target.value })
                      }
                    />
                  </div>
                </div>
                <div className={styles.field}>
                  <label>Plaque Title</label>
                  <input
                    className={styles.input}
                    value={proceduralCfg.labelText}
                    onChange={(e) =>
                      setProceduralCfg({ ...proceduralCfg, labelText: e.target.value })
                    }
                  />
                </div>
                <div className={styles.field}>
                  <label>Plaque Brand Line</label>
                  <input
                    className={styles.input}
                    value={proceduralCfg.brandName}
                    onChange={(e) =>
                      setProceduralCfg({ ...proceduralCfg, brandName: e.target.value })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          {modelType === "IMAGE" && (
            <p style={{ fontSize: "12px", color: "#e8b474", margin: 0 }}>
              Notice: No 3D model is assigned. Storefront cards and viewer will present the Main Product Image gracefully without mounting an empty canvas.
            </p>
          )}
        </div>

        {/* Animation Capabilities */}
        {modelType !== "IMAGE" && (
          <div style={{ borderTop: "1px solid rgba(232,226,215,0.12)", paddingTop: "16px" }}>
            <p className={styles.pageEyebrow}>INTERACTION & NODE CONFIGURATION</p>
            <div className={styles.formGrid}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px" }}>
                <input
                  type="checkbox"
                  checked={animCfg.supportsCapAnimation}
                  onChange={(e) =>
                    setAnimCfg({ ...animCfg, supportsCapAnimation: e.target.checked })
                  }
                />
                Removable Cap Opening Animation
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px" }}>
                <input
                  type="checkbox"
                  checked={animCfg.supportsSprayAnimation}
                  onChange={(e) =>
                    setAnimCfg({ ...animCfg, supportsSprayAnimation: e.target.checked })
                  }
                />
                Atomizer Mist Spray Animation
              </label>
              <div className={styles.field}>
                <label>Cap Mesh Name (for external GLBs)</label>
                <input
                  className={styles.input}
                  value={animCfg.capNodeName || "cap_assembly"}
                  onChange={(e) => setAnimCfg({ ...animCfg, capNodeName: e.target.value })}
                />
              </div>
              <div className={styles.field}>
                <label>Nozzle Mesh Name (for external GLBs)</label>
                <input
                  className={styles.input}
                  value={animCfg.nozzleNodeName || "nozzle_tip"}
                  onChange={(e) => setAnimCfg({ ...animCfg, nozzleNodeName: e.target.value })}
                />
              </div>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: "18px", flexWrap: "wrap", fontSize: "12px" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Active in catalog
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <input
              type="checkbox"
              checked={isNewArrival}
              onChange={(e) => setIsNewArrival(e.target.checked)}
            />
            Mark as New Arrival
          </label>
        </div>

        {error && <p className={styles.errorText}>{error}</p>}

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <button type="submit" className={styles.primaryBtn} disabled={busy}>
            {busy ? "Saving..." : initialProduct ? "Save & Publish Changes" : "Publish Fragrance"}
          </button>
          <button
            type="button"
            className={styles.secondaryBtn}
            disabled={busy}
            onClick={() => void submitProduct(false)}
          >
            Save as Draft
          </button>
          {onCancel && (
            <button type="button" className={styles.secondaryBtn} onClick={onCancel}>
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* Right: Real-Time 3D Preview Before Publishing */}
      <div
        className={styles.panel}
        style={{
          padding: "20px",
          position: "sticky",
          top: "24px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "12px",
            gap: "10px",
          }}
        >
          <div>
            <p className={styles.pageEyebrow} style={{ marginBottom: "2px" }}>
              LIVE PRE-PUBLISH INSPECTION
            </p>
            <h2 className={styles.panelTitle} style={{ fontSize: "20px" }}>
              {brand || "Maison Ambre"} — {name || "Preview"}
            </h2>
          </div>
          <span className={styles.statusPill}>{modelType}</span>
        </div>

        <div
          style={{
            height: "440px",
            borderRadius: "6px",
            border: "1px solid rgba(201,166,107,0.22)",
            background: "radial-gradient(circle at 50% 45%, #231b13 0%, #090807 72%)",
            overflow: "hidden",
          }}
        >
          <PerfumeViewer
            ref={viewerRef}
            product={previewProduct}
            sprayKey={sprayKey}
            capRemoved={capOpen}
            isSwinging={isSwinging}
            lightingMode="atelier"
            showDust
            onSpray={handleBottleInteract}
          />
        </div>

        <div
          style={{
            marginTop: "14px",
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => viewerRef.current?.zoomBy(-0.6)}
            >
              <ZoomIn size={13} /> Zoom In
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => viewerRef.current?.zoomBy(0.6)}
            >
              <ZoomOut size={13} /> Zoom Out
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                viewerRef.current?.resetView();
                resetInteraction();
              }}
            >
              <RotateCcw size={13} /> Reset Camera
            </button>
          </div>
          {modelType !== "IMAGE" && (
            <button
              type="button"
              className={styles.primaryBtn}
              style={{ height: "34px", padding: "0 16px" }}
              onClick={handleBottleInteract}
            >
              Test Cap / Spray
            </button>
          )}
        </div>

        {modelType === "IMAGE" && mainImage && (
          <div style={{ marginTop: "12px", fontSize: "11px", color: "#9c9180" }}>
            Previewing image fallback: {resolveAssetUrl(mainImage)}
          </div>
        )}
      </div>
    </form>
  );
}
