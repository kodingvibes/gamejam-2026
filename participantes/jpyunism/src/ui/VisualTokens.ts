import { theme, col, font } from "../core/Theme";

/**
 * Rendering tokens for the Neon Drift visual system.
 *
 * Every value is a getter over the active visual theme (`src/core/Theme.ts`),
 * so UI code keeps consuming semantic roles (`VISUAL_TOKENS.cyan`,
 * `VISUAL_TOKENS.fontHeading`, ...) while switching themes repaints the game
 * without touching call sites. Theme changes require rebuilding the scene UI
 * (scenes do this on `onThemeChange`).
 */
export const VISUAL_TOKENS = {
  get background() {
    return theme().bg;
  },
  get panel() {
    return theme().panel;
  },
  get grid() {
    return theme().grid;
  },
  get text() {
    return theme().text;
  },
  get mutedText() {
    return theme().muted;
  },
  get cyan() {
    return theme().accent;
  },
  get coral() {
    return theme().danger;
  },
  get amber() {
    return theme().accent3;
  },
  get tank() {
    return theme().tank;
  },
  get panelAlpha() {
    return theme().panelAlpha;
  },
  get borderAlpha() {
    return theme().panelStyle === "comic" ? 1 : 0.5;
  },
  get fontHeading() {
    return font("title");
  },
  get fontMono() {
    return font("ui");
  },
};

export const VISUAL_HEX = {
  get background() {
    return col(theme().bg);
  },
  get panel() {
    return col(theme().panel);
  },
  get grid() {
    return col(theme().grid);
  },
  get text() {
    return col(theme().text);
  },
  get cyan() {
    return col(theme().accent);
  },
  get coral() {
    return col(theme().danger);
  },
  get amber() {
    return col(theme().accent3);
  },
  get tank() {
    return col(theme().tank);
  },
  get muted() {
    return col(theme().dim);
  },
};

export function hexToCss(value: number): string {
  return "#" + value.toString(16).padStart(6, "0");
}
