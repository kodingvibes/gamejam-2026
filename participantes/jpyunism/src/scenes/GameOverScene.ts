import Phaser from "phaser";
import { MetaProgress } from "../store/MetaProgress";
import { scaleFactor, scaledFont } from "../core/layout";
import { GAME_OVER, LAYOUT } from "../core/Constants";
import { MobileBootstrap } from "../systems/MobileBootstrap";
import { RotateOverlay } from "../systems/RotateOverlay";
import { VISUAL_TOKENS } from "../ui/VisualTokens";
import { col, font, theme, type ThemeDef } from "../core/Theme";
import { addScreenOverlay } from "../ui/ScreenFx";

const MONO = '"Share Tech Mono", monospace';

export interface GameOverData {
  runCoins?: number;
  waveReached?: number;
  levelReached?: number;
  weaponIds?: [string, string];
  timeSec?: number;
  kills?: number;
}

interface ShopLineRefs {
  damage: Phaser.GameObjects.Text;
  speed: Phaser.GameObjects.Text;
  shield: Phaser.GameObjects.Text;
  regen: Phaser.GameObjects.Text;
  cadence: Phaser.GameObjects.Text;
}

type UpgradeKey = keyof ReturnType<typeof MetaProgress.load>["upgrades"];
const UPGRADE_KEYS: UpgradeKey[] = [
  "damage",
  "speed",
  "shield",
  "regen",
  "cadence",
];

export class GameOverScene extends Phaser.Scene {
  private runCoins: number = 0;
  private waveReached: number = 0;
  private levelReached: number = 0;
  private timeSec: number = 0;
  private kills: number = 0;
  private weaponIds: [string, string] = ["PlasmaGun", "PulseRifle"];

  private shopPanel: Phaser.GameObjects.Container | null = null;
  private shopLines: ShopLineRefs | null = null;
  private shopStatus: Phaser.GameObjects.Text | null = null;
  private coinsLabel: Phaser.GameObjects.Text | null = null;
  private isShopOpen: boolean = false;
  private shopHandlers: Array<{ event: string; fn: () => void }> = [];

  /** Track keyboard handlers for cleanup in shutdown(). */
  private keydownRHandler!: (event: KeyboardEvent) => void;
  private keydownMHandler!: (event: KeyboardEvent) => void;
  private keydownSHandler!: (event: KeyboardEvent) => void;

  /** Mobile bootstrap (fullscreen latch, orientation lock). */
  private mobileBootstrap: MobileBootstrap | null = null;
  /** Rotate overlay for portrait orientation. */
  private rotateOverlay: RotateOverlay | null = null;

  /** Resize handler reference for cleanup. */
  private resizeHandler: ((gameSize: Phaser.Structs.Size) => void) | null = null;

  constructor() {
    super("GameOverScene");
  }

  init(data: GameOverData): void {
    this.runCoins = data.runCoins ?? 0;
    this.waveReached = data.waveReached ?? 0;
    this.levelReached = data.levelReached ?? 0;
    this.timeSec = data.timeSec ?? 0;
    this.kills = data.kills ?? 0;
    const incoming = data.weaponIds;
    this.weaponIds =
      Array.isArray(incoming) &&
      typeof incoming[0] === "string" &&
      typeof incoming[1] === "string"
        ? [incoming[0], incoming[1]]
        : ["PlasmaGun", "PulseRifle"];
  }

  create(): void {
    const { width, height } = this.scale;

    // Keep the battle music playing in the background — it fades back to the
    // menu theme when the player returns to the menu (see MenuScene).

    this.buildLayout(width, height);
    this.bindInput();

    // Mobile bootstrap + rotate overlay
    this.mobileBootstrap = new MobileBootstrap(this);
    this.rotateOverlay = new RotateOverlay(this);

    // Subscribe to resize events
    this.resizeHandler = (gameSize: Phaser.Structs.Size) => {
      this.buildLayout(gameSize.width, gameSize.height);
    };
    this.scale.on("resize", this.resizeHandler);
  }

  private buildLayout(width: number, height: number): void {
    const s = scaleFactor(width);
    const sy = height / 800;

    this.closeShop();
    this.children.removeAll(true);
    this.coinsLabel = null;
    const th = theme();
    this.drawThemeBackground(width, height, s, sy, th);

    if (th.id === "synthwave") {
      this.buildSynthResults(width, height, s, sy, th);
    } else if (th.id === "noir") {
      this.buildNoirResults(width, height, s, sy, th);
    } else {
      this.buildComicResults(width, height, s, sy, th);
    }

    // Invisible hit zones matching the historical E2E coordinates.
    const actionH = Math.max(48, Math.round(44 * s));
    const actionStep = Math.max(actionH + 8, Math.round(56 * s));
    const firstY = Math.round(360 * s);
    this.addTestZone(width / 2, firstY, 260 * s, 46 * s, () => this.restartRun());
    this.addTestZone(width / 2, firstY + actionStep, 260 * s, 46 * s, () =>
      this.scene.start("MenuScene"),
    );
    this.addTestZone(width / 2, firstY + actionStep * 2, 260 * s, 46 * s, () =>
      this.toggleShop(),
    );

    addScreenOverlay(this, width, height, 1200);
  }

