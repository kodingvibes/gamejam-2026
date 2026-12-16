import Phaser from "phaser";

import { col, texKey, theme } from "../core/Theme";
import type { Aabb } from "./LineOfSight";

/**
 * Builds the neon arena: a solid border wall plus a scatter of pillar
 * obstacles. Returns a StaticGroup the rest of the game uses for collision
 * (player, enemies, projectiles).
 *
 * Visual contract:
 * - border walls: thin neon rectangle along each edge
 * - pillars: dark square with a bright neon border, so they read as
 *   "tech blocks" against the arena floor.
 *
 * Generation rules:
 * - arena `width x height` (defaults to 1280x960, matches GameScene bounds)
 * - 15-25 pillars, sized 24x24 or 32x32
 * - pillars keep a 60px gap from each other
 * - center 400x400 is kept clear so the player has a safe spawn area
 */
export class MapGenerator {
  public static readonly WALL_THICKNESS = 8;
  public static readonly PILLAR_MIN_SIZE = 24;
  public static readonly PILLAR_MAX_SIZE = 32;
  public static readonly PILLAR_MIN_SEPARATION = 60;
  public static readonly PILLAR_COUNT_MIN = 15;
  public static readonly PILLAR_COUNT_MAX = 25;
  public static readonly SAFE_CENTER_HALF = 200; // 400x400 safe square

  private static wallKey(): string {
    return texKey("wall");
  }

  private static pillarKey(): string {
    return texKey("pillar");
  }

  /**
   * Builds the map and returns the StaticGroup containing every static body
   * (border walls + pillars). Safe to call once during scene `create()`.
   */
  public static generate(
    scene: Phaser.Scene,
    width: number,
    height: number,
  ): Phaser.Physics.Arcade.StaticGroup {
    const obstacles = scene.physics.add.staticGroup();
    const th = theme();

    MapGenerator.generateTextures(scene);
    const wallKey = MapGenerator.wallKey();
    const pillarKey = MapGenerator.pillarKey();

    // ---- Border walls (top, bottom, left, right) ----
    const t = MapGenerator.WALL_THICKNESS;
    const wallTop = scene.add.image(width / 2, t / 2, wallKey);
    wallTop.setDisplaySize(width, t);
    wallTop.setData("obstacleKind", "wall");
    obstacles.add(wallTop);
    (wallTop.body as Phaser.Physics.Arcade.StaticBody | null)?.updateFromGameObject();

    const wallBottom = scene.add.image(
      width / 2,
      height - t / 2,
      wallKey,
    );
    wallBottom.setDisplaySize(width, t);
    wallBottom.setData("obstacleKind", "wall");
    obstacles.add(wallBottom);
    (wallBottom.body as Phaser.Physics.Arcade.StaticBody | null)?.updateFromGameObject();

    const wallLeft = scene.add.image(t / 2, height / 2, wallKey);
    wallLeft.setDisplaySize(t, height);
    wallLeft.setData("obstacleKind", "wall");
    obstacles.add(wallLeft);
    (wallLeft.body as Phaser.Physics.Arcade.StaticBody | null)?.updateFromGameObject();

    const wallRight = scene.add.image(
      width - t / 2,
      height / 2,
      wallKey,
    );
    wallRight.setDisplaySize(t, height);
    wallRight.setData("obstacleKind", "wall");
    obstacles.add(wallRight);
    (wallRight.body as Phaser.Physics.Arcade.StaticBody | null)?.updateFromGameObject();

    // ---- Pillars ----
    const cx = width / 2;
    const cy = height / 2;
    const safeHalf = MapGenerator.SAFE_CENTER_HALF;
    const pillarCount = Phaser.Math.Between(
      MapGenerator.PILLAR_COUNT_MIN,
      MapGenerator.PILLAR_COUNT_MAX,
    );

    const placed: Array<{ x: number; y: number; half: number }> = [];
    let attempts = 0;
    const maxAttempts = pillarCount * 30;

    while (placed.length < pillarCount && attempts < maxAttempts) {
      attempts++;
      const size = Phaser.Math.Between(
        MapGenerator.PILLAR_MIN_SIZE,
        MapGenerator.PILLAR_MAX_SIZE,
      );
      const half = size / 2;

      // Keep a margin off the border walls and safe center.
      const x = Phaser.Math.Between(
        half + t + 4,
        width - half - t - 4,
      );
      const y = Phaser.Math.Between(
        half + t + 4,
        height - half - t - 4,
      );

      // Reject if inside the safe center square.
      if (
        x > cx - safeHalf - half &&
        x < cx + safeHalf + half &&
        y > cy - safeHalf - half &&
        y < cy + safeHalf + half
      ) {
        continue;
      }

      // Reject if too close to a previously placed pillar.
      let ok = true;
      for (const p of placed) {
        const dx = p.x - x;
        const dy = p.y - y;
        const minDist = p.half + half + MapGenerator.PILLAR_MIN_SEPARATION;
        if (dx * dx + dy * dy < minDist * minDist) {
          ok = false;
          break;
        }
      }
      if (!ok) {
        continue;
      }

      const pillar = scene.add.image(x, y, pillarKey);
      pillar.setDisplaySize(size, size);
      pillar.setData("obstacleKind", "pillar");
      obstacles.add(pillar);
      (pillar.body as Phaser.Physics.Arcade.StaticBody | null)?.updateFromGameObject();

      // Subtle ambient glow behind the pillar in the same cyan hue as its
      // border. Sized just larger than the pillar so it reads as bloom
      // rather than a halo. Per-pillar alpha tween is staggered so the
      // arena doesn't pulse in unison (would feel mechanical).
      const glowColor = col(th.id === "comic" ? th.accent2 : th.grid);
      const glow = scene.add.circle(x, y, half + 6, glowColor, 0.06);
      glow.setData("themeGlow", true);
      glow.setDepth(pillar.depth - 1);
      scene.tweens.add({
        targets: glow,
        alpha: 0.08,
        duration: 1500 + Math.floor(Math.random() * 800),
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });

      placed.push({ x, y, half });
    }

    return obstacles;
  }

