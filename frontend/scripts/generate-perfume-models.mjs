import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

// Polyfill FileReader for Node.js so Three.js GLTFExporter can emit binary .glb ArrayBuffers
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class NodeFileReader {
    onloadend = null;
    onload = null;
    onerror = null;
    result = null;
    async readAsArrayBuffer(blob) {
      try {
        this.result = await blob.arrayBuffer();
        this.onloadend?.({ target: this });
        this.onload?.({ target: this });
      } catch (err) {
        this.onerror?.(err);
      }
    }
  };
}

const OUT_DIR = path.resolve(process.cwd(), "public", "models");
fs.mkdirSync(OUT_DIR, { recursive: true });

function roundedRectShape(width, height, radius) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw * 0.48, hh * 0.48);
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function octagonalShape(width, height, chamfer) {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const c = chamfer;
  shape.moveTo(-hw + c, -hh);
  shape.lineTo(hw - c, -hh);
  shape.lineTo(hw, -hh + c);
  shape.lineTo(hw, hh - c);
  shape.lineTo(hw - c, hh);
  shape.lineTo(-hw + c, hh);
  shape.lineTo(-hw, hh - c);
  shape.lineTo(-hw, -hh + c);
  shape.closePath();
  return shape;
}

function centeredExtrude(shape, depth, bevelThickness, bevelSize, bevelSegments = 5) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 24,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeGlassMaterial({
  color = "#faf6ef",
  transmission = 0.94,
  roughness = 0.03,
  ior = 1.52,
  thickness = 0.75,
  attenuationColor = color,
  attenuationDistance = 2.4,
}) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: 0,
    roughness,
    transmission,
    ior,
    thickness,
    clearcoat: 1,
    clearcoatRoughness: Math.max(0.02, roughness * 0.6),
    attenuationColor: new THREE.Color(attenuationColor),
    attenuationDistance,
    reflectivity: 1,
  });
}

function makeLiquidMaterial(color, sheenColor = "#fff2d6") {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    emissive: new THREE.Color(color).multiplyScalar(0.28),
    emissiveIntensity: 0.48,
    roughness: 0.07,
    metalness: 0.04,
    clearcoat: 0.9,
    clearcoatRoughness: 0.04,
    sheen: 0.35,
    sheenColor: new THREE.Color(sheenColor),
  });
}

function makeMetalMaterial(color, roughness = 0.18, metalness = 0.94) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    metalness,
    roughness,
  });
}

function makeLacquerMaterial(color, roughness = 0.14) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: 0.15,
    roughness,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
  });
}

function addAtomizerAssembly(
  root,
  {
    collarY,
    collarRadius = 0.18,
    collarHeight = 0.14,
    atomizerY,
    atomizerRadius = 0.145,
    atomizerHeight = 0.19,
    metalColor = "#d4b06b",
    nozzleZ = 0.145,
    nozzleYOffset = 0.01,
    dipTubeBottomY = -0.68,
    dipTubeCurveX = 0.06,
  },
) {
  const metalMat = makeMetalMaterial(metalColor, 0.17, 0.95);
  const brightMetalMat = makeMetalMaterial(
    new THREE.Color(metalColor).lerp(new THREE.Color("#ffffff"), 0.25).getStyle(),
    0.13,
    0.96,
  );
  const orificeMat = makeMetalMaterial("#120f0c", 0.35, 0.6);

  // Dip tube
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, collarY - 0.02, 0),
    new THREE.Vector3(dipTubeCurveX * 0.2, collarY * 0.4, 0.004),
    new THREE.Vector3(dipTubeCurveX * 0.6, -0.1, 0.01),
    new THREE.Vector3(dipTubeCurveX, dipTubeBottomY, 0.018),
  ]);
  const dipGeo = new THREE.TubeGeometry(curve, 24, 0.014, 12, false);
  const dipMesh = new THREE.Mesh(
    dipGeo,
    makeMetalMaterial("#ece4d7", 0.16, 0.42),
  );
  dipMesh.name = "dip_tube";
  root.add(dipMesh);

  // Collar group
  const collarGroup = new THREE.Group();
  collarGroup.name = "collar";
  collarGroup.position.set(0, collarY, 0);

  const flange = new THREE.Mesh(
    new THREE.CylinderGeometry(collarRadius * 1.06, collarRadius * 1.18, collarHeight * 0.34, 48),
    metalMat,
  );
  flange.position.y = -collarHeight * 0.33;
  collarGroup.add(flange);

  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(collarRadius * 0.94, collarRadius * 1.02, collarHeight * 0.68, 48),
    metalMat,
  );
  sleeve.position.y = collarHeight * 0.1;
  collarGroup.add(sleeve);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(collarRadius * 0.84, collarRadius * 0.94, collarHeight * 0.16, 48),
    brightMetalMat,
  );
  rim.position.y = collarHeight * 0.48;
  collarGroup.add(rim);

  root.add(collarGroup);

  // Atomizer button group
  const atomizer = new THREE.Group();
  atomizer.name = "atomizer_head";
  atomizer.position.set(0, atomizerY, 0);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(atomizerRadius, atomizerRadius * 1.02, atomizerHeight, 48),
    metalMat,
  );
  atomizer.add(body);

  const topBevel = new THREE.Mesh(
    new THREE.CylinderGeometry(atomizerRadius * 0.86, atomizerRadius, 0.022, 48),
    brightMetalMat,
  );
  topBevel.position.y = atomizerHeight / 2 + 0.011;
  atomizer.add(topBevel);

  const pressPad = new THREE.Mesh(
    new THREE.CylinderGeometry(atomizerRadius * 0.74, atomizerRadius * 0.74, 0.008, 48),
    makeMetalMaterial(metalColor, 0.34, 0.88),
  );
  pressPad.position.y = atomizerHeight / 2 + 0.022;
  atomizer.add(pressPad);

  const bezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.022, 28),
    brightMetalMat,
  );
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, nozzleYOffset, nozzleZ);
  atomizer.add(bezel);

  const orifice = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.017, 0.012, 24),
    orificeMat,
  );
  orifice.rotation.x = Math.PI / 2;
  orifice.position.set(0, nozzleYOffset, nozzleZ + 0.008);
  atomizer.add(orifice);

  const nozzleTip = new THREE.Object3D();
  nozzleTip.name = "nozzle_tip";
  nozzleTip.position.set(0, nozzleYOffset, nozzleZ + 0.02);
  atomizer.add(nozzleTip);

  root.add(atomizer);
}

