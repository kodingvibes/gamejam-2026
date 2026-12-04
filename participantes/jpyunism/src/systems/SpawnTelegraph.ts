import Phaser from "phaser";
import { WAVE } from "../core/Constants";

interface TelegraphMarker {
  marker: Phaser.GameObjects.Arc;
  timer: Phaser.Time.TimerEvent;
}

/**
 * Short-lived spawn markers. An enemy is created only after its marker
 * completes, so a pending spawn cannot collide or deal damage.
 */
export class SpawnTelegraph {
  private markers: TelegraphMarker[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  public get pendingCount(): number {
    return this.markers.length;
  }

  public show(
    x: number,
    y: number,
    color: number,
    onComplete: () => void,
  ): void {
    const marker = this.scene.add.circle(
      x,
      y,
      WAVE.SPAWN_TELEGRAPH_RADIUS,
      color,
      0.14,
    );
    marker.setStrokeStyle(2, color, 0.9);
    marker.setDepth(8);
    marker.setScale(0.7);

    this.scene.tweens.add({
      targets: marker,
      scale: 1,
      alpha: 1,
      duration: WAVE.SPAWN_TELEGRAPH_MS,
      ease: "Sine.easeOut",
    });

    const timer = this.scene.time.delayedCall(
      WAVE.SPAWN_TELEGRAPH_MS,
      () => {
        this.removeMarker(marker);
        onComplete();
      },
    );

    this.markers.push({ marker, timer });
  }

  public cancelAll(): void {
    for (const { marker, timer } of [...this.markers]) {
      timer.remove(false);
      this.scene.tweens.killTweensOf(marker);
      marker.destroy();
    }
    this.markers = [];
  }

  public destroy(): void {
    this.cancelAll();
  }

  private removeMarker(marker: Phaser.GameObjects.Arc): void {
    const index = this.markers.findIndex((entry) => entry.marker === marker);
    if (index >= 0) {
      this.markers.splice(index, 1);
    }
    if (marker.active) {
      marker.destroy();
    }
  }
}
