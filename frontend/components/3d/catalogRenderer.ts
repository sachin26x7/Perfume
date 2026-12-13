import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { PerfumeProduct } from "@/data/perfumes";
import { resolveAssetUrl } from "@/services/api";
import { createPerfumeLabelMaps, type GeneratedLabelMaps } from "./LabelTextureFactory";
import { buildProceduralBottleGroup } from "./ProceduralBottleBuilder";

interface SharedResources {
  renderer: THREE.WebGLRenderer;
  envMap: THREE.Texture;
  envRT: THREE.WebGLRenderTarget;
}

let shared: SharedResources | null = null;
const loader = new GLTFLoader();
const modelCache = new Map<string, Promise<THREE.Group>>();

function createStudioEnvironment(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#0c0a08");

  const addPanel = (
    color: string,
    intensity: number,
    scale: [number, number, number],
    pos: [number, number, number],
    lookAtZero = true,
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.scale.set(...scale);
    mesh.position.set(...pos);
    if (lookAtZero) mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  };

  // Match studio softboxes from EnvironmentLighting.tsx
  addPanel("#fff5e2", 3.2, [1.2, 6.4, 1], [-4.2, 0.5, 2.4]);
  addPanel("#e8b86b", 2.9, [1.6, 5.6, 1], [4.1, 0.8, -1.9]);
  addPanel("#fff8ec", 2.0, [5.0, 5.0, 1], [0, 4.9, 0.6]);
  addPanel("#f3e0c2", 1.1, [3.2, 3.2, 1], [0.5, 0.4, 4.8]);

  const envRT = pmrem.fromScene(envScene, 0.04);

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (obj.material instanceof THREE.Material) obj.material.dispose();
    }
  });
  pmrem.dispose();

  return { envMap: envRT.texture, envRT };
}

function isCompactTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.innerWidth < 768 ||
    Boolean(window.matchMedia?.("(pointer: coarse)")?.matches)
  );
}

function getSharedResources(): SharedResources {
  if (shared && shared.renderer.getContext().isContextLost()) {
    try {
      shared.envRT.dispose();
      shared.renderer.dispose();
    } catch {
      // ignore cleanup error after context loss
    }
    shared = null;
  }

  if (!shared) {
    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !isCompactTouchDevice(),
      powerPreference: "high-performance",
    });
    renderer.domElement.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        shared = null;
      },
      false,
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const { envMap, envRT } = createStudioEnvironment(renderer);
    shared = { renderer, envMap, envRT };
  }
  return shared;
}

export function getStudioEnvironment(): THREE.Texture {
  return getSharedResources().envMap;
}

export function disposeCatalogRenderer(): void {
  if (!shared) return;
  shared.envRT.dispose();
  shared.renderer.dispose();
  shared = null;
}

export function loadGlbPrototype(modelPath: string): Promise<THREE.Group> {
  let pending = modelCache.get(modelPath);
  if (!pending) {
    pending = loader.loadAsync(modelPath).then((gltf) => gltf.scene);
    pending.catch(() => {
      modelCache.delete(modelPath);
    });
    modelCache.set(modelPath, pending);
  }
  return pending;
}

export async function loadProductPrototype(product: PerfumeProduct): Promise<THREE.Group> {
  if (product.modelType === "PROCEDURAL") {
    return buildProceduralBottleGroup(product);
  }
  const url = resolveAssetUrl(product.modelUrl || product.modelPath, product.modelVersion);
  if (!url) {
    return buildProceduralBottleGroup(product);
  }
  return loadGlbPrototype(url);
}

export interface CardSceneInstance {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pivot: THREE.Group;
  rimLight: THREE.PointLight;
  fitHeight: number;
  labelMaps: GeneratedLabelMaps;
  dispose: () => void;
}