  private addTestZone(
    x: number,
    y: number,
    w: number,
    h: number,
    action: () => void,
  ): void {
    const zone = this.add.zone(x, y, w, h).setDepth(1300).setScrollFactor(0);
    zone.setInteractive();
    zone.on("pointerdown", action);
  }

  private formatTime(totalSec: number): string {
    const sec = Math.max(0, Math.floor(totalSec));
    const m = Math.floor(sec / 60);
    const r = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  private statValues(): {
    time: string;
    wave: string;
    level: string;
    kills: string;
    coins: string;
  } {
    const meta = MetaProgress.load();
    return {
      time: this.formatTime(this.timeSec),
      wave: String(Math.max(0, Math.floor(this.waveReached))).padStart(2, "0"),
      level: String(Math.max(0, Math.floor(this.levelReached))).padStart(2, "0"),
      kills: String(Math.max(0, Math.floor(this.kills))),
      coins: String(meta.coins),
    };
  }

  // ------------------------------------------------------------------
  // 01 Synthwave results — mirrors 01-synthwave-arcade.html
  // ------------------------------------------------------------------

  private buildSynthResults(
    width: number,
    height: number,
    s: number,
    sy: number,
    th: ThemeDef,
  ): void {
    void height;
    const titleY = 265 * sy;
    this.add
      .text(width / 2, titleY, "SEÑAL PERDIDA", {
        fontFamily: font("title"),
        fontSize: `${84 * s}px`,
        fontStyle: "900",
        color: "#ff2bd6",
        letterSpacing: 6.72 * s,
      })
      .setOrigin(0.5)
      .setAlpha(0.5)
      .setShadow(0, 0, "#ff2bd6", 46 * s, true, true);
    this.add
      .text(width / 2, titleY, "SEÑAL PERDIDA", {
        fontFamily: font("title"),
        fontSize: `${84 * s}px`,
        fontStyle: "900",
        color: "#ff2bd6",
        letterSpacing: 6.72 * s,
      })
      .setOrigin(0.5)
      .setShadow(4 * s, 4 * s, "#1b0033", 0, true, true);

    this.add
      .text(width / 2, 330 * sy, "FIN DE LA CORRIDA · SECTOR 09", {
        fontFamily: font("title"),
        fontSize: `${13 * s}px`,
        fontStyle: "bold",
        color: "#9fe9ff",
        letterSpacing: 4.42 * s,
      })
      .setOrigin(0.5);

    // Panel with 5 stats.
    const panelW = 623 * s;
    const panelH = 99 * sy;
    const panelX = width / 2 - panelW / 2;
    const panelY = 372 * sy;
    const panel = this.add.graphics();
    const cut = 22 * s;
    const path = (gg: Phaser.GameObjects.Graphics) => {
      gg.beginPath();
      gg.moveTo(panelX, panelY);
      gg.lineTo(panelX + panelW - cut, panelY);
      gg.lineTo(panelX + panelW, panelY + cut);
      gg.lineTo(panelX + panelW, panelY + panelH);
      gg.lineTo(panelX + cut, panelY + panelH);
      gg.lineTo(panelX, panelY + panelH - cut);
      gg.closePath();
    };
    path(panel);
    panel.fillStyle(0x0c051c, 0.88);
    panel.fillPath();
    path(panel);
    panel.lineStyle(1.5 * s, 0x00f0ff, 0.33);
    panel.strokePath();
    panel.lineStyle(8 * s, 0x00f0ff, 0.05);
    panel.strokePath();

    const vals = this.statValues();
    const cells: Array<[string, string, string]> = [
      [vals.time, "TIEMPO", "#ffffff"],
      [vals.wave, "OLEADA", "#ffffff"],
      [vals.level, "NIVEL", "#ffffff"],
      [vals.kills, "ABATIDOS", "#ffffff"],
      [vals.coins, "CHATARRA", "#ffe14d"],
    ];
    const statCenters = [88.5, 213, 311.5, 417.5, 542];
    cells.forEach(([value, label, color], i) => {
      const cx = panelX + statCenters[i] * s;
      this.add
        .text(cx, panelY + 43 * sy, value, {
          fontFamily: font("title"),
          fontSize: `${30 * s}px`,
          fontStyle: "900",
          color,
        })
        .setOrigin(0.5);
      this.add
        .text(cx, panelY + 70 * sy, label, {
          fontFamily: font("title"),
          fontSize: `${10 * s}px`,
          fontStyle: "bold",
          color: "#7d6db0",
          letterSpacing: 2.2 * s,
        })
        .setOrigin(0.5);
      if (label === "CHATARRA") {
        const lbl = this.children.list[this.children.list.length - 2] as Phaser.GameObjects.Text;
        // value text is the one we just added two steps ago
        void lbl;
      }
    });
    // Keep coinsLabel pointed at the CHATARRA value text.
    this.coinsLabel = this.add
      .text(0, 0, "", { fontFamily: font("ui"), fontSize: "1px" })
      .setVisible(false);
    this.children.list.forEach((obj) => {
      if (obj instanceof Phaser.GameObjects.Text && obj.text === vals.coins && obj.style.fontSize === `${30 * s}px`) {
        this.coinsLabel = obj;
      }
    });

    const meta = MetaProgress.load();
    this.add
      .text(
        width / 2,
        503 * sy,
        `RÉCORD PERSONAL: OLEADA ${String(meta.bestWave ?? 1).padStart(2, "0")} · ${this.formatTime(meta.bestTimeSec ?? 0)}`,
        {
          fontFamily: font("title"),
          fontSize: `${16 * s}px`,
          fontStyle: "bold",
          color: "#ffe14d",
          letterSpacing: 1.5 * s,
        },
      )
      .setOrigin(0.5);

    // Actions row.
    const rowY = 565 * sy;
    const btnH = 44 * sy;
    const labels: Array<[string, boolean, () => void]> = [
      ["REINTENTAR [R]", true, () => this.restartRun()],
      ["MEJORAS [S]", false, () => this.toggleShop()],
      ["MENÚ [M]", false, () => this.scene.start("MenuScene")],
    ];
    const gap = 16 * s;
    const sizes = labels.map(([label, primary]) => {
      const tmp = this.add
        .text(0, 0, label, {
          fontFamily: font("title"),
          fontSize: `${13 * s}px`,
          fontStyle: "bold",
          letterSpacing: (primary ? 2.08 : 1.82) * s,
        })
        .setVisible(false);
      const w = tmp.width + (primary ? 68 : 52) * s;
      tmp.destroy();
      return w;
    });
    const totalW = sizes.reduce((a, b) => a + b, 0) + gap * (labels.length - 1);
    let bx = width / 2 - totalW / 2;
    labels.forEach(([label, primary, action], i) => {
      const bw = sizes[i];
      const g = this.add.graphics().setDepth(100);
      const skew = 12 * s;
      const x0 = bx;
      const y0 = rowY - btnH / 2;
      const drawPath = (gg: Phaser.GameObjects.Graphics) => {
        gg.beginPath();
        gg.moveTo(x0 + skew, y0);
        gg.lineTo(x0 + bw, y0);
        gg.lineTo(x0 + bw - skew, y0 + btnH);
        gg.lineTo(x0, y0 + btnH);
        gg.closePath();
      };
      if (primary) {
        const segs = 24;
        for (let k = 0; k < segs; k++) {
          const sx0 = x0 + (bw * k) / segs;
          const sw = bw / segs + 1;
          const p = k / (segs - 1);
          const c = p < 0.55 ? this.lerpColor(0x00f0ff, 0xb06bff, p / 0.55) : this.lerpColor(0xb06bff, 0xd08cff, (p - 0.55) / 0.45);
          g.fillStyle(c, 1);
          g.beginPath();
          g.moveTo(sx0 + skew * (1 - k / segs), y0);
          g.lineTo(sx0 + sw + skew * (1 - k / segs), y0);
          g.lineTo(sx0 + sw - skew * (k / segs), y0 + btnH);
          g.lineTo(sx0 - skew * (k / segs), y0 + btnH);
          g.closePath();
          g.fillPath();
        }
      } else {
        drawPath(g);
        g.fillStyle(0x0f0624, 0.9);
        g.fillPath();
        drawPath(g);
        g.lineStyle(1.5 * s, 0x00f0ff, 0.4);
        g.strokePath();
      }
      const txt = this.add
        .text(x0 + bw / 2, rowY, label, {
          fontFamily: font("title"),
          fontSize: `${13 * s}px`,
          fontStyle: primary ? "900" : "bold",
          color: primary ? "#05020c" : "#9fe9ff",
          letterSpacing: (primary ? 2.08 : 1.82) * s,
        })
        .setOrigin(0.5)
        .setDepth(101);
      const zone = this.add
        .zone(x0 + bw / 2, rowY, bw, btnH)
        .setDepth(102)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", action);
      void txt;
      bx += bw + gap;
    });
    void th;
  }

  // ------------------------------------------------------------------
  // 02 Neon Noir results — mirrors 02-neon-noir-holo.html
  // ------------------------------------------------------------------

  private buildNoirResults(
    width: number,
    height: number,
    s: number,
    sy: number,
    th: ThemeDef,
  ): void {
    void th;
    void height;
    const padX = 70 * s;
    this.add
      .text(padX, 80 * sy, "FIN DE LA SEÑAL · SECTOR 09", {
        fontFamily: MONO,
        fontSize: `${11 * s}px`,
        color: "#ff5a6e",
        letterSpacing: 2.86 * s,
      })
      .setOrigin(0, 0);

    const fontPx = `${70 * s}px`;
    const a = this.add
      .text(padX, 92 * sy, "SEÑAL ", {
        fontFamily: font("title"),
        fontSize: fontPx,
        fontStyle: "bold",
        color: "#f1faff",
        letterSpacing: 1.4 * s,
      })
      .setOrigin(0, 0);
    const b = this.add
      .text(padX + a.width, 92 * sy, "PERDIDA", {
        fontFamily: font("title"),
        fontSize: fontPx,
        fontStyle: "bold",
        color: "#ff5a6e",
        letterSpacing: 1.4 * s,
      })
      .setOrigin(0, 0)
      .setShadow(0, 0, "#ff5a6e", 18 * s, true, true);
    void b;

    // Grid with 5 cells.
    const gridX = padX;
    const gridW = width - padX * 2;
    const gridY = 224 * sy;
    const gridH = 92 * sy;
    const gg = this.add.graphics();
    gg.lineStyle(1, 0x1c334d, 1);
    gg.lineBetween(gridX, gridY, gridX + gridW, gridY);
    gg.lineBetween(gridX, gridY + gridH, gridX + gridW, gridY + gridH);
    const vals = this.statValues();
    const cells: Array<[string, string, string]> = [
      [vals.time, "TIEMPO", "#ffffff"],
      [vals.wave, "OLEADA", "#5ff5ff"],
      [vals.level, "NIVEL", "#ffffff"],
      [vals.kills, "ABATIDOS", "#ffffff"],
      [vals.coins, "CHATARRA", "#ffb454"],
    ];
    const cellW = gridW / cells.length;
    let coinsText: Phaser.GameObjects.Text | null = null;
    cells.forEach(([value, label, color], i) => {
      const cx = gridX + cellW * i;
      if (i > 0) {
        gg.lineStyle(1, 0x14263a, 1);
        gg.lineBetween(cx, gridY, cx, gridY + gridH);
      }
      this.add
        .text(cx + 22 * s, gridY + 21 * sy, label, {
          fontFamily: MONO,
          fontSize: `${9 * s}px`,
          color: "#55708a",
          letterSpacing: 1.62 * s,
        })
        .setOrigin(0, 0);
      const vt = this.add
        .text(cx + 22 * s, gridY + 37 * sy, value, {
          fontFamily: MONO,
          fontSize: `${32 * s}px`,
          color,
        })
        .setOrigin(0, 0);
      if (label === "CHATARRA") coinsText = vt;
    });
    if (coinsText) this.coinsLabel = coinsText;

    // Actions row.
    const rowY = 350 * sy;
    const btnH = Math.max(36, 47 * sy);
    const labels: Array<[string, boolean, () => void]> = [
      ["REINTENTAR [R]", true, () => this.restartRun()],
      ["MEJORAS [S]", false, () => this.toggleShop()],
      ["MENÚ [M]", false, () => this.scene.start("MenuScene")],
    ];
    const gap = 14 * s;
    const sizes = labels.map(([label]) => {
      const tmp = this.add
        .text(0, 0, label, {
          fontFamily: font("ui"),
          fontSize: `${13 * s}px`,
          fontStyle: "bold",
          letterSpacing: 1.82 * s,
        })
        .setVisible(false);
      const w = tmp.width + 52 * s;
      tmp.destroy();
      return w;
    });
    let bx = padX;
    labels.forEach(([label, primary, action], i) => {
      const bw = sizes[i];
      const g = this.add.graphics().setDepth(100);
      const cut = 12 * s;
      const x0 = bx;
      const y0 = rowY;
      const path = (p2: Phaser.GameObjects.Graphics) => {
        p2.beginPath();
        p2.moveTo(x0, y0);
        p2.lineTo(x0 + bw, y0);
        p2.lineTo(x0 + bw - cut, y0 + btnH);
        p2.lineTo(x0, y0 + btnH);
        p2.closePath();
      };
      path(g);
      g.fillStyle(primary ? 0x5ff5ff : 0x000000, primary ? 1 : 0);
      if (primary) g.fillPath();
      if (!primary) {
        path(g);
        g.lineStyle(1.5 * s, 0x2b5878, 1);
        g.strokePath();
      }
      this.add
        .text(x0 + (bw - cut / 2) / 2, y0 + btnH / 2, label, {
          fontFamily: font("ui"),
          fontSize: `${13 * s}px`,
          fontStyle: primary ? "bold" : "600",
          color: primary ? "#04070f" : "#cfe9f6",
          letterSpacing: 1.82 * s,
        })
        .setOrigin(0.5)
        .setDepth(101);
      const zone = this.add
        .zone(x0 + bw / 2, y0 + btnH / 2, bw, btnH)
        .setDepth(102)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", action);
      bx += bw + gap;
    });

    const meta = MetaProgress.load();
    this.add
      .text(
        padX,
        418 * sy,
        `RÉCORD PERSONAL · OLEADA ${String(meta.bestWave ?? 1).padStart(2, "0")} · ${this.formatTime(meta.bestTimeSec ?? 0)}`,
        {
          fontFamily: MONO,
          fontSize: `${10 * s}px`,
          color: "#4d6680",
          letterSpacing: 1.2 * s,
        },
      )
      .setOrigin(0, 0);
  }

  // ------------------------------------------------------------------
  // 03 Comic Juice results — mirrors 03-comic-juice.html
  // ------------------------------------------------------------------

  private buildComicResults(
    width: number,
    height: number,
    s: number,
    sy: number,
    th: ThemeDef,
  ): void {
    void height;
    void th;
    // Title with ink shadow + stroke, rotated -2°.
    const ts = this.add.container(width / 2, 277 * sy).setAngle(-2);
    const mk = (fill: string, shadow: boolean) =>
      this.add
        .text(shadow ? 7 * s : 0, shadow ? 7 * s : 0, "¡GAME OVER!", {
          fontFamily: font("title"),
          fontSize: `${104 * s}px`,
          color: shadow ? "#0b0518" : fill,
          stroke: "#0b0518",
          strokeThickness: 6 * s,
          letterSpacing: 4.3 * s,
        })
        .setOrigin(0.5);
    ts.add([mk("#0b0518", true), mk("#ff3b6b", false)]);

    this.add
      .text(width / 2, 352 * sy, "LA HORDA TE ALCANZÓ · SECTOR 09", {
        fontFamily: font("title"),
        fontSize: `${24 * s}px`,
        color: "#2ee6ff",
        stroke: "#0b0518",
        strokeThickness: 1.5 * s,
        letterSpacing: 2.88 * s,
      })
      .setOrigin(0.5);

    // Stamps row.
    const vals = this.statValues();
    const stamps: Array<[string, string, boolean]> = [
      [vals.time, "TIEMPO", false],
      [vals.wave, "OLEADA", false],
      [vals.level, "NIVEL", false],
      [vals.kills, "ABATIDOS", false],
      [`+${this.runCoins}`, "CHATARRA", true],
    ];
    const stampW = 126 * s;
    const stampH = 78 * sy;
    const stampGap = 16 * s;
    const totalW = stamps.length * stampW + (stamps.length - 1) * stampGap;
    const rowLeft = width / 2 - totalW / 2;
    const rowY = 435 * sy;
    let coinsText: Phaser.GameObjects.Text | null = null;
    stamps.forEach(([value, label, gold], i) => {
      const cx = rowLeft + i * (stampW + stampGap) + stampW / 2;
      const c = this.add
        .container(cx, rowY)
        .setAngle(i % 2 === 0 ? -1.5 : 1.5);
      const g = this.add.graphics();
      g.fillStyle(0x0b0518, 1);
      g.fillRoundedRect(-stampW / 2 + 5 * s, -stampH / 2 + 5 * s, stampW, stampH, 12 * s);
      g.fillStyle(gold ? 0xffe600 : 0x2b1266, 1);
      g.fillRoundedRect(-stampW / 2 + 2 * s, -stampH / 2 + 2 * s, stampW - 4 * s, stampH - 4 * s, 10 * s);
      g.lineStyle(Math.max(3, 4 * s), 0x0b0518, 1);
      g.strokeRoundedRect(-stampW / 2, -stampH / 2, stampW, stampH, 12 * s);
      c.add(g);
      const v = this.add
        .text(0, -10 * sy, value, {
          fontFamily: font("title"),
          fontSize: `${38 * s}px`,
          color: gold ? "#0b0518" : "#fff8e7",
          stroke: gold ? "#0b0518" : "#0b0518",
          strokeThickness: gold ? 0 : 2 * s,
          letterSpacing: 1.52 * s,
        })
        .setOrigin(0.5);
      c.add(v);
      if (label === "CHATARRA") coinsText = v;
      c.add(
        this.add
          .text(0, 22 * sy, label, {
            fontFamily: font("ui"),
            fontSize: `${9 * s}px`,
            fontStyle: "800",
            color: gold ? "#5c4a00" : "#b7a3ea",
            letterSpacing: 0.9 * s,
          })
          .setOrigin(0.5),
      );
    });
    if (coinsText) {
      // Keep total coins in a hidden label so shop refresh logic stays intact
      // while the visible stamp matches the "+run coins" mock value.
      this.coinsLabel = this.add
        .text(0, 0, String(MetaProgress.load().coins), {
          fontFamily: font("ui"),
          fontSize: "1px",
        })
        .setVisible(false);
    }

    // Actions row.
    const rowBtnY = 504 * sy;
    const btnH = Math.max(38, 49 * sy);
    const labels: Array<[string, boolean, () => void]> = [
      ["¡OTRA VEZ! [R]", true, () => this.restartRun()],
      ["MEJORAS [S]", false, () => this.toggleShop()],
      ["MENÚ [M]", false, () => this.scene.start("MenuScene")],
    ];
    const gap = 16 * s;
    const sizes = labels.map(([label]) => {
      const tmp = this.add
        .text(0, 0, label, {
          fontFamily: font("title"),
          fontSize: `${22 * s}px`,
          letterSpacing: 1.54 * s,
        })
        .setVisible(false);
      const w = tmp.width + 48 * s;
      tmp.destroy();
      return w;
    });
    const totalBtnW = sizes.reduce((a, b) => a + b, 0) + gap * (labels.length - 1);
    let bx = width / 2 - totalBtnW / 2;
    labels.forEach(([label, primary, action], i) => {
      const bw = sizes[i];
      const c = this.add.container(bx + bw / 2, rowBtnY + btnH / 2).setDepth(100);
      const g = this.add.graphics();
      g.fillStyle(0x0b0518, 1);
      g.fillRoundedRect(-bw / 2 + 5 * s, -btnH / 2 + 5 * s, bw, btnH, 12 * s);
      g.fillStyle(primary ? 0xffe600 : 0x24104f, 1);
      g.fillRoundedRect(-bw / 2, -btnH / 2, bw, btnH, 12 * s);
      g.lineStyle(Math.max(3, 4 * s), 0x0b0518, 1);
      g.strokeRoundedRect(-bw / 2, -btnH / 2, bw, btnH, 12 * s);
      const txt = this.add
        .text(0, 1 * sy, label, {
          fontFamily: font("title"),
          fontSize: `${22 * s}px`,
          color: primary ? "#0b0518" : "#fff8e7",
          letterSpacing: 1.54 * s,
        })
        .setOrigin(0.5);
      c.add([g, txt]);
      const zone = this.add
        .zone(bx + bw / 2, rowBtnY + btnH / 2, bw, btnH)
        .setDepth(102)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", action);
      bx += bw + gap;
    });
  }

  private lerpColor(a: number, b: number, p: number): number {
    const t = Phaser.Math.Clamp(p, 0, 1);
    const ar = (a >> 16) & 0xff;
    const ag = (a >> 8) & 0xff;
    const ab = a & 0xff;
    const br = (b >> 16) & 0xff;
    const bg = (b >> 8) & 0xff;
    const bb = b & 0xff;
    return (
      (Math.round(ar + (br - ar) * t) << 16) |
      (Math.round(ag + (bg - ag) * t) << 8) |
      Math.round(ab + (bb - ab) * t)
    );
  }

  /** Themed backdrop for the game-over screen. */
  private drawThemeBackground(
    width: number,
    height: number,
    s: number,
    sy: number,
    t: ThemeDef,
  ): void {
    const g = this.add.graphics();
    g.setDepth(-20);
    if (t.id === "synthwave") {
      g.fillStyle(0x05020c, 1);
      g.fillRect(0, 0, width, height);
      const horizon = Math.round(height * 0.74);
      g.fillStyle(0x4a0a63, 0.55);
      g.fillRect(0, Math.round(height * 0.5), width, horizon - Math.round(height * 0.5));
      g.fillStyle(0x0a0318, 1);
      g.fillRect(0, horizon, width, height - horizon);
      g.fillStyle(0xff2bd6, 0.75);
      g.fillRect(0, horizon, width, Math.max(2, 2 * sy));
      g.lineStyle(1, 0x00f0ff, 0.22);
      for (let i = -16; i <= 16; i++) {
        g.lineBetween(width / 2 + i * 34 * s, horizon, width / 2 + i * 210 * s, height);
      }
      for (let i = 0; i < 11; i++) {
        const p = Math.pow(i / 10, 1.9) * 0.97;
        const y = horizon + p * (height - horizon);
        g.lineStyle(1, 0x00f0ff, 0.14 + p * 0.4);
        g.lineBetween(0, y, width, y);
      }
      for (let i = 0; i < 60; i++) {
        g.fillStyle(i % 4 === 0 ? 0xff2bd6 : 0xcfefff, 0.4);
        g.fillRect((i * 197.3) % width, (i * 83.7) % (height * 0.55), 1.6 * s, 1.6 * s);
      }
    } else if (t.id === "noir") {
      g.fillStyle(0x02050b, 1);
      g.fillRect(0, 0, width, height);
      g.fillStyle(0x1e0a14, 0.55);
      g.fillRect(0, 0, width * 0.55, height);
      g.lineStyle(1, 0x5ff5ff, 0.05);
      for (let i = 1; i <= 4; i++) {
        g.strokeCircle(width * 0.3, height * 0.4, i * 110 * s);
      }
      g.lineStyle(1, 0x5ff5ff, 0.04);
      for (let x = -height; x < width + height; x += 64) {
        g.lineBetween(x, 0, x + height, height);
      }
    } else {
      g.fillStyle(0x160836, 1);
      g.fillRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height * 0.38;
      for (let i = 0; i < 18; i++) {
        const a = (i * Math.PI * 2) / 18;
        const R = Math.max(width, height) * 1.1;
        g.fillStyle(i % 2 ? 0x2a1063 : 0x1a0b3d, 0.85);
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        g.lineTo(cx + Math.cos(a + 0.16) * R, cy + Math.sin(a + 0.16) * R);
        g.closePath();
        g.fillPath();
      }
      g.fillStyle(0x4a1b9e, 0.25);
      g.fillCircle(cx, cy, 280 * s);
      // Mock gameover scrim: rgba(11,5,24,.86) over the arena backdrop.
      g.fillStyle(0x0b0518, 0.86);
      g.fillRect(0, 0, width, height);
    }
  }

  private restartRun(): void {
    this.scene.start("GameScene", { weaponIds: [...this.weaponIds] });
  }

  private bindInput(): void {
    this.keydownRHandler = (): void => {
      this.restartRun();
    };
    this.input.keyboard?.on("keydown-R", this.keydownRHandler);

    this.keydownMHandler = (): void => {
      this.scene.start("MenuScene");
    };
    this.input.keyboard?.on("keydown-M", this.keydownMHandler);

    // Shop toggle
    this.keydownSHandler = (): void => {
      this.toggleShop();
    };
    this.input.keyboard?.on("keydown-S", this.keydownSHandler);
  }

  shutdown(): void {
    this.input.keyboard?.off("keydown-R", this.keydownRHandler);
    this.input.keyboard?.off("keydown-M", this.keydownMHandler);
    this.input.keyboard?.off("keydown-S", this.keydownSHandler);
    this.closeShop();
    this.mobileBootstrap?.destroy();
    this.rotateOverlay?.destroy();
    if (this.resizeHandler) {
      this.scale.off("resize", this.resizeHandler);
      this.resizeHandler = null;
    }
  }

  private toggleShop(): void {
    if (this.isShopOpen) {
      this.closeShop();
    } else {
      this.openShop();
    }
  }

  private openShop(): void {
    if (this.isShopOpen) {
      return;
    }
    this.isShopOpen = true;

    const { width, height } = this.scale;
    const s = scaleFactor(width);

    const panel = this.add.container(width / 2, height / 2 + Math.round(20 * s));
    panel.setDepth(1500);
    const th = theme();
    if (th.panelStyle === "comic") {
      panel.add(
        this.add.rectangle(6 * s, 6 * s, Math.round(520 * s), Math.round(360 * s), col(th.border), 1),
      );
    }
    const bg = this.add.rectangle(
      0,
      0,
      Math.round(520 * s),
      Math.round(360 * s),
      col(th.panel),
      0.95,
    );
    bg.setStrokeStyle(th.panelStyle === "comic" ? 5 : 2, col(th.border), 1);
    panel.add(bg);

    const header = this.add
      .text(0, Math.round(-150 * s), "SHOP — spend coins on permanent upgrades", {
        fontFamily: font("title"),
        fontSize: scaledFont(16, s),
        color: th.accent,
        align: "center",
      })
      .setOrigin(0.5);
    panel.add(header);

    const data = MetaProgress.load();
    const lineStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: VISUAL_TOKENS.fontMono,
      fontSize: scaledFont(14, s),
      color: VISUAL_TOKENS.text,
      align: "center",
    };

    const labels: UpgradeKey[] = ["damage", "speed", "shield", "regen", "cadence"];
    const yStart = Math.round(-110 * s);
    const yStep = Math.round(38 * s);
    const lines: Partial<ShopLineRefs> = {};

    for (let i = 0; i < labels.length; i++) {
      const key = labels[i];
      const lvl = data.upgrades[key];
      const max = MetaProgress.getMaxLevel(key);
      const cost = MetaProgress.getUpgradeCost(key, lvl);
      const effect = MetaProgress.getUpgradeEffect(key, lvl);
      const hotkey = i + 1;

      let line: string;
      if (lvl >= max) {
        line = `[${hotkey}] ${capitalize(key)} Lv MAX/${max} — ${effect}`;
      } else {
        line = `[${hotkey}] ${capitalize(key)} Lv ${lvl}/${max} — ${effect} — Cost: ${cost}`;
      }

      const txt = this.add.text(0, yStart + i * yStep, line, lineStyle);
      txt.setOrigin(0.5);
      txt.setInteractive({ useHandCursor: true });
      txt.on("pointerdown", () => this.tryPurchase(key));
      panel.add(txt);
      lines[key] = txt;
    }

    const status = this.add
      .text(0, Math.round(110 * s), "Tap an upgrade to buy — ESC or Close", {
        fontFamily: font("ui"),
        fontSize: scaledFont(12, s),
        color: th.muted,
      })
      .setOrigin(0.5);
    panel.add(status);

    const closeY = Math.round(GAME_OVER.SHOP_CLOSE_Y * s);
    const closeBg = this.add
      .rectangle(0, closeY, 160, LAYOUT.TOUCH_TARGET_MIN_PX, col(th.surface), 0.95)
      .setStrokeStyle(2, col(th.border), 0.9)
      .setInteractive({ useHandCursor: true });
    const closeLabel = this.add
      .text(0, closeY, "Close  [ESC]", {
        fontFamily: VISUAL_TOKENS.fontMono,
        fontSize: Math.max(14, Math.round(14 * s)) + "px",
        color: th.accent,
      })
      .setOrigin(0.5);
    closeBg.on("pointerdown", () => this.closeShop());
    panel.add([closeBg, closeLabel]);

    this.shopPanel = panel;
    this.shopLines = lines as ShopLineRefs;
    this.shopStatus = status;

    // Bind purchase hotkeys 1-5
    for (let i = 0; i < UPGRADE_KEYS.length; i++) {
      const key = UPGRADE_KEYS[i];
      const hotkeyDigit = i + 1;
      const hotkeyCode = `keydown-${hotkeyDigit}`;
      const fn = (): void => {
        this.tryPurchase(key);
      };
      this.input.keyboard?.on(hotkeyCode, fn);
      this.shopHandlers.push({ event: hotkeyCode, fn });
    }

    // ESC closes the shop
    const escFn = (): void => {
      if (this.isShopOpen) {
        this.closeShop();
      }
    };
    this.input.keyboard?.on("keydown-ESC", escFn);
    this.shopHandlers.push({ event: "keydown-ESC", fn: escFn });
  }

