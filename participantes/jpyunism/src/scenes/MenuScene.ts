import Phaser from "phaser";
import { MetaProgress } from "../store/MetaProgress";
import { AudioManager } from "../audio/AudioManager";
import { SettingsPanel } from "../ui/SettingsPanel";
import { scaleFactor } from "../core/layout";
import { MobileBootstrap } from "../systems/MobileBootstrap";
import { RotateOverlay } from "../systems/RotateOverlay";
import { col, font, theme, type ThemeDef } from "../core/Theme";
import { WEAPON } from "../core/Constants";
import { addScreenOverlay } from "../ui/ScreenFx";
import { computeWeaponDisplayDps } from "../weapons/Weapon";

/** Weapon card data shown in the menu; ids match GameScene's factory keys. */
interface WeaponCardData {
  id: string;
  name: string;
  damage: number;
  dps: number;
  cadence: string;
  description: string;
  descComic: string;
  shortDesc: string;
  cadenceComic?: string;
  stats: [number, number, number];
  glyph: string;
}

const WEAPON_CATALOG: WeaponCardData[] = [
  {
    id: "PlasmaGun",
    name: "PLASMA",
    damage: WEAPON.PLASMA.damage,
    dps: computeWeaponDisplayDps("PlasmaGun"),
    cadence: `${(WEAPON.PLASMA.cooldownMs / 1000).toFixed(2)}s`,
    description: "Tiro preciso de largo alcance. Detona estados.",
    descComic: "Preciso y letal a distancia. ¡Detona estados!",
    shortDesc: "Preciso · Detona estados",
    stats: [0.55, 0.65, 1.0],
    glyph: "#00f0ff",
  },
  {
    id: "GrenadeLauncher",
    name: "GRANADA",
    damage: WEAPON.GRENADE.damage,
    dps: computeWeaponDisplayDps("GrenadeLauncher"),
    cadence: `${(WEAPON.GRENADE.cooldownMs / 1000).toFixed(2)}s`,
    description: "Artillería de área pesada. Detona Combustión.",
    descComic: "Bomba pesada de área. ¡Detona Combustión!",
    shortDesc: "Artillería AoE · Detona",
    stats: [1.0, 0.25, 0.74],
    glyph: "#ff2bd6",
  },
  {
    id: "PulseRifle",
    name: "PULSE",
    damage: WEAPON.PULSE.damage,
    dps: computeWeaponDisplayDps("PulseRifle"),
    cadence: `${(WEAPON.PULSE.cooldownMs / 1000).toFixed(2)}s`,
    description: "Escopeta triple rápida. Detona a quemarropa.",
    descComic: "Ráfaga triple feroz. ¡Detona a quemarropa!",
    shortDesc: "Ráfaga triple · Detona",
    stats: [0.42, 0.92, 0.58],
    glyph: "#00f0ff",
  },
  {
    id: "ElectricBeam",
    name: "ELÉCTRICO",
    damage: WEAPON.ELECTRIC.damage,
    dps: computeWeaponDisplayDps("ElectricBeam"),
    cadence: "cont.",
    description: "Cono continuo 12°. Electrifica (+20% daño).",
    descComic: "Cono continuo 12°. ¡Electrifica objetivos!",
    cadenceComic: "CONTINUO",
    shortDesc: "Cono 12° · Electrifica",
    stats: [0.35, 1.0, 0.63],
    glyph: "#ffe14d",
  },
  {
    id: "Flamethrower",
    name: "LANZALLAMAS",
    damage: WEAPON.FLAMETHROWER.damage,
    dps: computeWeaponDisplayDps("Flamethrower"),
    cadence: `${(WEAPON.FLAMETHROWER.cooldownMs / 1000).toFixed(2)}s`,
    description: "Zona Ígnea persistente. Aplica Quemadura.",
    descComic: "Zonas Ígneas de área. ¡Aplica Quemadura!",
    shortDesc: "Zona Ígnea · Quemadura",
    stats: [0.62, 0.44, 0.54],
    glyph: "#ff7a00",
  },
];

const REQUIRED_PICKS = 2;
const MONO = '"Share Tech Mono", monospace';

export class MenuScene extends Phaser.Scene {
  private selectedIds: string[] = [];
  private reopenSettings: boolean = false;

  private instructionText!: Phaser.GameObjects.Text;
  private startHint!: Phaser.GameObjects.Text;
  private startHintBg: Phaser.GameObjects.Graphics | null = null;
  private startButtonZone!: Phaser.GameObjects.Zone;
  private startTestZone!: Phaser.GameObjects.Zone;
  private cardsByWeaponId: Map<string, WeaponCardRefs> = new Map();
  private previewId: string = WEAPON_CATALOG[0].id;
  private previewContainer: Phaser.GameObjects.Container | null = null;
  private selectionDots: Phaser.GameObjects.Arc[] = [];
  private noirPicked: Phaser.GameObjects.Text | null = null;

  private audio!: AudioManager;
  private settingsPanel: SettingsPanel | null = null;

  private keydownEnterHandler!: (event: KeyboardEvent) => void;
  private keydownEscHandler!: (event: KeyboardEvent) => void;
  private mobileBootstrap: MobileBootstrap | null = null;
  private rotateOverlay: RotateOverlay | null = null;
  private resizeHandler: ((gameSize: Phaser.Structs.Size) => void) | null = null;

  init(data: { reopenSettings?: boolean }): void {
    this.reopenSettings = data?.reopenSettings === true;
  }

  constructor() {
    super("MenuScene");
  }

  preload(): void {
    this.load.audio("menu-music", "assets/music/neon_drift_menu.mp3");
  }

  create(): void {
    const { width, height } = this.scale;
    this.audio = new AudioManager(this);
    this.audio.crossFadeTo("menu-music", { loop: true, fadeInMs: 1000 });

    this.buildLayout(width, height);
    this.bindInput();

    if (this.reopenSettings) {
      this.reopenSettings = false;
      this.openSettings();
    }

    this.mobileBootstrap = new MobileBootstrap(this);
    this.rotateOverlay = new RotateOverlay(this);

    this.resizeHandler = (gameSize: Phaser.Structs.Size) => {
      this.buildLayout(gameSize.width, gameSize.height);
    };
    this.scale.on("resize", this.resizeHandler);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
  }

  private buildLayout(width: number, height: number): void {
    const s = scaleFactor(width);
    const sy = height / 800;
    const t = theme();

    this.children.removeAll(true);
    this.cardsByWeaponId.clear();
    this.previewContainer = null;
    this.startHintBg = null;
    this.selectionDots = [];
    this.noirPicked = null;

    this.drawThemeBackground(width, height, s, sy, t);

    if (t.id === "noir") {
      this.buildNoirLayout(width, height, s, sy, t);
    } else if (t.id === "comic") {
      this.buildComicLayout(width, height, s, sy, t);
    } else {
      this.buildSynthLayout(width, height, s, sy, t);
    }

    this.drawSettingsButton(width, height, s, sy, t);
    addScreenOverlay(this, width, height, 1000);

    for (const ref of this.cardsByWeaponId.values()) ref.redraw();
    this.refreshInstruction();
    this.refreshStartHint();
    this.refreshInstructionDots();
  }

  // ------------------------------------------------------------------
  // Background
  // ------------------------------------------------------------------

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
      // Exact stops from the mock drawMenuBg gradient.
      const horizon = Math.round(height * 0.74);
      const bands = 80;
      const skyStops: Array<[number, number]> = [
        [0, 0x07020f],
        [0.55, 0x1a0637],
        [0.72, 0x4a0a63],
        [1, 0x4a0a63],
      ];
      const stopColor = (p: number): number => {
        for (let i = 0; i < skyStops.length - 1; i++) {
          const [p0, c0] = skyStops[i];
          const [p1, c1] = skyStops[i + 1];
          if (p <= p1) return this.lerpColor(c0, c1, (p - p0) / (p1 - p0));
        }
        return skyStops[skyStops.length - 1][1];
      };
      for (let i = 0; i < bands; i++) {
        const p = i / (bands - 1);
        g.fillStyle(stopColor(p), 1);
        g.fillRect(0, Math.floor((horizon * i) / bands), width, horizon / bands + 1);
      }
      const floorBands = 40;
      for (let i = 0; i < floorBands; i++) {
        const p = i / (floorBands - 1);
        g.fillStyle(this.lerpColor(0x0a0318, 0x05020c, p), 1);
        g.fillRect(
          0,
          horizon + Math.floor(((height - horizon) * i) / floorBands),
          width,
          (height - horizon) / floorBands + 1,
        );
      }

      for (let i = 0; i < 90; i++) {
        const x = (i * 197.3) % width;
        const y = (i * 83.7) % (height * 0.62);
        g.fillStyle(i % 4 === 0 ? col(t.accent2) : 0xcfefff, 0.55);
        g.fillRect(x, y, Math.max(1, 1.6 * s), Math.max(1, 1.6 * s));
      }

