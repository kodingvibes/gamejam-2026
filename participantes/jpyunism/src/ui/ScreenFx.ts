import Phaser from "phaser";
import { theme } from "../core/Theme";

/**
 * Full-screen post-processing layer matching each mockup's CRT / grain /
 * halftone + vignette overlay. Rendered as a single CanvasTexture image at a
 * fixed depth so it sits above scene content (and the HUD) but below modal
 * panels such as the settings panel / shop.
 */
export function addScreenOverlay(
  scene: Phaser.Scene,
  width: number,
  height: number,
  depth: number,
): Phaser.GameObjects.Image {
  const t = theme();
  const key = `screen-fx-${t.id}-${width}x${height}-${Math.floor(Math.random() * 1e9)}`;
  const canvasTex = scene.textures.createCanvas(key, Math.max(1, width), Math.max(1, height));
  if (!canvasTex) {
    return scene.add.image(0, 0, "__DEFAULT").setVisible(false);
  }
  const ctx = canvasTex.getContext();

  if (t.id === "synthwave") {
    // #crt: scanlines + vignette.
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    for (let y = 0; y < height; y += 3) {
      ctx.fillRect(0, y, width, 1);
    }
    drawVignette(ctx, width, height, 0.55, "2,0,8", 0.72);
    // Subtle diagonal sheen.
    const sheen = ctx.createLinearGradient(0, height, width, 0);
    sheen.addColorStop(0.46, "rgba(255,43,214,0)");
    sheen.addColorStop(0.5, "rgba(255,43,214,0.05)");
    sheen.addColorStop(0.54, "rgba(255,43,214,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
  } else if (t.id === "noir") {
    // #grain: fine scanlines + deep vignette.
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "rgba(255,255,255,0.018)";
    for (let y = 0; y < height; y += 2) {
      ctx.fillRect(0, y, width, 1);
    }
    drawVignette(ctx, width, height, 0.58, "1,3,8", 0.78);
  } else {
    // #halftone (light paper dots) + #vig.
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "rgba(255,248,231,0.10)";
    for (let y = 4; y < height; y += 9) {
      for (let x = 4; x < width; x += 9) {
        ctx.beginPath();
        ctx.arc(x, y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawVignette(ctx, width, height, 0.55, "11,5,24", 0.55);
  }

  canvasTex.refresh();
  const img = scene.add.image(0, 0, key).setOrigin(0, 0).setScrollFactor(0).setDepth(depth);
  img.setData("screenFx", true);
  return img;
}

function drawVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  innerStop: number,
  rgb: string,
  outerAlpha: number,
): void {
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(1, height / width);
  const R = Math.SQRT1_2 * width;
  const g = ctx.createRadialGradient(0, 0, R * innerStop, 0, 0, R);
  g.addColorStop(0, `rgba(${rgb},0)`);
  g.addColorStop(1, `rgba(${rgb},${outerAlpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(-width, -width, width * 2, width * 2);
  ctx.restore();
}
