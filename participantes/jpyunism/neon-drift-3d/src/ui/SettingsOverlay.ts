import "./ui.css";
import "./lang.css";
import type { ControlSettings } from "../store/ControlSettings";
import { el, mount, ownKeys, setText, stack, withId } from "./dom";
import { getLang, onLangChange, setLang, t } from "./i18n";
import type { Lang } from "./i18n";

/** Pasos del slider de volumen: el AudioController redondea a 0.05. */
const VOLUME_STEP = 0.05;

/** Contrato que implementa AudioEngine: volumen general, silencio y la musica aparte. */
export interface AudioController {
  get volume(): number;
  setVolume(value: number): void;
  get muted(): boolean;
  toggleMute(): boolean;
  /** Volumen de la musica, relativo al nivel base del motor. */
  get musicVolume(): number;
  setMusicVolume(value: number): void;
  get musicEnabled(): boolean;
  setMusicEnabled(enabled: boolean): void;
}

/** Las ayudas que el jugador puede apagar desde aca. */
type ToggleKey = "autoFire" | "aimAssist" | "threatArrows" | "screenShake";

/** Lista de teclas completa: el menu solo decia las mas obvias. */
const KEY_ROWS: readonly string[] = [
  "WASD o flechas · mover",
  "Mouse · apuntar",
  "Click · disparar (con auto-fire apagado)",
  "Espacio · esquivar",
  "Q · cambiar de arma",
  "M · silencio    R · reiniciar desde Game Over",
  "ESC · pausa",
];

/**
 * Ajustes: audio y ayudas de control. No reclama pantalla: se abre encima del menu o de la
 * pausa y el dataset.screen sigue siendo el de la capa de abajo.
 *
 * Las ayudas viven en ControlSettings, que persiste: apagar el auto-fire o las flechas de
 * amenaza no es una decision de una sesion.
 */
export class SettingsOverlay {
  private readonly root: HTMLElement;
  private readonly audio: AudioController;
  private readonly controls: ControlSettings;
  private readonly volume: HTMLInputElement;
  private readonly volumeValue: HTMLElement;
  private readonly mute: HTMLButtonElement;
  private readonly musicToggle: HTMLButtonElement;
  private readonly musicRange: HTMLInputElement;
  private readonly musicValue: HTMLElement;
  private readonly toggles: { button: HTMLButtonElement; key: ToggleKey }[] = [];
  private readonly langLabel: HTMLElement;
  private readonly langHint: HTMLElement;
  private readonly langButtons: { button: HTMLButtonElement; lang: Lang }[] = [];
  private onClose: (() => void) | null = null;
  private release: (() => void) | null = null;

  constructor(audio: AudioController, controls: ControlSettings) {
    this.audio = audio;
    this.controls = controls;
    const root = withId("div", "settings", "overlay overlay--settings");
    root.hidden = true;

    const volume = withId("input", "settings-volume", "settings-range");
    volume.type = "range";
    volume.min = "0";
    volume.max = "1";
    volume.step = String(VOLUME_STEP);
    volume.value = String(audio.volume);
    volume.addEventListener("input", () => this.applyVolume());
    const volumeValue = el("span", "settings-value");

    const mute = withId("button", "settings-mute", "nd-button settings-mute");
    mute.type = "button";
    mute.addEventListener("click", () => this.toggleMute());

    // La musica tiene su propio encendido y su propio volumen: apagarla para oir los
    // efectos no es lo mismo que silenciar el juego.
    const musicToggle = withId("button", "settings-music", "nd-button settings-mute");
    musicToggle.type = "button";
    musicToggle.addEventListener("click", () => {
      this.audio.setMusicEnabled(!this.audio.musicEnabled);
      this.syncMusic();
    });

    const musicRange = withId("input", "settings-music-volume", "settings-range");
    musicRange.type = "range";
    musicRange.min = "0";
    musicRange.max = "1";
    musicRange.step = String(VOLUME_STEP);
    musicRange.value = String(audio.musicVolume);
    musicRange.addEventListener("input", () => this.applyMusicVolume());
    const musicValue = el("span", "settings-value");

    // Idioma: el switch vive aca y en el Menu, y la eleccion se persiste con el resto.
    const langLabel = el("span", "settings-label", t("settings.lang"));
    const langSwitch = stack(
      "lang-switch",
      this.buildLangButton("settings-lang-es", "es", "ES", t("settings.lang.es")),
      this.buildLangButton("settings-lang-en", "en", "EN", t("settings.lang.en")),
    );
    const langHint = el("p", "overlay-hint", t("settings.lang.hint"));
    const langBlock = stack(
      "settings-lang-block",
      stack("settings-row settings-row--lang", langLabel, langSwitch),
      langHint,
    );

    const autoFire = this.buildToggle("settings-autofire", "Auto-fire", "autoFire");
    const assist = this.buildToggle("settings-assist", "Asistencia de apuntado", "aimAssist");
    const arrows = this.buildToggle("settings-threats", "Flechas de amenaza", "threatArrows");
    // Sacudida y hit-stop comparten interruptor: juntos son el mismo gesto de impacto.
    const shake = this.buildToggle("settings-shake", "Sacudida de camara", "screenShake");

    const close = withId("button", "settings-close", "nd-button nd-button--ghost");
    close.type = "button";
    close.textContent = "Volver";
    close.addEventListener("click", () => this.close());

    const keys = stack("settings-keys");
    keys.append(el("p", "settings-subtitle", "Controles"));
    for (const row of KEY_ROWS) keys.append(el("p", "overlay-hint", row));

    const panel = stack(
      "overlay-panel settings-panel",
      el("h2", "overlay-title", "Ajustes"),
      langBlock,
      stack("settings-row", el("span", "settings-label", "Volumen"), volume, volumeValue),
      stack("settings-row", el("span", "settings-label", "Sonido"), mute),
      stack("settings-row", el("span", "settings-label", "Musica"), musicToggle),
      stack("settings-row", el("span", "settings-label", "Vol. musica"), musicRange, musicValue),
      stack("settings-row", el("span", "settings-label", "Auto-fire"), autoFire),
      stack("settings-row", el("span", "settings-label", "Asistencia"), assist),
      stack("settings-row", el("span", "settings-label", "Amenazas"), arrows),
      stack("settings-row", el("span", "settings-label", "Sacudida"), shake),
      keys,
      stack("settings-foot", close, el("p", "overlay-hint", "ESC vuelve")),
    );
    root.append(panel);
    mount(root);

    this.root = root;
    this.volume = volume;
    this.volumeValue = volumeValue;
    this.mute = mute;
    this.musicToggle = musicToggle;
    this.musicRange = musicRange;
    this.musicValue = musicValue;
    this.langLabel = langLabel;
    this.langHint = langHint;
    this.syncLang();
    // Un cambio de idioma desde cualquier lado re-renderiza esta capa, este o no visible.
    onLangChange(() => this.syncLang());
  }

