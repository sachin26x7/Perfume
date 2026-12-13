import * as THREE from "three";
import type { PerfumeProduct, ProceduralModelConfiguration } from "@/services/types";

export function buildProceduralBottleGroup(product: PerfumeProduct): THREE.Group {
  const cfg: ProceduralModelConfiguration = product.modelConfiguration || {
    bottleShape: "rectangle",
    bottleColor: "#e8dec8",
    glassType: "clear",
    liquidColor: product.mistTint || "#e2b26e",
    capStyle: "cylinder",
    capColor: product.accentColor || "#cfa660",
    labelText: product.name,
    brandName: product.brand,
  };

  const root = new THREE.Group();
  root.name = "procedural_bottle_root";

  const glassOpacity =
    cfg.glassType === "lacquered"
      ? 1
      : cfg.glassType === "smoked"
        ? 0.84
        : cfg.glassType === "frosted"
          ? 0.92
          : 0.72;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.bottleColor || "#f3ead9"),
    metalness: cfg.glassType === "lacquered" ? 0.25 : 0.04,
    roughness: cfg.glassType === "frosted" ? 0.38 : cfg.glassType === "lacquered" ? 0.14 : 0.06,
    transmission: cfg.glassType === "lacquered" ? 0 : cfg.glassType === "frosted" ? 0.55 : 0.88,
    thickness: 0.42,
    ior: 1.52,
    opacity: glassOpacity,
    transparent: cfg.glassType !== "lacquered",
    envMapIntensity: 1.75,
  });

  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(cfg.liquidColor || product.mistTint || "#e2b26e"),
    roughness: 0.12,
    metalness: 0.02,
    transmission: 0.65,
    transparent: true,
    opacity: 0.88,
    envMapIntensity: 1.35,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(cfg.capColor || product.accentColor || "#cfa660"),
    metalness: 0.88,
    roughness: 0.22,
    envMapIntensity: 1.8,
  });

  let outerGeo: THREE.BufferGeometry;
  let liquidGeo: THREE.BufferGeometry;
  let labelPos: [number, number, number] = [0, -0.05, 0.44];
  let neckY = 0.88;

  switch (cfg.bottleShape) {
    case "cylinder": {
      outerGeo = new THREE.CylinderGeometry(0.56, 0.54, 1.56, 40);
      liquidGeo = new THREE.CylinderGeometry(0.49, 0.47, 1.26, 36);
      labelPos = [0, -0.04, 0.562];
      neckY = 0.88;
      break;
    }
    case "amphora": {
      const points = [
        new THREE.Vector2(0.01, -0.82),
        new THREE.Vector2(0.42, -0.82),
        new THREE.Vector2(0.56, -0.35),
        new THREE.Vector2(0.44, 0.2),
        new THREE.Vector2(0.24, 0.68),
        new THREE.Vector2(0.18, 0.88),
      ];
      outerGeo = new THREE.LatheGeometry(points, 44);
      const liqPoints = [
        new THREE.Vector2(0.01, -0.72),
        new THREE.Vector2(0.35, -0.72),
        new THREE.Vector2(0.48, -0.32),
        new THREE.Vector2(0.36, 0.16),
        new THREE.Vector2(0.01, 0.16),
      ];
      liquidGeo = new THREE.LatheGeometry(liqPoints, 36);
      labelPos = [0, -0.2, 0.52];
      neckY = 0.94;
      break;
    }
    case "faceted": {
      outerGeo = new THREE.CylinderGeometry(0.62, 0.5, 1.48, 8);
      liquidGeo = new THREE.CylinderGeometry(0.53, 0.42, 1.16, 8);
      labelPos = [0, -0.04, 0.53];
      neckY = 0.84;
      break;
    }
    case "flask": {
      outerGeo = new THREE.CylinderGeometry(0.58, 0.62, 1.32, 32);
      outerGeo.scale(1.18, 1, 0.62);
      liquidGeo = new THREE.CylinderGeometry(0.5, 0.54, 1.02, 28);
      liquidGeo.scale(1.14, 1, 0.56);
      labelPos = [0, -0.04, 0.39];
      neckY = 0.76;
      break;
    }
    case "rectangle":
    default: {
      outerGeo = new THREE.BoxGeometry(1.16, 1.52, 0.78, 2, 2, 2);
      liquidGeo = new THREE.BoxGeometry(0.98, 1.2, 0.62);
      labelPos = [0, -0.04, 0.395];
      neckY = 0.86;
      break;
    }
  }

  const glassBody = new THREE.Mesh(outerGeo, glassMat);
  glassBody.name = "glass_body";
  root.add(glassBody);

  if (cfg.glassType !== "lacquered") {
    const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
    liquidMesh.name = "perfume_liquid";
    liquidMesh.position.y = -0.06;
    root.add(liquidMesh);
  } else {
    liquidGeo.dispose();
  }

  // Front label plane
  const labelMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.78),
    new THREE.MeshStandardMaterial({ color: "#241d15" }),
  );
  labelMesh.name = "label_surface";
  labelMesh.position.set(...labelPos);
  root.add(labelMesh);

  // Metallic collar + atomizer + nozzle tip
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.14, 32), metalMat);
  collar.position.y = neckY - 0.08;
  root.add(collar);

  const atomizerHead = new THREE.Group();
  atomizerHead.name = "atomizer_head";
  atomizerHead.position.y = neckY + 0.09;

  const atomizerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 28), metalMat);
  atomizerHead.add(atomizerBody);

  const nozzleTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: "#191512", roughness: 0.3, metalness: 0.6 }),
  );
  nozzleTip.name = "nozzle_tip";
  nozzleTip.rotation.x = Math.PI / 2;
  nozzleTip.position.set(0, 0.02, 0.145);
  atomizerHead.add(nozzleTip);
  root.add(atomizerHead);

  // Removable Cap Assembly
  const capGroup = new THREE.Group();
  capGroup.name = "cap_assembly";
  capGroup.position.y = neckY + 0.26;

  let capMesh: THREE.Mesh;
  if (cfg.capStyle === "sphere") {
    capMesh = new THREE.Mesh(new THREE.SphereGeometry(0.28, 32, 24), metalMat);
  } else if (cfg.capStyle === "crown") {
    capMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.42, 12), metalMat);
  } else if (cfg.capStyle === "minimal") {
    capMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.46), metalMat);
  } else {
    capMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.42, 32), metalMat);
  }
  capGroup.add(capMesh);
  root.add(capGroup);

  return root;
}
