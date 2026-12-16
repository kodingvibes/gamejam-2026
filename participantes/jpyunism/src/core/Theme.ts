/**
 * Visual themes for Neon Drift.
 *
 * The game's art is 100% procedural (Graphics → generateTexture + Phaser
 * primitives), so a theme is just a palette + typography + a few style flags.
 * Every scene and UI helper reads colors/fonts from `theme()` instead of
 * hardcoding hex values, which lets the player switch between the three
 * art directions from the settings panel.
 *
 * Persistence mirrors `AudioSettings`: one localStorage key, try/catch on
 * every read/write, malformed payloads fall back to the default theme.
 */

import type Phaser from "phaser";

export type ThemeId = "synthwave" | "noir" | "comic";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  blurb: string;

  /** Page/canvas background. */
  bg: string;
  /** Card / panel fill. */
  surface: string;
  panel: string;
  panelAlpha: number;

  border: string;
  accent: string;
  accent2: string;
  accent3: string;
  danger: string;
  success: string;

  text: string;
  muted: string;
  dim: string;
  inverse: string;

  title: string;
  titleStroke: string | null;
  titleStrokeWidth: number;
  titleGlow: string;

  selectedBorder: string;
  selectedText: string;

  hp: string;
  hpBg: string;
  shield: string;
  shieldBg: string;
  xp: string;
  xpBg: string;
  coin: string;

  grid: string;
  gridAlpha: number;
  gridStyle: "grid" | "hex" | "dots";

  pillarFill: string;
  pillarStroke: string;
  pillarAccent: string;
  wall: string;

  player: string;
  playerCore: string;
  playerGlow: string;

  chaser: string;
  chaserCore: string;
  shooter: string;
  shooterCore: string;
  tank: string;
  tankCore: string;
  enemyProjectile: string;

  projPlasma: string;
  projGrenade: string;
  projPulse: string;
  projFire: string;

  explosion: string;
  explosionRing: string;
  coinDrop: string;

  fontTitle: string;
  fontUi: string;
  fontBody: string;
  titleWeight: string;

  scanlines: boolean;
  panelStyle: "cut" | "thin" | "comic";
  spriteStyle: ThemeId;
}

export const THEMES: ThemeDef[] = [
  {
    id: "synthwave",
    name: "SYNTHWAVE",
    blurb: "Neón 80s, grilla luminosa y glow cian/magenta",
    bg: "#07030f",
    surface: "#12082a",
    panel: "#0a0426",
    panelAlpha: 0.78,
    border: "#00f0ff",
    accent: "#00f0ff",
    accent2: "#ff2bd6",
    accent3: "#ffe14d",
    danger: "#ff4d6b",
    success: "#00ff9d",
    text: "#f1fbff",
    muted: "#a394c9",
    dim: "#6b5a94",
    inverse: "#05020c",
    title: "#f3feff",
    titleStroke: null,
    titleStrokeWidth: 0,
    titleGlow: "#00f0ff",
    selectedBorder: "#00ff9d",
    selectedText: "#00ff9d",
    hp: "#ff3b7a",
    hpBg: "#220a2e",
    shield: "#00f0ff",
    shieldBg: "#062030",
    xp: "#00f0ff",
    xpBg: "#1b0d38",
    coin: "#ffe14d",
    grid: "#00f0ff",
    gridAlpha: 0.1,
    gridStyle: "grid",
    pillarFill: "#0c0620",
    pillarStroke: "#00f0ff",
    pillarAccent: "#ff2bd6",
    wall: "#ff2bd6",
    player: "#00f0ff",
    playerCore: "#eaffff",
    playerGlow: "#00f0ff",
    chaser: "#ff2b3c",
    chaserCore: "#ffe14d",
    shooter: "#ffe14d",
    shooterCore: "#ff2bd6",
    tank: "#ff2bd6",
    tankCore: "#ffffff",
    enemyProjectile: "#ff9a2b",
    projPlasma: "#00f0ff",
    projGrenade: "#ff2bd6",
    projPulse: "#9fe9ff",
    projFire: "#ff7a00",
    explosion: "#ff5522",
    explosionRing: "#ffaa00",
    coinDrop: "#ffe14d",
    fontTitle: "Orbitron",
    fontUi: "Rajdhani",
    fontBody: "Rajdhani",
    titleWeight: "900",
    scanlines: true,
    panelStyle: "cut",
    spriteStyle: "synthwave",
  },
  {
    id: "noir",
    name: "NEON NOIR",
    blurb: "Holo-HUD táctico, hexágonos y coral/ámbar",
    bg: "#04070f",
    surface: "#0a1220",
    panel: "#060d18",
    panelAlpha: 0.88,
    border: "#5ff5ff",
    accent: "#5ff5ff",
    accent2: "#ff5a6e",
    accent3: "#ffb454",
    danger: "#ff5a6e",
    success: "#5ff5ff",
    text: "#eaf9ff",
    muted: "#86a4bd",
    dim: "#55708a",
    inverse: "#04070f",
    title: "#f1faff",
    titleStroke: null,
    titleStrokeWidth: 0,
    titleGlow: "#5ff5ff",
    selectedBorder: "#5ff5ff",
    selectedText: "#5ff5ff",
    hp: "#ff5a6e",
    hpBg: "#241018",
    shield: "#5ff5ff",
    shieldBg: "#071a24",
    xp: "#a07bff",
    xpBg: "#141a2e",
    coin: "#ffb454",
    grid: "#5ff5ff",
    gridAlpha: 0.07,
    gridStyle: "hex",
    pillarFill: "#0e1f33",
    pillarStroke: "#5ff5ff",
    pillarAccent: "#a07bff",
    wall: "#1f5a70",
    player: "#5ff5ff",
    playerCore: "#f0feff",
    playerGlow: "#5ff5ff",
    chaser: "#ff5a6e",
    chaserCore: "#ffb454",
    shooter: "#ffb454",
    shooterCore: "#ff5a6e",
    tank: "#a07bff",
    tankCore: "#ff5a6e",
    enemyProjectile: "#ffb454",
    projPlasma: "#5ff5ff",
    projGrenade: "#a07bff",
    projPulse: "#b8fbff",
    projFire: "#ffb454",
    explosion: "#ff7a5a",
    explosionRing: "#ffb454",
    coinDrop: "#ffb454",
    fontTitle: "Chakra Petch",
    fontUi: "Chakra Petch",
    fontBody: "Chakra Petch",
    titleWeight: "700",
    scanlines: false,
    panelStyle: "thin",
    spriteStyle: "noir",
  },
  {
    id: "comic",
    name: "COMIC JUICE",
    blurb: "Contornos negros, halftone y colores pop",
    bg: "#1a0b3d",
    surface: "#2b1266",
    panel: "#24104f",
    panelAlpha: 0.92,
    border: "#0b0518",
    accent: "#ffe600",
    accent2: "#ff7a00",
    accent3: "#2ee6ff",
    danger: "#ff3b6b",
    success: "#2ee6ff",
    text: "#fff8e7",
    muted: "#d9cdfb",
    dim: "#b7a3ea",
    inverse: "#0b0518",
    title: "#fff8e7",
    titleStroke: "#0b0518",
    titleStrokeWidth: 6,
    titleGlow: "#ff7a00",
    selectedBorder: "#2ee6ff",
    selectedText: "#ffffff",
    hp: "#ff3b6b",
    hpBg: "#3a1420",
    shield: "#2ee6ff",
    shieldBg: "#0f2a3d",
    xp: "#ffe600",
    xpBg: "#150a33",
    coin: "#ffe600",
    grid: "#7b2ff7",
    gridAlpha: 0.35,
    gridStyle: "dots",
    pillarFill: "#7b2ff7",
    pillarStroke: "#0b0518",
    pillarAccent: "#2ee6ff",
    wall: "#ffe600",
    player: "#2ee6ff",
    playerCore: "#fff8e7",
    playerGlow: "#ff7a00",
    chaser: "#ff3b6b",
    chaserCore: "#fff8e7",
    shooter: "#ffe600",
    shooterCore: "#ff7a00",
    tank: "#7b2ff7",
    tankCore: "#ffe600",
    enemyProjectile: "#ff7a00",
    projPlasma: "#2ee6ff",
    projGrenade: "#ff7a00",
    projPulse: "#ffe600",
    projFire: "#ff7a00",
    explosion: "#ff7a00",
    explosionRing: "#ffe600",
    coinDrop: "#ffe600",
    fontTitle: "Bangers",
    fontUi: "Rubik",
    fontBody: "Rubik",
    titleWeight: "400",
    scanlines: false,
    panelStyle: "comic",
    spriteStyle: "comic",
  },
];

