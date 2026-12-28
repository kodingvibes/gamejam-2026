import "./ui.css";
import "./hud-art.css";
import { EVOLUTIONS, WEAPON_ART } from "../core/Constants";
import type { PowerUpId, WeaponId } from "../core/Constants";
import type { PowerUpOffer } from "../systems/LevelUp";
import { weaponArtUrl } from "../world/WeaponArt";
import { el, mount, ownKeys, refreshScreen, registerScreenLayer, setText, stack, withId } from "./dom";

/** Opciones que ofrece el level-up: 3 de 9, como el original. */
const CHOICES = 3;

/** Prioridad de la capa: el level-up tapa todo lo demas. */
const LAYER_PRIORITY = 50;

/** `Game.buildOffer` reemplaza la ultima carta por una Evolucion con este prefijo. */
const EVOLUTION_PREFIX = "evo:";

const EVOLUTION_BY_ID = new Map(EVOLUTIONS.map((evolution) => [evolution.id, evolution]));

/**
 * Arma que la carta ofrece, o null si es una Mejora Permanente. Las cartas de Evolucion
 * muestran el prop del Arma que evolucionan; las permanentes, no: no hay Arma detras.
 */
function evolutionWeapon(id: string): WeaponId | null {
  if (!id.startsWith(EVOLUTION_PREFIX)) return null;
  return EVOLUTION_BY_ID.get(id.slice(EVOLUTION_PREFIX.length))?.weapon ?? null;
}

/**
 * Panel modal del level-up. La escena esta detenida cuando aparece, asi que
 * las teclas 1/2/3 se escuchan en window (y en captura, para que el Input del
 * juego no las vea) y el clic va directo a cada tarjeta.
 */
export class LevelUpOverlay {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly cards: HTMLButtonElement[] = [];
  private readonly names: HTMLElement[] = [];
  private readonly blurbs: HTMLElement[] = [];
  private readonly arts: HTMLImageElement[] = [];
  private offers: PowerUpOffer[] = [];
  private onPick: ((id: PowerUpId) => void) | null = null;
  private release: (() => void) | null = null;

  constructor() {
    const root = withId("div", "levelup", "overlay overlay--levelup");
    root.hidden = true;

    const title = withId("h2", "levelup-title", "overlay-title");
    const hint = el("p", "overlay-hint", "Elegi con 1 2 3 o con el mouse");
    const list = el("div", "levelup-list");

    for (let index = 0; index < CHOICES; index++) {
      const name = el("span", "levelup-name");
      const blurb = el("span", "levelup-blurb");
      // Arte del Arma evolucionada: mismo prop que el Menu y el HUD (ADR 0021).
      const art = el("img", "levelup-art");
      art.alt = "";
      art.hidden = true;
      const card = withId("button", "levelup-option-" + index, "levelup-card");
      card.type = "button";
      card.append(
        el("span", "levelup-key", String(index + 1)),
        art,
        stack("levelup-copy", name, blurb),
      );
      card.addEventListener("click", () => this.choose(index));
      list.append(card);
      this.cards.push(card);
      this.names.push(name);
      this.blurbs.push(blurb);
      this.arts.push(art);
    }

    const panel = stack("overlay-panel levelup-panel", title, hint, list);
    root.append(panel);
    mount(root);
    registerScreenLayer("levelup", "levelup", LAYER_PRIORITY);
    this.root = root;
    this.title = title;
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(level: number, offers: PowerUpOffer[], onPick: (id: PowerUpId) => void): void {
    this.offers = offers;
    this.onPick = onPick;
    setText(this.title, "Nivel " + level + " · elegi una mejora");
    for (let index = 0; index < CHOICES; index++) {
      const offer: PowerUpOffer | undefined = offers[index];
      const card = this.cards[index];
      if (offer === undefined) {
        card.hidden = true;
        continue;
      }
      card.hidden = false;
      card.dataset["powerup"] = offer.id;
      setText(this.names[index], offer.name);
      setText(this.blurbs[index], offer.blurb);
      this.setCardArt(index, evolutionWeapon(String(offer.id)));
    }
    this.root.hidden = false;
    refreshScreen();
    this.release?.();
    this.release = ownKeys((event) => this.handleKey(event));
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    refreshScreen();
  }

  /**
   * Prop del Arma en la carta, o la carta sin arte si no hay captura. Sin renderer el
   * data URL es null y la carta se queda con el nombre y la descripcion de siempre.
   */
  private setCardArt(index: number, weapon: WeaponId | null): void {
    const art = this.arts[index];
    const card = this.cards[index];
    const url = weapon === null ? null : weaponArtUrl(weapon, WEAPON_ART.cardSize);
    card.classList.toggle("has-art", url !== null);
    if (url === null) {
      if (!art.hidden) art.hidden = true;
      return;
    }
    if (art.getAttribute("src") !== url) art.setAttribute("src", url);
    if (art.hidden) art.hidden = false;
  }

  private handleKey(event: KeyboardEvent): boolean {
    const index = ["1", "2", "3"].indexOf(event.key);
    if (index < 0) return false;
    this.choose(index);
    return true;
  }

  private choose(index: number): void {
    const offer: PowerUpOffer | undefined = this.offers[index];
    const onPick = this.onPick;
    if (offer === undefined || onPick === null) return;
    this.offers = [];
    this.onPick = null;
    this.hide();
    onPick(offer.id);
  }
}
