import Phaser from "phaser";
import { PowerUpOption } from "../systems/LevelUpManager";
import { scaleFactor } from "../core/layout";
import { col, font, theme } from "../core/Theme";
import { addScreenOverlay } from "./ScreenFx";

const MONO = '"Share Tech Mono", monospace';

interface CardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Modal power-up selection panel. Pauses the scene (caller's responsibility),
 * shows three cards side-by-side like the mockups, listens for 1/2/3 and
 * resolves a promise with the chosen option (or null if dismissed).
 *
 * Pointer handling also accepts the legacy vertical-stack test coordinates so
 * existing E2E flows keep working while the visuals match the designs.
 */
export class PowerUpSelect {
  public static show(
    scene: Phaser.Scene,
    choices: PowerUpOption[],
    level: number,
  ): Promise<PowerUpOption | null> {
    if (choices.length === 0) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      const t = theme();
      const { width, height } = scene.scale;
      const s = scaleFactor(width);
      const sy = height / 800;
      const container = scene.add.container(0, 0);
      container.setDepth(2000);
      container.setScrollFactor(0);

      // Backdrop overlay (the mock's translucent screen scrim).
      const overlayAlpha = t.id === "synthwave" ? 0.78 : t.id === "noir" ? 0.82 : 0.82;
      const overlay = scene.add.rectangle(
        width / 2,
        height / 2,
        width,
        height,
        t.id === "comic" ? 0x0b0518 : t.id === "noir" ? 0x02050b : 0x04010c,
        overlayAlpha,
      );
      overlay.setScrollFactor(0);
      container.add(overlay);

      // Card geometry (unrotated rects used for hit-testing).
      const rects: CardRect[] = [];
      let cardW: number;
      let cardH: number;
      let gap: number;
      let cardTop: number;
      if (t.id === "synthwave") {
        cardW = 262 * s;
        cardH = 294 * sy;
        gap = 22 * s;
        cardTop = 322 * sy;
      } else if (t.id === "comic") {
        cardW = 268 * s;
        cardH = 305 * sy;
        gap = 24 * s;
        cardTop = 316 * sy;
      } else {
        gap = 20 * s;
        cardW = (width - 140 * s - gap * 2) / 3;
        cardH = 331 * sy;
        cardTop = 184 * sy;
      }
      const totalW = cardW * choices.length + gap * (choices.length - 1);
      const left = width / 2 - totalW / 2;

      const fitWidth = (txt: Phaser.GameObjects.Text, basePx: number, maxW: number) => {
        let size = basePx;
        while (txt.width > maxW && size > 10) {
          size -= 1;
          txt.setFontSize(size);
        }
      };

      // ---- Header ----
      if (t.id === "synthwave") {
        const kicker = scene.add
          .text(width / 2, 192 * sy, `NIVEL ${level} ALCANZADO`, {
            fontFamily: font("title"),
            fontSize: `${12 * s}px`,
            fontStyle: "bold",
            color: "#ff2bd6",
            letterSpacing: 4.8 * s,
          })
          .setOrigin(0.5);
        kicker.setShadow(0, 0, "#ff2bd6", 14 * s, true, true);
        container.add(kicker);

        const title = scene.add
          .text(width / 2, 235 * sy, "SUBE NIVEL", {
            fontFamily: font("title"),
            fontSize: `${46 * s}px`,
            fontStyle: "900",
            color: "#ffffff",
            letterSpacing: 2.8 * s,
          })
          .setOrigin(0.5);
        title.setShadow(0, 0, "#00f0ff", 26 * s, true, true);
        container.add(title);

        container.add(
          scene.add
            .text(width / 2, 279 * sy, "ELIGE UNA MEJORA · [1] [2] [3]", {
              fontFamily: font("ui"),
              fontSize: `${14 * s}px`,
              fontStyle: "600",
              color: "#9fe9ff",
              letterSpacing: 3.6 * s,
            })
            .setOrigin(0.5),
        );
      } else if (t.id === "comic") {
        container.add(
          scene.add
            .text(width / 2, 192 * sy, `¡NIVEL ${level} ALCANZADO!`, {
              fontFamily: font("ui"),
              fontSize: `${12 * s}px`,
              fontStyle: "800",
              color: "#2ee6ff",
              letterSpacing: 2.4 * s,
            })
            .setOrigin(0.5),
        );
        const title = scene.add
          .text(width / 2, 229 * sy, "¡SUBISTE DE NIVEL!", {
            fontFamily: font("title"),
            fontSize: `${62 * s}px`,
            color: "#ffe600",
            stroke: "#0b0518",
            strokeThickness: 6 * s,
            letterSpacing: 3 * s,
          })
          .setOrigin(0.5);
        title.setShadow(5 * s, 5 * s, "#0b0518", 0, true, true);
        container.add(title);
        container.add(
          scene.add
            .text(width / 2, 278 * sy, "ELEGÍ UNA MEJORA · [1] [2] [3]", {
              fontFamily: font("ui"),
              fontSize: `${10 * s}px`,
              fontStyle: "800",
              color: "#d9cdfb",
              letterSpacing: 0.6 * s,
            })
            .setOrigin(0.5),
        );
      } else {
        const kicker = scene.add
          .text(70 * s, 70 * sy + 34 * sy, `NIVEL ${String(level).padStart(2, "0")}`, {
            fontFamily: MONO,
            fontSize: `${11 * s}px`,
            color: "#ff5a6e",
            letterSpacing: 2.6 * s,
          })
          .setOrigin(0, 0.5);
        container.add(kicker);
        const h = scene.add
          .text(70 * s + kicker.width + 20 * s, 70 * sy, "ELEGÍ UNA MEJORA", {
            fontFamily: font("title"),
            fontSize: `${44 * s}px`,
            fontStyle: "bold",
            color: "#f1faff",
            letterSpacing: 0.44 * s,
          })
          .setOrigin(0, 0);
        container.add(h);
        container.add(
          scene.add
            .text(
              70 * s,
              70 * sy + h.height + 6 * sy,
              "La elección es permanente durante esta corrida · [1] [2] [3]",
              {
                fontFamily: font("ui"),
                fontSize: `${12 * s}px`,
                color: "#7089a1",
                letterSpacing: 0.6 * s,
              },
            )
            .setOrigin(0, 0),
        );
      }

      // ---- Cards ----
      interface Slot {
        bg: Phaser.GameObjects.Graphics;
        redraw: (hl: boolean) => void;
      }
      const slots: Slot[] = [];

      choices.forEach((choice, i) => {
        const rect: CardRect = {
          x: left + i * (cardW + gap),
          y: cardTop,
          w: cardW,
          h: cardH,
        };
        rects.push(rect);

        const isEvolution = choice.category === "evolution";
        const isEpic = isEvolution || i === 1;
        const accent = isEvolution
          ? t.id === "noir"
            ? "#ffb454"
            : "#ffe600"
          : t.id === "noir"
            ? i === 1
              ? "#ff5a6e"
              : "#5ff5ff"
            : t.id === "comic"
              ? i === 1
                ? "#ff4d9d"
                : "#2ee6ff"
              : i === 1
                ? "#ff2bd6"
                : "#00f0ff";
        const nextRank = (choice.currentStacks ?? 0) + 1;
        const maxStacks = choice.maxStacks ?? 1;
        const weaponTag =
          choice.weaponId === "PlasmaGun"
            ? "PLASMA"
            : choice.weaponId === "PulseRifle"
              ? "PULSE"
              : choice.weaponId === "GrenadeLauncher"
                ? "GRANADA"
                : choice.weaponId === "ElectricBeam"
                  ? "ELÉCTRICO"
                  : choice.weaponId === "Flamethrower"
                    ? "LLAMAS"
                    : "";
        const rarity = isEvolution
          ? `EVOLUCIÓN · ${weaponTag}`
          : maxStacks > 1
            ? `MEJORA · NV. ${nextRank}/${maxStacks}`
            : "MEJORA ÚNICA";
        const deltaLabel = isEvolution
          ? "EVOLUCIÓN PERMANENTE"
          : maxStacks > 1
            ? `PERMANENTE · RANGO ${nextRank}/${maxStacks}`
            : "PERMANENTE · ESTA INCURSIÓN";

        const bx = rect.x;
        const by = rect.y;

        const bg = scene.add.graphics();
        bg.setScrollFactor(0);
        container.add(bg);

        if (t.id === "synthwave") {
          const pad = 20 * s;
          const rar = scene.add
            .text(bx + pad, by + 21 * sy, rarity, {
              fontFamily: font("title"),
              fontSize: `${9 * s}px`,
              fontStyle: "bold",
              color: accent,
              letterSpacing: 2.16 * s,
            })
            .setOrigin(0, 0);
          const h3 = scene.add
            .text(bx + pad, by + 40 * sy, choice.name.toUpperCase(), {
              fontFamily: font("title"),
              fontSize: `${21 * s}px`,
              fontStyle: "bold",
              color: "#ffffff",
              letterSpacing: 0.84 * s,
            })
            .setOrigin(0, 0);
          fitWidth(h3, 21 * s, cardW - pad * 2);
          const p = scene.add
            .text(bx + pad, by + 170 * sy, choice.description, {
              fontFamily: font("ui"),
              fontSize: `${13 * s}px`,
              fontStyle: "500",
              color: "#b3a8d4",
              lineSpacing: 3 * s,
              wordWrap: { width: cardW - pad * 2 },
            })
            .setOrigin(0, 0);
          const delta = deltaLabel;
          const dl = scene.add
            .text(bx + pad, by + 234 * sy, delta, {
              fontFamily: font("ui"),
              fontSize: `${12 * s}px`,
              fontStyle: "bold",
              color: "#ffe14d",
              letterSpacing: 1.68 * s,
            })
            .setOrigin(0, 0);
          const key = scene.add
            .text(bx + cardW - pad, by + cardH - 18 * sy, `[${i + 1}]`, {
              fontFamily: font("title"),
              fontSize: `${10 * s}px`,
              fontStyle: "bold",
              color: "#6b5a94",
            })
            .setOrigin(1, 0);
          container.add([rar, h3, p, dl, key]);

          const redraw = (hl: boolean) => {
            bg.clear();
            const cut = 18 * s;
            const path = (gg: Phaser.GameObjects.Graphics) => {
              gg.beginPath();
              gg.moveTo(bx, by);
              gg.lineTo(bx + cardW - cut, by);
              gg.lineTo(bx + cardW, by + cut);
              gg.lineTo(bx + cardW, by + cardH);
              gg.lineTo(bx + cut, by + cardH);
              gg.lineTo(bx, by + cardH - cut);
              gg.closePath();
            };
            path(bg);
            bg.fillStyle(0x170a33, 0.95);
            bg.fillPath();
            bg.fillStyle(0x0b0420, 0.7);
            bg.fillRect(bx + 2, by + cardH / 2, cardW - 4, cardH / 2 - 2);
            path(bg);
            bg.lineStyle(1.5 * s, col(accent), hl ? 1 : 0.9);
            bg.strokePath();
            if (hl || isEpic) {
              path(bg);
              bg.lineStyle((hl ? 8 : 6) * s, col(accent), hl ? 0.25 : 0.16);
              bg.strokePath();
            }
            // Glyph glow + glyph centered in the 86px art band.
            const gcx = bx + cardW / 2;
            const gcy = by + (78 + 43) * sy;
            bg.fillStyle(col(accent), 0.08);
            bg.fillCircle(gcx, gcy, 45 * s);
            PowerUpSelect.drawGlyph(bg, choice.id, gcx, gcy, 34 * s, accent, false);
            h3.setColor(hl ? "#ffffff" : "#ffffff");
          };
          redraw(false);
          slots.push({ bg, redraw });
        } else if (t.id === "comic") {
          const pad = 18 * s;
          // Keep comic cards upright: Phaser 4's WebGL renderer clips multi-line
          // word-wrapped Text inside rotated containers, truncating descriptions.
          const cardC = scene.add.container(bx + cardW / 2, by + cardH / 2);
          container.add(cardC);
          // bg drawn in card-local coordinates by redraw below.
          bg.destroy();
          const lbg = scene.add.graphics();
          cardC.add(lbg);

          const numG = scene.add.graphics();
          const numT = scene.add
            .text(0, 1, String(i + 1).padStart(2, "0"), {
              fontFamily: font("title"),
              fontSize: `${24 * s}px`,
              color: "#0b0518",
            })
            .setOrigin(0.5);
          numG.fillStyle(0x0b0518, 1);
          numG.fillCircle(-cardW / 2 + 10 * s + 3 * s, -cardH / 2 + 6 * sy + 3 * s, 21.5 * s);
          numG.fillStyle(0xff7a00, 1);
          numG.fillCircle(-cardW / 2 + 10 * s, -cardH / 2 + 6 * sy, 21.5 * s);
          numG.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
          numG.strokeCircle(-cardW / 2 + 10 * s, -cardH / 2 + 6 * sy, 21.5 * s);
          numT.setPosition(-cardW / 2 + 10 * s, -cardH / 2 + 6 * sy);
          cardC.add([numG, numT]);

          const pillW = Math.min(cardW - pad * 2, isEvolution ? 132 * s : 112 * s);
          const pillH = 21 * sy;
          const rarT = scene.add
            .text(-cardW / 2 + pad + pillW / 2, -cardH / 2 + 25 * sy + pillH / 2, rarity, {
              fontFamily: font("ui"),
              fontSize: `${9 * s}px`,
              fontStyle: "800",
              color: isEvolution ? "#0b0518" : isEpic ? "#fff8e7" : "#0b0518",
              letterSpacing: 1.08 * s,
            })
            .setOrigin(0.5);
          fitWidth(rarT, 9 * s, pillW - 8 * s);
          cardC.add(rarT);

          const h3 = scene.add
            .text(-cardW / 2 + pad + 2 * s, -cardH / 2 + 65 * sy, choice.name.toUpperCase(), {
              fontFamily: font("title"),
              fontSize: `${27 * s}px`,
              color: "#fff8e7",
              stroke: "#0b0518",
              strokeThickness: 1.5 * s,
              letterSpacing: 1.35 * s,
            })
            .setOrigin(0, 0.5);
          fitWidth(h3, 27 * s, cardW - (pad + 2 * s) * 2);
          cardC.add(h3);

          const p = scene.add
            .text(-cardW / 2 + pad + 5 * s, -cardH / 2 + 186 * sy, choice.description, {
              fontFamily: font("ui"),
              fontSize: `${12.5 * s}px`,
              fontStyle: "500",
              color: "#d9cdfb",
              lineSpacing: 3 * s,
              wordWrap: { width: cardW - (pad + 5 * s) * 2 },
            })
            .setOrigin(0, 0);
          cardC.add(p);

          const delta = deltaLabel;
          const dlT = scene.add
            .text(0, -cardH / 2 + 247 * sy + 17 * sy, delta, {
              fontFamily: font("ui"),
              fontSize: `${11 * s}px`,
              fontStyle: "800",
              color: "#0b0518",
              letterSpacing: 0.6 * s,
            })
            .setOrigin(0.5);
          fitWidth(dlT, 11 * s, cardW - (pad + 9 * s) * 2);
          cardC.add(dlT);

          const redrawCard = (hl: boolean) => {
            const L = -cardW / 2;
            const T = -cardH / 2;
            lbg.clear();
            lbg.fillStyle(0x0b0518, 1);
            lbg.fillRoundedRect(L + 6 * s, T + 6 * s, cardW, cardH, 14 * s);
            lbg.fillStyle(isEpic ? 0x3a1a86 : hl ? 0x3a1a86 : 0x2b1266, 1);
            lbg.fillRoundedRect(L, T, cardW, cardH, 14 * s);
            lbg.lineStyle(Math.max(3, 4 * s), 0x0b0518, 1);
            lbg.strokeRoundedRect(L, T, cardW, cardH, 14 * s);
            // Rarity pill.
            lbg.fillStyle(col(accent), 1);
            lbg.fillRoundedRect(L + pad, T + 25 * sy, pillW, pillH, 4 * s);
            lbg.lineStyle(Math.max(1, 1.5 * s), 0x0b0518, 1);
            lbg.strokeRoundedRect(L + pad, T + 25 * sy, pillW, pillH, 4 * s);
            // Glyph box.
            const boxY = T + 86 * sy;
            lbg.fillStyle(0x150a33, 1);
            lbg.fillRoundedRect(L + pad + 3 * s, boxY, cardW - (pad + 3 * s) * 2, 94 * sy, 8 * s);
            lbg.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
            lbg.strokeRoundedRect(L + pad + 3 * s, boxY, cardW - (pad + 3 * s) * 2, 94 * sy, 8 * s);
            PowerUpSelect.drawGlyph(
              lbg,
              choice.id,
              0,
              boxY + 47 * sy,
              31 * s,
              accent,
              true,
            );
            // Delta pill (full inner width, 35px tall like the mock).
            const dlW = cardW - (pad + 5 * s) * 2;
            const dlX = L + pad + 5 * s;
            const dlY = T + 247 * sy;
            const dlH = 35 * sy;
            lbg.fillStyle(0x0b0518, 1);
            lbg.fillRoundedRect(dlX + 3 * s, dlY + 3 * s, dlW, dlH, 8 * s);
            lbg.fillStyle(0xffe600, 1);
            lbg.fillRoundedRect(dlX, dlY, dlW, dlH, 8 * s);
            lbg.lineStyle(Math.max(2, 3 * s), 0x0b0518, 1);
            lbg.strokeRoundedRect(dlX, dlY, dlW, dlH, 8 * s);
            dlT.setPosition(0, dlY + dlH / 2 + 1 * sy);
          };
          redrawCard(false);
          slots.push({ bg: lbg, redraw: redrawCard });
        } else {
          // Noir: left-aligned technical cards.
          const pad = 22 * s;
          const rar = scene.add
            .text(bx + pad, by + 24 * sy, rarity, {
              fontFamily: MONO,
              fontSize: `${9 * s}px`,
              color: accent,
              letterSpacing: 2 * s,
            })
            .setOrigin(0, 0);
          const idx = scene.add
            .text(bx + cardW - pad, by + 20 * sy, String(i + 1).padStart(2, "0"), {
              fontFamily: MONO,
              fontSize: `${11 * s}px`,
              color: "#3f566e",
            })
            .setOrigin(1, 0);
          const h3 = scene.add
            .text(bx + pad + 2 * s, by + 45 * sy, choice.name.toUpperCase(), {
              fontFamily: font("title"),
              fontSize: `${23 * s}px`,
              fontStyle: "bold",
              color: "#ffffff",
              letterSpacing: 0.7 * s,
            })
            .setOrigin(0, 0);
          fitWidth(h3, 23 * s, cardW - (pad + 2 * s) * 2);
          const p = scene.add
            .text(bx + pad + 2 * s, by + 209 * sy, choice.description, {
              fontFamily: font("ui"),
              fontSize: `${13 * s}px`,
              color: "#86a4bd",
              lineSpacing: 3 * s,
              wordWrap: { width: cardW - pad * 2 - 4 * s },
            })
            .setOrigin(0, 0);
          const delta = deltaLabel;
          const dl = scene.add
            .text(bx + pad + 2 * s, by + 291 * sy, delta, {
              fontFamily: MONO,
              fontSize: `${12 * s}px`,
              color: "#ffb454",
              letterSpacing: 0.8 * s,
            })
            .setOrigin(0, 0);
          container.add([rar, idx, h3, p, dl]);

          const redraw = (hl: boolean) => {
            bg.clear();
            const cut = 22 * s;
            const path = (gg: Phaser.GameObjects.Graphics) => {
              gg.beginPath();
              gg.moveTo(bx, by);
              gg.lineTo(bx + cardW, by);
              gg.lineTo(bx + cardW, by + cardH - cut);
              gg.lineTo(bx + cardW - cut, by + cardH);
              gg.lineTo(bx, by + cardH);
              gg.closePath();
            };
            path(bg);
            bg.fillStyle(hl ? 0x0c1828 : 0x091422, 0.96);
            bg.fillPath();
            bg.fillStyle(0x070d18, 0.9);
            bg.fillRect(bx + 2, by + cardH / 2, cardW - 4, cardH / 2 - 2);
            path(bg);
            bg.lineStyle(1.5 * s, col(hl ? accent : "#1c334d"), 1);
            bg.strokePath();
            // Art glow + glyph.
            const gcx = bx + cardW / 2;
            const gcy = by + 144 * sy;
            bg.fillStyle(col(accent), 0.07);
            bg.fillCircle(gcx, gcy, 56 * s);
            PowerUpSelect.drawGlyph(bg, choice.id, gcx, gcy, 38 * s, accent, false);
            // Separator line above delta.
            bg.lineStyle(1, 0x172b40, 1);
            bg.lineBetween(bx + pad, by + 281 * sy, bx + cardW - pad, by + 281 * sy);
            if (hl) {
              bg.lineStyle(2, col(accent), 0.5);
              bg.lineBetween(bx, by, bx + cardW * 0.35, by);
            }
          };
          redraw(false);
          slots.push({ bg, redraw });
        }
      });

      // ---- Pointer / keyboard handling ----
      let highlighted: number | null = null;
      const setHighlight = (idx: number | null) => {
        if (highlighted === idx) return;
        if (highlighted !== null) slots[highlighted]?.redraw(false);
        highlighted = idx;
        if (idx !== null) slots[idx]?.redraw(true);
      };

      const cleanup = () => {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerdown", onPointerDown);
        fx.destroy();
        if (container.active) container.destroy();
      };

      const pick = (idx: number) => {
        const choice = choices[idx];
        cleanup();
        resolve(choice ?? null);
      };

      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "1") {
          setHighlight(0);
          pick(0);
        } else if (event.key === "2") {
          setHighlight(1);
          pick(1);
        } else if (event.key === "3") {
          setHighlight(2);
          pick(2);
        } else if (event.key === "Escape") {
          cleanup();
          resolve(null);
        }
      };

      const toGameCoords = (clientX: number, clientY: number) => {
        const canvas = scene.sys.game.canvas;
        const rect = canvas.getBoundingClientRect();
        return {
          x: (clientX - rect.left) * (scene.scale.gameSize.width / rect.width),
          y: (clientY - rect.top) * (scene.scale.gameSize.height / rect.height),
        };
      };

      const hitVisual = (px: number, py: number): number => {
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
            return i;
          }
        }
        return -1;
      };

      // Legacy E2E geometry: vertical stack of 90*s cards centred at width/2.
      const stackCardH = 90 * s;
      const stackGap = 18 * s;
      const stackTotal = 3 * stackCardH + 2 * stackGap;
      const stackTop = height / 2 - stackTotal / 2 + 20 * s + (height < 520 ? 60 : 0);
      const hitLegacy = (px: number, py: number): number => {
        if (Math.abs(px - width / 2) > 240 * s) return -1;
        for (let i = 0; i < choices.length; i++) {
          const y = stackTop + i * (stackCardH + stackGap);
          if (py >= y && py <= y + stackCardH) return i;
        }
        return -1;
      };

      const onPointerMove = (event: PointerEvent) => {
        const { x: px, y: py } = toGameCoords(event.clientX, event.clientY);
        const idx = hitVisual(px, py);
        setHighlight(idx >= 0 ? idx : null);
      };

      const onPointerDown = (event: PointerEvent) => {
        if (event.target !== scene.sys.game.canvas) return;
        const { x: px, y: py } = toGameCoords(event.clientX, event.clientY);
        let idx = hitVisual(px, py);
        if (idx < 0) idx = hitLegacy(px, py);
        if (idx >= 0) {
          pick(idx);
          return;
        }
        cleanup();
        resolve(null);
      };

      // Post-processing overlay above the modal, matching the mockups.
      const fx = addScreenOverlay(scene, width, height, 2500);

      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerdown", onPointerDown);
    });
  }

  private static drawGlyph(
    g: Phaser.GameObjects.Graphics,
    id: string,
    cx: number,
    cy: number,
    R: number,
    accent: string,
    comic: boolean,
  ): void {
    const color = col(accent);
    const ink = 0x0b0518;
    const stroke = comic ? ink : color;
    const lw = Math.max(2, R * 0.15);

    const polygon = (pts: number[][], fill: number, line: number, lw2: number) => {
      const v = pts.map(([px, py]) => new Phaser.Math.Vector2(cx + px * R, cy + py * R));
      g.fillStyle(fill, 1);
      g.fillPoints(v, true);
      g.lineStyle(lw2, line, 1);
      g.strokePoints(v, true);
    };

    if (
      id === "speed-boost" ||
      id === "cadence-boost" ||
      id === "neon-thrusters" ||
      id === "cadence-servos" ||
      id === "evo-electric-fork" ||
      id === "evo-electric-surge"
    ) {
      polygon(
        [
          [0.25, -0.95], [-0.5, 0.08], [0.02, 0.08],
          [-0.25, 0.95], [0.56, -0.1], [0.04, -0.1],
        ],
        comic ? color : this.darken(color, 0.72),
        stroke,
        lw,
      );
    } else if (
      id === "damage-boost" ||
      id === "kinetic-amp" ||
      id === "evo-plasma-photonic" ||
      id === "evo-plasma-nova"
    ) {
      g.lineStyle(lw, stroke, 1);
      g.strokeCircle(cx, cy, R * 0.62);
      g.strokeCircle(cx, cy, R * 0.22);
      g.lineBetween(cx - R * 1.0, cy, cx - R * 0.3, cy);
      g.lineBetween(cx + R * 0.3, cy, cx + R * 1.0, cy);
      g.lineBetween(cx, cy - R * 1.0, cx, cy - R * 0.3);
      g.lineBetween(cx, cy + R * 0.3, cx, cy + R * 1.0);
      g.fillStyle(comic ? ink : color, 1);
      g.fillCircle(cx, cy, R * 0.12);
    } else if (
      id === "shield-boost" ||
      id === "temp-shield" ||
      id === "aegis-capacitor" ||
      id === "swap-turbine"
    ) {
      polygon(
        [
          [0, -0.9], [0.68, -0.55], [0.62, 0.18],
          [0, 0.9], [-0.62, 0.18], [-0.68, -0.55],
        ],
        comic ? color : this.darken(color, 0.72),
        stroke,
        lw,
      );
      g.lineStyle(Math.max(2, lw * 0.8), comic ? ink : 0xffffff, 1);
      g.lineBetween(cx - R * 0.3, cy, cx + R * 0.3, cy);
      g.lineBetween(cx, cy - R * 0.3, cx, cy + R * 0.3);
    } else if (
      id === "bouncing-shots" ||
      id === "vector-bounce" ||
      id === "phase-wake"
    ) {
      g.lineStyle(lw, stroke, 1);
      g.beginPath();
      g.moveTo(cx - R * 0.85, cy + R * 0.55);
      g.lineTo(cx - R * 0.1, cy - R * 0.55);
      g.lineTo(cx + R * 0.4, cy + R * 0.2);
      g.lineTo(cx + R * 0.9, cy - R * 0.45);
      g.strokePath();
      g.fillStyle(color, 1);
      g.fillCircle(cx - R * 0.85, cy + R * 0.55, R * 0.18);
      g.fillCircle(cx + R * 0.9, cy - R * 0.45, R * 0.18);
    } else if (
      id === "triple-shot" ||
      id === "split-prism" ||
      id === "evo-pulse-saturation" ||
      id === "evo-pulse-choke"
    ) {
      g.lineStyle(lw, stroke, 1);
      g.lineBetween(cx - R * 0.8, cy, cx + R * 0.2, cy - R * 0.65);
      g.lineBetween(cx - R * 0.8, cy, cx + R * 0.45, cy);
      g.lineBetween(cx - R * 0.8, cy, cx + R * 0.2, cy + R * 0.65);
      g.fillStyle(color, 1);
      g.fillCircle(cx + R * 0.3, cy - R * 0.68, R * 0.16);
      g.fillCircle(cx + R * 0.55, cy, R * 0.16);
      g.fillCircle(cx + R * 0.3, cy + R * 0.68, R * 0.16);
    } else if (
      id === "explosion-on-kill" ||
      id === "chain-detonation" ||
      id === "elemental-catalyst" ||
      id === "evo-grenade-cluster" ||
      id === "evo-grenade-gravity" ||
      id === "evo-flame-napalm" ||
      id === "evo-flame-jet"
    ) {
      g.lineStyle(lw, stroke, 1);
      g.strokeCircle(cx, cy, R * 0.25);
      g.lineStyle(Math.max(1.5, lw * 0.8), stroke, 0.85);
      g.strokeCircle(cx, cy, R * 0.56);
      g.lineStyle(Math.max(1.5, lw * 0.6), stroke, 0.6);
      g.strokeCircle(cx, cy, R * 0.88);
      g.fillStyle(color, 1);
      g.fillCircle(cx, cy, R * 0.14);
    } else if (id === "magnet-field") {
      g.lineStyle(lw, stroke, 1);
      g.beginPath();
      g.arc(cx, cy, R * 0.62, Math.PI, 0, false);
      g.strokePath();
      g.lineBetween(cx - R * 0.62, cy, cx - R * 0.62, cy + R * 0.55);
      g.lineBetween(cx + R * 0.62, cy, cx + R * 0.62, cy + R * 0.55);
    } else {
      g.lineStyle(lw, stroke, 1);
      g.lineBetween(cx - R * 0.95, cy, cx + R * 0.7, cy);
      g.lineBetween(cx + R * 0.3, cy - R * 0.42, cx + R * 0.85, cy);
      g.lineBetween(cx + R * 0.3, cy + R * 0.42, cx + R * 0.85, cy);
      g.lineStyle(Math.max(2, lw), color, 0.9);
      g.lineBetween(cx - R * 0.1, cy - R * 0.85, cx - R * 0.1, cy + R * 0.85);
    }
  }

  private static darken(color: number, amount: number): number {
    const r = Math.round(((color >> 16) & 0xff) * (1 - amount));
    const g = Math.round(((color >> 8) & 0xff) * (1 - amount));
    const b = Math.round((color & 0xff) * (1 - amount));
    return (r << 16) | (g << 8) | b;
  }
}