function addFlatLabel(root, width, height, x, y, z) {
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshStandardMaterial({
      color: "#15120f",
      roughness: 0.65,
      metalness: 0.15,
    }),
  );
  label.name = "label_surface";
  label.position.set(x, y, z);
  root.add(label);
}

function addCurvedLabel(root, radius, height, y, thetaLength = 1.05) {
  const geo = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    36,
    1,
    true,
    -thetaLength / 2,
    thetaLength,
  );
  const label = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.35,
      metalness: 0.2,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    }),
  );
  label.name = "label_surface";
  label.position.set(0, y, 0);
  root.add(label);
}

// 1. Dior Sauvage — Heavy tapered smoky-indigo cylinder + ribbed black magnetic cap
function buildDiorSauvage() {
  const root = new THREE.Group();
  root.name = "dior_sauvage";

  const glassProfile = [
    new THREE.Vector2(0.0, -0.94),
    new THREE.Vector2(0.42, -0.94),
    new THREE.Vector2(0.49, -0.89),
    new THREE.Vector2(0.5, -0.78),
    new THREE.Vector2(0.515, 0.45),
    new THREE.Vector2(0.47, 0.64),
    new THREE.Vector2(0.28, 0.74),
    new THREE.Vector2(0.22, 0.8),
    new THREE.Vector2(0.0, 0.8),
  ];
  const glassMesh = new THREE.Mesh(
    new THREE.LatheGeometry(glassProfile, 64),
    makeGlassMaterial({
      color: "#1c263b",
      transmission: 0.76,
      thickness: 0.95,
      ior: 1.53,
      roughness: 0.03,
      attenuationColor: "#141d30",
      attenuationDistance: 1.6,
    }),
  );
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  const liquidProfile = [
    new THREE.Vector2(0.0, -0.66),
    new THREE.Vector2(0.39, -0.66),
    new THREE.Vector2(0.415, -0.58),
    new THREE.Vector2(0.425, 0.4),
    new THREE.Vector2(0.39, 0.48),
    new THREE.Vector2(0.0, 0.48),
  ];
  const liquid = new THREE.Mesh(
    new THREE.LatheGeometry(liquidProfile, 48),
    makeLiquidMaterial("#4c5d78", "#b9c9e2"),
  );
  liquid.name = "liquid_core";
  root.add(liquid);

  addAtomizerAssembly(root, {
    collarY: 0.86,
    collarRadius: 0.19,
    atomizerY: 1.03,
    atomizerRadius: 0.15,
    metalColor: "#2e323b",
    nozzleZ: 0.15,
    dipTubeBottomY: -0.64,
    dipTubeCurveX: 0.04,
  });

  // Ribbed dark magnetic cap
  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 1.07, 0);
  const capBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275, 0.28, 0.56, 48),
    makeLacquerMaterial("#111318", 0.16),
  );
  cap.add(capBody);
  for (let i = 0; i < 20; i += 1) {
    const angle = (i / 20) * Math.PI * 2;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.016, 0.52, 0.022),
      makeLacquerMaterial("#1a1d24", 0.25),
    );
    rib.position.set(Math.sin(angle) * 0.276, 0, Math.cos(angle) * 0.276);
    rib.rotation.y = angle;
    cap.add(rib);
  }
  const cdRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.012, 16, 40),
    makeMetalMaterial("#c7ccd6", 0.18, 0.94),
  );
  cdRing.rotation.x = Math.PI / 2;
  cdRing.position.y = 0.282;
  cap.add(cdRing);
  root.add(cap);

  addCurvedLabel(root, 0.517, 0.62, -0.06, 1.08);
  return root;
}

