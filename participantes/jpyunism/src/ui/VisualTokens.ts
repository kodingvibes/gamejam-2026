import { COLOR } from "../core/Constants";

/**
 * Rendering tokens for the Neon Drift visual system. Hex values live in
 * Constants; UI code consumes these semantic roles instead of repeating
 * palette strings. Cyan is reserved for the player and selection, amber for
 * warnings, coral for immediate danger, magenta for tanks and hordes.
 */
export const VISUAL_TOKENS = {
  background: COLOR.BACKGROUND,
  panel: COLOR.PANEL,
  grid: COLOR.GRID,
  text: COLOR.TEXT,
  mutedText: "#8aa4bd",
  cyan: COLOR.CYAN,
  coral: COLOR.CORAL,
  amber: COLOR.AMBER,
  tank: COLOR.TANK,
  panelAlpha: 0.88,
  borderAlpha: 0.5,
  fontHeading: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  fontMono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
} as const;

export const VISUAL_HEX = {
  background: 0x070b18,
  panel: 0x10182b,
  grid: 0x17304a,
  text: 0xeaf6ff,
  cyan: 0x35f2ff,
  coral: 0xff5577,
  amber: 0xffc857,
  tank: 0xd65cff,
  muted: 0x44607a,
} as const;

export function hexToCss(value: number): string {
  return "#" + value.toString(16).padStart(6, "0");
}
