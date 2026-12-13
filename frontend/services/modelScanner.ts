import fs from "node:fs";
import path from "node:path";
import { PERFUMES } from "@/data/perfumes";

export function listAvailableGlbModels(): string[] {
  const models: string[] = [];

  for (const perfume of PERFUMES) {
    if (perfume.modelPath && !models.includes(perfume.modelPath)) {
      models.push(perfume.modelPath);
    }
  }

  const publicDir = path.resolve(process.cwd(), "public", "models");
  if (fs.existsSync(publicDir)) {
    for (const file of fs.readdirSync(publicDir)) {
      if (file.endsWith(".glb") || file.endsWith(".gltf")) {
        const candidate = `/models/${file}`;
        if (!models.includes(candidate)) {
          models.push(candidate);
        }
      }
    }
  }

  const backendUploadDir = path.resolve(process.cwd(), "..", "backend", "uploads", "models");
  if (fs.existsSync(backendUploadDir)) {
    for (const file of fs.readdirSync(backendUploadDir)) {
      if (file.endsWith(".glb") || file.endsWith(".gltf")) {
        const candidate = `/uploads/models/${file}`;
        if (!models.includes(candidate)) {
          models.push(candidate);
        }
      }
    }
  }

  return models.sort();
}