// 2. Dior J'adore — Iconic amphora teardrop glass + Maasai gold neck rings + crystal pearl stopper
function buildDiorJadore() {
  const root = new THREE.Group();
  root.name = "dior_jadore";

  const amphoraProfile = [
    new THREE.Vector2(0.0, -0.96),
    new THREE.Vector2(0.24, -0.96),
    new THREE.Vector2(0.37, -0.88),
    new THREE.Vector2(0.51, -0.66),
    new THREE.Vector2(0.56, -0.4),
    new THREE.Vector2(0.52, -0.14),
    new THREE.Vector2(0.36, 0.14),
    new THREE.Vector2(0.21, 0.36),
    new THREE.Vector2(0.15, 0.54),
    new THREE.Vector2(0.14, 0.72),
    new THREE.Vector2(0.0, 0.72),
  ];
  const glassMesh = new THREE.Mesh(
    new THREE.LatheGeometry(amphoraProfile, 64),
    makeGlassMaterial({
      color: "#fff9ef",
      transmission: 0.96,
      thickness: 0.7,
      ior: 1.52,
      roughness: 0.02,
      attenuationColor: "#f7e3bd",
      attenuationDistance: 2.6,
    }),
  );
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  const liquidProfile = [
    new THREE.Vector2(0.0, -0.78),
    new THREE.Vector2(0.33, -0.76),
    new THREE.Vector2(0.45, -0.58),
    new THREE.Vector2(0.48, -0.38),
    new THREE.Vector2(0.44, -0.15),
    new THREE.Vector2(0.31, 0.08),
    new THREE.Vector2(0.22, 0.22),
    new THREE.Vector2(0.0, 0.22),
  ];
  const liquid = new THREE.Mesh(
    new THREE.LatheGeometry(liquidProfile, 48),
    makeLiquidMaterial("#df9d3c", "#ffe6aa"),
  );
  liquid.name = "liquid_core";
  root.add(liquid);

  // Maasai gold neck rings
  const collarGroup = new THREE.Group();
  collarGroup.name = "collar";
  const goldMat = makeMetalMaterial("#dfb86b", 0.15, 0.96);
  for (let i = 0; i < 8; i += 1) {
    const t = i / 7;
    const y = 0.38 + t * 0.42;
    const r = THREE.MathUtils.lerp(0.215, 0.148, t);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.024, 16, 48),
      goldMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    collarGroup.add(ring);
  }
  root.add(collarGroup);

  addAtomizerAssembly(root, {
    collarY: 0.82,
    collarRadius: 0.145,
    collarHeight: 0.08,
    atomizerY: 0.96,
    atomizerRadius: 0.115,
    atomizerHeight: 0.15,
    metalColor: "#e2bc72",
    nozzleZ: 0.116,
    dipTubeBottomY: -0.74,
    dipTubeCurveX: 0.04,
  });

  // Crystal & gold pearl orb stopper cap
  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 1.12, 0);
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.185, 48, 36),
    makeGlassMaterial({
      color: "#fff8eb",
      transmission: 0.95,
      thickness: 0.45,
      ior: 1.54,
      roughness: 0.02,
      attenuationColor: "#f3d598",
      attenuationDistance: 1.8,
    }),
  );
  orb.position.y = 0.08;
  cap.add(orb);
  const innerPearl = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 32, 24),
    goldMat,
  );
  innerPearl.position.y = 0.08;
  cap.add(innerPearl);
  const capStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.155, 0.18, 40),
    goldMat,
  );
  capStem.position.y = -0.14;
  cap.add(capStem);
  root.add(cap);

  addCurvedLabel(root, 0.562, 0.34, -0.38, 0.95);
  return root;
}

