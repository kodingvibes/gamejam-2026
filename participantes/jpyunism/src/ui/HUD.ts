import Phaser from "phaser";
import { Player } from "../entities/Player";
import { WaveManager } from "../systems/WaveManager";
import { LevelUpManager } from "../systems/LevelUpManager";
import { type ComboState } from "../systems/ComboTracker";
import { OVERDRIVE } from "../core/Constants";
import { getHUDLayout, type HUDLayout, type Rect } from "./HUDLayout";
import { col, font, theme, type ThemeId } from "../core/Theme";

const MONO = '"Share Tech Mono", monospace';

export interface HUDOptions {
  onWeaponSlot?: (index: number) => void;
  onPauseRequested?: () => void;
  getHostiles?: () => number;
}

interface SlotVisual {
  bg: Phaser.GameObjects.Graphics;
  keyText: Phaser.GameObjects.Text;
  nameText: Phaser.GameObjects.Text;
  cdFill: Phaser.GameObjects.Graphics;
  cdRect: { x: number; y: number; w: number; h: number };
  activeColor: string;
  inactiveColor: string;
}

/**
 * Per-theme diegetic HUD mirroring the visual mockups (synthwave / neon noir /
 * comic juice). Interactive hit zones for pause and weapon switching stay at
 * the historical HUDLayout coordinates so mouse, touch and E2E flows keep
 * working while the visuals match each mock's composition.
 */
export class HUD {
  private scene: Phaser.Scene;
  private options: HUDOptions;
  private themeId: ThemeId;
  private layout!: HUDLayout;
  private root: Phaser.GameObjects.Container | null = null;
  private zones: Phaser.GameObjects.Zone[] = [];
  private resizeHandler: ((gameSize: Phaser.Structs.Size) => void) | null = null;

  public coins = 0;

  // Dynamic refs.
  private hpFill: Phaser.GameObjects.Graphics | null = null;
  private hpRect: { x: number; y: number; w: number; h: number } | null = null;
  private hpColors: number[] = [];
  private shieldFill: Phaser.GameObjects.Graphics | null = null;
  private shieldRect: { x: number; y: number; w: number; h: number } | null = null;
  private shieldColors: number[] = [];
  private xpFill: Phaser.GameObjects.Graphics | null = null;
  private xpRect: { x: number; y: number; w: number; h: number } | null = null;
  private xpColors: number[] = [];
  private countFill: Phaser.GameObjects.Graphics | null = null;
  private countRect: { x: number; y: number; w: number; h: number } | null = null;
  private pips: Phaser.GameObjects.Graphics | null = null;
  private pipsRect: { x: number; y: number; w: number; h: number } | null = null;

  private hpText: Phaser.GameObjects.Text | null = null;
  private shieldText: Phaser.GameObjects.Text | null = null;
  private coinsText: Phaser.GameObjects.Text | null = null;
  private waveText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private xpText: Phaser.GameObjects.Text | null = null;
  private hordeText: Phaser.GameObjects.Text | null = null;
  private hostilesText: Phaser.GameObjects.Text | null = null;
  private slots: SlotVisual[] = [];

  // Tactical trays: Mobility (Drift + Hot-Swap), Build summary, and Racha + Overdrive.
  private mobilityBg: Phaser.GameObjects.Graphics | null = null;
  private driftStatusText: Phaser.GameObjects.Text | null = null;
  private hotSwapStatusText: Phaser.GameObjects.Text | null = null;
  private driftBarFill: Phaser.GameObjects.Graphics | null = null;
  private hotSwapBarFill: Phaser.GameObjects.Graphics | null = null;
  private driftBarRect: Rect | null = null;
  private hotSwapBarRect: Rect | null = null;

  private buildBg: Phaser.GameObjects.Graphics | null = null;
  private buildTitleText: Phaser.GameObjects.Text | null = null;
  private buildChipsText: Phaser.GameObjects.Text | null = null;

  private statusBg: Phaser.GameObjects.Graphics | null = null;
  private comboText: Phaser.GameObjects.Text | null = null;
  private overdriveText: Phaser.GameObjects.Text | null = null;
  private comboBarFill: Phaser.GameObjects.Graphics | null = null;
  private comboBarRect: Rect | null = null;
  private trayBounds: { mobility: Rect; build: Rect; status: Rect } | null = null;

  private lastHp = -1;
  private lastShield = -1;
  private lastCoins = -1;
  private lastWave = -1;
  private lastLevel = -1;
  private lastXpBucket = -1;
  private lastHordeBucket = -1;
  private lastHostiles = -1;
  private lastActiveIdx = -1;
  private lastCd: [number, number] = [-1, -1];
  private lastBuildSignature = "";
  private lastMobilitySignature = "";
  private lastStatusSignature = "";

  constructor(scene: Phaser.Scene, options: HUDOptions = {}) {
    this.scene = scene;
    this.options = options;
    this.themeId = theme().id;
    this.buildLayout(scene.scale.width, scene.scale.height);
    this.resizeHandler = (gameSize) => this.buildLayout(gameSize.width, gameSize.height);
    scene.scale.on("resize", this.resizeHandler);
  }

  private destroyBuilt(): void {
    for (const z of this.zones) z.destroy();
    this.zones = [];
    this.root?.destroy(true);
    this.root = null;
    this.hpFill = this.shieldFill = this.xpFill = this.countFill = this.pips = null;
    this.hpText = this.shieldText = this.coinsText = this.waveText = null;
    this.levelText = this.xpText = this.hordeText = this.hostilesText = null;
    this.slots = [];
    this.mobilityBg = this.driftBarFill = this.hotSwapBarFill = null;
    this.buildBg = this.statusBg = this.comboBarFill = null;
    this.driftStatusText = this.hotSwapStatusText = null;
    this.buildTitleText = this.buildChipsText = null;
    this.comboText = this.overdriveText = null;
    this.driftBarRect = this.hotSwapBarRect = this.comboBarRect = null;
    this.trayBounds = null;
    this.lastBuildSignature = "";
    this.lastMobilitySignature = "";
    this.lastStatusSignature = "";
  }

  private fs(px: number, s: number): string {
    return `${Math.max(8, Math.round(px * s))}px`;
  }

  private buildLayout(width: number, height: number): void {
    this.destroyBuilt();
    this.themeId = theme().id;
    this.layout = getHUDLayout(width, height);
    const s = this.layout.scale;
    this.root = this.scene.add.container(0, 0).setDepth(900).setScrollFactor(0);

    // Invisible interactive zones at the historical layout coordinates.
    const p = this.layout.pause;
    const pauseZone = this.scene.add
      .zone(p.x + p.w / 2, p.y + p.h / 2, p.w, p.h)
      .setScrollFactor(0)
      .setDepth(950)
      .setInteractive();
    pauseZone.on("pointerdown", () => this.options.onPauseRequested?.());
    this.zones.push(pauseZone);

    for (let i = 0; i < 2; i++) {
      const r = this.layout.weaponSlots[i];
      const z = this.scene.add
        .zone(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h)
        .setScrollFactor(0)
        .setDepth(950)
        .setInteractive();
      z.on("pointerdown", () => this.options.onWeaponSlot?.(i));
      this.zones.push(z);
    }

    if (this.themeId === "synthwave") this.buildSynth(width, height, s);
    else if (this.themeId === "noir") this.buildNoir(width, height, s);
    else this.buildComic(width, height, s);

    this.buildTacticalTrays(s);
  }

