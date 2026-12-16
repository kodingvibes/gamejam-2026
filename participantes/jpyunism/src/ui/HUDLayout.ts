import { LAYOUT } from "../core/Constants";

/** Axis-aligned screen-space rectangle. Pure data, no Phaser dependency. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HUDLayout {
  width: number;
  height: number;
  scale: number;
  leftPanel: Rect;
  hpLabel: Rect;
  hpBar: Rect;
  shieldLabel: Rect;
  shieldBar: Rect;
  rightPanel: Rect;
  waveText: Rect;
  hordeText: Rect;
  xpBar: Rect;
  coinsText: Rect;
  pause: Rect;
  mute: Rect;
  weaponPanel: Rect;
  weaponSlots: [Rect, Rect];
  mobilityTray: Rect;
  buildTray: Rect;
  statusRightTray: Rect;
  buffOrigin: { x: number; y: number };
  leftControls: Rect;
  rightControls: Rect;
  fonts: {
    hud: number;
    slot: number;
    small: number;
    pause: number;
    wave: number;
    buff: number;
  };
}

function clampScale(width: number): number {
  return Math.max(LAYOUT.MIN_SCALE, width / LAYOUT.BASELINE_W);
}

/**
 * Computes the HUD geometry from the viewport only. Callers rebuild their
 * display objects from this data, which keeps resize handling stateless.
 */
export function getHUDLayout(width: number, height: number): HUDLayout {
  const scale = clampScale(width);
  const margin = Math.max(10, Math.round(12 * scale));
  const pad = Math.max(8, Math.round(10 * scale));
  const hudFont = Math.max(12, Math.round(13 * scale));
  const slotFont = Math.max(12, Math.round(13 * scale));
  const smallFont = Math.max(12, Math.round(11 * scale));
  const pauseFont = Math.max(12, Math.round(14 * scale));
  const waveFont = Math.max(12, Math.round(13 * scale));
  const buffFont = Math.max(12, Math.round(12 * scale));

  const leftW = Math.max(190, Math.round(220 * scale));
  const labelH = hudFont + 3;
  const barH = Math.max(10, Math.round(12 * scale));
  const hpBarY = margin + pad + labelH + 4;
  const shieldLabelY = hpBarY + barH + Math.max(8, Math.round(9 * scale));
  const shieldBarY = shieldLabelY + labelH + 4;
  const leftH = shieldBarY + barH + pad - margin;

  const leftPanel: Rect = { x: margin, y: margin, w: leftW, h: leftH };
  const hpLabel: Rect = {
    x: leftPanel.x + pad,
    y: leftPanel.y + pad,
    w: leftW - pad * 2,
    h: labelH,
  };
  const hpBar: Rect = {
    x: leftPanel.x + pad,
    y: hpBarY,
    w: leftW - pad * 2,
    h: barH,
  };
  const shieldLabel: Rect = {
    x: leftPanel.x + pad,
    y: shieldLabelY,
    w: leftW - pad * 2,
    h: labelH,
  };
  const shieldBar: Rect = {
    x: leftPanel.x + pad,
    y: shieldBarY,
    w: leftW - pad * 2,
    h: barH,
  };

  const pauseW = Math.max(LAYOUT.TOUCH_TARGET_MIN_PX, Math.round(124 * scale));
  const pauseH = LAYOUT.TOUCH_TARGET_MIN_PX;
  const pause: Rect = {
    x: Math.round(width / 2 - pauseW / 2),
    y: margin,
    w: pauseW,
    h: pauseH,
  };
  const muteSize = LAYOUT.TOUCH_TARGET_MIN_PX;
  const mute: Rect = {
    x: width - margin - muteSize,
    y: margin,
    w: muteSize,
    h: muteSize,
  };

  const rightW = Math.max(176, Math.round(200 * scale));
  const rightX = width - margin - rightW;
  const rightY = margin + pauseH + Math.max(10, Math.round(12 * scale));
  const textPad = Math.max(8, Math.round(10 * scale));
  const waveH = waveFont + 3;
  const hordeH = smallFont + 3;
  const xpH = Math.max(5, Math.round(6 * scale));
  const rightH =
    textPad * 2 + waveH + 4 + hordeH + Math.max(8, Math.round(10 * scale)) + xpH;
  const rightPanel: Rect = { x: rightX, y: rightY, w: rightW, h: rightH };
  const waveText: Rect = {
    x: rightX + textPad,
    y: rightY + textPad,
    w: rightW - textPad * 2,
    h: waveH,
  };
  const hordeText: Rect = {
    x: rightX + textPad,
    y: waveText.y + waveH + 4,
    w: rightW - textPad * 2,
    h: hordeH,
  };
  const xpBar: Rect = {
    x: rightX + textPad,
    y: hordeText.y + hordeH + Math.max(8, Math.round(10 * scale)),
    w: rightW - textPad * 2,
    h: xpH,
  };

  const coinsText: Rect = {
    x: Math.round(width / 2 - 110),
    y: margin + pauseH + Math.round(10 * scale),
    w: 220,
    h: hudFont + 4,
  };

  const slotW = Math.max(96, Math.round(120 * scale));
  const slotH = LAYOUT.TOUCH_TARGET_MIN_PX;
  const slotGap = Math.max(8, Math.round(10 * scale));
  const totalW = slotW * 2 + slotGap;
  const slotsY = height - margin - slotH;
  const slotsX = Math.round(width / 2 - totalW / 2);
  const weaponSlots: [Rect, Rect] = [
    { x: slotsX, y: slotsY, w: slotW, h: slotH },
    { x: slotsX + slotW + slotGap, y: slotsY, w: slotW, h: slotH },
  ];
  const weaponPanel: Rect = {
    x: slotsX - 6,
    y: slotsY - 6,
    w: totalW + 12,
    h: slotH + 12,
  };

  const mobilityH = Math.max(36, Math.round(44 * scale));
  const mobilityTray: Rect = {
    x: leftPanel.x,
    y: leftPanel.y + leftPanel.h + 8,
    w: leftPanel.w,
    h: mobilityH,
  };

  const buildH = Math.max(34, Math.round(42 * scale));
  const buildTray: Rect = {
    x: leftPanel.x,
    y: mobilityTray.y + mobilityTray.h + 6,
    w: leftPanel.w,
    h: buildH,
  };

  const statusW = Math.max(190, Math.round(230 * scale));
  const statusH = Math.max(36, Math.round(42 * scale));
  const statusRightTray: Rect = {
    x: Math.round(width / 2 - statusW / 2),
    y: weaponPanel.y - statusH - 8,
    w: statusW,
    h: statusH,
  };

  const cornerW = Math.max(180, Math.round(210 * scale));
  const cornerH = Math.max(160, Math.round(180 * scale));

  return {
    width,
    height,
    scale,
    leftPanel,
    hpLabel,
    hpBar,
    shieldLabel,
    shieldBar,
    rightPanel,
    waveText,
    hordeText,
    xpBar,
    coinsText,
    pause,
    mute,
    weaponPanel,
    weaponSlots,
    mobilityTray,
    buildTray,
    statusRightTray,
    buffOrigin: { x: leftPanel.x + pad, y: leftPanel.y + leftPanel.h + 8 },
    leftControls: { x: 0, y: height - cornerH, w: cornerW, h: cornerH },
    rightControls: { x: width - cornerW, y: height - cornerH, w: cornerW, h: cornerH },
    fonts: {
      hud: hudFont,
      slot: slotFont,
      small: smallFont,
      pause: pauseFont,
      wave: waveFont,
      buff: buffFont,
    },
  };
}