// 3. Chanel No. 5 — Emerald-cut rectangular crystal block + Place Vendome faceted stopper
function buildChanelNo5() {
  const root = new THREE.Group();
  root.name = "chanel_no5";

  const glassMesh = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.16, 1.48, 0.08), 0.56, 0.05, 0.05, 5),
    makeGlassMaterial({
      color: "#fcf8f0",
      transmission: 0.96,
      thickness: 0.8,
      ior: 1.52,
      roughness: 0.022,
      attenuationColor: "#f7e8cb",
      attenuationDistance: 2.8,
    }),
  );
  glassMesh.position.y = -0.14;
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.96, 1.12, 0.05), 0.38, 0.03, 0.03, 4),
    makeLiquidMaterial("#d99a38", "#ffe4a8"),
  );
  liquid.position.y = -0.16;
  liquid.name = "liquid_core";
  root.add(liquid);

  // Glass neck shoulder
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.21, 0.24, 0.16, 48),
    makeGlassMaterial({ color: "#faf5eb", transmission: 0.94, thickness: 0.35 }),
  );
  neck.position.y = 0.72;
  root.add(neck);

  addAtomizerAssembly(root, {
    collarY: 0.84,
    collarRadius: 0.18,
    collarHeight: 0.12,
    atomizerY: 0.99,
    atomizerRadius: 0.14,
    atomizerHeight: 0.16,
    metalColor: "#d9b977",
    nozzleZ: 0.14,
    dipTubeBottomY: -0.7,
    dipTubeCurveX: 0.06,
  });

  // Place Vendome octagonal emerald-cut crystal cap
  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 1.12, 0);
  const crystalCap = new THREE.Mesh(
    centeredExtrude(octagonalShape(0.62, 0.52, 0.14), 0.44, 0.07, 0.07, 2),
    makeGlassMaterial({
      color: "#ffffff",
      transmission: 0.96,
      thickness: 0.55,
      ior: 1.55,
      roughness: 0.02,
    }),
  );
  crystalCap.position.y = 0.08;
  cap.add(crystalCap);
  const innerStopper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.19, 0.24, 36),
    makeGlassMaterial({ color: "#f6efe2", transmission: 0.88, roughness: 0.08 }),
  );
  innerStopper.position.y = -0.14;
  cap.add(innerStopper);
  root.add(cap);

  // Signature white square label
  addFlatLabel(root, 0.74, 0.76, 0, -0.12, 0.335);
  return root;
}

// 4. Bleu de Chanel — Architectural deep midnight-blue heavy square block + magnetic cap
function buildBleuDeChanel() {
  const root = new THREE.Group();
  root.name = "bleu_de_chanel";

  const glassMesh = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.14, 1.46, 0.045), 0.54, 0.035, 0.035, 4),
    makeGlassMaterial({
      color: "#0e192c",
      transmission: 0.68,
      thickness: 1.0,
      ior: 1.54,
      roughness: 0.028,
      attenuationColor: "#0a1324",
      attenuationDistance: 1.3,
    }),
  );
  glassMesh.position.y = -0.14;
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.92, 1.06, 0.03), 0.36, 0.02, 0.02, 3),
    makeLiquidMaterial("#182b4a", "#5f82b8"),
  );
  liquid.position.y = -0.16;
  liquid.name = "liquid_core";
  root.add(liquid);

  addAtomizerAssembly(root, {
    collarY: 0.72,
    collarRadius: 0.2,
    collarHeight: 0.13,
    atomizerY: 0.88,
    atomizerRadius: 0.155,
    atomizerHeight: 0.17,
    metalColor: "#262b36",
    nozzleZ: 0.155,
    dipTubeBottomY: -0.68,
    dipTubeCurveX: 0.04,
  });

  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 0.94, 0);
  const capCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.295, 0.3, 0.54, 48),
    makeLacquerMaterial("#0c121e", 0.13),
  );
  cap.add(capCyl);
  const capRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.295, 0.025, 48),
    makeMetalMaterial("#c9d0db", 0.16, 0.94),
  );
  capRing.position.y = 0.275;
  cap.add(capRing);
  root.add(cap);

  addFlatLabel(root, 0.82, 0.68, 0, -0.1, 0.312);
  return root;
}

// 5. Gucci Guilty — Brushed champagne-gold metallic armor flask + central smoked glass window
function buildGucciGuilty() {
  const root = new THREE.Group();
  root.name = "gucci_guilty";

  const champagneGold = makeMetalMaterial("#cfb07a", 0.22, 0.94);

  // Outer metallic/tinted sculpted chassis
  const chassis = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.12, 1.46, 0.22), 0.44, 0.055, 0.055, 6),
    champagneGold,
  );
  chassis.position.y = -0.14;
  chassis.name = "bottle_glass";
  root.add(chassis);

  // Front smoked glass window showing golden liquid inside
  const windowGlass = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.82, 0.98, 0.12), 0.48, 0.025, 0.025, 4),
    makeGlassMaterial({
      color: "#c69754",
      transmission: 0.85,
      thickness: 0.45,
      ior: 1.5,
      roughness: 0.04,
      attenuationColor: "#9c6d2c",
      attenuationDistance: 1.5,
    }),
  );
  windowGlass.position.y = -0.18;
  root.add(windowGlass);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.7, 0.82, 0.09), 0.3, 0.02, 0.02, 3),
    makeLiquidMaterial("#cf8e34", "#ffe09a"),
  );
  liquid.position.y = -0.2;
  liquid.name = "liquid_core";
  root.add(liquid);

  addAtomizerAssembly(root, {
    collarY: 0.72,
    collarRadius: 0.19,
    collarHeight: 0.12,
    atomizerY: 0.88,
    atomizerRadius: 0.15,
    atomizerHeight: 0.17,
    metalColor: "#d6b87f",
    nozzleZ: 0.15,
    dipTubeBottomY: -0.62,
    dipTubeCurveX: 0.03,
  });

  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 0.93, 0);
  const capMesh = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.72, 0.48, 0.14), 0.34, 0.04, 0.04, 5),
    champagneGold,
  );
  cap.add(capMesh);
  root.add(cap);

  addFlatLabel(root, 0.68, 0.56, 0, -0.16, 0.275);
  return root;
}