  show(onClose?: () => void): void {
    this.onClose = onClose ?? null;
    this.volume.value = String(this.audio.volume);
    this.syncVolumeLabel();
    this.syncMute();
    this.syncMusic();
    this.syncMusicVolume();
    this.syncToggles();
    this.syncLang();
    this.root.hidden = false;
    this.release?.();
    this.release = ownKeys((event) => {
      if (event.key !== "Escape") return false;
      this.close();
      return true;
    });
    this.volume.focus();
  }

  hide(): void {
    this.root.hidden = true;
    this.release?.();
    this.release = null;
    this.onClose = null;
  }

  /** Un boton que alterna una ayuda y la persiste. */
  private buildToggle(id: string, label: string, key: ToggleKey): HTMLButtonElement {
    const button = withId("button", id, "nd-button settings-mute");
    button.type = "button";
    button.title = label;
    button.addEventListener("click", () => {
      this.controls.set(key, !this.controls.current[key]);
      this.syncToggles();
    });
    this.toggles.push({ button, key });
    return button;
  }

  private syncToggles(): void {
    for (const { button, key } of this.toggles) {
      const on = this.controls.current[key];
      setText(button, on ? "On" : "Off");
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.classList.toggle("is-muted", !on);
    }
  }

  /** Un boton ES o EN: llama a setLang y la copia de la fila se sincroniza sola. */
  private buildLangButton(id: string, lang: Lang, label: string, name: string): HTMLButtonElement {
    const button = withId("button", id, "lang-button");
    button.type = "button";
    button.textContent = label;
    button.title = name;
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => setLang(lang));
    this.langButtons.push({ button, lang });
    return button;
  }

  /** Marca el idioma activo y traduce la copia propia de la fila. */
  private syncLang(): void {
    const active = getLang();
    for (const entry of this.langButtons) {
      const chosen = entry.lang === active;
      entry.button.classList.toggle("is-active", chosen);
      entry.button.setAttribute("aria-pressed", chosen ? "true" : "false");
    }
    setText(this.langLabel, t("settings.lang"));
    setText(this.langHint, t("settings.lang.hint"));
  }

  private close(): void {
    const onClose = this.onClose;
    this.hide();
    onClose?.();
  }

  private applyVolume(): void {
    this.audio.setVolume(Number.parseFloat(this.volume.value));
    this.syncVolumeLabel();
  }

  private syncVolumeLabel(): void {
    const percent = Math.round(this.audio.volume * 100);
    setText(this.volumeValue, percent + "%");
    this.volume.setAttribute("aria-valuetext", percent + "%");
  }

  private applyMusicVolume(): void {
    this.audio.setMusicVolume(Number.parseFloat(this.musicRange.value));
    this.syncMusicVolumeLabel();
  }

  private syncMusicVolume(): void {
    this.musicRange.value = String(this.audio.musicVolume);
    this.syncMusicVolumeLabel();
  }

  private syncMusicVolumeLabel(): void {
    const percent = Math.round(this.audio.musicVolume * 100);
    setText(this.musicValue, percent + "%");
    this.musicRange.setAttribute("aria-valuetext", percent + "%");
  }

  private syncMusic(): void {
    const on = this.audio.musicEnabled;
    setText(this.musicToggle, on ? "On" : "Off");
    this.musicToggle.setAttribute("aria-pressed", on ? "true" : "false");
    this.musicToggle.classList.toggle("is-muted", !on);
  }

  private toggleMute(): void {
    this.audio.toggleMute();
    this.syncMute();
  }

  private syncMute(): void {
    const muted = this.audio.muted;
    setText(this.mute, muted ? "Sonido off" : "Sonido on");
    this.mute.setAttribute("aria-pressed", muted ? "true" : "false");
    this.mute.classList.toggle("is-muted", muted);
  }
}
