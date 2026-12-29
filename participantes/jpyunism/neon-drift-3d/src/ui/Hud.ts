import "./ui.css";
import type { RunSnapshot } from "../core/RunState";
import "./hud-art.css";
import { WEAPONS } from "../core/Constants";
import type { WeaponId } from "../core/Constants";
import { weaponArtUrl } from "../world/WeaponArt";
import { el, mount, setText, setWidthPercent, stack, withId } from "./dom";

export interface HudActions {
  onSwapWeapon(): void;
  onToggleMute(): void;
}

/** El HUD tiene dos armados: el de escritorio y el compacto de dedo (ADR 0024). */
export interface HudOptions {
  /** true en tactil: una columna fina arriba a la izquierda y las ranuras como iconos. */
  compact?: boolean;
  /** true solo con dedo: las ranuras pasan a ser de lectura y no hay boton de audio. */
  touch?: boolean;
}

/** Piso del pico de cooldown: evita dividir por cero en la primera espera. */
const COOLDOWN_PEAK_MIN = 0.05;
/** Por frame: el pico viejo se olvida y la barra no queda clavada. */
const COOLDOWN_PEAK_DECAY = 0.99;
/** Ranuras de arma del loadout. */
const SLOT_COUNT = 2;
/** Fichas de Mejora que se muestran a la vez: las de rango mas alto primero. */
const BUFF_SLOTS = 6;
/** En tactil la columna no tiene altura para todas: las que se apagan se ven igual. */
const BUFF_SLOTS_TOUCH = 3;
/** Debajo de esta fraccion la ficha avisa que se esta apagando. */
const BUFF_EXPIRING_RATIO = 0.25;

/**
 * Arma del catalogo por nombre visible. El RunSnapshot publica el nombre del Arma en la
 * ranura, no su id: el id es cosa del catalogo y el snapshot es lo que lee el gate.
 */
const WEAPON_BY_NAME = new Map<string, WeaponId>(
  (Object.keys(WEAPONS) as WeaponId[]).map((id) => [WEAPONS[id].name, id]),
);

/** Porcentaje 0-100 de value sobre max, tolerante a max 0. */
function percent(value: number, max: number): number {
  if (!(max > 0)) return 0;
  return Math.min(100, Math.max(0, (value / max) * 100));
}

/** Porcentaje de recarga ya cumplida: a diferencia de una barra de vida, se llena. */
function readyFraction(remaining: number, total: number): number {
  return 100 - percent(remaining, total);
}

/** Barra con su relleno: devuelve el track y el nodo que se mueve. */
function bar(fillId: string, fillClass: string, trackClass = ""): [HTMLElement, HTMLElement] {
  const track = el("div", ("hud-bar " + trackClass).trim());
  const fill = withId("div", fillId, "hud-fill " + fillClass);
  track.append(fill);
  return [track, fill];
}

/**
 * Capa de informacion de un Run. Todo se lee de un vistazo con la camara al
 * centro, asi que cada bloque vive en una esquina: vida y escudo arriba a la
 * izquierda, contadores arriba a la derecha, armas abajo a la izquierda y el
 * estado de audio abajo a la derecha. Nada tapa al Jugador.
 *
 * En tactil el armado cambia (ADR 0024): las esquinas de abajo son de los
 * pulgares, las ranuras se vuelven dos iconos sin texto arriba a la derecha y
 * los contadores suben a una tira al lado de la vida. La bandeja de movilidad
 * desaparece porque la Esquiva y el Relevo ya se leen en sus botones.
 */
export class Hud {
  private readonly root: HTMLElement;
  private readonly hpFill: HTMLElement;
  private readonly shieldFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly xpFill: HTMLElement;
  private readonly xpText: HTMLElement;
  private readonly coins: HTMLElement;
  private readonly wave: HTMLElement;
  private readonly kills: HTMLElement;
  private readonly level: HTMLElement;
  private readonly audio: HTMLButtonElement;
  private readonly slots: HTMLElement[] = [];
  private readonly slotNames: HTMLElement[] = [];
  private readonly slotArts: HTMLImageElement[] = [];
  private readonly slotCooldowns: HTMLElement[] = [];
  /** Cooldown maximo visto por ranura: la barra se escala contra el. */
  private readonly cooldownPeaks: number[] = [];
  private readonly buffRows: Array<{ root: HTMLElement; fill: HTMLElement; name: HTMLElement }> = [];
  private readonly horde: HTMLElement;
  private readonly combo: HTMLElement;
  /** En tactil la bandeja de movilidad no se arma: los botones ya la cuentan. */
  private readonly dashFill: HTMLElement | null;
  private readonly swapFill: HTMLElement | null;