// 6. Versace Eros — Sculpted turquoise-teal glass + Greek key frame + gold Medusa crest
function buildVersaceEros() {
  const root = new THREE.Group();
  root.name = "versace_eros";

  const glassMesh = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.18, 1.44, 0.1), 0.52, 0.05, 0.05, 4),
    makeGlassMaterial({
      color: "#127d8b",
      transmission: 0.8,
      thickness: 0.8,
      ior: 1.52,
      roughness: 0.04,
      attenuationColor: "#0a5763",
      attenuationDistance: 1.5,
    }),
  );
  glassMesh.position.y = -0.14;
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  // Sculpted perimeter relief frame
  const reliefFrame = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.06, 1.32, 0.07), 0.56, 0.018, 0.018, 3),
    makeGlassMaterial({
      color: "#1a95a4",
      transmission: 0.72,
      thickness: 0.3,
      roughness: 0.12,
    }),
  );
  reliefFrame.position.y = -0.14;
  root.add(reliefFrame);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.88, 1.04, 0.05), 0.34, 0.02, 0.02, 3),
    makeLiquidMaterial("#1a8f9c", "#8be9f5"),
  );
  liquid.position.y = -0.16;
  liquid.name = "liquid_core";
  root.add(liquid);

  // Raised gold medallion crest
  const goldMat = makeMetalMaterial("#dbb25e", 0.18, 0.95);
  const medallion = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.26, 0.04, 48),
    goldMat,
  );
  medallion.rotation.x = Math.PI / 2;
  medallion.position.set(0, 0.08, 0.31);
  root.add(medallion);

  const medallionInner = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.016, 12, 40),
    goldMat,
  );
  medallionInner.position.set(0, 0.08, 0.332);
  root.add(medallionInner);

  addAtomizerAssembly(root, {
    collarY: 0.72,
    collarRadius: 0.21,
    collarHeight: 0.13,
    atomizerY: 0.88,
    atomizerRadius: 0.16,
    atomizerHeight: 0.17,
    metalColor: "#dbb25e",
    nozzleZ: 0.16,
    dipTubeBottomY: -0.66,
    dipTubeCurveX: 0.04,
  });

  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 0.94, 0);
  const capTeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.29, 0.3, 0.42, 48),
    makeLacquerMaterial("#0f6b78", 0.15),
  );
  capTeal.position.y = 0.06;
  cap.add(capTeal);
  const capBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.304, 0.304, 0.11, 48),
    goldMat,
  );
  capBand.position.y = -0.18;
  cap.add(capBand);
  const capCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.28, 0.03, 48),
    goldMat,
  );
  capCrown.position.y = 0.28;
  cap.add(capCrown);
  root.add(cap);

  addFlatLabel(root, 0.78, 0.42, 0, -0.36, 0.308);
  return root;
}

// 7. Versace Bright Crystal — Blush rose crystal flacon + oversized faceted diamond gem cap
function buildVersaceBrightCrystal() {
  const root = new THREE.Group();
  root.name = "versace_bright_crystal";

  const glassMesh = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.16, 1.24, 0.12), 0.5, 0.055, 0.055, 5),
    makeGlassMaterial({
      color: "#f8dce4",
      transmission: 0.94,
      thickness: 0.72,
      ior: 1.52,
      roughness: 0.022,
      attenuationColor: "#f3bacb",
      attenuationDistance: 2.2,
    }),
  );
  glassMesh.position.y = -0.26;
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.95, 0.92, 0.08), 0.34, 0.03, 0.03, 4),
    makeLiquidMaterial("#e49bb0", "#ffdce7"),
  );
  liquid.position.y = -0.28;
  liquid.name = "liquid_core";
  root.add(liquid);

  addAtomizerAssembly(root, {
    collarY: 0.49,
    collarRadius: 0.19,
    collarHeight: 0.12,
    atomizerY: 0.65,
    atomizerRadius: 0.145,
    atomizerHeight: 0.16,
    metalColor: "#e6c7d0",
    nozzleZ: 0.145,
    dipTubeBottomY: -0.72,
    dipTubeCurveX: 0.04,
  });

  // Oversized multi-faceted crystal diamond cap
  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 0.85, 0);
  const gemMat = makeGlassMaterial({
    color: "#ffffff",
    transmission: 0.97,
    thickness: 0.65,
    ior: 1.58,
    roughness: 0.015,
    attenuationColor: "#fcebf0",
    attenuationDistance: 2.8,
  });
  const gemBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.25, 0.34, 8),
    gemMat,
  );
  gemBase.position.y = -0.05;
  cap.add(gemBase);
  const gemCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.42, 0.26, 8),
    gemMat,
  );
  gemCrown.position.y = 0.25;
  cap.add(gemCrown);
  root.add(cap);

  addFlatLabel(root, 0.72, 0.5, 0, -0.24, 0.312);
  return root;
}

