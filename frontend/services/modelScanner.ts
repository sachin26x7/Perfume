import fs from "node:fs";
import path from "node:path";

export function listAvailableGlbModels(): string[] {
  const models: string[] = [];

  const publicDir = path.resolve(process.cwd(), "public", "models");
  if (fs.existsSync(publicDir)) {
    for (const file of fs.readdirSync(publicDir)) {
      if (file.endsWith(".glb") || file.endsWith(".gltf")) {
        models.push(`/models/${file}`);
      }
    }
  }

  const backendUploadDir = path.resolve(process.cwd(), "..", "backend", "uploads", "models");
  if (fs.existsSync(backendUploadDir)) {
    for (const file of fs.readdirSync(backendUploadDir)) {
      if (file.endsWith(".glb") || file.endsWith(".gltf")) {
        const candidate = `/uploads/models/${file}`;
        if (!models.includes(`/models/${file}`)) {
          models.push(candidate);
        }
      }
    }
  }

  return models.sort();
}