  constructor(actions: HudActions, options: HudOptions = {}) {
    const compact = options.compact === true;
    const touch = options.touch === true;
    const root = withId("div", "hud");
    if (compact) root.dataset["variant"] = "compact";
    root.dataset["touch"] = touch ? "true" : "false";

    const [hpTrack, hpFill] = bar("hud-hp", "hud-fill--hp");
    const hpText = withId("span", "hud-hp-text", "hud-value");
    const [shieldTrack, shieldFill] = bar("hud-shield", "hud-fill--shield", "hud-bar--thin");
    const status = stack(
      "hud-panel hud-panel--status",
      stack("hud-metric", el("span", "hud-label", "Integridad"), hpTrack, hpText),
      stack("hud-metric", el("span", "hud-label", "Escudo"), shieldTrack),
    );
    // Fichas de Mejora temporizada: bajo la vida, donde no tapan al Jugador. Solo
    // aparecen las que tienen reloj; las permanentes no tienen nada que contar.
    const buffs = withId("div", "hud-buffs", "hud-buffs");
    const buffSlots = compact ? BUFF_SLOTS_TOUCH : BUFF_SLOTS;
    for (let index = 0; index < buffSlots; index++) {
      const name = el("span", "hud-buff-name");
      const fill = el("div", "hud-buff-fill");
      const track = el("div", "hud-buff-bar");
      track.append(fill);
      const row = el("div", "hud-buff");
      row.hidden = true;
      row.append(name, track);
      buffs.append(row);
      this.buffRows.push({ root: row, fill, name });
    }

    const wave = withId("span", "hud-wave", "hud-number");
    const kills = withId("span", "hud-kills", "hud-number");
    const coins = withId("span", "hud-coins", "hud-number");
    const level = withId("span", "hud-level", "hud-number");
    const [xpTrack, xpFill] = bar("hud-xp", "hud-fill--xp", "hud-bar--thin");
    const xpText = withId("span", "hud-xp-text");
    const horde = withId("span", "hud-horde", "hud-horde");
    horde.hidden = true;
    const combo = withId("span", "hud-combo", "hud-combo");
    combo.hidden = true;
    const counters = stack(
      "hud-row hud-row--counters",
      stack("hud-panel hud-panel--counter", el("span", "hud-label", "Oleada"), wave),
      stack("hud-panel hud-panel--counter", el("span", "hud-label", "Bajas"), kills),
      stack("hud-panel hud-panel--counter hud-panel--coins", el("span", "hud-label", "Monedas"), coins),
    );
    const levelBlock = stack(
      "hud-panel hud-panel--level",
      stack("hud-row hud-row--between", el("span", "hud-label", "Nivel"), level),
      xpTrack,
      stack("hud-row hud-row--between", el("span", "hud-label", "XP"), xpText),
    );

    const slots = withId("div", "hud-slots", "hud-slots");
    for (let index = 0; index < SLOT_COUNT; index++) {
      const name = el("span", "hud-slot-name", "Ranura libre");
      const cooldown = el("span", "cooldown");
      const ready = el("span", "hud-slot-cd");
      ready.append(cooldown);
      // Arte del Arma: el prop del Menu capturado. Sin captura queda oculto y el slot
      // sigue siendo el texto de siempre (ADR 0021).
      const art = el("img", "hud-slot-art");
      art.alt = "";
      art.hidden = true;
      // En tactil la ranura es un icono de lectura: el cambio de Arma vive en el boton
      // del pulgar derecho, lejos del stick izquierdo (ADR 0024).
      const slotClass = compact ? "hud-slot hud-slot--icon" : "hud-slot";
      const slot = touch
        ? withId("div", "hud-slot-" + index, slotClass)
        : withId("button", "hud-slot-" + index, slotClass);
      if (slot instanceof HTMLButtonElement) {
        slot.type = "button";
        slot.title = "Q cambia de arma";
        slot.addEventListener("click", () => actions.onSwapWeapon());
      }
      slot.append(el("span", "hud-slot-key", String(index + 1)), art, name, ready);
      slots.append(slot);
      this.slots.push(slot);
      this.slotNames.push(name);
      this.slotArts.push(art);
      this.slotCooldowns.push(cooldown);
      this.cooldownPeaks.push(COOLDOWN_PEAK_MIN);
    }

    const audio = withId("button", "hud-audio", "hud-audio");
    audio.type = "button";
    audio.textContent = "M sonido on";
    audio.title = "M silencia la musica y los efectos";
    audio.addEventListener("click", () => actions.onToggleMute());

    if (compact) {
      // Una sola columna arriba a la izquierda: vida y escudo, contadores, nivel y
      // fichas. Las ranuras quedan a la derecha, chiquitas y sin texto.
      const topLeft = stack(
        "hud-corner hud-corner--tl hud-corner--compact",
        status,
        counters,
        levelBlock,
        horde,
        combo,
        buffs,
      );
      const topRight = stack("hud-corner hud-corner--tr hud-corner--slots", slots);
      // Sin dedo el audio y el cambio de Arma siguen siendo botones: la ventana es
      // angosta, no un telefono, y la persona tiene mouse.
      if (!touch) topRight.append(audio);
      root.append(topLeft, topRight);
      this.dashFill = null;
      this.swapFill = null;
    } else {
      const topLeft = stack("hud-corner hud-corner--tl", status, buffs);
      const topRight = stack("hud-corner hud-corner--tr", counters, horde, combo, levelBlock);
      // Bandeja de movilidad: la Esquiva es la unica salida del cerco, asi que su espera
      // tiene que verse. El relevo de Arma, igual: su bonus depende de estar listo.
      const [dashTrack, dashFill] = bar("hud-dash", "hud-fill--shield", "hud-bar--thin");
      const [swapTrack, swapFill] = bar("hud-swap", "hud-fill--xp", "hud-bar--thin");
      const mobility = stack(
        "hud-panel hud-panel--mobility",
        stack("hud-metric", el("span", "hud-label", "Esquiva"), dashTrack),
        stack("hud-metric", el("span", "hud-label", "Relevo"), swapTrack),
      );
      const bottomLeft = stack("hud-corner hud-corner--bl", mobility, slots);
      const bottomRight = stack("hud-corner hud-corner--br", audio);
      root.append(topLeft, topRight, bottomLeft, bottomRight);
      this.dashFill = dashFill;
      this.swapFill = swapFill;
    }

    mount(root);

    this.root = root;
    this.hpFill = hpFill;
    this.shieldFill = shieldFill;
    this.hpText = hpText;
    this.xpFill = xpFill;
    this.xpText = xpText;
    this.coins = coins;
    this.wave = wave;
    this.kills = kills;
    this.level = level;
    this.audio = audio;
    this.horde = horde;
    this.combo = combo;
  }