const STORAGE_KEY = "neon-drift:theme";
const DEFAULT_ID: ThemeId = "synthwave";

function isThemeId(value: string): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

let currentId: ThemeId = DEFAULT_ID;

export class ThemeSettings {
  public static load(): ThemeId {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { theme?: string };
        if (typeof parsed.theme === "string" && isThemeId(parsed.theme)) {
          currentId = parsed.theme;
        }
      }
    } catch {
      // Private mode / malformed JSON — keep the default in memory.
    }
    return currentId;
  }

  public static get(): ThemeId {
    return currentId;
  }

  public static set(id: ThemeId): ThemeId {
    currentId = id;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ theme: id }));
    } catch {
      // Silent — the in-memory choice still applies for this session.
    }
    return currentId;
  }

  public static cycle(): ThemeId {
    const i = THEMES.findIndex((t) => t.id === currentId);
    return ThemeSettings.set(THEMES[(i + 1) % THEMES.length].id);
  }
}

/** Active theme definition. */
export function theme(): ThemeDef {
  return THEMES.find((t) => t.id === currentId) ?? THEMES[0];
}

/** CSS hex → Phaser numeric color. */
export function col(hex: string): number {
  return parseInt(hex.replace("#", ""), 16);
}

/**
 * Theme-scoped texture key. Textures are generated procedurally per theme so
 * switching themes never mutates a texture that live sprites still reference.
 */
export function texKey(base: string, id?: ThemeId): string {
  return `${base}-${id ?? currentId}`;
}

/** CSS font-family stack for Phaser `TextStyle.fontFamily`. */
export function font(role: "title" | "ui" | "body"): string {
  const t = theme();
  const name = role === "title" ? t.fontTitle : role === "ui" ? t.fontUi : t.fontBody;
  return `"${name}", monospace`;
}

/** Phaser text style helper with the theme's typography applied. */
export function textStyle(
  role: "title" | "ui" | "body",
  size: number,
  color?: string,
  extra?: Phaser.Types.GameObjects.Text.TextStyle,
): Phaser.Types.GameObjects.Text.TextStyle {
  const t = theme();
  const base: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: font(role),
    fontSize: `${size}px`,
    color: color ?? t.text,
  };
  if (role === "title" && t.titleStroke) {
    base.stroke = t.titleStroke;
    base.strokeThickness = t.titleStrokeWidth;
  }
  return extra ? { ...base, ...extra } : base;
}