export function buildCardScene(
  prototype: THREE.Group,
  product: PerfumeProduct,
): CardSceneInstance {
  const { envMap } = getSharedResources();
  const scene = new THREE.Scene();
  scene.environment = envMap;

  const ambient = new THREE.AmbientLight("#f3eadb", 0.55);
  scene.add(ambient);

  const key = new THREE.SpotLight("#fff0d6", 58, 22, 0.48, 0.85);
  key.position.set(-3.2, 5.2, 4.8);
  scene.add(key);

  const rimLight = new THREE.PointLight("#dba04a", 22, 14);
  rimLight.position.set(2.9, 0.8, -2.5);
  scene.add(rimLight);

  const fill = new THREE.PointLight("#a87c45", 9, 10);
  fill.position.set(-2.4, -1.2, 2.1);
  scene.add(fill);

  const labelMaps = createPerfumeLabelMaps(product.labelTheme);
  const clone = prototype.clone(true);

  clone.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.name === "label_surface") {
      const isMetallic =
        product.labelTheme.mode === "gold-plaque" ||
        product.labelTheme.mode === "silver-plaque" ||
        product.labelTheme.mode === "ingot-stamp";

      child.material = new THREE.MeshStandardMaterial({
        map: labelMaps.map,
        transparent: labelMaps.transparent,
        alphaTest: labelMaps.transparent ? 0.05 : 0,
        metalness: isMetallic ? 0.72 : 0.08,
        roughness: isMetallic ? 0.28 : 0.62,
        envMapIntensity: 1.35,
        depthWrite: !labelMaps.transparent,
      });
    } else if (child.material instanceof THREE.Material) {
      child.material = child.material.clone();
      if ("envMapIntensity" in child.material) {
        (child.material as THREE.MeshStandardMaterial).envMapIntensity = 1.65;
      }
    }
  });

  // Auto-center every bottle cleanly using its actual bounding box
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  clone.position.sub(center);

  const pivot = new THREE.Group();
  pivot.rotation.y = -0.34;
  pivot.add(clone);
  scene.add(pivot);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  const fitHeight = Math.max(size.y, size.x * 1.15, size.z * 1.15, 1.8);

  return {
    scene,
    camera,
    pivot,
    rimLight,
    fitHeight,
    labelMaps,
    dispose: () => {
      labelMaps.dispose();
      clone.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => m.dispose());
          } else {
            child.material?.dispose();
          }
        }
      });
    },
  };
}

export function renderStudioSceneToCanvas(
  targetCanvas: HTMLCanvasElement,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  cssWidth: number,
  cssHeight: number,
): void {
  if (cssWidth <= 0 || cssHeight <= 0) return;

  const { renderer, envMap } = getSharedResources();
  if (renderer.getContext().isContextLost()) return;
  if (scene.environment !== envMap) {
    scene.environment = envMap;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, isCompactTouchDevice() ? 1.25 : 1.5);
  const pixelWidth = Math.max(1, Math.round(cssWidth * dpr));
  const pixelHeight = Math.max(1, Math.round(cssHeight * dpr));

  if (targetCanvas.width !== pixelWidth || targetCanvas.height !== pixelHeight) {
    targetCanvas.width = pixelWidth;
    targetCanvas.height = pixelHeight;
  }

  renderer.setPixelRatio(dpr);
  renderer.setSize(cssWidth, cssHeight, false);

  const aspect = cssWidth / cssHeight;
  if (Math.abs(camera.aspect - aspect) > 0.001) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  renderer.render(scene, camera);

  const ctx = targetCanvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, pixelWidth, pixelHeight);
    ctx.drawImage(renderer.domElement, 0, 0, pixelWidth, pixelHeight);
  }
}

export function renderCardToCanvas(
  targetCanvas: HTMLCanvasElement,
  instance: CardSceneInstance,
  cssWidth: number,
  cssHeight: number,
): void {
  if (cssWidth <= 0 || cssHeight <= 0) return;

  const aspect = cssWidth / cssHeight;
  if (Math.abs(instance.camera.aspect - aspect) > 0.001) {
    instance.camera.aspect = aspect;
    instance.camera.updateProjectionMatrix();
  }

  // Frame the entire bottle comfortably inside the card stage
  const fovRad = THREE.MathUtils.degToRad(instance.camera.fov);
  const minEffectiveDim = aspect < 1 ? instance.fitHeight / aspect : instance.fitHeight;
  const dist = ((minEffectiveDim * 0.5) / Math.tan(fovRad * 0.5)) * 1.32;
  instance.camera.position.set(0, 0.06, dist);
  instance.camera.lookAt(0, 0, 0);

  renderStudioSceneToCanvas(targetCanvas, instance.scene, instance.camera, cssWidth, cssHeight);
}