  update(snapshot: RunSnapshot): void {
    setWidthPercent(this.hpFill, percent(snapshot.hp, snapshot.maxHp));
    setWidthPercent(this.shieldFill, percent(snapshot.shield, snapshot.maxShield));
    setText(this.hpText, Math.max(0, Math.ceil(snapshot.hp)) + " / " + snapshot.maxHp);
    setWidthPercent(this.xpFill, percent(snapshot.xp, snapshot.xpNeeded));
    setText(this.xpText, snapshot.xp + " / " + snapshot.xpNeeded);
    setText(this.wave, String(snapshot.wave));
    setText(this.kills, String(snapshot.kills));
    setText(this.coins, String(snapshot.coins));
    setText(this.level, String(snapshot.level));
    this.updateSlot(0, snapshot);
    this.updateSlot(1, snapshot);
    // Listo se dibuja lleno: es una recarga, no un gasto. En tactil esta bandeja no
    // existe: la Esquiva y el Relevo se leen en sus propios botones.
    if (this.dashFill !== null) {
      setWidthPercent(this.dashFill, readyFraction(snapshot.dashRemaining, snapshot.dashCooldown));
    }
    if (this.swapFill !== null) {
      setWidthPercent(this.swapFill, readyFraction(snapshot.swapRemaining, snapshot.swapCooldown));
    }
    this.updateBuffs(snapshot);
    // El perfil de la Horda se anuncia mientras dura: explica por que llegan todos iguales.
    this.horde.hidden = snapshot.horde === null;
    if (snapshot.horde !== null) setText(this.horde, "Horda · " + snapshot.horde);
    // La Racha se ve solo cuando multiplica: en x1 no hay nada que contar.
    this.combo.hidden = snapshot.comboMultiplier <= 1;
    if (snapshot.comboMultiplier > 1) {
      setText(this.combo, "Racha ×" + snapshot.comboMultiplier.toFixed(1) + " · " + snapshot.combo);
    }
  }

