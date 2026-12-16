import Phaser from "phaser";
import { AudioManager } from "../audio/AudioManager";
import { AudioSettings } from "../store/AudioSettings";
import { scaleFactor, scaledFont } from "../core/layout";
import { SETTINGS } from "../core/Constants";
import { loadSettings, saveSettings } from "../systems/SettingsStore";
import {
  THEMES,
  ThemeId,
  ThemeSettings,
  col,
  font,
  theme,
} from "../core/Theme";
import { hexToCss } from "./VisualTokens";

/**
 * Reusable settings overlay for `MenuScene` and the `GameScene` pause overlay.
 *
 * Renders a themed panel containing:
 *   - A horizontal volume slider (step 0.05, range 0–1) with a draggable
 *     knob and a live percentage label.
 *   - A mute toggle button that flips the global SoundManager mute.
 *   - A screen shake toggle (persisted in `neon-drift:settings`).
 *   - A visual theme selector (Synthwave / Neon Noir / Comic Juice).
 *
 * The panel does NOT register an ESC listener of its own — the scene owns the
 * ESC handler and calls `panel.hide()`.
 *
 * Lifecycle:
 *   - `show()`   — adds the container to the scene display list
 *   - `hide()`   — removes the container and clears all listeners
 *   - `destroy()` — same as `hide()` but also releases the debounce timer
 */

const SLIDER_PADDING_X = 40;
const SLIDER_TRACK_HEIGHT = 6;
const SLIDER_KNOB_RADIUS = 10;
const SLIDER_STEP = 0.05;
const SLIDER_SAVE_DEBOUNCE_MS = 100;

const PANEL_WIDTH_BASE = 400;
const PANEL_HEIGHT_BASE = 400;

export interface SettingsPanelOptions {
  x?: number;
  y?: number;
  compact?: boolean;
  /** Called after a new visual theme has been saved. */
  onThemeChange?: (id: ThemeId) => void;
}

export class SettingsPanel {
  private scene: Phaser.Scene;
  private audio: AudioManager;
  private container: Phaser.GameObjects.Container | null = null;
  private onThemeChange?: (id: ThemeId) => void;

  // Slider geometry — captured at construction so the drag handler can
  // compute ratios without re-querying positions.
  private trackX: number = 0;
  private trackWidth: number = 0;
  private knob!: Phaser.GameObjects.Arc;
  private trackFill!: Phaser.GameObjects.Rectangle;
  private valueLabel!: Phaser.GameObjects.Text;
  private muteLabel!: Phaser.GameObjects.Text;
  private shakeLabel!: Phaser.GameObjects.Text;
  private keydownShakeHandler: (() => void) | null = null;

  private debounceTimer: Phaser.Time.TimerEvent | null = null;
  private isDragging: boolean = false;

  // Listeners we own so we can detach them on hide().
  private pointerMoveHandler: ((p: Phaser.Input.Pointer) => void) | null = null;
  private pointerUpHandler: ((p: Phaser.Input.Pointer) => void) | null = null;

  constructor(
    scene: Phaser.Scene,
    audio: AudioManager,
    opts?: SettingsPanelOptions,
  ) {
    this.scene = scene;
    this.audio = audio;
    this.onThemeChange = opts?.onThemeChange;
  }