  private drawTrayFrame(
    g: Phaser.GameObjects.Graphics,
    rect: Rect,
    s: number,
  ): void {
    const t = theme();
    g.clear();
    if (this.themeId === "comic") {
      g.fillStyle(0x0b0518, 1);
      g.fillRoundedRect(rect.x + 3 * s, rect.y + 3 * s, rect.w, rect.h, 8 * s);
      g.fillStyle(0x2b1266, 0.94);
      g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 8 * s);
      g.lineStyle(Math.max(2, 2.5 * s), 0x0b0518, 1);
      g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 8 * s);
    } else if (this.themeId === "noir") {
      g.fillStyle(0x060d18, 0.86);
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      g.lineStyle(1, col(t.accent), 0.38);
      g.strokeRect(rect.x, rect.y, rect.w, rect.h);
    } else {
      g.fillStyle(0x0a041a, 0.78);
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
      g.lineStyle(1, col(t.accent), 0.36);
      g.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
  }

  private buildTacticalTrays(s: number): void {
    const root = this.root!;
    const t = theme();
    const trayFontPx = `${Math.max(11, Math.round(11 * s))}px`;
    const uiFont = font("ui");
    const monoFont = this.themeId === "noir" ? MONO : uiFont;

    const mobY = Math.max(this.layout.mobilityTray.y, Math.ceil(128 * s));
    const mobRect: Rect = {
      x: this.layout.mobilityTray.x,
      y: mobY,
      w: this.layout.mobilityTray.w,
      h: this.layout.mobilityTray.h,
    };
    const buildRect: Rect = {
      x: mobRect.x,
      y: mobY + mobRect.h + 6,
      w: mobRect.w,
      h: this.layout.buildTray.h,
    };
    const statusRect: Rect = { ...this.layout.statusRightTray };
    this.trayBounds = { mobility: mobRect, build: buildRect, status: statusRect };

    // 1) Mobility tray: Drift Dash + Hot-Swap
    this.mobilityBg = this.scene.add.graphics();
    this.drawTrayFrame(this.mobilityBg, mobRect, s);
    root.add(this.mobilityBg);

    const colW = Math.floor((mobRect.w - 18) / 2);
    const padX = mobRect.x + 8;
    const rightColX = padX + colW + 4;
    this.driftStatusText = this.scene.add.text(padX, mobRect.y + 5, "DRIFT LISTO", {
      fontFamily: monoFont,
      fontSize: trayFontPx,
      fontStyle: "bold",
      color: t.accent,
    });
    this.hotSwapStatusText = this.scene.add.text(
      rightColX,
      mobRect.y + 5,
      "RELEVO LISTO",
      {
        fontFamily: monoFont,
        fontSize: trayFontPx,
        fontStyle: "bold",
        color: t.accent2,
      },
    );
    this.driftBarRect = {
      x: padX,
      y: mobRect.y + mobRect.h - 9,
      w: colW,
      h: 4,
    };
    this.hotSwapBarRect = {
      x: rightColX,
      y: mobRect.y + mobRect.h - 9,
      w: colW,
      h: 4,
    };
    this.driftBarFill = this.scene.add.graphics();
    this.hotSwapBarFill = this.scene.add.graphics();
    root.add([
      this.driftStatusText,
      this.hotSwapStatusText,
      this.driftBarFill,
      this.hotSwapBarFill,
    ]);

    // 2) Permanent Build tray: Mejoras / Evoluciones summary
    this.buildBg = this.scene.add.graphics();
    this.drawTrayFrame(this.buildBg, buildRect, s);
    root.add(this.buildBg);

    this.buildTitleText = this.scene.add.text(
      buildRect.x + 8,
      buildRect.y + 4,
      "BUILD · 0 MEJORAS",
      {
        fontFamily: monoFont,
        fontSize: trayFontPx,
        fontStyle: "bold",
        color: t.text,
      },
    );
    this.buildChipsText = this.scene.add.text(
      buildRect.x + 8,
      buildRect.y + Math.max(17, Math.round(buildRect.h * 0.48)),
      "Subí de nivel para elegir",
      {
        fontFamily: uiFont,
        fontSize: trayFontPx,
        color: t.muted,
      },
    );
    root.add([this.buildTitleText, this.buildChipsText]);

    // 3) Status tray: Racha + Overdrive
    this.statusBg = this.scene.add.graphics();
    this.drawTrayFrame(this.statusBg, statusRect, s);
    root.add(this.statusBg);

    this.comboText = this.scene.add.text(statusRect.x + 8, statusRect.y + 5, "RACHA ×1.0", {
      fontFamily: monoFont,
      fontSize: trayFontPx,
      fontStyle: "bold",
      color: t.coin,
    });
    this.overdriveText = this.scene.add
      .text(statusRect.x + statusRect.w - 8, statusRect.y + 5, "", {
        fontFamily: monoFont,
        fontSize: trayFontPx,
        fontStyle: "bold",
        color: t.accent2,
      })
      .setOrigin(1, 0);
    this.comboBarRect = {
      x: statusRect.x + 8,
      y: statusRect.y + statusRect.h - 9,
      w: statusRect.w - 16,
      h: 4,
    };
    this.comboBarFill = this.scene.add.graphics();
    root.add([this.comboText, this.overdriveText, this.comboBarFill]);
  }

  public getHudDebugInfo(): {
    themeId: ThemeId;
    hordeLabel: string;
    driftLabel: string;
    hotSwapLabel: string;
    buildTitle: string;
    buildChips: string;
    comboLabel: string;
    overdriveLabel: string;
    fontPx: number;
    traysVisible: boolean;
    trays: { mobility: Rect; build: Rect; status: Rect } | null;
  } {
    return {
      themeId: this.themeId,
      hordeLabel: this.hordeText?.text ?? "",
      driftLabel: this.driftStatusText?.text ?? "",
      hotSwapLabel: this.hotSwapStatusText?.text ?? "",
      buildTitle: this.buildTitleText?.text ?? "",
      buildChips: this.buildChipsText?.text ?? "",
      comboLabel: this.comboText?.text ?? "",
      overdriveLabel: this.overdriveText?.text ?? "",
      fontPx: this.driftStatusText ? parseFloat(this.driftStatusText.style.fontSize as string) : 0,
      traysVisible:
        Boolean(this.root?.visible) &&
        Boolean(this.driftStatusText?.visible) &&
        Boolean(this.buildTitleText?.visible) &&
        Boolean(this.comboText?.visible),
      trays: this.trayBounds,
    };
  }

  private addSlotZone(x: number, y: number, w: number, h: number, index: number): void {
    const z = this.scene.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setScrollFactor(0)
      .setDepth(951)
      .setInteractive({ useHandCursor: true });
    z.on("pointerdown", () => this.options.onWeaponSlot?.(index));
    this.zones.push(z);
  }

  // ------------------------------------------------------------------
  // Synthwave HUD (01-synthwave-arcade.html)
  // ------------------------------------------------------------------

  private buildSynth(width: number, height: number, s: number): void {
    const root = this.root!;
    const g = this.scene.add.graphics();
    root.add(g);

    // Top-left panel: 18,18 330x92, cut corners.
    const tl = { x: 18 * s, y: 18 * s, w: 330 * s, h: 92 * s };
    const cut = 14 * s;
    const panelPath = (x: number, y: number, w: number, h: number, flip: boolean) => {
      g.beginPath();
      if (!flip) {
        g.moveTo(x, y);
        g.lineTo(x + w - cut, y);
        g.lineTo(x + w, y + cut);
        g.lineTo(x + w, y + h);
        g.lineTo(x + cut, y + h);
        g.lineTo(x, y + h - cut);
      } else {
        g.moveTo(x + cut, y);
        g.lineTo(x + w, y);
        g.lineTo(x + w, y + h - cut);
        g.lineTo(x + w - cut, y + h);
        g.lineTo(x, y + h);
        g.lineTo(x, y + cut);
      }
      g.closePath();
    };
    panelPath(tl.x, tl.y, tl.w, tl.h, false);
    g.fillStyle(0x0a041a, 0.72);
    g.fillPath();
    panelPath(tl.x, tl.y, tl.w, tl.h, false);
    g.lineStyle(1 * s, 0x00f0ff, 0.33);
    g.strokePath();
    g.lineStyle(6 * s, 0x00f0ff, 0.05);
    g.strokePath();

    root.add(
      this.scene.add.text(tl.x + 15 * s, tl.y + 13 * s, "VANGUARD // MK-II", {
        fontFamily: '"Orbitron", monospace',
        fontSize: this.fs(13, s),
        fontStyle: "bold",
        color: "#ff2bd6",
        letterSpacing: 1.56 * s,
      }),
    );
    root.add(
      this.scene.add
        .text(tl.x + tl.w - 15 * s, tl.y + 15 * s, "SECTOR 09", {
          fontFamily: '"Orbitron", monospace',
          fontSize: this.fs(9, s),
          color: "#7d6db0",
          letterSpacing: 1.8 * s,
        })
        .setOrigin(1, 0),
    );

    // HP row.
    const row1Y = tl.y + 37 * s;
    const row2Y = tl.y + 61 * s;
    const barX = tl.x + 75 * s;
    const barW = 158 * s;
    const barH = 14 * s;
    root.add(
      this.scene.add.text(tl.x + 15 * s, row1Y + 1 * s, "VIDA", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(11, s),
        fontStyle: "bold",
        color: "#ff5fd8",
        letterSpacing: 1.54 * s,
      }),
    );
    root.add(
      this.scene.add.text(tl.x + 15 * s, row2Y + 1 * s, "ESCUDO", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(11, s),
        fontStyle: "bold",
        color: "#9fe9ff",
        letterSpacing: 1.54 * s,
      }),
    );

    g.fillStyle(0x1b0d38, 1);
    g.fillRect(barX, row1Y + 2 * s, barW, barH);
    g.lineStyle(1 * s, 0x4a2a8a, 1);
    g.strokeRect(barX, row1Y + 2 * s, barW, barH);
    g.fillStyle(0x1b0d38, 1);
    g.fillRect(barX, row2Y + 2 * s, barW, barH);
    g.lineStyle(1 * s, 0x4a2a8a, 1);
    g.strokeRect(barX, row2Y + 2 * s, barW, barH);

    this.hpFill = this.scene.add.graphics();
    this.hpRect = { x: barX, y: row1Y + 2 * s, w: barW, h: barH };
    this.hpColors = [0xff2bd6, 0xff5f7a, 0xffe14d];
    root.add(this.hpFill);
    this.shieldFill = this.scene.add.graphics();
    this.shieldRect = { x: barX, y: row2Y + 2 * s, w: barW, h: barH };
    this.shieldColors = [0x00c2ff, 0x00f0ff];
    root.add(this.shieldFill);

    this.hpText = this.scene.add
      .text(tl.x + tl.w - 15 * s, row1Y, "100/100", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(14, s),
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(1, 0);
    this.shieldText = this.scene.add
      .text(tl.x + tl.w - 15 * s, row2Y, "50/50", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(14, s),
        fontStyle: "bold",
        color: "#ffffff",
      })
      .setOrigin(1, 0);
    root.add([this.hpText, this.shieldText]);

    // Top-center wave block.
    const cx = width / 2;
    root.add(
      this.scene.add
        .text(cx - 28 * s, 30 * s, "OLEADA", {
          fontFamily: '"Orbitron", monospace',
          fontSize: this.fs(10, s),
          fontStyle: "bold",
          color: "#ff2bd6",
          letterSpacing: 2.2 * s,
        })
        .setOrigin(0.5),
    );
    this.waveText = this.scene.add
      .text(cx + 30 * s, 30 * s, "01", {
        fontFamily: '"Orbitron", monospace',
        fontSize: this.fs(26, s),
        fontStyle: "900",
        color: "#ffe14d",
        letterSpacing: 1.56 * s,
      })
      .setOrigin(0.5)
      .setShadow(0, 0, "#ffe14d", 16 * s, true, true);
    root.add(this.waveText);

    this.pips = this.scene.add.graphics();
    this.pipsRect = { x: cx - 55 * s, y: 56 * s, w: 109 * s, h: 6 * s };
    root.add(this.pips);

    const hordeBar = { x: cx - 120 * s, y: 69 * s, w: 240 * s, h: 4 * s };
    g.fillStyle(0x1b0d38, 1);
    g.fillRect(hordeBar.x, hordeBar.y, hordeBar.w, hordeBar.h);
    this.countFill = this.scene.add.graphics();
    this.countRect = hordeBar;
    root.add(this.countFill);

    this.hordeText = this.scene.add
      .text(cx, 77 * s, "PRÓXIMA HORDA 25s", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(10, s),
        fontStyle: "600",
        color: "#7d6db0",
        letterSpacing: 1.6 * s,
      })
      .setOrigin(0.5, 0);
    root.add(this.hordeText);

    // Top-right panel.
    const tr = { x: width - 268 * s, y: 18 * s, w: 250 * s, h: 82 * s };
    panelPath(tr.x, tr.y, tr.w, tr.h, true);
    g.fillStyle(0x0a041a, 0.72);
    g.fillPath();
    panelPath(tr.x, tr.y, tr.w, tr.h, true);
    g.lineStyle(1 * s, 0x00f0ff, 0.33);
    g.strokePath();

    const coinLabel = this.scene.add
      .text(tr.x + tr.w - 15 * s, tr.y + 13 * s, "CHATARRA", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(11, s),
        color: "#8a76bd",
        letterSpacing: 1.98 * s,
      })
      .setOrigin(1, 0);
    root.add(coinLabel);
    this.coinsText = this.scene.add
      .text(tr.x + tr.w - 15 * s, tr.y + 11 * s, "◆ 0", {
        fontFamily: '"Orbitron", monospace',
        fontSize: this.fs(18, s),
        fontStyle: "bold",
        color: "#ffe14d",
      })
      .setOrigin(1, 0)
      .setShadow(0, 0, "#ffe14d", 10 * s, true, true);
    // Place coins value left of the label.
    this.coinsText.setX(tr.x + tr.w - 15 * s - coinLabel.width - 6 * s);
    root.add(this.coinsText);

    root.add(
      this.scene.add.text(tr.x + 15 * s, tr.y + 43 * s, "NIVEL 1", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(12, s),
        fontStyle: "bold",
        color: "#00f0ff",
        letterSpacing: 1.44 * s,
      }),
    );
    this.levelText = root.list[root.list.length - 1] as Phaser.GameObjects.Text;
    this.xpText = this.scene.add
      .text(tr.x + tr.w - 15 * s, tr.y + 43 * s, "XP 0/8", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(11, s),
        fontStyle: "bold",
        color: "#7d6db0",
      })
      .setOrigin(1, 0);
    root.add(this.xpText);
    const xpRect = { x: tr.x + 15 * s, y: tr.y + 62 * s, w: 220 * s, h: 7 * s };
    g.fillStyle(0x1b0d38, 1);
    g.fillRect(xpRect.x, xpRect.y, xpRect.w, xpRect.h);
    g.lineStyle(1 * s, 0x4a2a8a, 1);
    g.strokeRect(xpRect.x, xpRect.y, xpRect.w, xpRect.h);
    this.xpFill = this.scene.add.graphics();
    this.xpRect = xpRect;
    this.xpColors = [0x00f0ff, 0xb06bff];
    root.add(this.xpFill);

    // Bottom-left weapon slots.
    const slotW = 152 * s;
    const slotH = 72 * s;
    const slotGap = 10 * s;
    for (let i = 0; i < 2; i++) {
      const sx = 18 * s + i * (slotW + slotGap);
      const sy = height - 20 * s - slotH;
      const sg = this.scene.add.graphics();
      const cutS = 12 * s;
      const path = (gg: Phaser.GameObjects.Graphics) => {
        gg.beginPath();
        gg.moveTo(sx, sy);
        gg.lineTo(sx + slotW, sy);
        gg.lineTo(sx + slotW, sy + slotH - cutS);
        gg.lineTo(sx + slotW - cutS, sy + slotH);
        gg.lineTo(sx, sy + slotH);
        gg.closePath();
      };
      path(sg);
      sg.fillStyle(0x0a041a, 0.78);
      sg.fillPath();
      root.add(sg);
      const keyText = this.scene.add.text(sx + 12 * s, sy + 8 * s, "", {
        fontFamily: '"Orbitron", monospace',
        fontSize: this.fs(9, s),
        color: "#7d6db0",
        letterSpacing: 1.8 * s,
      });
      const nameText = this.scene.add.text(sx + 12 * s, sy + 26 * s, "", {
        fontFamily: '"Rajdhani", sans-serif',
        fontSize: this.fs(16, s),
        fontStyle: "bold",
        color: "#9fe9ff",
        letterSpacing: 1.6 * s,
      });
      const cdFill = this.scene.add.graphics();
      root.add([keyText, nameText, cdFill]);
      this.slots.push({
        bg: sg,
        keyText,
        nameText,
        cdFill,
        cdRect: { x: sx + 12 * s, y: sy + slotH - 8 * s, w: slotW - 24 * s, h: Math.max(2, 3 * s) },
        activeColor: "#00f0ff",
        inactiveColor: "#3c1f7a",
      });
      this.addSlotZone(sx, sy, slotW, slotH, i);
    }

    // Bottom-right key hints.
    root.add(
      this.scene.add
        .text(width - 22 * s, height - 24 * s, "[Q] CAMBIAR ARMA · [ESC] PAUSA", {
          fontFamily: '"Rajdhani", sans-serif',
          fontSize: this.fs(11, s),
          fontStyle: "600",
          color: "#7d6db0",
          letterSpacing: 1.76 * s,
        })
        .setOrigin(1, 1),
    );
  }

  // ------------------------------------------------------------------
  // Neon Noir HUD (02-neon-noir-holo.html)
  // ------------------------------------------------------------------

  private buildNoir(width: number, height: number, s: number): void {
    const root = this.root!;
    const g = this.scene.add.graphics();
    root.add(g);

    // Top-left angled panel.
    const lw = 392 * s;
    const lh = 115 * s;
    g.fillStyle(0x060d18, 0.85);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(lw, 0);
    g.lineTo(lw * 0.86, lh);
    g.lineTo(0, lh);
    g.closePath();
    g.fillPath();
    g.fillStyle(0x060d18, 0.35);
    g.beginPath();
    g.moveTo(lw * 0.5, 0);
    g.lineTo(lw, 0);
    g.lineTo(lw * 0.86, lh);
    g.lineTo(lw * 0.36, lh);
    g.closePath();
    g.fillPath();

    root.add(
      this.scene.add.text(24 * s, 22 * s, "VANGUARD · MK-II", {
        fontFamily: '"Chakra Petch", sans-serif',
        fontSize: this.fs(14, s),
        fontStyle: "bold",
        color: "#eaf9ff",
        letterSpacing: 2.24 * s,
      }),
    );
    root.add(
      this.scene.add.text(24 * s + 190 * s, 25 * s, "CONEXIÓN ESTABLE", {
        fontFamily: MONO,
        fontSize: this.fs(10, s),
        color: "#ff5a6e",
        letterSpacing: 1 * s,
      }),
    );

    const row1 = 59 * s;
    const row2 = 85 * s;
    root.add(
      this.scene.add.text(24 * s, row1 + 2 * s, "HP", {
        fontFamily: MONO,
        fontSize: this.fs(10, s),
        color: "#6b8aa5",
      }),
    );
    root.add(
      this.scene.add.text(24 * s, row2 + 2 * s, "SH", {
        fontFamily: MONO,
        fontSize: this.fs(10, s),
        color: "#6b8aa5",
      }),
    );
    const trackX = 64 * s;
    const trackW = 216 * s;
    const trackH = 8 * s;
    g.fillStyle(0xffffff, 0.07);
    g.fillRect(trackX, row1, trackW, trackH);
    g.fillRect(trackX, row2, trackW, trackH);

    this.hpFill = this.scene.add.graphics();
    this.hpRect = { x: trackX, y: row1, w: trackW, h: trackH };
    this.hpColors = [0xff5a6e, 0xff8a7a];
    root.add(this.hpFill);
    this.shieldFill = this.scene.add.graphics();
    this.shieldRect = { x: trackX, y: row2, w: trackW, h: trackH };
    this.shieldColors = [0x2aa9ff, 0x5ff5ff];
    root.add(this.shieldFill);

    this.hpText = this.scene.add
      .text(lw - 26 * s, row1 - 4 * s, "100/100", {
        fontFamily: MONO,
        fontSize: this.fs(12, s),
        color: "#ffffff",
      })
      .setOrigin(1, 0);
    this.shieldText = this.scene.add
      .text(lw - 26 * s, row2 - 4 * s, "50/50", {
        fontFamily: MONO,
        fontSize: this.fs(12, s),
        color: "#ffffff",
      })
      .setOrigin(1, 0);
    root.add([this.hpText, this.shieldText]);

    // Top-right angled panel.
    const trW = 266 * s;
    const trX = width - 22 * s - trW;
    const trH = 150 * s;
    g.fillStyle(0x060d18, 0.85);
    g.beginPath();
    g.moveTo(trX + trW * 0.24, 20 * s);
    g.lineTo(trX + trW, 20 * s);
    g.lineTo(trX + trW, trH + 20 * s);
    g.lineTo(trX, trH + 20 * s);
    g.closePath();
    g.fillPath();

    const right = trX + trW - 16 * s;
    const waveNum = this.scene.add
      .text(right, 49 * s, "01", {
        fontFamily: '"Chakra Petch", sans-serif',
        fontSize: this.fs(26, s),
        fontStyle: "bold",
        color: "#ffb454",
      })
      .setOrigin(1, 0.5);
    root.add(waveNum);
    this.waveText = waveNum;
    root.add(
      this.scene.add
        .text(right - waveNum.width - 4 * s, 49 * s, "OLEADA", {
          fontFamily: '"Chakra Petch", sans-serif',
          fontSize: this.fs(15, s),
          fontStyle: "bold",
          color: "#eaf9ff",
          letterSpacing: 3 * s,
        })
        .setOrigin(1, 0.5),
    );

    this.hostilesText = this.scene.add
      .text(right, 66 * s, "HOSTILES 00 · SECTOR 09", {
        fontFamily: MONO,
        fontSize: this.fs(10, s),
        color: "#6b8aa5",
        letterSpacing: 1.2 * s,
      })
      .setOrigin(1, 0)
      .setShadow(0, 0, "#6b8aa5", 0, false, false);
    root.add(this.hostilesText);

    const ruleW = 210 * s;
    const ruleX = right - ruleW;
    g.fillStyle(0xffffff, 0.1);
    g.fillRect(ruleX, 87 * s, ruleW, 2 * s);
    this.countFill = this.scene.add.graphics();
    this.countRect = { x: ruleX, y: 87 * s, w: ruleW, h: 2 * s };
    root.add(this.countFill);

    this.hordeText = this.scene.add
      .text(right, 92 * s, "PRÓXIMA HORDA · 25s", {
        fontFamily: MONO,
        fontSize: this.fs(9, s),
        color: "#4d6680",
        letterSpacing: 1.26 * s,
      })
      .setOrigin(1, 0);
    root.add(this.hordeText);

    // Resource line.
    root.add(
      this.scene.add
        .text(right - 70 * s, 114 * s, "NIVEL", {
          fontFamily: MONO,
          fontSize: this.fs(12, s),
          color: "#6b8aa5",
        })
        .setOrigin(1, 0),
    );
    this.levelText = this.scene.add
      .text(right, 114 * s, "1", {
        fontFamily: MONO,
        fontSize: this.fs(12, s),
        color: "#ffb454",
      })
      .setOrigin(1, 0);
    root.add(this.levelText);
    this.coinsText = this.scene.add
      .text(right, 114 * s, "0", {
        fontFamily: MONO,
        fontSize: this.fs(12, s),
        color: "#ffb454",
      })
      .setOrigin(1, 0);
    // "CHATARRA 0   NIVEL 1" right aligned like the mock.
    root.add(
      this.scene.add
        .text(right - 118 * s, 114 * s, "CHATARRA", {
          fontFamily: MONO,
          fontSize: this.fs(12, s),
          color: "#6b8aa5",
        })
        .setOrigin(1, 0),
    );
    this.coinsText.setOrigin(1, 0);
    this.coinsText.setX(right - 114 * s);

    // XP line.
    const xpTrackW = 150 * s;
    const xpX = right - xpTrackW;
    g.fillStyle(0xffffff, 0.09);
    g.fillRect(xpX, 139 * s, xpTrackW, 4 * s);
    this.xpFill = this.scene.add.graphics();
    this.xpRect = { x: xpX, y: 139 * s, w: xpTrackW, h: 4 * s };
    this.xpColors = [0xa07bff, 0xa07bff];
    root.add(this.xpFill);
    this.xpText = this.scene.add
      .text(xpX - 8 * s, 133 * s, "XP 0/8", {
        fontFamily: MONO,
        fontSize: this.fs(9, s),
        color: "#7e93ab",
        letterSpacing: 0.9 * s,
      })
      .setOrigin(1, 0);
    root.add(this.xpText);

    // Bottom-left weapon slots.
    const slotW = 148 * s;
    const slotH = 51 * s;
    for (let i = 0; i < 2; i++) {
      const sx = 24 * s + i * (slotW + 2 * s);
      const sy = height - 22 * s - slotH;
      const sg = this.scene.add.graphics();
      const cutS = 12 * s;
      const path = (gg: Phaser.GameObjects.Graphics) => {
        gg.beginPath();
        gg.moveTo(sx, sy);
        gg.lineTo(sx + slotW, sy);
        gg.lineTo(sx + slotW - cutS, sy + slotH);
        gg.lineTo(sx, sy + slotH);
        gg.closePath();
      };
      path(sg);
      sg.fillStyle(0x060d18, 0.86);
      sg.fillPath();
      root.add(sg);
      const keyText = this.scene.add.text(sx + 14 * s, sy + 9 * s, "", {
        fontFamily: MONO,
        fontSize: this.fs(9, s),
        color: "#5c7791",
        letterSpacing: 1.26 * s,
      });
      const nameText = this.scene.add.text(sx + 14 * s, sy + 23 * s, "", {
        fontFamily: '"Chakra Petch", sans-serif',
        fontSize: this.fs(15, s),
        fontStyle: "600",
        color: "#8fb3c9",
        letterSpacing: 1.8 * s,
      });
      const cdFill = this.scene.add.graphics();
      root.add([keyText, nameText, cdFill]);
      this.slots.push({
        bg: sg,
        keyText,
        nameText,
        cdFill,
        cdRect: { x: sx + 14 * s, y: sy + slotH - 6 * s, w: slotW - 30 * s, h: Math.max(2, 2 * s) },
        activeColor: "#5ff5ff",
        inactiveColor: "#223a52",
      });
      this.addSlotZone(sx, sy, slotW, slotH, i);
    }

    root.add(
      this.scene.add
        .text(width - 24 * s, height - 26 * s, "Q CAMBIAR · ESC PAUSA", {
          fontFamily: MONO,
          fontSize: this.fs(10, s),
          color: "#445c74",
          letterSpacing: 1 * s,
        })
        .setOrigin(1, 1),
    );
  }

  // ------------------------------------------------------------------
  // Comic Juice HUD (03-comic-juice.html)
  // ------------------------------------------------------------------

  private buildComic(width: number, height: number, s: number): void {
    const root = this.root!;
    const ink = 0x0b0518;

    // Top-left panel (rotated sticker).
    const pw = 322 * s;
    const ph = 104 * s;
    const tl = this.scene.add.container(22 * s + pw / 2, 20 * s + ph / 2).setAngle(-1.2);
    const pg = this.scene.add.graphics();
    pg.fillStyle(ink, 1);
    pg.fillRoundedRect(-pw / 2 + 5 * s, -ph / 2 + 5 * s, pw, ph, 14 * s);
    pg.fillStyle(0x2b1266, 1);
    pg.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, 14 * s);
    pg.lineStyle(Math.max(2, 4 * s), ink, 1);
    pg.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, 14 * s);
    tl.add(pg);
    const call = this.scene.add
      .text(-pw / 2 + 16 * s, -ph / 2 + 10 * s, "VANGUARD", {
        fontFamily: '"Bangers", sans-serif',
        fontSize: this.fs(19, s),
        color: "#ffe600",
        letterSpacing: 1.33 * s,
      })
      .setOrigin(0, 0);
    tl.add(call);
    tl.add(
      this.scene.add.text(-pw / 2 + 16 * s + call.width + 6 * s, -ph / 2 + 16 * s, "MK-II", {
        fontFamily: '"Rubik", sans-serif',
        fontSize: this.fs(9, s),
        fontStyle: "700",
        color: "#fff8e7",
      }),
    );

    const rows: Array<[string, string, number[], Phaser.GameObjects.Graphics | null, { x: number; y: number; w: number; h: number } | null]> = [];
    const mkRow = (label: string, y: number, colors: number[], which: "hp" | "shield") => {
      tl.add(
        this.scene.add
          .text(-pw / 2 + 16 * s, y, label, {
            fontFamily: '"Bangers", sans-serif',
            fontSize: this.fs(16, s),
            color: "#fff8e7",
            letterSpacing: 0.96 * s,
          })
          .setOrigin(0, 0.5),
      );
      const trackX = -pw / 2 + 16 * s + 58 * s;
      const trackW = 156 * s;
      const trackH = 17 * s;
      const tg = this.scene.add.graphics();
      tg.fillStyle(0x150a33, 1);
      tg.fillRoundedRect(trackX, y - trackH / 2, trackW, trackH, 9 * s);
      tg.lineStyle(Math.max(2, 3 * s), ink, 1);
      tg.strokeRoundedRect(trackX, y - trackH / 2, trackW, trackH, 9 * s);
      tl.add(tg);
      const fill = this.scene.add.graphics();
      tl.add(fill);
      const rect = { x: trackX + 3 * s, y: y - trackH / 2 + 3 * s, w: trackW - 6 * s, h: trackH - 6 * s };
      const valText = this.scene.add
        .text(pw / 2 - 20 * s, y, "100/100", {
          fontFamily: '"Rubik", sans-serif',
          fontSize: this.fs(13, s),
          fontStyle: "800",
          color: "#fff8e7",
        })
        .setOrigin(1, 0.5);
      tl.add(valText);
      if (which === "hp") {
        this.hpFill = fill;
        this.hpRect = rect;
        this.hpColors = colors;
        this.hpText = valText;
      } else {
        this.shieldFill = fill;
        this.shieldRect = rect;
        this.shieldColors = colors;
        this.shieldText = valText;
      }
      rows.push([label, "", colors, fill, rect]);
    };
    mkRow("VIDA", -4 * s, [0xff3b6b, 0xff6b3b], "hp");
    mkRow("ESCUDO", 22 * s, [0x2ee6ff, 0x7cf7ff], "shield");
    root.add(tl);
    void rows;

    // Top-center wave burst.
    const bcx = width / 2;
    const burst = this.scene.add.container(bcx, 14 * s + 64 * s).setAngle(1.5);
    const raw = [
      [95, 2], [116, 28], [152, 12], [146, 48], [186, 58], [152, 78],
      [170, 112], [126, 102], [112, 126], [94, 104], [68, 124], [64, 98],
      [20, 108], [44, 76], [6, 58], [44, 44], [36, 12], [74, 28],
    ];
    const k = 190 / 190;
    const poly = (ox: number, oy: number, scale: number) =>
      raw.map(([px, py]) => new Phaser.Math.Vector2((px * scale - 95) * s + ox, (py * scale - 64) * s + oy));
    const sh = this.scene.add.graphics();
    sh.fillStyle(ink, 1);
    sh.fillPoints(poly(4 * s, 4 * s, k), true);
    const bgG = this.scene.add.graphics();
    bgG.fillStyle(0xffe600, 1);
    bgG.fillPoints(poly(0, 0, k), true);
    bgG.lineStyle(Math.max(2, 4 * s), ink, 1);
    bgG.strokePoints(poly(0, 0, k), true);
    const wl = this.scene.add
      .text(0, -18 * s, "OLEADA", {
        fontFamily: '"Bangers", sans-serif',
        fontSize: this.fs(17, s),
        color: "#0b0518",
        letterSpacing: 1.7 * s,
      })
      .setOrigin(0.5);
    this.waveText = this.scene.add
      .text(0, 8 * s, "01", {
        fontFamily: '"Bangers", sans-serif',
        fontSize: this.fs(40, s),
        color: "#0b0518",
      })
      .setOrigin(0.5);
    burst.add([sh, bgG, wl, this.waveText]);
    root.add(burst);

    const hordeBg = this.scene.add.graphics();
    const hordeCx = bcx;
    const hordeY = 14 * s + 140 * s;
    this.hordeText = this.scene.add
      .text(hordeCx, hordeY, "¡ESCOLTA ACORAZADA 25s!", {
        fontFamily: '"Rubik", sans-serif',
        fontSize: this.fs(11, s),
        fontStyle: "800",
        color: "#0b0518",
      })
      .setOrigin(0.5);
    const hw = Math.max(this.hordeText.width + 26 * s, 210 * s);
    const hh = 25 * s;
    hordeBg.fillStyle(ink, 1);
    hordeBg.fillRoundedRect(hordeCx - hw / 2 + 2 * s, hordeY - hh / 2 + 3 * s, hw, hh, 6 * s);
    hordeBg.fillStyle(0x2ee6ff, 1);
    hordeBg.fillRoundedRect(hordeCx - hw / 2, hordeY - hh / 2, hw, hh, 6 * s);
    hordeBg.lineStyle(Math.max(2, 2.5 * s), ink, 1);
    hordeBg.strokeRoundedRect(hordeCx - hw / 2, hordeY - hh / 2, hw, hh, 6 * s);
    root.add(hordeBg);
    this.hordeText.setDepth(1);
    root.add(this.hordeText);

    // Top-right: coin badge, level badge, xp track.
    const trRight = width - 22 * s;
    const coinB = this.scene.add.container(trRight - 76 * s, 20 * s + 22 * s).setAngle(1.5);
    const coinG = this.scene.add.graphics();
    const cw = 152 * s;
    const ch = 44 * s;
    coinG.fillStyle(ink, 1);
    coinG.fillRoundedRect(-cw / 2 + 5 * s, -ch / 2 + 5 * s, cw, ch, 12 * s);
    coinG.fillStyle(0xffe600, 1);
    coinG.fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 12 * s);
    coinG.lineStyle(Math.max(2, 4 * s), ink, 1);
    coinG.strokeRoundedRect(-cw / 2, -ch / 2, cw, ch, 12 * s);
    this.coinsText = this.scene.add
      .text(-cw / 2 + 10 * s, 0, "◆0", {
        fontFamily: '"Bangers", sans-serif',
        fontSize: this.fs(24, s),
        color: "#0b0518",
        letterSpacing: 0.96 * s,
      })
      .setOrigin(0, 0.5);
    const coinLbl = this.scene.add
      .text(cw / 2 - 12 * s, 0, "CHATARRA", {
        fontFamily: '"Rubik", sans-serif',
        fontSize: this.fs(9, s),
        fontStyle: "800",
        color: "#0b0518",
      })
      .setOrigin(1, 0.5);
    coinB.add([coinG, this.coinsText, coinLbl]);
    root.add(coinB);

    const lvlB = this.scene.add.container(trRight - 41.5 * s, 101 * s).setAngle(1.2);
    const lvlG = this.scene.add.graphics();
    const lw2 = 83 * s;
    const lh2 = 32 * s;
    lvlG.fillStyle(ink, 1);
    lvlG.fillRoundedRect(-lw2 / 2 + 4 * s, -lh2 / 2 + 4 * s, lw2, lh2, 9 * s);
    lvlG.fillStyle(0x7b2ff7, 1);
    lvlG.fillRoundedRect(-lw2 / 2, -lh2 / 2, lw2, lh2, 9 * s);
    lvlG.lineStyle(Math.max(2, 3 * s), ink, 1);
    lvlG.strokeRoundedRect(-lw2 / 2, -lh2 / 2, lw2, lh2, 9 * s);
    this.levelText = this.scene.add
      .text(0, 0, "NIVEL 1", {
        fontFamily: '"Bangers", sans-serif',
        fontSize: this.fs(19, s),
        color: "#fff8e7",
        letterSpacing: 1.14 * s,
      })
      .setOrigin(0.5);
    lvlB.add([lvlG, this.levelText]);
    root.add(lvlB);

    const xpW = 168 * s;
    const xpX = trRight - xpW;
    const xpY = 125 * s;
    const xpH = 11 * s;
    const xpBg = this.scene.add.graphics();
    xpBg.fillStyle(0x150a33, 1);
    xpBg.fillRoundedRect(xpX, xpY, xpW, xpH, 7 * s);
    xpBg.lineStyle(Math.max(2, 3 * s), ink, 1);
    xpBg.strokeRoundedRect(xpX, xpY, xpW, xpH, 7 * s);
    root.add(xpBg);
    this.xpFill = this.scene.add.graphics();
    this.xpRect = { x: xpX + 3 * s, y: xpY + 3 * s, w: xpW - 6 * s, h: xpH - 6 * s };
    this.xpColors = [0xb98cff, 0xb98cff];
    root.add(this.xpFill);
    this.xpText = this.scene.add
      .text(xpX - 6 * s, xpY - 2 * s, "XP 0/8", {
        fontFamily: '"Rubik", sans-serif',
        fontSize: this.fs(9, s),
        fontStyle: "700",
        color: "#9b86d8",
      })
      .setOrigin(1, 0);
    root.add(this.xpText);

    // Bottom-left weapon cards.
    const cardW = 142 * s;
    const cardH = 60 * s;
    for (let i = 0; i < 2; i++) {
      const sx = 22 * s + i * (cardW + 12 * s);
      const sy = height - 22 * s - cardH;
      const c = this.scene.add.container(sx + cardW / 2, sy + cardH / 2);
      const bg = this.scene.add.graphics();
      const drawBg = (active: boolean) => {
        bg.clear();
        bg.fillStyle(ink, 1);
        bg.fillRoundedRect(-cardW / 2 + 5 * s, -cardH / 2 + 5 * s, cardW, cardH, 12 * s);
        bg.fillStyle(active ? 0x2ee6ff : 0x2b1266, 1);
        bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 12 * s);
        bg.lineStyle(Math.max(2, 4 * s), ink, 1);
        bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 12 * s);
      };
      drawBg(false);
      const keyText = this.scene.add
        .text(-cardW / 2 + 14 * s, -cardH / 2 + 9 * s, "", {
          fontFamily: '"Rubik", sans-serif',
          fontSize: this.fs(9, s),
          fontStyle: "800",
          color: "#9b86d8",
          letterSpacing: 0.9 * s,
        })
        .setOrigin(0, 0);
      const nameText = this.scene.add
        .text(-cardW / 2 + 14 * s, -cardH / 2 + 24 * s, "", {
          fontFamily: '"Bangers", sans-serif',
          fontSize: this.fs(20, s),
          color: "#fff8e7",
          letterSpacing: 1.4 * s,
        })
        .setOrigin(0, 0);
      const cdFill = this.scene.add.graphics();
      c.add([bg, keyText, nameText, cdFill]);
      root.add(c);
      this.slots.push({
        bg,
        keyText,
        nameText,
        cdFill,
        cdRect: { x: sx + 14 * s, y: sy + cardH - 8 * s, w: cardW - 30 * s, h: Math.max(2, 3 * s) },
        activeColor: "#2ee6ff",
        inactiveColor: "#7b2ff7",
      });
      this.addSlotZone(sx, sy, cardW, cardH, i);
    }

    // Bottom-right hint pill.
    const hintText = " [Q] CAMBIAR · [ESC] PAUSA ";
    const hint = this.scene.add
      .text(width - 24 * s, height - 26 * s, hintText, {
        fontFamily: '"Rubik", sans-serif',
        fontSize: this.fs(11, s),
        fontStyle: "700",
        color: "#ffe600",
      })
      .setOrigin(1, 1);
    const hg = this.scene.add.graphics();
    hg.fillStyle(0x150a33, 0.67);
    hg.fillRoundedRect(
      hint.x - hint.width - 6 * s,
      hint.y - hint.height - 4 * s,
      hint.width + 12 * s,
      hint.height + 10 * s,
      8 * s,
    );
    root.add(hg);
    root.add(hint);
  }

  // ------------------------------------------------------------------
  // Update
  // ------------------------------------------------------------------

  private drawGradientBar(
    g: Phaser.GameObjects.Graphics | null,
    rect: { x: number; y: number; w: number; h: number } | null,
    colors: number[],
    pct: number,
  ): void {
    if (!g || !rect) return;
    g.clear();
    const p = Phaser.Math.Clamp(pct, 0, 1);
    if (p <= 0) return;
    const w = Math.max(1, rect.w * p);
    const segs = Math.max(1, Math.min(16, Math.ceil(w / Math.max(4, rect.w / 12))));
    for (let i = 0; i < segs; i++) {
      const q = segs <= 1 ? 0 : i / (segs - 1);
      const c = colors.length <= 1 ? colors[0] : this.lerp(colors, q);
      g.fillStyle(c, 1);
      const x0 = rect.x + (w * i) / segs;
      const x1 = rect.x + (w * (i + 1)) / segs + 0.5;
      g.fillRect(x0, rect.y, Math.max(1, x1 - x0), rect.h);
    }
  }

  private lerp(colors: number[], p: number): number {
    const t = Phaser.Math.Clamp(p, 0, 1) * (colors.length - 1);
    const i = Math.min(colors.length - 2, Math.floor(t));
    const f = t - i;
    return this.lerpColor(colors[i], colors[i + 1], f);
  }

  private lerpColor(a: number, b: number, p: number): number {
    const ar = (a >> 16) & 0xff;
    const ag = (a >> 8) & 0xff;
    const ab = a & 0xff;
    const br = (b >> 16) & 0xff;
    const bg = (b >> 8) & 0xff;
    const bb = b & 0xff;
    return (
      (Math.round(ar + (br - ar) * p) << 16) |
      (Math.round(ag + (bg - ag) * p) << 8) |
      Math.round(ab + (bb - ab) * p)
    );
  }

  public update(
    player: Player,
    waveManager: WaveManager,
    levelUpManager: LevelUpManager,
    time: number,
    combo?: ComboState,
  ): void {
    const hpInt = Math.round(player.hp);
    if (hpInt !== this.lastHp) {
      this.lastHp = hpInt;
      this.drawGradientBar(this.hpFill, this.hpRect, this.hpColors, player.hpPercent);
      this.hpText?.setText(`${hpInt}/${player.maxHp}`);
    }
    const shieldInt = Math.round(player.shield);
    if (shieldInt !== this.lastShield) {
      this.lastShield = shieldInt;
      this.drawGradientBar(this.shieldFill, this.shieldRect, this.shieldColors, player.shieldPercent);
      this.shieldText?.setText(`${shieldInt}/${player.maxShield}`);
    }
    if (this.coins !== this.lastCoins) {
      this.lastCoins = this.coins;
      const label = this.themeId === "comic" ? `◆${this.coins}` : `◆ ${this.coins}`;
      this.coinsText?.setText(label);
    }
    if (waveManager.currentWave !== this.lastWave) {
      this.lastWave = waveManager.currentWave;
      this.waveText?.setText(String(waveManager.currentWave).padStart(2, "0"));
      if (this.themeId === "synthwave" && this.pips && this.pipsRect) {
        this.pips.clear();
        const total = 6;
        const pw = 14 * this.layout.scale;
        const gap = 5 * this.layout.scale;
        const skew = 4 * this.layout.scale;
        const start = this.pipsRect.x;
        const y = this.pipsRect.y;
        const h = this.pipsRect.h;
        for (let i = 0; i < total; i++) {
          const x = start + i * (pw + gap);
          const on = i < waveManager.currentWave;
          this.pips.fillStyle(on ? 0xff2bd6 : 0x2a1550, 1);
          this.pips.beginPath();
          this.pips.moveTo(x + skew, y);
          this.pips.lineTo(x + pw + skew, y);
          this.pips.lineTo(x + pw, y + h);
          this.pips.lineTo(x, y + h);
          this.pips.closePath();
          this.pips.fillPath();
        }
      }
    }
    if (levelUpManager.level !== this.lastLevel) {
      this.lastLevel = levelUpManager.level;
      if (this.themeId === "noir") this.levelText?.setText(String(levelUpManager.level));
      else if (this.themeId === "comic") this.levelText?.setText(`NIVEL ${levelUpManager.level}`);
      else this.levelText?.setText(`NIVEL ${levelUpManager.level}`);
    }

    const xpPct =
      levelUpManager.killsRequired > 0
        ? Math.min(1, levelUpManager.killsThisLevel / levelUpManager.killsRequired)
        : 0;
    const xpBucket = Math.round(xpPct * 100);
    if (xpBucket !== this.lastXpBucket) {
      this.lastXpBucket = xpBucket;
      this.drawGradientBar(this.xpFill, this.xpRect, this.xpColors, xpPct);
      this.xpText?.setText(`XP ${levelUpManager.killsThisLevel}/${levelUpManager.killsRequired}`);
    }

    // Horde countdown (25s cycle) and progress bars.
    const seconds = Math.max(0, Math.ceil(waveManager.nextHordeInMs / 1000));
    const hordeBucket = Math.round(waveManager.nextHordeInMs / 100);
    if (hordeBucket !== this.lastHordeBucket) {
      this.lastHordeBucket = hordeBucket;
      const pct = Phaser.Math.Clamp(1 - waveManager.nextHordeInMs / 25000, 0, 1);
      if (this.themeId === "noir") {
        if (this.countFill && this.countRect) {
          this.countFill.clear();
          const w = Math.max(2, this.countRect.w * (0.2 + pct * 0.8));
          this.countFill.fillStyle(0x5ff5ff, 1);
          this.countFill.fillRect(this.countRect.x + this.countRect.w - w, this.countRect.y, w, this.countRect.h);
        }
      } else {
        this.drawGradientBar(this.countFill, this.countRect, [0x00f0ff, 0x00f0ff], pct);
      }
      if (this.hordeText) {
        const hordeName = waveManager.getHordeBannerLabel();
        if (waveManager.isHordeActive) {
          this.hordeText.setText(`¡${hordeName}!`);
        } else if (waveManager.isHordeWarningActive) {
          this.hordeText.setText(
            this.themeId === "noir"
              ? `${hordeName} · ${seconds}s`
              : `¡${hordeName} EN ${seconds}s!`,
          );
        } else {
          this.hordeText.setText(
            this.themeId === "noir"
              ? `${hordeName} · ${seconds}s`
              : `HORDA ${seconds}s`,
          );
        }
      }
    }

    const hostiles = this.options.getHostiles?.() ?? 0;
    if (hostiles !== this.lastHostiles) {
      this.lastHostiles = hostiles;
      this.hostilesText?.setText(`HOSTILES ${String(hostiles).padStart(2, "0")} · SECTOR 09`);
    }

    // Weapon slots.
    const activeIdx = player.activeWeaponIndex;
    const activeChanged = activeIdx !== this.lastActiveIdx;
    if (activeChanged) this.lastActiveIdx = activeIdx;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      const active = i === activeIdx;
      const weapon = player.weapons[i];
      const name = weapon ? weapon.getDisplayName().toUpperCase() : "—";
      if (slot.nameText.text !== name) slot.nameText.setText(name);
      const keyLabel =
        this.themeId === "noir"
          ? `0${i + 1} · ${active ? "ACTIVA" : "RESERVA"}`
          : this.themeId === "comic"
            ? `[${i + 1}] ${active ? "ACTIVA" : "RESERVA"}`
            : `[${i + 1}] ARMA ${active ? "ACTIVA" : "SECUNDARIA"}`;
      if (slot.keyText.text !== keyLabel) slot.keyText.setText(keyLabel);
      if (activeChanged) {
        slot.nameText.setColor(
          active
            ? this.themeId === "comic"
              ? "#0b0518"
              : this.themeId === "noir"
                ? "#ffffff"
                : "#ffffff"
            : this.themeId === "comic"
              ? "#fff8e7"
              : this.themeId === "noir"
                ? "#8fb3c9"
                : "#9fe9ff",
        );
        slot.keyText.setColor(
          active
            ? this.themeId === "comic"
              ? "#0b4a5c"
              : this.themeId === "noir"
                ? "#5ff5ff"
                : "#9fe9ff"
            : this.themeId === "comic"
              ? "#9b86d8"
              : this.themeId === "noir"
                ? "#5c7791"
                : "#6b5a94",
        );
        if (this.themeId === "synthwave") {
          slot.bg.clear();
          const sx = slot.cdRect.x - 12 * this.layout.scale;
          const slotW = 152 * this.layout.scale;
          const slotH = 72 * this.layout.scale;
          const sy = slot.cdRect.y - (slotH - 8 * this.layout.scale);
          const cutS = 12 * this.layout.scale;
          const path = (gg: Phaser.GameObjects.Graphics) => {
            gg.beginPath();
            gg.moveTo(sx, sy);
            gg.lineTo(sx + slotW, sy);
            gg.lineTo(sx + slotW, sy + slotH - cutS);
            gg.lineTo(sx + slotW - cutS, sy + slotH);
            gg.lineTo(sx, sy + slotH);
            gg.closePath();
          };
          path(slot.bg);
          slot.bg.fillStyle(0x0a041a, 0.78);
          slot.bg.fillPath();
          path(slot.bg);
          if (active) {
            slot.bg.lineStyle(6 * this.layout.scale, 0x00f0ff, 0.12);
            slot.bg.strokePath();
          }
          slot.bg.lineStyle(Math.max(1, 1.5 * this.layout.scale), active ? 0x00f0ff : 0x3c1f7a, 1);
          slot.bg.strokePath();
        } else if (this.themeId === "comic") {
          // Redraw comic card bg with active color (local coords around 0,0).
          const cardW = 142 * this.layout.scale;
          const cardH = 58 * this.layout.scale;
          const ink = 0x0b0518;
          slot.bg.clear();
          slot.bg.fillStyle(ink, 1);
          slot.bg.fillRoundedRect(-cardW / 2 + 5 * this.layout.scale, -cardH / 2 + 5 * this.layout.scale, cardW, cardH, 12 * this.layout.scale);
          slot.bg.fillStyle(active ? 0x2ee6ff : 0x2b1266, 1);
          slot.bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 12 * this.layout.scale);
          slot.bg.lineStyle(Math.max(2, 4 * this.layout.scale), ink, 1);
          slot.bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 12 * this.layout.scale);
        }
      }
      // Cooldown bar.
      if (weapon) {
        const pct =
          weapon.cooldown > 0
            ? Phaser.Math.Clamp((time - weapon.lastFiredAt) / weapon.cooldown, 0, 1)
            : 1;
        if (Math.abs(pct - this.lastCd[i]) > 0.01 || activeChanged) {
          this.lastCd[i] = pct;
          slot.cdFill.clear();
          const x = this.themeId === "noir" ? slot.cdRect.x : slot.cdRect.x;
          slot.cdFill.fillStyle(0x1b0d38, 1);
          slot.cdFill.fillRect(x, slot.cdRect.y, slot.cdRect.w, slot.cdRect.h);
          slot.cdFill.fillStyle(active ? 0x00f0ff : 0x7d6db0, 1);
          slot.cdFill.fillRect(x, slot.cdRect.y, slot.cdRect.w * pct, slot.cdRect.h);
        }
      }
    }

    this.updateTacticalTrays(player, levelUpManager, time, combo);
  }

  private updateTacticalTrays(
    player: Player,
    levelUpManager: LevelUpManager,
    time: number,
    combo?: ComboState,
  ): void {
    const t = theme();

    // Mobility tray: Drift Dash & Hot-Swap
    const driftRemMs = player.driftDash.getCooldownRemainingMs(time);
    const driftPct = player.driftDash.getCooldownProgress(time);
    const hotBuff = player.hotSwap.isBuffActive(time);
    const hotRemMs = player.hotSwap.getCooldownRemainingMs(time);
    const mobSig = `${Math.round(driftRemMs / 100)}:${hotBuff ? 1 : 0}:${Math.round(hotRemMs / 100)}`;
    if (mobSig !== this.lastMobilitySignature) {
      this.lastMobilitySignature = mobSig;
      if (this.driftStatusText) {
        this.driftStatusText.setText(
          driftRemMs <= 0
            ? "DRIFT LISTO"
            : `DRIFT ${(driftRemMs / 1000).toFixed(1)}s`,
        );
        this.driftStatusText.setColor(driftRemMs <= 0 ? t.accent : t.muted);
      }
      if (this.hotSwapStatusText) {
        this.hotSwapStatusText.setText(
          hotBuff
            ? "RELEVO +35%"
            : hotRemMs <= 0
              ? "RELEVO LISTO"
              : `RELEVO ${(hotRemMs / 1000).toFixed(1)}s`,
        );
        this.hotSwapStatusText.setColor(
          hotBuff ? t.coin : hotRemMs <= 0 ? t.accent2 : t.muted,
        );
      }
      if (this.driftBarFill && this.driftBarRect) {
        this.driftBarFill.clear();
        this.driftBarFill.fillStyle(col(t.xpBg), 0.9);
        this.driftBarFill.fillRect(
          this.driftBarRect.x,
          this.driftBarRect.y,
          this.driftBarRect.w,
          this.driftBarRect.h,
        );
        this.driftBarFill.fillStyle(col(t.accent), 1);
        this.driftBarFill.fillRect(
          this.driftBarRect.x,
          this.driftBarRect.y,
          this.driftBarRect.w * driftPct,
          this.driftBarRect.h,
        );
      }
      if (this.hotSwapBarFill && this.hotSwapBarRect) {
        const hotPct = hotBuff
          ? 1
          : Math.max(0, Math.min(1, 1 - hotRemMs / 2500));
        this.hotSwapBarFill.clear();
        this.hotSwapBarFill.fillStyle(col(t.xpBg), 0.9);
        this.hotSwapBarFill.fillRect(
          this.hotSwapBarRect.x,
          this.hotSwapBarRect.y,
          this.hotSwapBarRect.w,
          this.hotSwapBarRect.h,
        );
        this.hotSwapBarFill.fillStyle(
          col(hotBuff ? t.coin : t.accent2),
          1,
        );
        this.hotSwapBarFill.fillRect(
          this.hotSwapBarRect.x,
          this.hotSwapBarRect.y,
          this.hotSwapBarRect.w * hotPct,
          this.hotSwapBarRect.h,
        );
      }
    }

    // Build summary tray
    const activeUpgrades = levelUpManager.getActivePowerUps(time);
    const buildSig = activeUpgrades
      .map((u) => `${u.id}:${u.stacks}`)
      .join(",");
    if (buildSig !== this.lastBuildSignature) {
      this.lastBuildSignature = buildSig;
      const totalRanks = activeUpgrades.reduce((sum, u) => sum + u.stacks, 0);
      this.buildTitleText?.setText(
        `BUILD · ${totalRanks} ${totalRanks === 1 ? "MEJORA" : "MEJORAS"}`,
      );
      if (this.buildChipsText) {
        if (activeUpgrades.length === 0) {
          this.buildChipsText.setText("Sin mejoras todavía");
          this.buildChipsText.setColor(t.muted);
        } else {
          const shortChips = activeUpgrades
            .slice(-3)
            .map((u) => {
              const prefix = u.category === "evolution" ? "★" : "";
              const label = u.name.split(" ")[0] ?? u.name;
              return u.stacks > 1
                ? `${prefix}${label}×${u.stacks}`
                : `${prefix}${label}`;
            })
            .join(" · ");
          this.buildChipsText.setText(shortChips);
          this.buildChipsText.setColor(
            activeUpgrades.some((u) => u.category === "evolution")
              ? t.coin
              : t.accent,
          );
        }
      }
    }

    // Status tray: Racha + Overdrive
    const overdrives = levelUpManager.getActiveOverdrives(time);
    const activeOd = overdrives[0];
    const kills = combo?.kills ?? 0;
    const mult = combo?.multiplier ?? 1;
    const comboProg = combo?.progress ?? 0;
    const odSec = activeOd ? Math.ceil(activeOd.remainingMs / 1000) : 0;
    const statusSig = `${kills}:${mult.toFixed(1)}:${Math.round(comboProg * 20)}:${activeOd?.id ?? ""}:${odSec}`;
    if (statusSig !== this.lastStatusSignature) {
      this.lastStatusSignature = statusSig;
      if (this.comboText) {
        this.comboText.setText(
          kills > 0 ? `RACHA ×${mult.toFixed(1)} (${kills})` : "RACHA ×1.0",
        );
        this.comboText.setColor(kills > 0 ? t.coin : t.muted);
      }
      if (this.overdriveText) {
        this.overdriveText.setText(
          activeOd ? `OD ${odSec}s` : "",
        );
      }
      if (this.comboBarFill && this.comboBarRect) {
        const barPct = activeOd
          ? Math.max(0, Math.min(1, activeOd.remainingMs / OVERDRIVE.DURATION_MS))
          : comboProg;
        const barColor = activeOd ? col(t.accent2) : col(t.coin);
        this.comboBarFill.clear();
        this.comboBarFill.fillStyle(col(t.xpBg), 0.9);
        this.comboBarFill.fillRect(
          this.comboBarRect.x,
          this.comboBarRect.y,
          this.comboBarRect.w,
          this.comboBarRect.h,
        );
        if (barPct > 0) {
          this.comboBarFill.fillStyle(barColor, 1);
          this.comboBarFill.fillRect(
            this.comboBarRect.x,
            this.comboBarRect.y,
            this.comboBarRect.w * barPct,
            this.comboBarRect.h,
          );
        }
      }
    }
  }

  public destroy(): void {
    if (this.resizeHandler) {
      this.scene.scale.off("resize", this.resizeHandler);
      this.resizeHandler = null;
    }
    this.destroyBuilt();
  }
}
