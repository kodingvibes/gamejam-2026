import Phaser from "phaser";
import { col, font, theme } from "../core/Theme";

/**
 * Circular touch DRIFT button for mobile.
 *
 * Captures its own `pointer.id` cleanly, displays a radial cooldown progress
 * ring, and exposes `consumePressed()` for edge-triggered Drift Dash activation.
 */
export class DriftButton {
  private bg: Phaser.GameObjects.Arc;
  private ring: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private x: number;
  private y: number;
  private readonly radius: number;
  private pressed: boolean = false;
  private held: boolean = false;
  private touchId: number = -1;
  private lastProgress: number = -1;
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene, x: number, y: number, radius: number) {
    this.scene = scene;
    this.x = x;
    this.y = y;
    this.radius = radius;

    const t = theme();
    const accent = col(t.accent);

    this.bg = scene.add.circle(x, y, radius, accent, 0.16);
    this.bg.setStrokeStyle(2, accent, 0.45);
    this.bg.setScrollFactor(0);
    this.bg.setDepth(2000);

    this.ring = scene.add.graphics();
    this.ring.setScrollFactor(0);
    this.ring.setDepth(2001);

    this.label = scene.add.text(x, y, "DRIFT", {
      fontFamily: font("title"),
      fontSize: "12px",
      fontStyle: "bold",
      color: t.accent,
    });
    this.label.setOrigin(0.5);
    this.label.setScrollFactor(0);
    this.label.setDepth(2002);

    const hasTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    this.bg.setVisible(hasTouch);
    this.ring.setVisible(hasTouch);
    this.label.setVisible(hasTouch);

    this.updateCooldown(1);

    if (hasTouch) {
      scene.input.on("pointerdown", this.onPointerDown, this);
      scene.input.on("pointerup", this.onPointerUp, this);
      scene.input.on("pointerupoutside", this.onPointerUp, this);
      scene.input.on("pointercancel", this.onPointerUp, this);
    }
  }

  public containsPoint(px: number, py: number, padPx: number = 0): boolean {
    const r = this.radius + padPx;
    const dx = px - this.x;
    const dy = py - this.y;
    return dx * dx + dy * dy <= r * r;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.held) return;
    if (!this.containsPoint(pointer.x, pointer.y)) return;

    this.pressed = true;
    this.held = true;
    this.touchId = pointer.id;
    this.bg.setFillStyle(col(theme().accent), 0.36);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.touchId) return;
    this.touchId = -1;
    this.held = false;
    this.bg.setFillStyle(col(theme().accent), 0.16);
  }

  public isHeld(): boolean {
    return this.held;
  }

  public consumePressed(): boolean {
    if (this.pressed) {
      this.pressed = false;
      return true;
    }
    return false;
  }

  public updateCooldown(progress01: number): void {
    const clamped = Math.max(0, Math.min(1, progress01));
    if (Math.abs(clamped - this.lastProgress) < 0.01 && clamped !== 1 && clamped !== 0) {
      return;
    }
    if (clamped === this.lastProgress) {
      return;
    }
    this.lastProgress = clamped;

    const t = theme();
    const ready = clamped >= 1;
    const accent = col(t.accent);

    this.bg.setAlpha(ready ? 1 : 0.65);
    this.label.setAlpha(ready ? 1 : 0.6);

    this.ring.clear();
    if (clamped <= 0) {
      return;
    }
    this.ring.lineStyle(3, accent, ready ? 0.95 : 0.55);
    this.ring.beginPath();
    this.ring.arc(
      this.x,
      this.y,
      this.radius - 2,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * clamped,
      false,
    );
    this.ring.strokePath();
  }

  public applyTheme(): void {
    const t = theme();
    const accent = col(t.accent);
    this.bg.setFillStyle(accent, this.held ? 0.36 : 0.16);
    this.bg.setStrokeStyle(2, accent, 0.45);
    this.label.setFontFamily(font("title"));
    this.label.setColor(t.accent);
    const prev = this.lastProgress;
    this.lastProgress = -1;
    this.updateCooldown(prev < 0 ? 1 : prev);
  }

  public reset(): void {
    this.touchId = -1;
    this.pressed = false;
    this.held = false;
    this.bg.setFillStyle(col(theme().accent), 0.16);
  }

  public setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.bg.setPosition(x, y);
    this.label.setPosition(x, y);
    const prev = this.lastProgress;
    this.lastProgress = -1;
    this.updateCooldown(prev < 0 ? 1 : prev);
  }

  public destroy(): void {
    this.scene.input.off("pointerdown", this.onPointerDown, this);
    this.scene.input.off("pointerup", this.onPointerUp, this);
    this.scene.input.off("pointerupoutside", this.onPointerUp, this);
    this.scene.input.off("pointercancel", this.onPointerUp, this);
    this.reset();
    this.bg.destroy();
    this.ring.destroy();
    this.label.destroy();
  }
}