  /** Suelta el nodo cuando la ventana cruza el ancho de quiebre y el armado ya no aplica. */
  destroy(): void {
    this.root.remove();
  }

  setAudio(muted: boolean): void {
    setText(this.audio, muted ? "M sonido off" : "M sonido on");
    this.audio.setAttribute("aria-pressed", muted ? "true" : "false");
    this.audio.classList.toggle("is-muted", muted);
  }

  /**
   * Fichas de Mejora temporizada con su barra restante. Una Mejora que se apaga sin
   * aviso se lee como que el arma fallo, asi que el aviso es parte del sistema.
   */
  private updateBuffs(snapshot: RunSnapshot): void {
    const active = snapshot.buffs;
    for (let index = 0; index < this.buffRows.length; index += 1) {
      const row = this.buffRows[index];
      const buff = active[index];
      row.root.hidden = buff === undefined;
      if (buff === undefined) continue;
      // Una Mejora Permanente muestra rango acumulado; un Overdrive, el reloj que se agota.
      const permanent = buff.maxRank !== undefined && buff.maxRank > 0;
      const ratio = buff.duration > 0 ? buff.remaining / buff.duration : 0;
      setText(row.name, permanent ? buff.name + " x" + buff.remaining : buff.name);
      setWidthPercent(row.fill, Math.min(100, Math.max(0, ratio * 100)));
      row.root.classList.toggle("is-expiring", !permanent && ratio <= BUFF_EXPIRING_RATIO);
    }
  }

  private updateSlot(index: 0 | 1, snapshot: RunSnapshot): void {
    const weapon = snapshot.weapons[index];
    const remaining = Math.max(0, weapon.cooldown);
    const peak = Math.max(
      COOLDOWN_PEAK_MIN,
      this.cooldownPeaks[index] * COOLDOWN_PEAK_DECAY,
      remaining,
    );
    this.cooldownPeaks[index] = peak;
    const empty = weapon.name === "";
    setText(this.slotNames[index], empty ? "Ranura libre" : weapon.name);
    setWidthPercent(this.slotCooldowns[index], remaining === 0 ? 0 : (remaining / peak) * 100);
    const slot = this.slots[index];
    slot.classList.toggle("active", snapshot.activeWeapon === index);
    slot.classList.toggle("empty", empty);
    this.setSlotArt(index, empty ? null : (WEAPON_BY_NAME.get(weapon.name) ?? null));
  }

  /**
   * Pinta el icono del Arma equipada en la ranura. El data URL se compone una sola vez por
   * Arma: `weaponArtUrl` lo guarda y aca solo se reapunta el `src` cuando cambia.
   */
  private setSlotArt(index: number, id: WeaponId | null): void {
    const art = this.slotArts[index];
    const url = id === null ? null : weaponArtUrl(id);
    const slot = this.slots[index];

    slot.classList.toggle("has-art", url !== null);
    if (url === null) {
      if (!art.hidden) art.hidden = true;
      return;
    }
    if (art.getAttribute("src") !== url) art.setAttribute("src", url);
    if (art.hidden) art.hidden = false;
  }
}