// 8. YSL Y Eau de Parfum — Sharp dark smoked glass block + iconic metallic silver 'Y' inlay
function buildYslY() {
  const root = new THREE.Group();
  root.name = "ysl_y_edp";

  const glassMesh = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.12, 1.5, 0.03), 0.56, 0.025, 0.025, 3),
    makeGlassMaterial({
      color: "#22262d",
      transmission: 0.78,
      thickness: 0.9,
      ior: 1.52,
      roughness: 0.025,
      attenuationColor: "#14181e",
      attenuationDistance: 1.6,
    }),
  );
  glassMesh.position.y = -0.14;
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.92, 1.12, 0.02), 0.38, 0.015, 0.015, 2),
    makeLiquidMaterial("#4c5a6b", "#b2c2d6"),
  );
  liquid.position.y = -0.16;
  liquid.name = "liquid_core";
  root.add(liquid);

  // Signature brushed-silver Y structural inlay wrapping front-right corner
  const silverMat = makeMetalMaterial("#d6dce3", 0.16, 0.96);
  const yStem = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.58), silverMat);
  yStem.position.set(0.32, -0.46, 0);
  root.add(yStem);
  const yArmLeft = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.54, 0.58), silverMat);
  yArmLeft.position.set(0.16, 0.1, 0);
  yArmLeft.rotation.z = 0.56;
  root.add(yArmLeft);
  const yArmRight = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.54, 0.58), silverMat);
  yArmRight.position.set(0.45, 0.1, 0);
  yArmRight.rotation.z = -0.45;
  root.add(yArmRight);

  addAtomizerAssembly(root, {
    collarY: 0.72,
    collarRadius: 0.19,
    collarHeight: 0.12,
    atomizerY: 0.88,
    atomizerRadius: 0.15,
    atomizerHeight: 0.17,
    metalColor: "#cfd5dd",
    nozzleZ: 0.15,
    dipTubeBottomY: -0.68,
    dipTubeCurveX: 0.03,
  });

  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 0.94, 0);
  const capMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.29, 0.54, 48),
    makeLacquerMaterial("#131518", 0.2),
  );
  cap.add(capMesh);
  root.add(cap);

  addFlatLabel(root, 0.62, 0.62, -0.14, -0.12, 0.308);
  return root;
}

// 9. Giorgio Armani Acqua di Giò — Frosted sea-glass ergonomic flacon + matte dark cap
function buildAcquaDiGio() {
  const root = new THREE.Group();
  root.name = "acqua_di_gio";

  const glassMesh = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.16, 1.48, 0.16), 0.54, 0.06, 0.06, 6),
    makeGlassMaterial({
      color: "#e6eeeb",
      transmission: 0.86,
      thickness: 0.75,
      ior: 1.48,
      roughness: 0.38,
      attenuationColor: "#cce0da",
      attenuationDistance: 2.2,
    }),
  );
  glassMesh.position.y = -0.14;
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.92, 1.1, 0.12), 0.34, 0.03, 0.03, 4),
    makeLiquidMaterial("#bdd4cd", "#eefaf6"),
  );
  liquid.position.y = -0.16;
  liquid.name = "liquid_core";
  root.add(liquid);

  addAtomizerAssembly(root, {
    collarY: 0.74,
    collarRadius: 0.19,
    collarHeight: 0.12,
    atomizerY: 0.9,
    atomizerRadius: 0.15,
    atomizerHeight: 0.17,
    metalColor: "#c8ced1",
    nozzleZ: 0.15,
    dipTubeBottomY: -0.68,
    dipTubeCurveX: 0.04,
  });

  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 0.96, 0);
  const capMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.26, 0.46, 48),
    makeLacquerMaterial("#26292d", 0.45),
  );
  cap.add(capMesh);
  root.add(cap);

  addFlatLabel(root, 0.76, 0.64, 0, -0.06, 0.335);
  return root;
}