  /**
   * Mount the panel to the scene. Idempotent — calling `show()` when
   * already visible is a no-op.
   */
  public show(): void {
    if (this.container) {
      return;
    }

    const t = theme();
    const { width, height } = this.scene.scale;
    const s = scaleFactor(width);
    const x = width / 2;
    const y = height / 2;

    const PANEL_WIDTH = Math.round(PANEL_WIDTH_BASE * s);
    const PANEL_HEIGHT = Math.round(PANEL_HEIGHT_BASE * s);
    const top = -PANEL_HEIGHT / 2;

    const container = this.scene.add.container(x, y);
    container.setDepth(2100);
    container.setScrollFactor(0);

    // Dimmed backdrop: focuses the panel and swallows clicks on widgets behind.
    const backdrop = this.scene.add.rectangle(
      0,
      0,
      width * 3,
      height * 3,
      col(t.bg),
      0.72,
    );
    backdrop.setInteractive();
    container.add(backdrop);

    // Panel background.
    const bg = this.scene.add.rectangle(
      0,
      0,
      PANEL_WIDTH,
      PANEL_HEIGHT,
      col(t.panel),
      t.panelAlpha,
    );
    bg.setStrokeStyle(t.panelStyle === "comic" ? 5 : 2, col(t.border), 1);
    container.add(bg);

    // Title.
    const title = this.scene.add.text(0, top + Math.round(26 * s), "SETTINGS", {
      fontFamily: font("title"),
      fontSize: scaledFont(20, s),
      color: t.accent,
      stroke: t.titleStroke ?? undefined,
      strokeThickness: t.titleStroke ? Math.max(2, Math.round(3 * s)) : 0,
    });
    title.setOrigin(0.5);
    container.add(title);

    // Hint near the title.
    const hint = this.scene.add.text(
      0,
      top + Math.round(50 * s),
      `T toggles shake  ·  ESC to close`,
      {
        fontFamily: font("ui"),
        fontSize: scaledFont(11, s),
        color: t.dim,
      },
    );
    hint.setOrigin(0.5);
    container.add(hint);

    // ---------- Slider ----------
    const trackXStart = -PANEL_WIDTH / 2 + Math.round(SLIDER_PADDING_X * s);
    this.trackX = trackXStart;
    this.trackWidth = PANEL_WIDTH - Math.round(SLIDER_PADDING_X * s) * 2;
    const sliderY = top + Math.round(112 * s);

    const trackBg = this.scene.add.rectangle(
      0,
      sliderY,
      this.trackWidth,
      Math.round(SLIDER_TRACK_HEIGHT * s),
      col(t.xpBg),
      1,
    );
    trackBg.setStrokeStyle(1, col(t.border), 0.35);
    container.add(trackBg);

    const initialVol = this.audio.getTargetVolume();
    const fillW = Math.round(this.trackWidth * initialVol);
    const trackFill = this.scene.add.rectangle(
      trackXStart + fillW / 2,
      sliderY,
      Math.max(1, fillW),
      Math.round(SLIDER_TRACK_HEIGHT * s),
      col(t.accent),
      1,
    );
    container.add(trackFill);
    this.trackFill = trackFill;

    const knob = this.scene.add.circle(
      trackXStart + fillW,
      sliderY,
      Math.round(SLIDER_KNOB_RADIUS * s),
      col(t.text),
      1,
    );
    knob.setStrokeStyle(2, col(t.accent), 1);
    knob.setInteractive({ useHandCursor: true, draggable: false });
    container.add(knob);
    this.knob = knob;

    const volumeLabel = this.scene.add.text(
      trackXStart,
      sliderY - Math.round(24 * s),
      "VOLUME",
      {
        fontFamily: font("ui"),
        fontSize: scaledFont(12, s),
        color: t.muted,
      },
    );
    volumeLabel.setOrigin(0, 0.5);
    container.add(volumeLabel);

    const valueLabel = this.scene.add.text(
      PANEL_WIDTH / 2 - Math.round(SLIDER_PADDING_X * s),
      sliderY - Math.round(24 * s),
      `${Math.round(initialVol * 100)}%`,
      {
        fontFamily: font("ui"),
        fontSize: scaledFont(12, s),
        color: t.text,
      },
    );
    valueLabel.setOrigin(1, 0.5);
    container.add(valueLabel);
    this.valueLabel = valueLabel;

    const sliderHit = this.scene.add.rectangle(
      0,
      sliderY,
      this.trackWidth,
      Math.round(SLIDER_KNOB_RADIUS * s) * 2,
      0xffffff,
      0,
    );
    sliderHit.setInteractive({ useHandCursor: true });
    container.add(sliderHit);

    knob.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.beginDrag(pointer);
    });
    sliderHit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.jumpToPointer(pointer);
      this.beginDrag(pointer);
    });

    // ---------- Mute toggle ----------
    const muteY = top + Math.round(156 * s);
    const muteBtn = this.scene.add.rectangle(
      0,
      muteY,
      Math.round(SETTINGS.MUTE_BTN_W * s),
      Math.round(SETTINGS.MUTE_BTN_H * s),
      col(t.surface),
      1,
    );
    muteBtn.setStrokeStyle(2, col(t.border), 1);
    muteBtn.setInteractive({ useHandCursor: true });
    container.add(muteBtn);

    const muteLabel = this.scene.add.text(0, muteY, "[ MUTE ]", {
      fontFamily: font("ui"),
      fontSize: scaledFont(14, s),
      color: t.text,
    });
    muteLabel.setOrigin(0.5);
    container.add(muteLabel);
    this.muteLabel = muteLabel;

    this.refreshMuteLabel();

    const toggleMute = (): void => {
      const next = !this.scene.sound.mute;
      this.audio.setMuted(next);
      this.refreshMuteLabel();
    };
    muteBtn.on("pointerdown", toggleMute);
    muteLabel.on("pointerdown", toggleMute);

    // ---------- Screen shake toggle ----------
    const shakeY = top + Math.round(198 * s);
    const shakeBtn = this.scene.add.rectangle(
      0,
      shakeY,
      Math.round(SETTINGS.SHAKE_BTN_W * s),
      Math.round(SETTINGS.SHAKE_BTN_H * s),
      col(t.surface),
      1,
    );
    shakeBtn.setStrokeStyle(2, col(t.border), 1);
    shakeBtn.setInteractive({ useHandCursor: true });
    container.add(shakeBtn);

    const shakeLabel = this.scene.add.text(0, shakeY, "", {
      fontFamily: font("ui"),
      fontSize: scaledFont(12, s),
      color: t.text,
    });
    shakeLabel.setOrigin(0.5);
    shakeLabel.setInteractive({ useHandCursor: true });
    container.add(shakeLabel);
    this.shakeLabel = shakeLabel;
    this.refreshShakeLabel();

    const toggleShake = (): void => {
      const current = loadSettings();
      saveSettings({ ...current, screenShake: !current.screenShake });
      this.refreshShakeLabel();
    };
    shakeBtn.on("pointerdown", toggleShake);
    shakeLabel.on("pointerdown", toggleShake);
    this.keydownShakeHandler = toggleShake;
    this.scene.input.keyboard?.on(
      `keydown-${SETTINGS.SHAKE_TOGGLE_KEY}`,
      this.keydownShakeHandler,
    );

    // ---------- Visual theme selector ----------
    const themeLabel = this.scene.add.text(0, top + Math.round(238 * s), "VISUAL THEME", {
      fontFamily: font("ui"),
      fontSize: scaledFont(12, s),
      color: t.muted,
      letterSpacing: 2,
    });
    themeLabel.setOrigin(0.5);
    container.add(themeLabel);

    const btnGap = Math.round(8 * s);
    const btnW = Math.floor(
      (this.trackWidth - btnGap * (THEMES.length - 1)) / THEMES.length,
    );
    const btnH = Math.round(46 * s);
    const themeRowY = top + Math.round(282 * s);

    THEMES.forEach((def, i) => {
      const bx = trackXStart + btnW / 2 + i * (btnW + btnGap);
      const isActive = def.id === t.id;
      const btn = this.scene.add.rectangle(
        bx,
        themeRowY,
        btnW,
        btnH,
        col(isActive ? def.accent : def.surface),
        1,
      );
      btn.setStrokeStyle(2, col(isActive ? def.accent : def.border), isActive ? 1 : 0.7);
      btn.setInteractive({ useHandCursor: true });
      container.add(btn);

      const label = this.scene.add.text(bx, themeRowY - Math.round(6 * s), def.name, {
        fontFamily: font("ui"),
        fontSize: scaledFont(11, s),
        color: isActive ? def.inverse : def.text,
        align: "center",
        wordWrap: { width: btnW - Math.round(8 * s) },
      });
      label.setOrigin(0.5);
      container.add(label);

      const swatchColors = [def.accent, def.accent2, def.accent3];
      swatchColors.forEach((c, k) => {
        const dot = this.scene.add.circle(
          bx + (k - 1) * Math.round(11 * s),
          themeRowY + Math.round(11 * s),
          Math.max(2, Math.round(3.2 * s)),
          col(c),
          1,
        );
        dot.setStrokeStyle(1, col(def.id === "comic" ? "#0b0518" : def.panel), 1);
        container.add(dot);
      });

      const pick = (): void => {
        ThemeSettings.set(def.id);
        this.hide();
        this.onThemeChange?.(def.id);
      };
      btn.on("pointerdown", pick);
      label.on("pointerdown", pick);
    });

    const bottomHint = this.scene.add.text(
      0,
      PANEL_HEIGHT / 2 - Math.round(20 * s),
      "Press ESC to close",
      {
        fontFamily: font("body"),
        fontSize: scaledFont(11, s),
        color: t.dim,
      },
    );
    bottomHint.setOrigin(0.5);
    container.add(bottomHint);

    this.container = container;
  }

  /**
   * Remove the panel from the scene display list. Idempotent.
   */
  public hide(): void {
    if (!this.container) {
      return;
    }
    this.detachDragHandlers();
    if (this.keydownShakeHandler) {
      this.scene.input.keyboard?.off(
        `keydown-${SETTINGS.SHAKE_TOGGLE_KEY}`,
        this.keydownShakeHandler,
      );
      this.keydownShakeHandler = null;
    }
    this.clearDebounceTimer();
    this.container.destroy(true);
    this.container = null;
  }

  public destroy(): void {
    this.hide();
  }

  public isVisible(): boolean {
    return this.container !== null;
  }

  // ---------------------------------------------------------------------
  // Internal: slider drag
  // ---------------------------------------------------------------------

  private beginDrag(pointer: Phaser.Input.Pointer): void {
    this.isDragging = true;
    const dragId = pointer.id;

    const onMove = (p: Phaser.Input.Pointer): void => {
      if (!this.isDragging) return;
      if (p.id !== dragId) return;
      this.applyPointerToVolume(p);
    };
    const onUp = (): void => {
      this.isDragging = false;
      this.detachDragHandlers();
      this.flushSave();
    };

    this.pointerMoveHandler = onMove;
    this.pointerUpHandler = onUp;
    this.scene.input.on("pointermove", onMove);
    this.scene.input.on("pointerup", onUp);
    this.scene.input.on("pointerupoutside", onUp);
  }

  private detachDragHandlers(): void {
    if (this.pointerMoveHandler) {
      this.scene.input.off("pointermove", this.pointerMoveHandler);
      this.pointerMoveHandler = null;
    }
    if (this.pointerUpHandler) {
      this.scene.input.off("pointerup", this.pointerUpHandler);
      this.scene.input.off("pointerupoutside", this.pointerUpHandler);
      this.pointerUpHandler = null;
    }
  }

  private jumpToPointer(pointer: Phaser.Input.Pointer): void {
    this.applyPointerToVolume(pointer);
  }

  private applyPointerToVolume(pointer: Phaser.Input.Pointer): void {
    const localX = pointer.worldX - (this.container?.x ?? 0);
    const ratio = Phaser.Math.Clamp(
      (localX - this.trackX) / this.trackWidth,
      0,
      1,
    );
    const snapped = Math.round(ratio / SLIDER_STEP) * SLIDER_STEP;
    const clamped = Math.max(0, Math.min(1, snapped));

    this.applyVolumeToVisuals(clamped);
    this.audio.setVolume(clamped, false);
    this.scheduleSave();
  }

  private applyVolumeToVisuals(volume: number): void {
    if (!this.container) {
      return;
    }
    const fillW = Math.round(this.trackWidth * volume);
    const knobX = this.trackX + fillW;

    this.knob.setPosition(knobX, this.knob.y);

    const fillCx = this.trackX + fillW / 2;
    this.trackFill.setPosition(fillCx, this.trackFill.y);
    this.trackFill.setSize(
      Math.max(1, fillW),
      Math.round(SLIDER_TRACK_HEIGHT * scaleFactor(this.scene.scale.width)),
    );

    if (this.valueLabel) {
      this.valueLabel.setText(`${Math.round(volume * 100)}%`);
    }
  }

  private refreshShakeLabel(): void {
    if (!this.shakeLabel) return;
    const enabled = loadSettings().screenShake;
    this.shakeLabel.setText(`[ SCREEN SHAKE: ${enabled ? "ON" : "OFF"} ]`);
  }

  private refreshMuteLabel(): void {
    if (!this.muteLabel) return;
    this.muteLabel.setText(this.scene.sound.mute ? "[ UNMUTE ]" : "[ MUTE ]");
  }

  // ---------------------------------------------------------------------
  // Internal: debounced persistence
  // ---------------------------------------------------------------------

  private scheduleSave(): void {
    this.clearDebounceTimer();
    this.debounceTimer = this.scene.time.delayedCall(
      SLIDER_SAVE_DEBOUNCE_MS,
      () => {
        AudioSettings.save(AudioSettings.getSettings());
        this.debounceTimer = null;
      },
    );
  }

  private flushSave(): void {
    this.clearDebounceTimer();
    AudioSettings.save(AudioSettings.getSettings());
  }

  private clearDebounceTimer(): void {
    if (this.debounceTimer) {
      this.debounceTimer.remove(false);
      this.debounceTimer = null;
    }
  }
}

// Re-exported helper kept for callers that build theme-colored text labels.
export function themeHexToCss(hex: string): string {
  return hexToCss(col(hex));
}