      const sunCx = width / 2;
      const sunCy = Math.round(height * 0.68);
      const sunR = Math.round(170 * Math.min(s, Math.max(0.55, sy)));
      // Soft "lighter" magenta glow behind the sun.
      for (let i = 10; i >= 1; i--) {
        g.fillStyle(0xff2bd6, 0.026);
        g.fillCircle(sunCx, sunCy, sunR * (0.24 + (1.86 * i) / 10));
      }
      // Sun gradient bands (exact mock stops 0 / .45 / 1).
      const sunBands = 64;
      for (let i = 0; i < sunBands; i++) {
        const p0 = i / sunBands;
        const p1 = (i + 1) / sunBands;
        const c =
          p0 < 0.45
            ? this.lerpColor(0xffe14d, 0xff7a2b, p0 / 0.45)
            : this.lerpColor(0xff7a2b, 0xff2bd6, (p0 - 0.45) / 0.55);
        const y0 = sunCy - sunR + p0 * 2 * sunR;
        const y1 = sunCy - sunR + p1 * 2 * sunR + 1;
        const ym = (y0 + y1) / 2 - sunCy;
        const half = Math.sqrt(Math.max(0, sunR * sunR - ym * ym));
        if (half > 0) g.fillRect(sunCx - half, y0, half * 2, y1 - y0);
        void c;
      }
      // Re-draw with colored bands (kept separate so clip is pixel-accurate).
      for (let i = 0; i < sunBands; i++) {
        const p0 = i / sunBands;
        const p1 = (i + 1) / sunBands;
        const c =
          p0 < 0.45
            ? this.lerpColor(0xffe14d, 0xff7a2b, p0 / 0.45)
            : this.lerpColor(0xff7a2b, 0xff2bd6, (p0 - 0.45) / 0.55);
        const y0 = sunCy - sunR + p0 * 2 * sunR;
        const y1 = sunCy - sunR + p1 * 2 * sunR + 1;
        const ym = (y0 + y1) / 2 - sunCy;
        const half = Math.sqrt(Math.max(0, sunR * sunR - ym * ym));
        if (half <= 0) continue;
        g.fillStyle(c, 1);
        g.fillRect(sunCx - half, y0, half * 2, y1 - y0);
      }
      // Dark sun slits (mock: 9 bands starting at cy+30).
      for (let i = 0; i < 9; i++) {
        const slitH = Math.max(1, (3 + i * 1.1) * Math.min(s, sy || 1));
        const y = sunCy + (30 + i * 16) * sy;
        if (y > sunCy + sunR) break;
        const ym = y + slitH / 2 - sunCy;
        if (Math.abs(ym) >= sunR) continue;
        const half = Math.sqrt(sunR * sunR - ym * ym);
        g.fillStyle(0x150527, 1);
        g.fillRect(sunCx - half, y, half * 2, slitH);
      }

      // Horizon glow at 0.735H.
      g.fillStyle(col(t.accent2), 0.75);
      g.fillRect(0, height * 0.735, width, Math.max(2, 2 * sy));