// 10. Paco Rabanne 1 Million — Chamfered solid gold bullion ingot + recessed dark glass back
function buildOneMillion() {
  const root = new THREE.Group();
  root.name = "paco_rabanne_1_million";

  // Dark amber glass rear casing
  const glassRear = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.06, 1.76, 0.1), 0.36, 0.035, 0.035, 4),
    makeGlassMaterial({
      color: "#3d2710",
      transmission: 0.7,
      thickness: 0.65,
      ior: 1.52,
      roughness: 0.04,
      attenuationColor: "#261607",
      attenuationDistance: 1.2,
    }),
  );
  glassRear.position.set(0, 0.04, -0.08);
  glassRear.name = "bottle_glass";
  root.add(glassRear);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.88, 1.38, 0.06), 0.22, 0.02, 0.02, 3),
    makeLiquidMaterial("#c6781f", "#ffd17a"),
  );
  liquid.position.set(0, 0.02, -0.08);
  liquid.name = "liquid_core";
  root.add(liquid);

  // Iconic sloped gold bullion ingot front plate
  const goldMat = makeMetalMaterial("#e4bb5e", 0.13, 0.97);
  const ingotFront = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.08, 1.8, 0.08), 0.24, 0.075, 0.075, 4),
    goldMat,
  );
  ingotFront.position.set(0, 0.04, 0.1);
  root.add(ingotFront);

  // Recessed top spray button integrated into the gold ingot
  addAtomizerAssembly(root, {
    collarY: 0.98,
    collarRadius: 0.17,
    collarHeight: 0.06,
    atomizerY: 1.07,
    atomizerRadius: 0.14,
    atomizerHeight: 0.12,
    metalColor: "#ebc76d",
    nozzleZ: 0.145,
    nozzleYOffset: 0.0,
    dipTubeBottomY: -0.68,
    dipTubeCurveX: 0.02,
  });

  // Stamped gold face label
  addFlatLabel(root, 0.8, 1.26, 0, 0.02, 0.298);
  return root;
}

// 11. Jean Paul Gaultier Le Male — Sculpted torso silhouette + sailor stripes + silver collar & trigger
function buildJpgLeMale() {
  const root = new THREE.Group();
  root.name = "jpg_le_male";

  // Lathe profile shaped as athletic torso (broad shoulders, tapered waist, hips)
  const torsoProfile = [
    new THREE.Vector2(0.0, -0.94),
    new THREE.Vector2(0.38, -0.94),
    new THREE.Vector2(0.45, -0.82),
    new THREE.Vector2(0.47, -0.58),
    new THREE.Vector2(0.42, -0.32),
    new THREE.Vector2(0.39, -0.1),
    new THREE.Vector2(0.47, 0.18),
    new THREE.Vector2(0.55, 0.44),
    new THREE.Vector2(0.44, 0.64),
    new THREE.Vector2(0.22, 0.74),
    new THREE.Vector2(0.18, 0.82),
    new THREE.Vector2(0.0, 0.82),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoProfile, 64);
  torsoGeo.scale(1.08, 1, 0.72); // Sculpted elliptical chest/back depth
  torsoGeo.computeVertexNormals();

  const glassMesh = new THREE.Mesh(
    torsoGeo,
    makeGlassMaterial({
      color: "#226f7d",
      transmission: 0.78,
      thickness: 0.85,
      ior: 1.5,
      roughness: 0.24,
      attenuationColor: "#145361",
      attenuationDistance: 1.4,
    }),
  );
  glassMesh.name = "bottle_glass";
  root.add(glassMesh);

  // Horizontal sailor stripes along the torso
  const stripeMat = makeGlassMaterial({
    color: "#8cd5e0",
    transmission: 0.88,
    roughness: 0.06,
    thickness: 0.15,
  });
  for (let i = 0; i < 6; i += 1) {
    const y = -0.52 + i * 0.19;
    const radiusScale = i >= 4 ? 0.5 : i === 2 ? 0.39 : 0.44;
    const stripe = new THREE.Mesh(
      new THREE.TorusGeometry(radiusScale, 0.022, 12, 48),
      stripeMat,
    );
    stripe.rotation.x = Math.PI / 2;
    stripe.scale.set(1.09, 0.73, 1);
    stripe.position.y = y;
    root.add(stripe);
  }

  const liquidGeo = new THREE.LatheGeometry(torsoProfile.slice(0, -3), 48);
  liquidGeo.scale(0.88, 0.84, 0.56);
  liquidGeo.computeVertexNormals();
  const liquid = new THREE.Mesh(
    liquidGeo,
    makeLiquidMaterial("#1e7e8c", "#95eef7"),
  );
  liquid.position.y = -0.06;
  liquid.name = "liquid_core";
  root.add(liquid);

  addAtomizerAssembly(root, {
    collarY: 0.86,
    collarRadius: 0.185,
    collarHeight: 0.16,
    atomizerY: 1.05,
    atomizerRadius: 0.145,
    atomizerHeight: 0.21,
    metalColor: "#d3d9e0",
    nozzleZ: 0.146,
    dipTubeBottomY: -0.74,
    dipTubeCurveX: 0.02,
  });

  // Signature safety clip collar ring on exposed atomizer
  const clip = new THREE.Group();
  clip.name = "cap_assembly";
  const clipRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.165, 0.016, 12, 40),
    makeMetalMaterial("#e0e6ed", 0.14, 0.96),
  );
  clipRing.rotation.x = Math.PI / 2;
  clipRing.position.y = 0.96;
  clip.add(clipRing);
  root.add(clip);

  addCurvedLabel(root, 0.42, 0.44, -0.08, 0.88);
  return root;
}

