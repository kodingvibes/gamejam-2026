import "./ui.css";
import type { MetaProgress } from "../store/MetaProgress";
import {
  META_CHANGED_EVENT,
  el,
  mount,
  ownKeys,
  refreshScreen,
  registerScreenLayer,
  setText,
  stack,
  withId,
} from "./dom";

/** Resumen que el Run deja al terminar. */
export interface RunSummary {
  wave: number;
  level: number;
  kills: number;
  runCoins: number;
  totalCoins: number;
}

/** Lo que se puede hacer desde el game over. */
export interface GameOverActions {
  restart(): void;
  menu(): void;
  shop(): void;
}

/** Prioridad de la capa: tapa la pausa y el menu, queda debajo de la tienda. */
const LAYER_PRIORITY = 30;

/** Fila de una cifra del resumen. */
function stat(id: string, label: string): [HTMLElement, HTMLElement] {
  const value = withId("strong", id, "gameover-value");
  const row = stack("gameover-stat", el("span", "gameover-label", label), value);
  return [row, value];
}

/**
 * Pantalla de fin de Run: las cifras de la partida, las monedas que quedan
 * guardadas, los records de la cuenta y las tres salidas. La escritura del
 * record es de Game.endRun: aca solo se lee, o el Game Over se auto-premiaria
 * una marca que todavia no cerro. Las teclas R (reiniciar), S (tienda) y M
 * (menu) se escuchan en captura para que el Input del juego no las repita.
 */
export class GameOverOverlay {
  private readonly root: HTMLElement;
  private readonly meta: MetaProgress;
  private readonly wave: HTMLElement;
  private readonly level: HTMLElement;
  private readonly kills: HTMLElement;
  private readonly coins: HTMLElement;
  private readonly total: HTMLElement;
  private readonly bestWave: HTMLElement;
  private readonly bestTime: HTMLElement;
  private actions: GameOverActions | null = null;
  private release: (() => void) | null = null;

  constructor(meta: MetaProgress) {
    this.meta = meta;
    const root = withId("div", "gameover", "overlay overlay--gameover");
    root.hidden = true;

    const [waveRow, wave] = stat("gameover-wave", "Oleada");
    const [levelRow, level] = stat("gameover-level", "Nivel");
    const [killsRow, kills] = stat("gameover-kills", "Bajas");
    const stats = stack("gameover-stats", waveRow, levelRow, killsRow);

    const coins = withId("strong", "gameover-coins", "gameover-value");
    const total = withId("strong", "gameover-total", "gameover-value");
    const bank = stack(
      "gameover-bank",
      stack("gameover-stat", el("span", "gameover-label", "Monedas del run"), coins),
      stack("gameover-stat gameover-stat--total", el("span", "gameover-label", "Total"), total),
    );

    const [bestWaveRow, bestWave] = stat("gameover-best-wave", "Mejor oleada");
    const [bestTimeRow, bestTime] = stat("gameover-best-time", "Mejor tiempo");
    const records = stack(
      "gameover-records",
      el("span", "gameover-label", "Record"),
      stack("gameover-records-row", bestWaveRow, bestTimeRow),
    );

    const restart = withId("button", "restart", "nd-button nd-button--primary");
    restart.type = "button";
    restart.textContent = "R · Reiniciar";
    restart.addEventListener("click", () => this.actions?.restart());
    const shop = withId("button", "gameover-shop", "nd-button");
    shop.type = "button";
    shop.textContent = "S · Tienda";
    shop.addEventListener("click", () => this.actions?.shop());
    const menu = withId("button", "gameover-menu", "nd-button nd-button--ghost");
    menu.type = "button";
    menu.textContent = "M · Menu";
    menu.addEventListener("click", () => this.actions?.menu());

    const panel = stack(
      "overlay-panel gameover-panel",
      el("p", "overlay-kicker", "Run terminado"),
      el("h2", "overlay-title", "Game Over"),
      stats,
      bank,
      records,
      stack("gameover-actions", restart, shop, menu),
      el("p", "overlay-hint", "R reinicia · S abre la tienda · M vuelve al menu"),
    );
    root.append(panel);
    mount(root);
    registerScreenLayer("gameover", "gameover", LAYER_PRIORITY);

    this.root = root;
    this.wave = wave;
    this.level = level;
    this.kills = kills;
    this.coins = coins;
    this.total = total;
    this.bestWave = bestWave;
    this.bestTime = bestTime;
    document.addEventListener(META_CHANGED_EVENT, this.syncTotal);
  }

  get visible(): boolean {
    return !this.root.hidden;
  }

  show(summary: RunSummary, actions: GameOverActions): void {
    this.actions = actions;
    setText(this.wave, String(summary.wave));
    setText(this.level, String(summary.level));
    setText(this.kills, String(summary.kills));
    setText(this.coins, "+" + summary.runCoins);
    setText(this.total, String(summary.totalCoins));
    this.syncRecords();
    this.root.hidden = false;
    refreshScreen();
    this.release?.();
    this.release = ownKeys((event) => this.handleKey(event));
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    this.actions = null;
    refreshScreen();
  }

  /** La tienda cambia el total mientras la pantalla sigue abierta. */
  private readonly syncTotal = (): void => {
    setText(this.total, String(this.meta.coins));
    this.syncRecords();
  };

  /** Los records son de la cuenta: se leen, nunca se escriben desde aca. */
  private syncRecords(): void {
    setText(this.bestWave, String(this.meta.bestWave));
    setText(this.bestTime, this.meta.bestTimeSec + " s");
  }

  private handleKey(event: KeyboardEvent): boolean {
    switch (event.key.toLowerCase()) {
      case "r":
        this.actions?.restart();
        return true;
      case "s":
        this.actions?.shop();
        return true;
      case "m":
        this.actions?.menu();
        return true;
      default:
        return false;
    }
  }
}