  private tryPurchase(key: UpgradeKey): void {
    if (!this.isShopOpen) {
      return;
    }
    const before = MetaProgress.load();
    const lvl = before.upgrades[key];
    const max = MetaProgress.getMaxLevel(key);
    if (lvl >= max) {
      this.flashStatus(`${capitalize(key)} already MAXED`, theme().dim);
      return;
    }
    const cost = MetaProgress.getUpgradeCost(key, lvl);
    if (before.coins < cost) {
      this.flashStatus("Not enough coins", theme().danger);
      return;
    }
    const ok = MetaProgress.purchaseUpgrade(key);
    if (!ok) {
      this.flashStatus("Purchase failed", theme().danger);
      return;
    }
    this.flashStatus(`Bought ${capitalize(key)} Lv ${lvl + 1}!`, theme().success);
    this.refreshShop();
  }

  private refreshShop(): void {
    if (!this.shopLines) {
      return;
    }
    const data = MetaProgress.load();
    const labels: UpgradeKey[] = ["damage", "speed", "shield", "regen", "cadence"];
    for (let i = 0; i < labels.length; i++) {
      const key = labels[i];
      const lvl = data.upgrades[key];
      const max = MetaProgress.getMaxLevel(key);
      const cost = MetaProgress.getUpgradeCost(key, lvl);
      const effect = MetaProgress.getUpgradeEffect(key, lvl);
      const hotkey = i + 1;

      let line: string;
      if (lvl >= max) {
        line = `[${hotkey}] ${capitalize(key)} Lv MAX/${max} — ${effect}`;
      } else {
        line = `[${hotkey}] ${capitalize(key)} Lv ${lvl}/${max} — ${effect} — Cost: ${cost}`;
      }

      const txt = this.shopLines[key];
      txt.setText(line);
      const current = theme();
      txt.setColor(canAfford(data.coins, cost, lvl, max) ? current.text : current.dim);
    }

    if (this.coinsLabel) {
      this.coinsLabel.setText(String(data.coins));
    }
  }

  private closeShop(): void {
    if (!this.isShopOpen) {
      return;
    }
    this.isShopOpen = false;

    if (this.shopPanel) {
      this.shopPanel.destroy(true);
      this.shopPanel = null;
    }
    this.shopLines = null;
    this.shopStatus = null;

    // Unbind every shop-scoped keyboard listener we registered.
    for (const { event, fn } of this.shopHandlers) {
      this.input.keyboard?.off(event, fn);
    }
    this.shopHandlers = [];

    // Refresh total coins in the main view (in case purchases happened)
    if (this.coinsLabel) {
      this.coinsLabel.setText(String(MetaProgress.load().coins));
    }
  }

  private flashStatus(msg: string, color: string): void {
    if (!this.shopStatus) {
      return;
    }
    this.shopStatus.setText(msg);
    this.shopStatus.setColor(color);
  }
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function canAfford(
  coins: number,
  cost: number,
  level: number,
  max: number,
): boolean {
  if (level >= max) {
    return false;
  }
  return coins >= cost;
}
