import * as THREE from "three";
import type { PerfumeLabelTheme } from "@/data/perfumes";

export interface GeneratedLabelMaps {
  map: THREE.CanvasTexture;
  metalnessMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  transparent: boolean;
  redraw: () => void;
  dispose: () => void;
}

export function createPerfumeLabelMaps(theme: PerfumeLabelTheme): GeneratedLabelMaps {
  const width = 1024;
  const height = 1024;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = width;
  colorCanvas.height = height;
  const ctx = colorCanvas.getContext("2d")!;

  const isTransparent = theme.mode === "transparent-print";
  const isMetallicPlaque =
    theme.mode === "gold-plaque" ||
    theme.mode === "silver-plaque" ||
    theme.mode === "ingot-stamp";

  const paint = () => {
    ctx.clearRect(0, 0, width, height);

    if (!isTransparent) {
      ctx.fillStyle = theme.bgColor;
      ctx.fillRect(0, 0, width, height);

      // Subtle brushed metallic or paper texture lines
      for (let i = 0; i < 1600; i += 1) {
        const px = (i * 211) % width;
        const py = (i * 389) % height;
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.03)";
        ctx.fillRect(px, py, isMetallicPlaque ? 28 : 2, 1);
      }

      if (theme.borderColor) {
        ctx.strokeStyle = theme.borderColor;
        ctx.lineWidth = 10;
        ctx.strokeRect(36, 36, width - 72, height - 72);
        ctx.lineWidth = 3;
        ctx.strokeRect(58, 58, width - 116, height - 116);
      }
    }

    const drawCentered = (
      text: string,
      y: number,
      font: string,
      color: string,
      letterSpacingPx = 0,
    ) => {
      ctx.save();
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if ("letterSpacing" in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacingPx}px`;
      }
      ctx.fillText(text, width / 2, y);
      ctx.restore();
    };

    // Subtitle / Brand
    drawCentered(
      theme.subtitle,
      height * 0.28,
      '500 44px "DM Sans", "Helvetica Neue", sans-serif',
      theme.accentColor,
      14,
    );

    // Main title
    const titleLen = theme.title.length;
    const titleSize = titleLen <= 3 ? 168 : titleLen <= 8 ? 112 : 78;
    const isItalic = theme.title === "J'adore";
    drawCentered(
      theme.title,
      height * 0.5,
      `${isItalic ? "italic " : ""}400 ${titleSize}px "Italiana", Georgia, serif`,
      theme.textColor,
      isItalic ? 4 : 14,
    );

    // Hairline divider
    ctx.fillStyle = theme.accentColor;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(width / 2 - 140, height * 0.63, 280, 3);
    ctx.globalAlpha = 1;

    // Footer concentration
    drawCentered(
      theme.footer,
      height * 0.74,
      '400 28px "DM Sans", "Helvetica Neue", sans-serif',
      theme.accentColor,
      10,
    );
  };

  paint();

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  return {
    map,
    transparent: isTransparent,
    redraw: () => {
      paint();
      map.needsUpdate = true;
    },
    dispose: () => {
      map.dispose();
    },
  };
}
