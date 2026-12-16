import { describe, expect, it } from "vitest";
import { getHUDLayout, type HUDLayout, type Rect } from "../../src/ui/HUDLayout";
import { LAYOUT } from "../../src/core/Constants";

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 844, height: 390 },
  { width: 1920, height: 1080 },
];

function intersects(a: Rect, b: Rect): boolean {
  return !(
    a.x + a.w <= b.x ||
    b.x + b.w <= a.x ||
    a.y + a.h <= b.y ||
    b.y + b.h <= a.y
  );
}

function assertReadable(layout: HUDLayout, width: number, height: number) {
  for (const [name, font] of Object.entries(layout.fonts)) {
    expect(font, name + " font at " + width + "x" + height).toBeGreaterThanOrEqual(12);
  }

  const actionable: Array<[string, Rect]> = [
    ["pause", layout.pause],
    ["mute", layout.mute],
    ["weapon 1", layout.weaponSlots[0]],
    ["weapon 2", layout.weaponSlots[1]],
  ];
  for (const [name, rect] of actionable) {
    expect(rect.w, name + " width").toBeGreaterThanOrEqual(LAYOUT.TOUCH_TARGET_MIN_PX);
    expect(rect.h, name + " height").toBeGreaterThanOrEqual(LAYOUT.TOUCH_TARGET_MIN_PX);
  }

  expect(intersects(layout.hpLabel, layout.hpBar), "HP label overlaps bar").toBe(false);
  expect(intersects(layout.shieldLabel, layout.shieldBar), "Shield label overlaps bar").toBe(false);
  expect(intersects(layout.pause, layout.mute), "Pause overlaps mute").toBe(false);
  expect(intersects(layout.pause, layout.leftPanel), "Pause overlaps HP panel").toBe(false);

  for (const slot of layout.weaponSlots) {
    expect(intersects(slot, layout.leftControls), "Weapon slot overlaps left joystick").toBe(false);
    expect(intersects(slot, layout.rightControls), "Weapon slot overlaps right joystick").toBe(false);
  }

  // New tactical HUD trays stay disjoint from panels, weapon slots, and mobile touch controls.
  const trays: Array<[string, Rect]> = [
    ["mobilityTray", layout.mobilityTray],
    ["buildTray", layout.buildTray],
    ["statusRightTray", layout.statusRightTray],
  ];
  const obstacles: Array<[string, Rect]> = [
    ["leftPanel", layout.leftPanel],
    ["rightPanel", layout.rightPanel],
    ["pause", layout.pause],
    ["mute", layout.mute],
    ["weaponPanel", layout.weaponPanel],
    ["leftControls", layout.leftControls],
    ["rightControls", layout.rightControls],
  ];
  for (const [trayName, trayRect] of trays) {
    expect(trayRect.x, trayName + " x").toBeGreaterThanOrEqual(0);
    expect(trayRect.x + trayRect.w, trayName + " right").toBeLessThanOrEqual(width);
    expect(trayRect.y, trayName + " y").toBeGreaterThanOrEqual(0);
    expect(trayRect.y + trayRect.h, trayName + " bottom").toBeLessThanOrEqual(height);
    for (const [obsName, obsRect] of obstacles) {
      expect(
        intersects(trayRect, obsRect),
        `${trayName} overlaps ${obsName} at ${width}x${height}`,
      ).toBe(false);
    }
  }
  expect(intersects(layout.mobilityTray, layout.buildTray), "mobilityTray overlaps buildTray").toBe(false);
  expect(intersects(layout.mobilityTray, layout.statusRightTray), "mobilityTray overlaps statusRightTray").toBe(false);
  expect(intersects(layout.buildTray, layout.statusRightTray), "buildTray overlaps statusRightTray").toBe(false);
}

describe("HUD layout geometry", () => {
  for (const viewport of VIEWPORTS) {
    it("keeps labels, actions and controls readable at " + viewport.width + "x" + viewport.height, () => {
      const layout = getHUDLayout(viewport.width, viewport.height);
      assertReadable(layout, viewport.width, viewport.height);
      expect(layout.leftPanel.x).toBeGreaterThanOrEqual(0);
      expect(layout.rightPanel.x + layout.rightPanel.w).toBeLessThanOrEqual(viewport.width);
      expect(layout.weaponSlots[1].x + layout.weaponSlots[1].w).toBeLessThanOrEqual(viewport.width);
    });
  }

  it("is stateless across repeated and alternating resize calls", () => {
    const a = getHUDLayout(1280, 720);
    getHUDLayout(844, 390);
    getHUDLayout(1920, 1080);
    const b = getHUDLayout(1280, 720);
    expect(b).toEqual(a);
  });
});