// 12. Tom Ford Oud Wood — Private Blend chess-piece architectural espresso bottle + flared cap + gold plaque
function buildTomFordOudWood() {
  const root = new THREE.Group();
  root.name = "tom_ford_oud_wood";

  // Flared base plinth + upper chess-piece body
  const basePlinth = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.16, 0.28, 0.05), 0.62, 0.035, 0.035, 4),
    makeGlassMaterial({
      color: "#2b1b12",
      transmission: 0.68,
      thickness: 0.95,
      ior: 1.53,
      roughness: 0.03,
      attenuationColor: "#1a0f08",
      attenuationDistance: 1.1,
    }),
  );
  basePlinth.position.y = -0.82;
  root.add(basePlinth);

  const mainBody = new THREE.Mesh(
    centeredExtrude(roundedRectShape(1.06, 1.32, 0.045), 0.54, 0.04, 0.04, 4),
    makeGlassMaterial({
      color: "#2a1a11",
      transmission: 0.72,
      thickness: 0.9,
      ior: 1.53,
      roughness: 0.028,
      attenuationColor: "#1a0f08",
      attenuationDistance: 1.2,
    }),
  );
  mainBody.position.y = -0.08;
  mainBody.name = "bottle_glass";
  root.add(mainBody);

  const liquid = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.86, 1.02, 0.03), 0.36, 0.02, 0.02, 3),
    makeLiquidMaterial("#6b3c1b", "#d69452"),
  );
  liquid.position.y = -0.14;
  liquid.name = "liquid_core";
  root.add(liquid);

  addAtomizerAssembly(root, {
    collarY: 0.68,
    collarRadius: 0.19,
    collarHeight: 0.13,
    atomizerY: 0.85,
    atomizerRadius: 0.15,
    atomizerHeight: 0.18,
    metalColor: "#cfa660",
    nozzleZ: 0.15,
    dipTubeBottomY: -0.7,
    dipTubeCurveX: 0.04,
  });

  // Tall flared chess-pawn espresso cap with gold top bezel
  const cap = new THREE.Group();
  cap.name = "cap_assembly";
  cap.position.set(0, 0.96, 0);
  const capNeck = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.54, 0.34, 0.04), 0.38, 0.025, 0.025, 3),
    makeLacquerMaterial("#1c120c", 0.14),
  );
  capNeck.position.y = -0.06;
  cap.add(capNeck);
  const capCrown = new THREE.Mesh(
    centeredExtrude(roundedRectShape(0.82, 0.24, 0.045), 0.54, 0.03, 0.03, 4),
    makeLacquerMaterial("#1c120c", 0.12),
  );
  capCrown.position.y = 0.2;
  cap.add(capCrown);
  const capGold = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.015, 0.42),
    makeMetalMaterial("#d6b068", 0.16, 0.95),
  );
  capGold.position.y = 0.35;
  cap.add(capGold);
  root.add(cap);

  // Brushed gold rectangular plaque label
  const plaqueBacking = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.84, 0.012),
    makeMetalMaterial("#cfa963", 0.2, 0.92),
  );
  plaqueBacking.position.set(0, -0.08, 0.312);
  root.add(plaqueBacking);

  addFlatLabel(root, 0.74, 0.82, 0, -0.08, 0.32);
  return root;
}

const MODEL_BUILDERS = {
  "dior-sauvage": buildDiorSauvage,
  "dior-jadore": buildDiorJadore,
  "chanel-no5": buildChanelNo5,
  "bleu-de-chanel": buildBleuDeChanel,
  "gucci-guilty": buildGucciGuilty,
  "versace-eros": buildVersaceEros,
  "versace-bright-crystal": buildVersaceBrightCrystal,
  "ysl-y-edp": buildYslY,
  "acqua-di-gio": buildAcquaDiGio,
  "paco-rabanne-1-million": buildOneMillion,
  "jpg-le-male": buildJpgLeMale,
  "tom-ford-oud-wood": buildTomFordOudWood,
};

async function exportAll() {
  const exporter = new GLTFExporter();

  for (const [slug, buildFn] of Object.entries(MODEL_BUILDERS)) {
    const scene = new THREE.Scene();
    const model = buildFn();
    scene.add(model);

    const glbBuffer = await exporter.parseAsync(scene, {
      binary: true,
      onlyVisible: true,
    });

    const outPath = path.join(OUT_DIR, `${slug}.glb`);
    fs.writeFileSync(outPath, Buffer.from(glbBuffer));
    const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
    console.log(`Generated ${slug}.glb (${kb} KB)`);
  }
}

exportAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
