import Phaser from "phaser";

export interface VirtualJoystickOptions {
  /** Which side of the screen this joystick responds to. Default "left". */
  side?: "left" | "right";
  /** Optional hit-exclusion predicate so UI buttons on the same half never get hijacked. */
  isExcludedPoint?: (x: number, y: number) => boolean;
}

/**
 * Virtual joystick for mobile touch input.
 *
 * Renders a semi-transparent base + thumb on the left or right side of the screen.
 * Exposes `getDirection()` returning normalized { x, y } for movement or aim.
 * Auto-hides on desktop (no touch capability).
 */
export class VirtualJoystick {
  private base: Phaser.GameObjects.Arc;
  private thumb: Phaser.GameObjects.Arc;
  private baseX: number;
  private baseY: number;
  private readonly radius: number;
  private active: boolean = false;
  private dx: number = 0;
  private dy: number = 0;
  private touchId: number = -1;
  private readonly side: "left" | "right";
  private readonly isExcludedPoint?: (x: number, y: number) => boolean;
  private scene: Phaser.Scene;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    radius: number,
    opts?: VirtualJoystickOptions,
  ) {
    this.scene = scene;
    this.baseX = x;
    this.baseY = y;
    this.radius = radius;
    this.side = opts?.side ?? "left";
    this.isExcludedPoint = opts?.isExcludedPoint;

    this.base = scene.add.circle(x, y, radius, 0xffffff, 0.12);
    this.base.setStrokeStyle(2, 0xffffff, 0.25);
    this.base.setScrollFactor(0);
    this.base.setDepth(2000);

    this.thumb = scene.add.circle(x, y, radius * 0.4, 0xffffff, 0.3);
    this.thumb.setScrollFactor(0);
    this.thumb.setDepth(2001);

    // Only show on touch-capable devices
    const hasTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    this.base.setVisible(hasTouch);
    this.thumb.setVisible(hasTouch);

    if (hasTouch) {
      scene.input.on("pointerdown", this.onPointerDown, this);
      scene.input.on("pointermove", this.onPointerMove, this);
      scene.input.on("pointerup", this.onPointerUp, this);
      scene.input.on("pointerupoutside", this.onPointerUp, this);
      scene.input.on("pointercancel", this.onPointerUp, this);
    }
  }

  private isInSideZone(pointerX: number): boolean {
    const mid = this.scene.scale.width / 2;
    if (this.side === "left") {
      return pointerX < mid;
    } else {
      return pointerX >= mid;
    }
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.active) return;
    if (!this.isInSideZone(pointer.x)) return;
    if (this.isExcludedPoint?.(pointer.x, pointer.y)) return;
    this.active = true;
    this.touchId = pointer.id;
    this.baseX = pointer.x;
    this.baseY = pointer.y;
    this.base.setPosition(this.baseX, this.baseY);
    this.thumb.setPosition(this.baseX, this.baseY);
    this.dx = 0;
    this.dy = 0;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.active || pointer.id !== this.touchId) return;

    const dx = pointer.x - this.baseX;
    const dy = pointer.y - this.baseY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = this.radius;

    if (dist > maxDist) {
      this.dx = (dx / dist);
      this.dy = (dy / dist);
      this.thumb.setPosition(this.baseX + this.dx * maxDist, this.baseY + this.dy * maxDist);
    } else {
      this.dx = dx / maxDist;
      this.dy = dy / maxDist;
      this.thumb.setPosition(pointer.x, pointer.y);
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.active || pointer.id !== this.touchId) return;
    this.reset();
  }

  /** Clears the captured pointer without disturbing unrelated touches. */
  reset(): void {
    this.active = false;
    this.touchId = -1;
    this.dx = 0;
    this.dy = 0;
    this.thumb.setPosition(this.baseX, this.baseY);
  }

  /** Returns normalized direction vector { x, y } in [-1, 1]. */
  getDirection(): { x: number; y: number } {
    return { x: this.dx, y: this.dy };
  }

  /** Current radial deflection magnitude in [0, 1]. */
  getMagnitude(): number {
    return Math.hypot(this.dx, this.dy);
  }

  /** Whether a touch is currently active on the joystick. */
  isActive(): boolean {
    return this.active;
  }

  /** Reposition the joystick base (used on resize). */
  setPosition(x: number, y: number): void {
    this.baseX = x;
    this.baseY = y;
    this.base.setPosition(x, y);
    this.thumb.setPosition(x, y);
  }

  destroy(): void {
    this.scene.input.off("pointerdown", this.onPointerDown, this);
    this.scene.input.off("pointermove", this.onPointerMove, this);
    this.scene.input.off("pointerup", this.onPointerUp, this);
    this.scene.input.off("pointerupoutside", this.onPointerUp, this);
    this.scene.input.off("pointercancel", this.onPointerUp, this);
    this.reset();
    this.base.destroy();
    this.thumb.destroy();
  }
}
