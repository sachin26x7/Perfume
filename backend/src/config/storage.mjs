import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { env } from "./env.mjs";
import { HttpError } from "../utils/httpError.mjs";

const ALLOWED_IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const ALLOWED_MODEL_EXT = new Set([".glb", ".gltf"]);
const ALLOWED_ASSET_EXT = new Set([".bin", ".png", ".jpg", ".jpeg", ".webp"]);

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_MODEL_BYTES = 35 * 1024 * 1024;

export function saveUploadedFile({ filename, buffer, kind }) {
  const ext = path.extname(filename || "").toLowerCase();

  let subDir = "images";
  let maxBytes = MAX_IMAGE_BYTES;

  if (kind === "model") {
    if (!ALLOWED_MODEL_EXT.has(ext)) {
      throw new HttpError(400, "Invalid 3D model format. Upload a .glb or .gltf file.");
    }
    subDir = "models";
    maxBytes = MAX_MODEL_BYTES;
  } else if (kind === "model-resource") {
    if (!ALLOWED_ASSET_EXT.has(ext)) {
      throw new HttpError(400, "Unsupported model companion resource.");
    }
    subDir = "models";
    maxBytes = MAX_MODEL_BYTES;
  } else {
    if (!ALLOWED_IMAGE_EXT.has(ext)) {
      throw new HttpError(400, "Invalid image format. Allowed: PNG, JPG, JPEG, WEBP.");
    }
  }

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new HttpError(400, "Uploaded file is empty.");
  }
  if (buffer.length > maxBytes) {
    throw new HttpError(413, `File exceeds maximum size limit (${Math.round(maxBytes / (1024 * 1024))} MB).`);
  }

  // Validate GLB binary magic header ('glTF' 0x46546C67)
  if (kind === "model" && ext === ".glb") {
    if (buffer.length < 12 || buffer.toString("ascii", 0, 4) !== "glTF") {
      throw new HttpError(400, "Invalid GLB file: missing binary glTF header.");
    }
  }
  if (kind === "model" && ext === ".gltf") {
    try {
      const parsed = JSON.parse(buffer.toString("utf8"));
      if (!parsed || typeof parsed !== "object" || !parsed.asset) {
        throw new Error("missing asset");
      }
    } catch {
      throw new HttpError(400, "Invalid GLTF JSON structure.");
    }
  }

  const safeStem = (path.basename(filename, ext) || "asset")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  const uniqueName = `${safeStem || "asset"}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
  const targetDir = path.join(env.uploadDir, subDir);
  fs.mkdirSync(targetDir, { recursive: true });
  const targetPath = path.join(targetDir, uniqueName);
  fs.writeFileSync(targetPath, buffer);

  const relativePath = `/uploads/${subDir}/${uniqueName}`;
  const publicUrl =
    env.storageProvider === "s3" && env.s3PublicBaseUrl
      ? `${env.s3PublicBaseUrl.replace(/\/$/, "")}/${subDir}/${uniqueName}`
      : `${env.publicBackendUrl.replace(/\/$/, "")}${relativePath}`;

  return {
    provider: env.storageProvider,
    relativePath,
    url: relativePath,
    absoluteUrl: publicUrl,
    filename: uniqueName,
    size: buffer.length,
    ext,
  };
}

export function resolveLocalUploadPath(requestPath) {
  if (!requestPath.startsWith("/uploads/")) return null;
  const rel = requestPath.slice("/uploads/".length);
  const resolved = path.resolve(env.uploadDir, rel);
  const rootResolved = path.resolve(env.uploadDir);
  if (!resolved.startsWith(rootResolved + path.sep) && resolved !== rootResolved) {
    return null;
  }
  return resolved;
}