  /** Extracts AABB rectangles for active obstacles in the static group. */
  public static extractObstacleAabbs(
    obstacles: Phaser.Physics.Arcade.StaticGroup,
    kindFilter?: "pillar" | "wall",
  ): Aabb[] {
    const rects: Aabb[] = [];
    for (const child of obstacles.getChildren()) {
      if (!child.active) {
        continue;
      }
      if (kindFilter && child.getData("obstacleKind") !== kindFilter) {
        continue;
      }
      const img = child as Phaser.GameObjects.Image;
      const body = img.body as Phaser.Physics.Arcade.StaticBody | null;
      if (body) {
        rects.push({
          x: body.x,
          y: body.y,
          w: body.width,
          h: body.height,
        });
      } else {
        rects.push({
          x: img.x - img.displayWidth / 2,
          y: img.y - img.displayHeight / 2,
          w: img.displayWidth,
          h: img.displayHeight,
        });
      }
    }
    return rects;
  }

  /**
   * Generates the shared textures used by border walls and pillars. Idempotent
   * — if the texture keys already exist we skip generation so re-calling
   * generate() during scene restarts doesn't double-register.
   */
  private static generateTextures(scene: Phaser.Scene): void {
    const th = theme();
    const wallKey = MapGenerator.wallKey();
    const pillarKey = MapGenerator.pillarKey();

    if (!scene.textures.exists(wallKey)) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      const comic = th.id === "comic";
      g.fillStyle(col(comic ? th.wall : th.bg), 1);
      g.fillRect(0, 0, 4, 4);
      g.lineStyle(comic ? 1.5 : 1, col(th.wall), 1);
      g.strokeRect(0.5, 0.5, 3, 3);
      g.generateTexture(wallKey, 4, 4);
      g.destroy();
    }

    if (!scene.textures.exists(pillarKey)) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(col(th.pillarFill), 1);
      g.fillRect(0, 0, 32, 32);
      const strokeW = th.id === "comic" ? 4 : 2;
      g.lineStyle(strokeW, col(th.pillarStroke), 1);
      g.strokeRect(1, 1, 30, 30);
      if (th.id === "noir") {
        g.lineStyle(1, col(th.pillarAccent), 0.85);
        g.strokeRect(6, 6, 20, 20);
        g.fillStyle(col(th.accent3), 0.9);
        g.fillRect(4, 4, 7, 2);
        g.fillRect(4, 4, 2, 7);
      } else if (th.id === "comic") {
        g.lineStyle(3, col(th.border), 1);
        g.strokeRect(7, 7, 18, 18);
        g.fillStyle(col(th.pillarAccent), 1);
        g.fillRect(12, 12, 8, 8);
      } else {
        g.lineStyle(1, col(th.pillarAccent), 1);
        g.strokeRect(8, 8, 16, 16);
      }
      g.generateTexture(pillarKey, 32, 32);
      g.destroy();
    }
  }
}
