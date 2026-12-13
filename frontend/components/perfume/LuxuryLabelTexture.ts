import * as THREE from "three";

export interface LabelTextureConfig {
  brandName: string;
  fragranceName: string;
  concentration?: string;
  volumeText?: string;
  originText?: string;
}

export interface LabelTextureSet {
  colorMap: THREE.CanvasTexture;
  metalnessMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  redraw: () => void;
  dispose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createLuxuryLabelTextures({
  brandName,
  fragranceName,
  concentration = "EAU DE PARFUM",
  volumeText = "50 ML · 1.7 FL. OZ.",
  originText = "PARIS",
}: LabelTextureConfig): LabelTextureSet {
  const width = 1024;
  const height = 896;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext("2d")!;

  const metalCanvas = document.createElement("canvas");
  metalCanvas.width = width;
  metalCanvas.height = height;
  const mCtx = metalCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext("2d")!;

  const configureTexture = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  const drawFoilFrame = (inset: number, lineWidth: number, radius: number, goldColor: string) => {
    cCtx.strokeStyle = goldColor;
    cCtx.lineWidth = lineWidth;
    drawRoundedRect(cCtx, inset, inset, width - inset * 2, height - inset * 2, radius);
    cCtx.stroke();

    mCtx.strokeStyle = "#f2f2f2";
    mCtx.lineWidth = lineWidth;
    drawRoundedRect(mCtx, inset, inset, width - inset * 2, height - inset * 2, radius);
    mCtx.stroke();

    rCtx.strokeStyle = "#2b2b2b";
    rCtx.lineWidth = lineWidth;
    drawRoundedRect(rCtx, inset, inset, width - inset * 2, height - inset * 2, radius);
    rCtx.stroke();

    bCtx.strokeStyle = "#d4d4d4";
    bCtx.lineWidth = lineWidth;
    drawRoundedRect(bCtx, inset, inset, width - inset * 2, height - inset * 2, radius);
    bCtx.stroke();
  };

  const drawFoilText = (
    text: string,
    x: number,
    y: number,
    font: string,
    color: string,
    isFoil: boolean,
    letterSpacingPx = 0,
  ) => {
    const paint = (ctx: CanvasRenderingContext2D, fill: string) => {
      ctx.save();
      ctx.font = font;
      ctx.fillStyle = fill;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if ("letterSpacing" in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacingPx}px`;
      }
      ctx.fillText(text, x, y);
      ctx.restore();
    };

    paint(cCtx, color);
    if (isFoil) {
      paint(mCtx, "#f5f5f5");
      paint(rCtx, "#262626");
      paint(bCtx, "#dcdcdc");
    } else {
      paint(bCtx, "#999999");
    }
  };

  const paintAll = () => {
    // 1. Base matte cotton-obsidian paper
    const bgGrad = cCtx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, "#15120f");
    bgGrad.addColorStop(0.5, "#110f0c");
    bgGrad.addColorStop(1, "#181410");
    cCtx.fillStyle = bgGrad;
    cCtx.fillRect(0, 0, width, height);

    // Subtle paper fiber grain on color & bump
    for (let i = 0; i < 4200; i += 1) {
      const px = (i * 197) % width;
      const py = ((i * 353) + (i % 13) * 41) % height;
      const alpha = (i % 7) * 0.008 + 0.01;
      cCtx.fillStyle =
        i % 2 === 0 ? `rgba(255, 240, 215, ${alpha})` : `rgba(0, 0, 0, ${alpha * 1.6})`;
      cCtx.fillRect(px, py, 2, 1);
    }

    // Non-metallic paper base for metalness / high roughness / flat bump
    mCtx.fillStyle = "#080808";
    mCtx.fillRect(0, 0, width, height);

    rCtx.fillStyle = "#d8d8d8";
    rCtx.fillRect(0, 0, width, height);

    bCtx.fillStyle = "#7c7c7c";
    bCtx.fillRect(0, 0, width, height);

    // Subtle paper weave in bump & roughness
    for (let y = 0; y < height; y += 4) {
      bCtx.fillStyle = y % 8 === 0 ? "#818181" : "#777777";
      bCtx.fillRect(0, y, width, 1);
    }

    drawFoilFrame(36, 6, 12, "#d4b276");
    drawFoilFrame(56, 2, 6, "#9e804e");

    // Top origin
    drawFoilText(
      originText.toUpperCase(),
      width / 2,
      132,
      '400 22px "DM Sans", "Helvetica Neue", sans-serif',
      "#bfa16a",
      true,
      12,
    );

    // Brand name
    const safeBrand = brandName.trim().toUpperCase() || "MAISON";
    drawFoilText(
      safeBrand,
      width / 2,
      250,
      '400 54px "Italiana", Georgia, serif',
      "#e5c88e",
      true,
      14,
    );

    // Main fragrance title
    const safeFragrance = fragranceName.trim().toUpperCase() || "AMBRE";
    const mainSize = safeFragrance.length > 9 ? 82 : 104;
    drawFoilText(
      safeFragrance,
      width / 2,
      392,
      `400 ${mainSize}px "Italiana", Georgia, serif`,
      "#f4ead6",
      true,
      18,
    );

    // Fine gold divider line
    cCtx.fillStyle = "#c8a464";
    cCtx.fillRect(width / 2 - 150, 502, 300, 2.5);
    mCtx.fillStyle = "#f2f2f2";
    mCtx.fillRect(width / 2 - 150, 502, 300, 2.5);
    rCtx.fillStyle = "#2b2b2b";
    rCtx.fillRect(width / 2 - 150, 502, 300, 2.5);
    bCtx.fillStyle = "#d4d4d4";
    bCtx.fillRect(width / 2 - 150, 502, 300, 2.5);

    // Concentration
    drawFoilText(
      concentration.toUpperCase(),
      width / 2,
      588,
      '400 26px "DM Sans", "Helvetica Neue", sans-serif',
      "#cbb792",
      false,
      11,
    );

    // Volume
    drawFoilText(
      volumeText.toUpperCase(),
      width / 2,
      724,
      '400 21px "DM Sans", "Helvetica Neue", sans-serif',
      "#9c8b6f",
      false,
      8,
    );
  };

  paintAll();

  const colorMap = configureTexture(colorCanvas, true);
  const metalnessMap = configureTexture(metalCanvas, false);
  const roughnessMap = configureTexture(roughCanvas, false);
  const bumpMap = configureTexture(bumpCanvas, false);

  return {
    colorMap,
    metalnessMap,
    roughnessMap,
    bumpMap,
    redraw: () => {
      paintAll();
      colorMap.needsUpdate = true;
      metalnessMap.needsUpdate = true;
      roughnessMap.needsUpdate = true;
      bumpMap.needsUpdate = true;
    },
    dispose: () => {
      colorMap.dispose();
      metalnessMap.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}