      g.lineStyle(1, col(t.accent), 0.34);
      for (let i = -16; i <= 16; i++) {
        g.lineBetween(
          width / 2 + i * 34 * s,
          horizon,
          width / 2 + i * 210 * s,
          height,
        );
      }
      for (let i = 0; i < 11; i++) {
        const p = Math.pow(i / 10, 1.9) * 0.97;
        const y = horizon + p * (height - horizon);
        g.lineStyle(1, col(t.accent), 0.14 + p * 0.4);
        g.lineBetween(0, y, width, y);
      }
      // Floor reflection gradient overlay (magenta → cyan → transparent).
      for (let i = 0; i < 30; i++) {
        const p0 = i / 30;
        const p1 = (i + 1) / 30;
        const c = p0 < 0.5 ? this.lerpColor(0xff2bd6, 0x00f0ff, p0 / 0.5) : 0x00f0ff;
        const alpha = p0 < 0.5 ? 0.25 * (1 - p0 / 0.5) + 0.05 * (p0 / 0.5) : 0.05 * (1 - (p0 - 0.5) / 0.5);
        g.fillStyle(c, alpha);
        g.fillRect(
          0,
          horizon + p0 * (height - horizon),
          width,
          p1 * (height - horizon) - p0 * (height - horizon) + 1,
        );
      }
    } else if (t.id === "noir") {
      // Linear gradient (top-left navy → deep → bottom blue) approximated.
      const bands = 32;
      for (let i = 0; i < bands; i++) {
        const p = i / (bands - 1);
        const c = this.lerpColor(0x060d19, 0x04070f, Math.min(1, p / 0.55));
        g.fillStyle(c, 1);
        g.fillRect(0, Math.floor((height * i) / bands), width, height / bands + 1);
      }
      g.fillStyle(0x081120, 0.65);
      for (let i = 0; i < bands; i++) {
        const p = i / (bands - 1);
        if (p < 0.55) continue;
        g.fillStyle(0x081120, ((p - 0.55) / 0.45) * 0.7);
        g.fillRect(0, Math.floor((height * i) / bands), width, height / bands + 1);
      }
      // Radar rings right side + sweep line.
      const rcx = width - 280 * s;
      const rcy = 300 * sy;
      for (let i = 1; i <= 5; i++) {
        g.lineStyle(1, col(t.accent), 0.05 + i * 0.008);
        g.strokeCircle(rcx, rcy, i * 92 * s);
      }
      g.lineStyle(1, col(t.accent), 0.14);
      g.lineBetween(rcx, rcy, rcx + 460 * s, rcy);
      // Drifting dots.
      for (let i = 0; i < 46; i++) {
        const x = (i * 173.7) % width;
        const y = (i * 151.3) % height;
        g.fillStyle(i % 7 === 0 ? col(t.accent2) : 0xcfefff, 0.28);
        const sz = i % 5 === 0 ? 2 * s : 1.4 * s;
        g.fillRect(x, y, sz, sz);
      }
      // Subtle scan sweep.
      g.fillStyle(col(t.accent), 0.035);
      g.fillRect(0, height * 0.32, width, 90 * sy);
    } else {
      // Comic: radial purple gradient (CSS circle at 50% 34%, farthest-corner).
      g.fillStyle(0x0f0524, 1);
      g.fillRect(0, 0, width, height);
      const gradCx = width / 2;
      const gradCy = height * 0.34;
      const maxR = Math.hypot(width / 2, Math.max(gradCy, height - gradCy));
      const rings = 120;
      for (let i = rings; i >= 1; i--) {
        const p = i / rings;
        let c: number;
        if (p > 0.78) c = this.lerpColor(0x160836, 0x0f0524, (p - 0.78) / 0.22);
        else if (p > 0.42) c = this.lerpColor(0x2a1063, 0x160836, (p - 0.42) / 0.36);
        else c = this.lerpColor(0x4a1b9e, 0x2a1063, p / 0.42);
        g.fillStyle(c, 1);
        g.fillCircle(gradCx, gradCy, maxR * p);
      }
      // Rays + comic sun centered at canvas (640, 300).
      const cx = width / 2;
      const cy = 300 * sy;
      for (let i = 0; i < 18; i++) {
        const a = (i * Math.PI * 2) / 18;
        const R = Math.max(width, height) * 1.1;
        g.fillStyle(i % 2 ? 0xff7a00 : 0xffe600, i % 2 ? 0.1 : 0.07);
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        g.lineTo(cx + Math.cos(a + 0.14) * R, cy + Math.sin(a + 0.14) * R);
        g.closePath();
        g.fillPath();
      }
      // Comic sun behind the title with halftone dots.
      const sunR = 220 * Math.min(s, Math.max(0.55, sy));
      g.fillStyle(0xff7a00, 1);
      g.fillCircle(cx, cy, sunR);
      g.lineStyle(Math.max(3, 6 * Math.min(s, sy || 1)), 0x0b0518, 1);
      g.strokeCircle(cx, cy, sunR);
      for (let y = cy - sunR; y < cy + sunR; y += 13 * s) {
        for (let x = cx - sunR; x < cx + sunR; x += 13 * s) {
          const d = Math.hypot(x - cx, y - cy);
          const r = Math.max(0, 4.6 - d * 0.009) * s;
          if (r > 0 && d < sunR - 6) {
            g.fillStyle(0xffe600, 0.55);
            g.fillCircle(x, y, r);
          }
        }
      }
      // Floating comic stars / bolts.
      const floaters: Array<[number, number, number, number]> = [
        [140, 180, 26, 0],
        [1110, 160, 20, 1],
        [200, 560, 18, 2],
        [1080, 560, 30, 3],
        [1010, 640, 16, 4],
        [90, 420, 14, 5],
      ];
      for (const [fx, fy, fr, idx] of floaters) {
        const px = fx * s;
        const py = fy * sy;
        const r = fr * s;
        if (idx % 2) {
          // 5-point burst.
          const pts: Phaser.Math.Vector2[] = [];
          for (let k = 0; k < 10; k++) {
            const a = (k * Math.PI) / 5 - Math.PI / 2;
            const rr = k % 2 === 0 ? r : r * 0.45;
            pts.push(new Phaser.Math.Vector2(px + Math.cos(a) * rr, py + Math.sin(a) * rr));
          }
          g.fillStyle(idx % 3 ? 0xffe600 : 0x2ee6ff, 1);
          g.fillPoints(pts, true);
          g.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
          g.strokePoints(pts, true);
        } else {
          const pts = [
            new Phaser.Math.Vector2(px, py - r * 1.5),
            new Phaser.Math.Vector2(px + r * 0.5, py),
            new Phaser.Math.Vector2(px, py + r * 1.5),
            new Phaser.Math.Vector2(px - r * 0.5, py),
          ];
          g.fillStyle(0xff7a00, 1);
          g.fillPoints(pts, true);
          g.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
          g.strokePoints(pts, true);
        }
      }
      g.lineStyle(Math.max(3, 6 * s), 0x0b0518, 1);
      g.strokeRect(0, 0, width, height);
    }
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

  // ------------------------------------------------------------------
  // Synthwave layout — mirrors 01-synthwave-arcade.html at 1280x800
  // ------------------------------------------------------------------

  private buildSynthLayout(
    width: number,
    height: number,
    s: number,
    sy: number,
    t: ThemeDef,
  ): void {
    void t;
    this.add
      .text(width / 2, 61 * sy, "ROGUELITE DE SUPERVIVENCIA", {
        fontFamily: font("title"),
        fontSize: `${11 * s}px`,
        fontStyle: "bold",
        color: "#ff2bd6",
        letterSpacing: 5.5 * s,
      })
      .setOrigin(0.5)
      .setShadow(0, 0, "#ff2bd6", 12 * s, true, true);

    this.add
      .text(width / 2 - 4 * s, 123.5 * sy, "NEON DRIFT", {
        fontFamily: font("title"),
        fontSize: `${96 * s}px`,
        fontStyle: "900",
        color: "#ff2bd6",
        letterSpacing: 3.84 * s,
      })
      .setOrigin(0.5)
      .setAlpha(0.55);
    this.add
      .text(width / 2 + 4 * s, 123.5 * sy, "NEON DRIFT", {
        fontFamily: font("title"),
        fontSize: `${96 * s}px`,
        fontStyle: "900",
        color: "#00f0ff",
        letterSpacing: 3.84 * s,
      })
      .setOrigin(0.5)
      .setAlpha(0.5);
    this.add
      .text(width / 2, 123.5 * sy, "NEON DRIFT", {
        fontFamily: font("title"),
        fontSize: `${96 * s}px`,
        fontStyle: "900",
        color: "#f3feff",
        letterSpacing: 3.84 * s,
      })
      .setOrigin(0.5)
      .setShadow(0, 0, "#00f0ff", 28 * s, true, true);

    // Gradient rule (magenta → cyan → magenta) at y=183.
    const ruleW = 520 * s;
    const ruleY = 183 * sy;
    const rule = this.add.graphics();
    const segs = 40;
    for (let i = 0; i < segs; i++) {
      const p = i / (segs - 1);
      const c =
        p < 0.5
          ? this.lerpColor(0xff2bd6, 0x00f0ff, p / 0.5)
          : this.lerpColor(0x00f0ff, 0xff2bd6, (p - 0.5) / 0.5);
      rule.fillStyle(c, 1);
      rule.fillRect(width / 2 - ruleW / 2 + (ruleW * i) / segs, ruleY, ruleW / segs + 1, 2 * sy);
    }
    rule.fillStyle(0xff2bd6, 0.25);
    rule.fillRect(width / 2 - ruleW / 2, ruleY - 2 * sy, ruleW, 6 * sy);

    this.add
      .text(width / 2, 203 * sy, "SOBREVIVE A LA OLEADA · DOMINA EL SECTOR", {
        fontFamily: font("ui"),
        fontSize: `${13 * s}px`,
        fontStyle: "600",
        color: "#9fe9ff",
        letterSpacing: 4.42 * s,
      })
      .setOrigin(0.5);

    this.add
      .text(width / 2, 249 * sy, "ELIGE 2 ARMAS", {
        fontFamily: font("title"),
        fontSize: `${13 * s}px`,
        fontStyle: "bold",
        color: "#ffe14d",
        letterSpacing: 2.86 * s,
      })
      .setOrigin(0.5)
      .setShadow(0, 0, "#ffe14d", 8 * s, true, true);
    const pl = this.add.graphics();
    pl.lineStyle(1, 0xffe14d, 0.4);
    pl.lineBetween(width / 2 - 182 * s, 249 * sy, width / 2 - 92 * s, 249 * sy);
    pl.lineBetween(width / 2 + 92 * s, 249 * sy, width / 2 + 182 * s, 249 * sy);

    const cardW = 204 * s;
    const cardH = 232 * sy;
    const gap = 16 * s;
    const totalW = 5 * cardW + 4 * gap;
    const startX = width / 2 - totalW / 2 + cardW / 2;
    const rowY = 391 * sy;

    WEAPON_CATALOG.forEach((data, i) => {
      const x = startX + i * (cardW + gap);
      const refs = this.createSynthCard(x, rowY, cardW, cardH, data, s, sy, 0);
      this.cardsByWeaponId.set(data.id, refs);
    });

    // Footer group: coins + start button, centered like the mock.
    const coinsW = 95 * s;
    const btnW = 262 * s;
    const btnH = Math.max(34, 47 * sy);
    const footGap = 26 * s;
    const groupW = coinsW + footGap + btnW;
    const groupLeft = width / 2 - groupW / 2;
    const footY = 556 * sy;
    const coinsCx = groupLeft + coinsW / 2;
    const btnCx = groupLeft + coinsW + footGap + btnW / 2;

    const coins = MetaProgress.load().coins;
    this.add
      .text(coinsCx, footY - 6 * sy, `◆ ${coins}`, {
        fontFamily: font("title"),
        fontSize: `${15 * s}px`,
        fontStyle: "bold",
        color: "#ffe14d",
      })
      .setOrigin(0.5, 0.5);
    this.add
      .text(coinsCx, footY + 10 * sy, "CHATARRA TOTAL", {
        fontFamily: font("ui"),
        fontSize: `${10 * s}px`,
        fontStyle: "600",
        color: "#7d6db0",
        letterSpacing: 1.8 * s,
      })
      .setOrigin(0.5, 0.5);

    this.startHintBg = this.add.graphics().setDepth(5);
    this.startHint = this.add
      .text(btnCx, footY, "", {
        fontFamily: font("title"),
        fontSize: `${15 * s}px`,
        fontStyle: "900",
        color: "#05020c",
        letterSpacing: 2.4 * s,
      })
      .setOrigin(0.5)
      .setDepth(6);
    this.startButtonZone = this.add
      .zone(btnCx, footY, btnW, btnH)
      .setDepth(7)
      .setInteractive({ useHandCursor: true });
    this.startButtonZone.on("pointerdown", () => this.tryStartRun());

    // Invisible test target at 0.85h (documented E2E contract).
    this.startTestZone = this.add
      .zone(width / 2, height * 0.85, Math.max(340 * s, 200), Math.max(56 * s, 40))
      .setDepth(8)
      .setInteractive();
    this.startTestZone.on("pointerdown", () => this.tryStartRun());

    // Footer meta + settings.
    const meta = MetaProgress.load();
    this.add
      .text(
        24 * s,
        height - 20 * sy,
        `MEJOR RACHA: OLEADA ${meta.bestWave ?? 1} · ${meta.bestTimeSec ?? 0} s · PARTIDAS: ${meta.runsPlayed ?? 0}`,
        {
          fontFamily: font("ui"),
          fontSize: `${11 * s}px`,
          fontStyle: "600",
          color: "#6b5a94",
          letterSpacing: 1.76 * s,
        },
      )
      .setOrigin(0, 1);
  }

  private createSynthCard(
    x: number,
    y: number,
    w: number,
    h: number,
    data: WeaponCardData,
    s: number,
    sy: number,
    angle: number,
  ): WeaponCardRefs {
    const container = this.add.container(x, y).setAngle(angle);
    const bg = this.add.graphics();
    container.add(bg);

    const top = -h / 2;
    const left = -w / 2;
    const iconCy = top + 46 * sy;
    const nameText = this.add
      .text(left + 15 * s, top + 85 * sy, data.name, {
        fontFamily: font("title"),
        fontSize: `${17 * s}px`,
        fontStyle: "bold",
        color: "#9fe9ff",
        letterSpacing: 1.36 * s,
      })
      .setOrigin(0, 0);
    container.add(nameText);

    // DPS / CAD segmented line: DPS <value> · CAD <cadence>.
    const dpsParts: Phaser.GameObjects.Text[] = [];
    const makePart = (
      px: number,
      text: string,
      color: string,
      weight: string,
    ): Phaser.GameObjects.Text => {
      const t = this.add
        .text(px, top + 108 * sy, text, {
          fontFamily: font("ui"),
          fontSize: `${11 * s}px`,
          fontStyle: weight,
          color,
          letterSpacing: 1.76 * s,
        })
        .setOrigin(0, 0);
      container.add(t);
      dpsParts.push(t);
      return t;
    };
    let cx = left + 15 * s;
    const p1 = makePart(cx, "DPS ", "#7d6db0", "600");
    cx += p1.width;
    const p2 = makePart(cx, String(data.dps), "#ffe14d", "700");
    cx += p2.width;
    makePart(cx, ` · CAD ${data.cadence}`, "#7d6db0", "600");

    const descText = this.add
      .text(left + 15 * s, top + 130 * sy, data.description, {
        fontFamily: font("ui"),
        fontSize: `${12 * s}px`,
        fontStyle: "500",
        color: "#a9a0c9",
        align: "left",
        lineSpacing: 7 * s,
        wordWrap: { width: w - 30 * s },
      })
      .setOrigin(0, 0);
    container.add(descText);

    const statLabels: Phaser.GameObjects.Text[] = [];
    ["DAÑO", "CADENCIA", "ALCANCE"].forEach((label, i) => {
      const rowCenter = top + (167 + i * 16 + 5.5) * sy;
      const txt = this.add
        .text(left + 15 * s, rowCenter, label, {
          fontFamily: font("ui"),
          fontSize: `${9 * s}px`,
          fontStyle: "bold",
          color: "#7d6db0",
          letterSpacing: 1.26 * s,
        })
        .setOrigin(0, 0.5);
      container.add(txt);
      statLabels.push(txt);
    });

    const checkText = this.add
      .text(w / 2 - 22 * s, top + 22 * sy, "+", {
        fontFamily: font("ui"),
        fontSize: `${12 * s}px`,
        fontStyle: "bold",
        color: "#2f1d5c",
      })
      .setOrigin(0.5);
    container.add(checkText);

    const hit = this.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
    container.add(hit);
    hit.on("pointerdown", () => this.toggleWeapon(data.id));

    const refs: WeaponCardRefs = {
      hit,
      redraw: () => {
        const selected = this.selectedIds.includes(data.id);
        bg.clear();
        const cut = 16 * s;
        const path = (gg: Phaser.GameObjects.Graphics) => {
          gg.beginPath();
          gg.moveTo(left, top);
          gg.lineTo(w / 2 - cut, top);
          gg.lineTo(w / 2, top + cut);
          gg.lineTo(w / 2, h / 2);
          gg.lineTo(left + cut, h / 2);
          gg.lineTo(left, h / 2 - cut);
          gg.closePath();
        };
        path(bg);
        bg.fillStyle(selected ? 0x0a2a42 : 0x160a30, 0.94);
        bg.fillPath();
        // Lower half darker (vertical gradient stand-in).
        bg.fillStyle(0x0a041a, 0.94);
        bg.fillRect(left + 2, 0, w - 4, h / 2 - 2);
        path(bg);
        if (selected) {
          bg.lineStyle(Math.max(8, 10 * s), 0x00f0ff, 0.16);
          bg.strokePath();
        }
        path(bg);
        bg.lineStyle(selected ? Math.max(1.5, 1.5 * s) : 1, selected ? 0x00f0ff : 0x3c1f7a, 1);
        bg.strokePath();
        if (selected) {
          path(bg);
          bg.lineStyle(1, 0x00f0ff, 0.18);
          bg.strokePath();
        }

        // Soft icon halo.
        bg.fillStyle(0x1b0d38, 0.55);
        bg.fillCircle(0, iconCy, 29 * s);

        // Stat tracks (cyan always).
        const barX = left + 69 * s;
        const barW = w - 84 * s;
        data.stats.forEach((v, i) => {
          const yy = top + (167 + i * 16) * sy + 3.5 * sy;
          bg.fillStyle(0x241242, 1);
          bg.fillRect(barX, yy, barW, Math.max(3, 4 * sy));
          bg.fillStyle(0x00f0ff, 1);
          bg.fillRect(barX, yy, Math.max(3, barW * v), Math.max(3, 4 * sy));
          bg.fillStyle(0x00f0ff, 0.25);
          bg.fillRect(barX, yy - 2 * sy, Math.max(3, barW * v), Math.max(1, 1.5 * sy));
        });

        // Check badge.
        const bx = w / 2 - 22 * s;
        const by = top + 22 * sy;
        const br = 11 * s;
        if (selected) {
          bg.fillStyle(0x00f0ff, 0.22);
          bg.fillCircle(bx, by, br + 4 * s);
        }
        bg.fillStyle(selected ? 0x00f0ff : 0x12082a, 1);
        bg.fillCircle(bx, by, br);
        bg.lineStyle(1, selected ? 0x00f0ff : 0x3c1f7a, 1);
        bg.strokeCircle(bx, by, br);

        this.drawWeaponGlyph(bg, data, 0, iconCy, 29 * s, "synth");

        nameText.setColor(selected ? "#ffffff" : "#9fe9ff");
        checkText.setText(selected ? "✓" : "+");
        checkText.setColor(selected ? "#05020c" : "#2f1d5c");
        dpsParts.forEach((p) => p.setColor(selected ? "#eaffff" : p.name === "dpsVal" ? "#ffe14d" : "#7d6db0"));
      },
    };
    // Keep gold dps value color across redraws.
    const valPart = dpsParts[1];
    const baseRedraw = refs.redraw;
    refs.redraw = () => {
      baseRedraw();
      const selected = this.selectedIds.includes(data.id);
      valPart.setColor(selected ? "#ffffff" : "#ffe14d");
      dpsParts[0].setColor(selected ? "#c9f8ff" : "#7d6db0");
      dpsParts[2]?.setColor(selected ? "#c9f8ff" : "#7d6db0");
      statLabels.forEach((l) => l.setColor(selected ? "#9fe9ff" : "#7d6db0"));
      descText.setColor(selected ? "#e6fbff" : "#a9a0c9");
    };
    refs.redraw();
    return refs;
  }

  // ------------------------------------------------------------------
  // Comic layout — mirrors 03-comic-juice.html
  // ------------------------------------------------------------------

  private buildComicLayout(
    width: number,
    height: number,
    s: number,
    sy: number,
    t: ThemeDef,
  ): void {
    void t;
    // Jagged orange burst behind the title.
    const burstPts = [
      [310, 6], [360, 64], [448, 26], [438, 108], [560, 96], [494, 164],
      [612, 196], [490, 214], [534, 300], [428, 254], [394, 324], [322, 258],
      [268, 324], [236, 252], [130, 300], [174, 216], [52, 198], [164, 164],
      [100, 96], [222, 108], [208, 26], [264, 62],
    ];
    const burst = this.add.graphics();
    const ox = width / 2 - 310 * s;
    const oy = -52 * sy;
    const poly = burstPts.map(([px, py]) => new Phaser.Math.Vector2(ox + px * s, oy + py * sy));
    burst.fillStyle(0xff7a00, 0.95);
    burst.fillPoints(poly, true);
    burst.lineStyle(Math.max(3, 6 * Math.min(s, sy || 1)), 0x0b0518, 1);
    burst.strokePoints(poly, true);

    // Kicker pill (rotated -2° with ink border + offset shadow).
    const kickerText = this.add.text(0, 0, "GAMEJAM 2026 · ROGUELITE DE SUPERVIVENCIA", {
      fontFamily: font("ui"),
      fontSize: `${11 * s}px`,
      fontStyle: "800",
      color: "#0b0518",
      letterSpacing: 2.2 * s,
    });
    kickerText.setOrigin(0.5);
    const kw = kickerText.width + 34 * s;
    const kh = 27 * sy;
    const kg = this.add.graphics();
    kg.fillStyle(0x0b0518, 1);
    kg.fillRoundedRect(-kw / 2 + 3 * s, -kh / 2 + 3 * s, kw, kh, kh / 2);
    kg.fillStyle(0x2ee6ff, 1);
    kg.fillRoundedRect(-kw / 2, -kh / 2, kw, kh, kh / 2);
    kg.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
    kg.strokeRoundedRect(-kw / 2, -kh / 2, kw, kh, kh / 2);
    this.add.container(width / 2, 53 * sy, [kg, kickerText]).setAngle(-2);

    // Main title: "NEON " cream + "DRIFT!" yellow, ink stroke + offset shadow.
    const titleSize = `${124 * s}px`;
    const shadowParts = this.add.container(0, 0);
    const frontParts = this.add.container(0, 0);
    const mkTitleText = (text: string, color: string, mode: "shadow" | "front") =>
      this.add.text(0, 0, text, {
        fontFamily: font("title"),
        fontSize: titleSize,
        color: mode === "shadow" ? "#0b0518" : color,
        stroke: "#0b0518",
        strokeThickness: 7 * s,
        letterSpacing: 2.48 * s,
      }).setOrigin(0, 0.5);
    const sA = mkTitleText("NEON ", "#0b0518", "shadow");
    const sB = mkTitleText("DRIFT!", "#0b0518", "shadow");
    const totalTW = sA.width + sB.width;
    sA.setX(-totalTW / 2 + 8 * s);
    sB.setX(-totalTW / 2 + sA.width + 8 * s);
    sA.setY(8 * s);
    sB.setY(8 * s);
    shadowParts.add([sA, sB]);
    const fA = mkTitleText("NEON ", "#fff8e7", "front");
    const fB = mkTitleText("DRIFT!", "#ffe600", "front");
    fA.setX(-totalTW / 2);
    fB.setX(-totalTW / 2 + fA.width);
    frontParts.add([fA, fB]);
    this.add.container(width / 2, 110 * sy, [shadowParts, frontParts]).setAngle(-2);

    this.add
      .text(width / 2, 195 * sy, "¡SOBREVIVÍ A LA HORDA!", {
        fontFamily: font("title"),
        fontSize: `${25 * s}px`,
        color: "#ff7a00",
        stroke: "#0b0518",
        strokeThickness: 2 * s,
        letterSpacing: 3 * s,
      })
      .setOrigin(0.5)
      .setAngle(1);

    // Pick strip: ELEGÍ 2 ARMAS + two dots.
    const pickText = this.add
      .text(0, 0, "ELEGÍ 2 ARMAS", {
        fontFamily: font("title"),
        fontSize: `${21 * s}px`,
        color: "#ffe600",
        stroke: "#0b0518",
        strokeThickness: 1.5 * s,
        letterSpacing: 1.68 * s,
      })
      .setOrigin(0, 0.5);
    const dotsW = 14 * s * 2 + 6 * s;
    const stripW = pickText.width + 14 * s + dotsW;
    const stripLeft = width / 2 - stripW / 2;
    pickText.setX(stripLeft).setY(234 * sy);
    for (let i = 0; i < 2; i++) {
      const dot = this.add
        .circle(
          stripLeft + pickText.width + 14 * s + 7 * s + i * (14 * s + 6 * s),
          234 * sy,
          7 * s,
          0x150a33,
        )
        .setStrokeStyle(Math.max(2, 3 * s), 0x0b0518, 1);
      this.selectionDots.push(dot);
    }

    // Cards.
    const cardW = 200 * s;
    const cardH = 202 * sy;
    const gap = 14 * s;
    const totalW = 5 * cardW + 4 * gap;
    const startX = width / 2 - totalW / 2 + cardW / 2;
    const rowY = 360 * sy;
    WEAPON_CATALOG.forEach((data, i) => {
      const x = startX + i * (cardW + gap);
      const refs = this.createComicCard(
        x,
        rowY,
        cardW,
        cardH,
        data,
        s,
        sy,
        i % 2 === 0 ? -1.4 : 1.4,
      );
      this.cardsByWeaponId.set(data.id, refs);
    });

    // Footer: coins tag + play button (group centered at width/2).
    const coinsW = 129 * s;
    const btnW = 202 * s;
    const btnH = Math.max(38, 64 * sy);
    const footGap = 26 * s;
    const groupW = coinsW + footGap + btnW;
    const groupLeft = width / 2 - groupW / 2;
    const footY = 510 * sy;
    const coinsCx = groupLeft + coinsW / 2;
    const btnCx = groupLeft + coinsW + footGap + btnW / 2;

    // Coins tag (rounded sticker, rotated -1.5°, ink shadow).
    const coins = MetaProgress.load().coins;
    const cg = this.add.graphics();
    cg.fillStyle(0x0b0518, 1);
    cg.fillRoundedRect(-coinsW / 2 + 4 * s, -28 * sy + 4 * s, coinsW, 56 * sy, 10 * s);
    cg.fillStyle(0x24104f, 1);
    cg.fillRoundedRect(-coinsW / 2, -28 * sy, coinsW, 56 * sy, 10 * s);
    cg.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
    cg.strokeRoundedRect(-coinsW / 2, -28 * sy, coinsW, 56 * sy, 10 * s);
    const coinVal = this.add
      .text(0, -6 * sy, `◆ ${coins}`, {
        fontFamily: font("title"),
        fontSize: `${20 * s}px`,
        color: "#ffe600",
        letterSpacing: 1.2 * s,
      })
      .setOrigin(0.5);
    const coinLbl = this.add
      .text(0, 12 * sy, "CHATARRA TOTAL", {
        fontFamily: font("ui"),
        fontSize: `${9 * s}px`,
        fontStyle: "800",
        color: "#b7a3ea",
        letterSpacing: 0.9 * s,
      })
      .setOrigin(0.5);
    this.add.container(coinsCx, footY, [cg, coinVal, coinLbl]).setAngle(-1.5);

    // Play button.
    this.startHintBg = this.add.graphics().setDepth(5);
    this.startHint = this.add
      .text(btnCx, footY, "¡A JUGAR! ▸", {
        fontFamily: font("title"),
        fontSize: `${26 * s}px`,
        color: "#0b0518",
        letterSpacing: 2.08 * s,
      })
      .setOrigin(0.5)
      .setDepth(6);
    this.startButtonZone = this.add
      .zone(btnCx, footY, btnW, btnH)
      .setDepth(7)
      .setInteractive({ useHandCursor: true });
    this.startButtonZone.on("pointerdown", () => this.tryStartRun());
    this.startTestZone = this.add
      .zone(width / 2, height * 0.85, Math.max(320 * s, 200), Math.max(60 * s, 40))
      .setDepth(8)
      .setInteractive();
    this.startTestZone.on("pointerdown", () => this.tryStartRun());

    const meta = MetaProgress.load();
    this.add
      .text(
        24 * s,
        height - 18 * sy,
        `MEJOR RACHA: OLEADA ${meta.bestWave ?? 1} · ${meta.bestTimeSec ?? 0} s · PARTIDAS: ${meta.runsPlayed ?? 0}`,
        {
          fontFamily: font("ui"),
          fontSize: `${11 * s}px`,
          fontStyle: "bold",
          color: "#9b86d8",
          letterSpacing: 0.44 * s,
        },
      )
      .setOrigin(0, 1);
  }

  private createComicCard(
    x: number,
    y: number,
    w: number,
    h: number,
    data: WeaponCardData,
    s: number,
    sy: number,
    angle: number,
  ): WeaponCardRefs {
    const container = this.add.container(x, y).setAngle(angle);
    const bg = this.add.graphics();
    container.add(bg);

    const top = -h / 2;
    const left = -w / 2;
    const iconCy = top + 16 * sy + 35 * sy;

    const nameText = this.add
      .text(left + 18 * s, top + 104 * sy, data.name, {
        fontFamily: font("title"),
        fontSize: `${24 * s}px`,
        color: "#fff8e7",
        stroke: "#0b0518",
        strokeThickness: 1 * s,
        letterSpacing: 1.44 * s,
      })
      .setOrigin(0, 0.5);
    container.add(nameText);

    const dpsText = this.add
      .text(left + 18 * s, top + 126 * sy, `DPS ${data.dps} · ${data.cadenceComic ? `CAD ${data.cadenceComic}` : `CAD ${data.cadence}`}`, {
        fontFamily: font("ui"),
        fontSize: `${10 * s}px`,
        fontStyle: "800",
        color: "#ffe600",
        letterSpacing: 0.6 * s,
      })
      .setOrigin(0, 0.5);
    container.add(dpsText);

    const descText = this.add
      .text(left + 18 * s, top + 137 * sy, data.descComic, {
        fontFamily: font("ui"),
        fontSize: `${11.5 * s}px`,
        fontStyle: "500",
        color: "#d9cdfb",
        align: "left",
        lineSpacing: 6 * s,
        wordWrap: { width: w - 36 * s },
      })
      .setOrigin(0, 0);
    container.add(descText);

    // Sticker ¡ELEGIDA! (sub-container rotated 8°).
    const sw = 84 * s;
    const sh = 28 * sy;
    const sticker = this.add.container(w / 2 - sw / 2 + 5.5 * s, top - 7.5 * sy + sh / 2).setAngle(8);
    const sg = this.add.graphics();
    sg.fillStyle(0x0b0518, 1);
    sg.fillRoundedRect(-sw / 2 + 3 * s, -sh / 2 + 3 * s, sw, sh, 6 * s);
    sg.fillStyle(0xffe600, 1);
    sg.fillRoundedRect(-sw / 2, -sh / 2, sw, sh, 6 * s);
    sg.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
    sg.strokeRoundedRect(-sw / 2, -sh / 2, sw, sh, 6 * s);
    const stText = this.add
      .text(0, -1 * sy, "¡ELEGIDA!", {
        fontFamily: font("title"),
        fontSize: `${15 * s}px`,
        color: "#0b0518",
        letterSpacing: 0.9 * s,
      })
      .setOrigin(0.5);
    sticker.add([sg, stText]);
    sticker.setVisible(false);
    container.add(sticker);

    const hit = this.add.zone(0, 0, w, h).setInteractive({ useHandCursor: true });
    container.add(hit);
    hit.on("pointerdown", () => this.toggleWeapon(data.id));

    const refs: WeaponCardRefs = {
      hit,
      redraw: () => {
        const selected = this.selectedIds.includes(data.id);
        bg.clear();
        const radius = 14 * s;
        bg.fillStyle(0x0b0518, 1);
        bg.fillRoundedRect(left + 6 * s, top + 6 * s, w, h, radius);
        bg.fillStyle(selected ? 0x3aa8ff : 0x2b1266, 1);
        bg.fillRoundedRect(left, top, w, h, radius);
        bg.lineStyle(Math.max(3, 4 * s), 0x0b0518, 1);
        bg.strokeRoundedRect(left, top, w, h, radius);

        const boxX = left + 16 * s;
        const boxY = top + 16 * sy;
        const boxW = w - 32 * s;
        const boxH = 70 * sy;
        bg.fillStyle(0x150a33, 1);
        bg.fillRoundedRect(boxX, boxY, boxW, boxH, 9 * s);
        bg.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
        bg.strokeRoundedRect(boxX, boxY, boxW, boxH, 9 * s);
        this.drawWeaponGlyph(bg, data, 0, iconCy, 27 * s, "comic");

        sticker.setVisible(selected);
        nameText.setColor(selected ? "#0b0518" : "#fff8e7");
        nameText.setStroke("#0b0518", selected ? 0 : 1 * s);
        dpsText.setColor(selected ? "#0b2f44" : "#ffe600");
        descText.setColor(selected ? "#0b2233" : "#d9cdfb");
      },
    };
    refs.redraw();
    return refs;
  }

  // ------------------------------------------------------------------
  // Neon Noir layout — mirrors 02-neon-noir-holo.html
  // ------------------------------------------------------------------

  private buildNoirLayout(
    width: number,
    height: number,
    s: number,
    sy: number,
    t: ThemeDef,
  ): void {
    void t;
    const padX = 64 * s;

    this.add
      .text(padX, 46 * sy, "KODING VIBES // GAMEJAM 2026", {
        fontFamily: MONO,
        fontSize: `${11 * s}px`,
        color: "#ff5a6e",
        letterSpacing: 2.42 * s,
      })
      .setOrigin(0, 0);

    this.add
      .text(padX, 68 * sy, "NEON", {
        fontFamily: font("title"),
        fontSize: `${78 * s}px`,
        fontStyle: "bold",
        color: "#f1faff",
      })
      .setOrigin(0, 0);
    this.add
      .text(padX, 138 * sy, "DRIFT", {
        fontFamily: font("title"),
        fontSize: `${78 * s}px`,
        fontStyle: "bold",
        color: "#5ff5ff",
      })
      .setOrigin(0, 0)
      .setShadow(0, 0, "#5ff5ff", 18 * s, true, true);

    const rule = this.add.graphics();
    const ruleW = 280 * s;
    const ruleSegs = 30;
    for (let i = 0; i < ruleSegs; i++) {
      const p = i / (ruleSegs - 1);
      const alpha = p < 0.3 ? 1 : Math.max(0, 1 - (p - 0.3) / 0.35);
      rule.fillStyle(0xff5a6e, alpha);
      rule.fillRect(padX + (ruleW * i) / ruleSegs, 231 * sy, ruleW / ruleSegs + 1, 3 * sy);
    }

    this.add.text(
      padX,
      248 * sy,
      "Roguelite de supervivencia. Aguantá la horda,\nsubí de nivel y gastá la chatarra en mejoras.",
      {
        fontFamily: font("ui"),
        fontSize: `${14 * s}px`,
        color: "#86a4bd",
        lineSpacing: 5 * s,
        letterSpacing: 0.28 * s,
      },
    );

    // Coins top-right.
    this.add
      .text(width - padX, 42 * sy, `◆ ${MetaProgress.load().coins}`, {
        fontFamily: MONO,
        fontSize: `${20 * s}px`,
        color: "#ffb454",
      })
      .setOrigin(1, 0);
    this.add
      .text(width - padX, 68 * sy, "CHATARRA TOTAL", {
        fontFamily: MONO,
        fontSize: `${10 * s}px`,
        color: "#55708a",
        letterSpacing: 1.6 * s,
      })
      .setOrigin(1, 0);

    // Arsenal list.
    const listX = padX;
    const listW = 560 * s;
    const listTop = 338 * sy;
    const rowH = 64 * sy;
    const rowGap = 9 * sy;

    this.add.text(listX, 316 * sy, "ARSENAL · ELEGÍ 2 ARMAS", {
      fontFamily: MONO,
      fontSize: `${10 * s}px`,
      color: "#5c7791",
      letterSpacing: 2 * s,
    });

    WEAPON_CATALOG.forEach((data, i) => {
      const y = listTop + i * (rowH + rowGap);
      const container = this.add.container(listX, y);
      const bg = this.add.graphics();
      container.add(bg);

      const iconBox = this.add.graphics();
      container.add(iconBox);
      const boxSize = 42 * s;
      const boxX = 15 * s;
      const boxY = (rowH - boxSize) / 2;
      const boxIcon = this.add.graphics();
      container.add(boxIcon);
      this.drawWeaponGlyph(boxIcon, data, boxX + boxSize / 2, boxY + boxSize / 2, boxSize * 0.36, "synth");

      const textX = 71 * s;
      const nameText = this.add
        .text(textX, rowH * 0.37, data.name, {
          fontFamily: font("title"),
          fontSize: `${16 * s}px`,
          fontStyle: "600",
          color: "#cfe9f6",
          letterSpacing: 1.6 * s,
        })
        .setOrigin(0, 0.5);
      container.add(nameText);

      const descText = this.add
        .text(textX, rowH * 0.64, data.shortDesc, {
          fontFamily: font("ui"),
          fontSize: `${11 * s}px`,
          color: "#7089a1",
          wordWrap: { width: listW - textX - 150 * s },
        })
        .setOrigin(0, 0.5);
      container.add(descText);

      const colDps = listW - 118 * s;
      const colCad = listW - 73 * s;
      const labDps = this.add
        .text(colDps, rowH * 0.38, "DPS", {
          fontFamily: MONO,
          fontSize: `${10 * s}px`,
          color: "#5c7791",
        })
        .setOrigin(0, 0.5);
      const valDps = this.add
        .text(colDps, rowH * 0.63, String(data.dps), {
          fontFamily: MONO,
          fontSize: `${13 * s}px`,
          color: "#ffb454",
        })
        .setOrigin(0, 0.5);
      const labCad = this.add
        .text(colCad, rowH * 0.38, "CAD", {
          fontFamily: MONO,
          fontSize: `${10 * s}px`,
          color: "#5c7791",
        })
        .setOrigin(0, 0.5);
      const valCad = this.add
        .text(colCad, rowH * 0.63, data.cadence, {
          fontFamily: MONO,
          fontSize: `${13 * s}px`,
          color: "#ffb454",
        })
        .setOrigin(0, 0.5);
      container.add([labDps, valDps, labCad, valCad]);

      const stateLabel = this.add
        .text(listW - 28 * s, rowH * 0.5, "+", {
          fontFamily: MONO,
          fontSize: `${14 * s}px`,
          color: "#2b4763",
        })
        .setOrigin(0.5);
      container.add(stateLabel);

      const hit = this.add
        .zone(listW / 2, rowH / 2, listW, rowH)
        .setInteractive({ useHandCursor: true });
      container.add(hit);
      hit.on("pointerdown", () => this.toggleWeapon(data.id));
      hit.on("pointerover", () => {
        this.previewId = data.id;
        this.refreshPreview();
      });

      const refs: WeaponCardRefs = {
        hit,
        redraw: () => {
          const selected = this.selectedIds.includes(data.id);
          bg.clear();
          if (selected) {
            bg.fillStyle(0x142c40, 0.95);
            bg.fillRect(0, 0, listW, rowH);
            bg.fillStyle(0x0a1220, 0.72);
            bg.fillRect(0, Math.round(rowH / 2), listW, Math.round(rowH / 2));
          } else {
            bg.fillStyle(0x0a1220, 0.72);
            bg.fillRect(0, 0, listW, rowH);
          }
          bg.lineStyle(1, selected ? 0x152b40 : 0x152b40, 1);
          bg.strokeRect(0.5, 0.5, listW - 1, rowH - 1);
          if (selected) {
            bg.fillStyle(0xff5a6e, 1);
            bg.fillRect(0, 0, Math.max(3, 3 * s), rowH);
          }
          iconBox.clear();
          iconBox.fillStyle(0x071120, 1);
          iconBox.fillRect(boxX, boxY, boxSize, boxSize);
          iconBox.lineStyle(1, selected ? 0x5ff5ff : 0x1c334d, 1);
          iconBox.strokeRect(boxX, boxY, boxSize, boxSize);
          nameText.setColor(selected ? "#ffffff" : "#cfe9f6");
          descText.setColor("#7089a1");
          stateLabel.setText(selected ? "✓" : "+");
          stateLabel.setColor(selected ? "#5ff5ff" : "#2b4763");
        },
      };
      this.cardsByWeaponId.set(data.id, refs);
    });

    // Preview panel (x=664, y=316, 552x386 at 1280x800).
    const previewX = listX + listW + 40 * s;
    const previewW = width - previewX - padX;
    const previewY = 316 * sy;
    const previewH = 386 * sy;
    const panel = this.add.graphics();
    panel.fillStyle(0x08101b, 0.6);
    panel.fillRect(previewX, previewY, previewW, previewH);
    panel.lineStyle(1, 0x152b40, 0.9);
    panel.strokeRect(previewX, previewY, previewW, previewH);
    // Corner brackets.
    panel.lineStyle(2, 0x5ff5ff, 0.85);
    const b = Math.min(26 * s, previewW * 0.12);
    panel.lineBetween(previewX, previewY + b, previewX, previewY);
    panel.lineBetween(previewX, previewY, previewX + b, previewY);
    panel.lineBetween(previewX + previewW - b, previewY + previewH, previewX + previewW, previewY + previewH);
    panel.lineBetween(previewX + previewW, previewY + previewH, previewX + previewW, previewY + previewH - b);

    this.previewContainer = this.add.container(previewX, previewY);

    // Bottom row: deploy + note, settings link on the right.
    const bottomY = 718 * sy;
    const deployW = 179 * s;
    const deployH = Math.max(36, 48 * sy);

    this.startHintBg = this.add.graphics().setDepth(5);
    this.startHint = this.add
      .text(padX + deployW / 2 - 8 * s, bottomY + deployH / 2, "DESPLEGAR", {
        fontFamily: font("ui"),
        fontSize: `${14 * s}px`,
        fontStyle: "bold",
        color: "#04070f",
        letterSpacing: 2.5 * s,
      })
      .setOrigin(0.5)
      .setDepth(6);
    this.startButtonZone = this.add
      .zone(padX + deployW / 2, bottomY + deployH / 2, deployW, deployH)
      .setDepth(7)
      .setInteractive({ useHandCursor: true });
    this.startButtonZone.on("pointerdown", () => this.tryStartRun());
    this.startTestZone = this.add
      .zone(width / 2, height * 0.85, Math.max(300 * s, 200), Math.max(60 * s, 40))
      .setDepth(8)
      .setInteractive();
    this.startTestZone.on("pointerdown", () => this.tryStartRun());

    this.noirPicked = this.add
      .text(padX + deployW + 22 * s, 742 * sy, "", {
        fontFamily: MONO,
        fontSize: `${10 * s}px`,
        color: "#55708a",
        letterSpacing: 1.4 * s,
      })
      .setOrigin(0, 0.5);

    void bottomY;
    this.refreshPreview();
  }

  private refreshPreview(): void {
    if (!this.previewContainer) return;
    const t = theme();
    void t;
    const { width, height } = this.scale;
    const s = scaleFactor(width);
    const sy = height / 800;
    const padX = 64 * s;
    const listW = 560 * s;
    const previewX = padX + listW + 40 * s;
    const previewW = width - previewX - padX;
    const previewH = 386 * sy;
    const data = WEAPON_CATALOG.find((w) => w.id === this.previewId) ?? WEAPON_CATALOG[0];

    this.previewContainer.removeAll(true);
    const g = this.add.graphics();
    this.previewContainer.add(g);

    // Radar + ship (mirrors drawPreview canvas 520x420 centered).
    const pcx = previewW / 2;
    const pcy = previewH * (210 / 420);
    const k = Math.min(previewW / 520, previewH / 420);
    for (let i = 1; i <= 3; i++) {
      const rr = (70 * i + 4) * k;
      g.lineStyle(1, 0x5ff5ff, 0.16 - i * 0.03);
      const dashes = 20;
      for (let d = 0; d < dashes; d++) {
        const a0 = (d * Math.PI * 2) / dashes;
        const a1 = a0 + 0.12;
        g.beginPath();
        g.arc(pcx, pcy, rr, a0, a1);
        g.strokePath();
      }
    }

    const ship = this.add.graphics();
    ship.setPosition(pcx, pcy);
    ship.setRotation(-0.6);
    // Flame.
    ship.fillStyle(0x5ff5ff, 0.75);
    ship.fillTriangle(-34 * k, -10 * k, -66 * k, 0, -34 * k, 10 * k);
    // Hull.
    const hullPts = [
      new Phaser.Math.Vector2(62 * k, 0),
      new Phaser.Math.Vector2(10 * k, -32 * k),
      new Phaser.Math.Vector2(-30 * k, -24 * k),
      new Phaser.Math.Vector2(-18 * k, 0),
      new Phaser.Math.Vector2(-30 * k, 24 * k),
      new Phaser.Math.Vector2(10 * k, 32 * k),
    ];
    ship.fillStyle(0x1d6f93, 1);
    ship.fillPoints(hullPts, true);
    ship.fillStyle(0x2c8fb5, 1);
    ship.fillPoints(
      hullPts.map((v) => new Phaser.Math.Vector2(v.x, v.y * 0.72)),
      true,
    );
    ship.fillStyle(0xd9fdff, 1);
    ship.fillTriangle(62 * k, 0, 26 * k, -14 * k, 26 * k, 14 * k);
    ship.lineStyle(2.5 * k, 0xbff9ff, 1);
    ship.strokePoints(hullPts, true);
    // Wings.
    const wingTop = [
      new Phaser.Math.Vector2(0, -30 * k),
      new Phaser.Math.Vector2(-34 * k, -52 * k),
      new Phaser.Math.Vector2(-22 * k, -24 * k),
    ];
    const wingBot = wingTop.map((v) => new Phaser.Math.Vector2(v.x, -v.y));
    ship.fillStyle(0x0f4d6c, 1);
    ship.fillPoints(wingTop, true);
    ship.fillPoints(wingBot, true);
    ship.lineStyle(2 * k, 0x5ff5ff, 1);
    ship.strokePoints(wingTop, true);
    ship.strokePoints(wingBot, true);
    // Cockpit.
    ship.fillStyle(0x031019, 1);
    ship.fillCircle(16 * k, 0, 9 * k);
    ship.lineStyle(2 * k, 0x5ff5ff, 1);
    ship.strokeCircle(16 * k, 0, 9 * k);
    this.previewContainer.add(ship);

    // Text block anchored bottom-right like the mock.
    const pad = 27 * s;
    const tagline = this.add.text(pad, 210 * sy, `ARSENAL // 0${WEAPON_CATALOG.indexOf(data) + 1} DE 05`, {
      fontFamily: MONO,
      fontSize: `${10 * s}px`,
      color: "#5c7791",
      letterSpacing: 2 * s,
    });
    this.previewContainer.add(tagline);
    const h2 = this.add.text(pad, 225 * sy, data.name, {
      fontFamily: font("title"),
      fontSize: `${34 * s}px`,
      fontStyle: "bold",
      color: "#f1faff",
      letterSpacing: 1.36 * s,
    });
    this.previewContainer.add(h2);
    const desc = this.add.text(pad, 275 * sy, data.description, {
      fontFamily: font("ui"),
      fontSize: `${13 * s}px`,
      color: "#86a4bd",
      wordWrap: { width: Math.min(380 * s, previewW - pad * 2) },
    });
    this.previewContainer.add(desc);

    const stats: Array<[string, string, string]> = [
      ["DAÑO", String(data.damage), "#5ff5ff"],
      ["CADENCIA", data.cadence, "#5ff5ff"],
      ["DPS", String(data.dps), "#ffb454"],
    ];
    let sx = pad;
    for (const [label, value, color] of stats) {
      const l = this.add.text(sx, 325 * sy, label, {
        fontFamily: MONO,
        fontSize: `${9 * s}px`,
        color: "#55708a",
        letterSpacing: 1.4 * s,
      });
      const v = this.add.text(sx, 341 * sy, value, {
        fontFamily: MONO,
        fontSize: `${22 * s}px`,
        color,
      });
      this.previewContainer.add([l, v]);
      sx += Math.max(l.width, v.width) + 26 * s;
    }
  }

  // ------------------------------------------------------------------
  // Glyphs
  // ------------------------------------------------------------------

  private drawWeaponGlyph(
    g: Phaser.GameObjects.Graphics,
    data: WeaponCardData,
    cx: number,
    cy: number,
    R: number,
    style: "synth" | "comic",
  ): void {
    const comic = style === "comic";
    const strokeColor = comic ? 0x0b0518 : col(data.glyph);
    const fillColor = comic ? col(data.glyph) : this.darken(col(data.glyph), 0.78);
    const lineW = Math.max(1.5, (comic ? 0.14 : 0.1) * R);
    const id = data.id;

    if (id === "PlasmaGun") {
      const pts = [
        [0, -0.94], [0.4, 0.07], [0.87, 0.87],
        [0, 0.53], [-0.87, 0.87], [-0.4, 0.07],
      ].map(([px, py]) => new Phaser.Math.Vector2(cx + px * R, cy + py * R));
      g.fillStyle(fillColor, 1);
      g.fillPoints(pts, true);
      g.lineStyle(lineW, strokeColor, 1);
      g.strokePoints(pts, true);
      g.fillStyle(comic ? 0x0b0518 : col(data.glyph), 1);
      g.fillCircle(cx, cy + 0.02 * R, 0.2 * R);
    } else if (id === "GrenadeLauncher") {
      const bodyY = cy + 0.14 * R;
      const bodyR = 0.56 * R;
      g.fillStyle(fillColor, 1);
      g.fillCircle(cx, bodyY, bodyR);
      g.lineStyle(lineW, strokeColor, 1);
      g.strokeCircle(cx, bodyY, bodyR);
      g.lineBetween(cx, bodyY - bodyR, cx, cy - 0.86 * R);
      g.lineBetween(cx - 0.25 * R, cy - 0.86 * R, cx + 0.25 * R, cy - 0.86 * R);
      g.lineStyle(Math.max(1, 0.07 * R), comic ? 0x0b0518 : 0xffe14d, 0.95);
      for (let k = 0; k < 4; k++) {
        const start = (k * Math.PI) / 2 + 0.25;
        g.beginPath();
        g.arc(cx, bodyY, 0.3 * R, start, start + 0.55);
        g.strokePath();
      }
    } else if (id === "PulseRifle") {
      g.lineStyle(Math.max(2, 0.16 * R), strokeColor, 1);
      g.lineBetween(cx - 0.75 * R, cy, cx - 0.15 * R, cy);
      g.lineBetween(cx + 0.1 * R, cy - 0.34 * R, cx + 0.78 * R, cy - 0.34 * R);
      g.lineBetween(cx + 0.1 * R, cy, cx + 0.9 * R, cy);
      g.lineBetween(cx + 0.1 * R, cy + 0.34 * R, cx + 0.78 * R, cy + 0.34 * R);
      const tri = [
        new Phaser.Math.Vector2(cx - 0.98 * R, cy),
        new Phaser.Math.Vector2(cx - 0.62 * R, cy - 0.3 * R),
        new Phaser.Math.Vector2(cx - 0.62 * R, cy + 0.3 * R),
      ];
      g.fillStyle(fillColor, 1);
      g.fillPoints(tri, true);
      g.lineStyle(Math.max(1, 0.08 * R), strokeColor, 1);
      g.strokePoints(tri, true);
    } else if (id === "ElectricBeam") {
      const pts = [
        [0.25, -0.95], [-0.5, 0.08], [0.02, 0.08], [-0.25, 0.95],
        [0.56, -0.1], [0.04, -0.1],
      ].map(([px, py]) => new Phaser.Math.Vector2(cx + px * R, cy + py * R));
      g.fillStyle(fillColor, 1);
      g.fillPoints(pts, true);
      g.lineStyle(lineW, strokeColor, 1);
      g.strokePoints(pts, true);
    } else {
      const outer = [
        [0, -0.95], [0.28, -0.48], [0.55, -0.14], [0.52, 0.28],
        [0.3, 0.68], [0, 0.9], [-0.3, 0.68], [-0.52, 0.28],
        [-0.55, -0.14], [-0.28, -0.48],
      ].map(([px, py]) => new Phaser.Math.Vector2(cx + px * R, cy + py * R));
      g.fillStyle(fillColor, 1);
      g.fillPoints(outer, true);
      g.lineStyle(lineW, strokeColor, 1);
      g.strokePoints(outer, true);
      const inner = [
        [0, -0.15], [0.22, 0.22], [0.2, 0.55], [0, 0.74],
        [-0.2, 0.55], [-0.22, 0.22],
      ].map(([px, py]) => new Phaser.Math.Vector2(cx + px * R, cy + 0.12 * R + py * R));
      g.fillStyle(comic ? 0x0b0518 : 0xffe14d, 1);
      g.fillPoints(inner, true);
    }
  }

  private darken(color: number, amount: number): number {
    const r = Math.round(((color >> 16) & 0xff) * (1 - amount));
    const g = Math.round(((color >> 8) & 0xff) * (1 - amount));
    const b = Math.round((color & 0xff) * (1 - amount));
    return (r << 16) | (g << 8) | b;
  }

  // ------------------------------------------------------------------
  // Settings button + shared behavior
  // ------------------------------------------------------------------

  private drawSettingsButton(
    width: number,
    height: number,
    s: number,
    sy: number,
    t: ThemeDef,
  ): void {
    let label: string;
    let x: number;
    let y: number;
    let ffamily: string;
    let fsize: number;
    let fstyle: string;
    let color: string;
    if (t.id === "comic") {
      label = "AJUSTES";
      x = width - 22 * s;
      y = height - 16 * sy;
      ffamily = font("title");
      fsize = 18 * s;
      fstyle = "normal";
      color = "#ffe600";
    } else if (t.id === "noir") {
      label = "[ AJUSTES ]";
      x = width - 64 * s;
      y = 742 * sy;
      ffamily = MONO;
      fsize = 10 * s;
      fstyle = "normal";
      color = "#86a4bd";
    } else {
      label = "[ AJUSTES ]";
      x = width - 24 * s;
      y = height - 18 * sy;
      ffamily = font("title");
      fsize = 11 * s;
      fstyle = "bold";
      color = "#9fe9ff";
    }
    const btn = this.add
      .text(x, y, label, {
        fontFamily: ffamily,
        fontSize: `${fsize}px`,
        fontStyle: fstyle,
        color,
        letterSpacing: t.id === "comic" ? 1.44 * s : 1.54 * s,
      })
      .setOrigin(1, t.id === "noir" ? 0.5 : 1)
      .setDepth(11);
    if (t.id === "comic") {
      btn.setStroke("#0b0518", 1 * s);
    }
    btn.setInteractive({ useHandCursor: true });
    btn.on("pointerdown", () => this.openSettings());

    const zone = this.add
      .zone(
        Math.min(width - 20 * s, x - 10 * s),
        t.id === "noir" ? y : Math.min(height - 12 * sy, y - 8 * sy),
        Math.max(140 * s, 120),
        Math.max(48 * s, 40),
      )
      .setDepth(10)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.openSettings());
  }

  private openSettings(): void {
    if (this.settingsPanel && this.settingsPanel.isVisible()) return;
    if (!this.settingsPanel) {
      this.settingsPanel = new SettingsPanel(this, this.audio, {
        onThemeChange: () => {
          this.settingsPanel = null;
          this.scene.restart({ reopenSettings: true });
        },
      });
    }
    this.settingsPanel.show();
  }

  private bindInput(): void {
    this.keydownEnterHandler = (): void => {
      this.tryStartRun();
    };
    this.input.keyboard?.on("keydown-ENTER", this.keydownEnterHandler);
    this.keydownEscHandler = (): void => {
      if (this.settingsPanel && this.settingsPanel.isVisible()) {
        this.settingsPanel.hide();
      }
    };
    this.input.keyboard?.on("keydown-ESC", this.keydownEscHandler);
  }

  shutdown(): void {
    this.input.keyboard?.off("keydown-ENTER", this.keydownEnterHandler);
    this.input.keyboard?.off("keydown-ESC", this.keydownEscHandler);
    this.audio?.destroy();
    this.settingsPanel?.destroy();
    this.settingsPanel = null;
    this.mobileBootstrap?.destroy();
    this.rotateOverlay?.destroy();
    if (this.resizeHandler) {
      this.scale.off("resize", this.resizeHandler);
      this.resizeHandler = null;
    }
  }

  private toggleWeapon(id: string): void {
    this.previewId = id;
    const idx = this.selectedIds.indexOf(id);
    if (idx >= 0) {
      this.selectedIds.splice(idx, 1);
    } else {
      if (this.selectedIds.length >= REQUIRED_PICKS) this.selectedIds.shift();
      this.selectedIds.push(id);
    }
    for (const ref of this.cardsByWeaponId.values()) ref.redraw();
    this.refreshInstruction();
    this.refreshStartHint();
    this.refreshPreview();
    this.refreshInstructionDots();
  }

  private refreshInstructionDots(): void {
    this.selectionDots.forEach((dot, i) => {
      const on = i < this.selectedIds.length;
      dot.setFillStyle(on ? 0x2ee6ff : 0x150a33, 1);
    });
    if (this.noirPicked) {
      const names = this.selectedIds
        .map((id) => WEAPON_CATALOG.find((w) => w.id === id)?.name ?? id)
        .join(" + ");
      this.noirPicked.setText(`ELEGIDAS: ${names || "—"}`);
      this.noirPicked.setColor(names ? "#86a4bd" : "#55708a");
    }
  }

  private refreshInstruction(): void {
    if (!this.instructionText) return;
    const remaining = REQUIRED_PICKS - this.selectedIds.length;
    if (remaining === 0) {
      const names = this.selectedIds.map(
        (id) => WEAPON_CATALOG.find((w) => w.id === id)?.name ?? id,
      );
      this.instructionText.setText("LISTO: " + names.join(" + "));
    } else if (remaining === 1) {
      this.instructionText.setText("ELEGÍ 1 ARMA MÁS");
    } else {
      this.instructionText.setText("ELEGÍ 2 ARMAS");
    }
    this.refreshInstructionDots();
  }

  private drawStartButton(
    cx: number,
    cy: number,
    btnW: number,
    btnH: number,
    s: number,
    sy: number,
    t: ThemeDef,
    ready: boolean,
  ): void {
    const g = this.startHintBg;
    if (!g) return;
    g.clear();
    if (t.id === "noir") {
      const x0 = cx - btnW / 2;
      const y0 = cy - btnH / 2;
      const cut = 16 * s;
      g.fillStyle(ready ? 0x5ff5ff : 0x1c334d, 1);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x0 + btnW, y0);
      g.lineTo(x0 + btnW - cut, y0 + btnH);
      g.lineTo(x0, y0 + btnH);
      g.closePath();
      g.fillPath();
    } else if (t.id === "comic") {
      const x0 = cx - btnW / 2;
      const y0 = cy - btnH / 2;
      const radius = 14 * s;
      g.fillStyle(0x0b0518, 1);
      g.fillRoundedRect(
        x0 + (ready ? 6 : 4) * s,
        y0 + (ready ? 6 : 4) * s,
        btnW,
        btnH,
        radius,
      );
      g.fillStyle(ready ? 0xff7a00 : 0x3a2a6a, 1);
      g.fillRoundedRect(x0, y0, btnW, btnH, radius);
      g.lineStyle(Math.max(3, 4 * s), 0x0b0518, 1);
      g.strokeRoundedRect(x0, y0, btnW, btnH, radius);
    } else {
      const x0 = cx - btnW / 2;
      const y0 = cy - btnH / 2;
      const skew = 12 * s;
      const segs = 30;
      for (let i = 0; i < segs; i++) {
        const sx0 = x0 + (btnW * i) / segs;
        const sw = btnW / segs + 1;
        if (ready) {
          const p = i / (segs - 1);
          const c =
            p < 0.55
              ? this.lerpColor(0x00f0ff, 0xb06bff, p / 0.55)
              : this.lerpColor(0xb06bff, 0xd08cff, (p - 0.55) / 0.45);
          g.fillStyle(c, 1);
        } else {
          g.fillStyle(0x2a1550, 1);
        }
        g.beginPath();
        g.moveTo(sx0 + skew * (1 - i / segs), y0);
        g.lineTo(sx0 + sw + skew * (1 - i / segs), y0);
        g.lineTo(sx0 + sw - skew * (i / segs), y0 + btnH);
        g.lineTo(sx0 - skew * (i / segs), y0 + btnH);
        g.closePath();
        g.fillPath();
      }
      if (ready) {
        g.fillStyle(0x00f0ff, 0.22);
        g.fillRect(x0, y0 - 3 * sy, btnW, 3 * sy);
      }
    }
  }

  private refreshStartHint(): void {
    if (!this.startHint) return;
    const t = theme();
    const { width, height } = this.scale;
    const s = scaleFactor(width);
    const sy = height / 800;
    const ready = this.selectedIds.length === REQUIRED_PICKS;
    let cx: number;
    let cy: number;
    let btnW: number;
    let btnH: number;
    if (t.id === "noir") {
      const padX = 64 * s;
      const deployW = 179 * s;
      const deployH = Math.max(36, 48 * sy);
      cx = padX + deployW / 2 - 8 * s;
      cy = 718 * sy + deployH / 2;
      btnW = deployW;
      btnH = deployH;
      this.startHint.setText("DESPLEGAR");
      this.startHint.setFontSize(14 * s);
      this.startHint.setColor(ready ? "#04070f" : "#55708a");
    } else if (t.id === "comic") {
      const coinsW = 129 * s;
      const btnW2 = 202 * s;
      const btnH2 = Math.max(38, 64 * sy);
      const gap = 26 * s;
      const groupLeft = width / 2 - (coinsW + gap + btnW2) / 2;
      cx = groupLeft + coinsW + gap + btnW2 / 2;
      cy = 510 * sy;
      btnW = btnW2;
      btnH = btnH2;
      this.startHint.setText("¡A JUGAR! ▸");
      this.startHint.setFontSize(26 * s);
      this.startHint.setColor(ready ? "#0b0518" : "#8a78bd");
      this.startHint.setAngle(ready ? -1 : 0);
    } else {
      const coinsW = 95 * s;
      const btnW2 = 262 * s;
      const btnH2 = Math.max(34, 47 * sy);
      const gap = 26 * s;
      const groupLeft = width / 2 - (coinsW + gap + btnW2) / 2;
      cx = groupLeft + coinsW + gap + btnW2 / 2;
      cy = 556 * sy;
      btnW = btnW2;
      btnH = btnH2;
      this.startHint.setText("INICIAR PARTIDA ▸");
      this.startHint.setFontSize(15 * s);
      this.startHint.setColor(ready ? "#05020c" : "#6b5a94");
    }
    this.startHint.setPosition(cx, cy).setVisible(true).setAlpha(1);
    // Note: noir label has visual x offset because clip-path cuts bottom-right;
    // keep the text centered on the button.
    if (t.id === "noir") this.startHint.setX(64 * s + (179 * s) / 2 - 4 * s);
    this.drawStartButton(cx, cy, btnW, btnH, s, sy, t, ready);
    if (this.startButtonZone) {
      this.startButtonZone.setPosition(cx, cy);
      this.startButtonZone.setSize(btnW, btnH);
      if (this.startButtonZone.input) {
        this.startButtonZone.input.hitArea.setSize(btnW, btnH);
      }
    }
  }

  private tryStartRun(): void {
    if (this.selectedIds.length !== REQUIRED_PICKS) return;
    this.scene.start("GameScene", { weaponIds: [...this.selectedIds] });
  }
}

interface WeaponCardRefs {
  hit: Phaser.GameObjects.Zone;
  redraw: () => void;
}
