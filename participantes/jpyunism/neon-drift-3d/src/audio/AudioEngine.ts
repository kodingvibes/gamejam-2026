import { AUDIO } from "../core/Constants";
import type { AudioController } from "../ui/SettingsOverlay";

/** Nivel de volumen en pasos de 0,05, como el slider. */
function clampLevel(value: number): number {
  return Math.min(1, Math.max(0, Math.round(value * 20) / 20));
}

/** Estado de fabrica: mitad de volumen general, sin silencio y con musica al nivel base. */
function defaultPrefs(): AudioPrefs {
  return { volume: 0.5, muted: false, musicVolume: DEFAULT_MUSIC_VOLUME, musicEnabled: true };
}

interface AudioPrefs {
  volume: number;
  muted: boolean;
  /** Volumen de la musica, relativo al nivel base que fija AUDIO. */
  musicVolume: number;
  /** La musica se puede apagar sin tocar los efectos. */
  musicEnabled: boolean;
}

/** Volumen de musica de fabrica: el nivel base del motor, sin recortar. */
const DEFAULT_MUSIC_VOLUME = 1;

/**
 * Musica del juego original mas efectos sintetizados con WebAudio.
 * La musica es un HTMLAudioElement por tema con cross-fade; los efectos se
 * sintetizan localmente, asi que no hay assets de sonido nuevos.
 */
export class AudioEngine implements AudioController {
  private context: AudioContext | null = null;
  private music: HTMLAudioElement | null = null;
  /** Toda pista viva: un cross-fade no puede dejar huerfanas sonando debajo. */
  private readonly active = new Set<HTMLAudioElement>();
  /** Un timer por pista: antes habia uno solo y el fade-in nuevo cancelaba el fade-out. */
  private readonly fades = new Map<HTMLAudioElement, number>();
  private trackIndex = 0;
  private volumeLevel: number;
  private mutedFlag: boolean;
  private musicVolumeLevel: number;
  private musicEnabledFlag: boolean;
  /** Ultimo tema pedido: se arranca recien cuando el navegador deja sonar. */
  private desiredTrack: string | null = null;
  /** El navegador todavia no dejo sonar: la pantalla lo avisa en vez de fingir. */
  private lockedFlag = true;
  /** Avisa a la interfaz cuando el audio pasa de bloqueado a sonando. */
  onLockChange: ((locked: boolean) => void) | null = null;
  private lastDamageAt = 0;
  /** Ultimo momento de cada senal nueva, para el gate de repeticion. */
  private lastCue: Record<string, number> = {};

  constructor() {
    const prefs = this.readPrefs();
    this.volumeLevel = prefs.volume;
    this.mutedFlag = prefs.muted;
    this.musicVolumeLevel = prefs.musicVolume;
    this.musicEnabledFlag = prefs.musicEnabled;
  }

  get volume(): number {
    return this.volumeLevel;
  }

  setVolume(value: number): void {
    this.volumeLevel = clampLevel(value);
    this.applyVolume();
    this.persist();
  }

  /** Volumen de la musica, independiente del general y de los efectos. */
  get musicVolume(): number {
    return this.musicVolumeLevel;
  }

  setMusicVolume(value: number): void {
    this.musicVolumeLevel = clampLevel(value);
    this.applyVolume();
    this.persist();
  }

  get musicEnabled(): boolean {
    return this.musicEnabledFlag;
  }

  /** Apagar la musica sin tocar los efectos; encenderla la devuelve donde estaba. */
  setMusicEnabled(enabled: boolean): void {
    if (this.musicEnabledFlag === enabled) return;
    this.musicEnabledFlag = enabled;
    if (!this.audibleMusic) {
      this.silence();
    } else if (this.desiredTrack) {
      this.crossFadeTo(this.desiredTrack);
    }
    this.persist();
  }

  /** Pistas vivas: el gate comprueba que nunca hay dos temas sonando a la vez. */
  get playingTracks(): number {
    return this.active.size;
  }

  /** Que pistas siguen vivas, con su volumen: instrumento del gate. */
  get playingUrls(): string {
    return [...this.active]
      .map((element) => (element.src.split("/").pop() ?? "?") + "@" + element.volume.toFixed(2) + (element.paused ? "(p)" : ""))
      .join(" | ");
  }

  /** Aplica el nivel a toda pista viva; una que este en pleno fade conserva su rampa. */
  private applyVolume(): void {
    const target = this.audibleMusic ? this.musicGain() : 0;
    for (const element of this.active) {
      if (this.fades.has(element)) continue;
      element.volume = target;
    }
  }

  /** Volumen real de la pista de musica: base del motor por los dos niveles. */
  private musicGain(): number {
    return AUDIO.musicVolume * this.musicVolumeLevel * this.volumeLevel * 2;
  }

  /** Hay musica sonando si nada la silencia y no esta apagada. */
  private get audibleMusic(): boolean {
    return !this.mutedFlag && this.musicEnabledFlag;
  }

  get muted(): boolean {
    return this.mutedFlag;
  }

  get isMuted(): boolean {
    return this.mutedFlag;
  }

  /** Bloqueado por la politica de autoplay: la interfaz lo usa para avisar. */
  get locked(): boolean {
    return this.lockedFlag;
  }

  /** Fuerza el estado de bloqueo: lo usa el gate para probar el aviso sin politica real. */
  markLocked(locked: boolean): void {
    this.setLocked(locked);
  }

  private setLocked(locked: boolean): void {
    if (this.lockedFlag === locked) return;
    this.lockedFlag = locked;
    this.onLockChange?.(locked);
  }

  /**
   * Intenta arrancar el audio. Los navegadores no dejan sonar antes de un gesto, asi que
   * esto se llama al cargar (por si la politica lo permite) y en cada gesto hasta lograrlo.
   */
  unlock(): void {
    try {
      if (!this.context) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctor) this.context = new Ctor();
      }
      if (this.context && this.context.state === "suspended") void this.context.resume();
      // El tema pudo crearse y quedar pausado por el bloqueo: se reintenta el play.
      if (this.music) {
        if (this.music.paused) void this.playElement(this.music);
        else this.setLocked(false);
        return;
      }
      if (this.desiredTrack) this.startMusic(false, this.desiredTrack);
    } catch {
      this.context = null;
    }
  }

  /** Reproduce una pista y marca el audio como desbloqueado si el navegador lo permite. */
  private async playElement(element: HTMLAudioElement): Promise<boolean> {
    try {
      await element.play();
      // Recien cuando suena entra al registro: "pista viva" no puede significar "creada".
      this.active.add(element);
      this.setLocked(false);
      return true;
    } catch {
      this.active.delete(element);
      return false;
    }
  }

  /** Tema de menu: unico y sin azar. */
  playMenu(): void {
    this.crossFadeTo(AUDIO.menuTrack);
  }

  /** Tema de batalla al azar por Run. */
  playBattle(): void {
    this.trackIndex = Math.floor(Math.random() * AUDIO.tracks.length);
    this.crossFadeTo(AUDIO.tracks[this.trackIndex]);
  }

  restartBattle(): void {
    this.trackIndex = (this.trackIndex + 1) % AUDIO.tracks.length;
    this.crossFadeTo(AUDIO.tracks[this.trackIndex]);
  }

  private crossFadeTo(url: string): void {
    this.desiredTrack = url;
    if (!this.audibleMusic || !this.context) return;
    try {
      const next = new Audio(url);
      next.loop = true;
      next.volume = 0;
      void this.playElement(next);
      this.music = next;
      // Todo lo que no sea la pista nueva se apaga y se pausa, sin excepciones.
      for (const element of [...this.active]) {
        if (element !== next) this.fadeOut(element);
      }
      this.fadeIn(next);
    } catch {
      this.music = null;
    }
  }

  private startMusic(silent: boolean, url?: string): void {
    if (this.music) return;
    try {
      const element = new Audio(url ?? AUDIO.tracks[this.trackIndex % AUDIO.tracks.length]);
      element.loop = true;
      element.volume = silent || !this.audibleMusic ? 0 : this.musicGain();
      void this.playElement(element);
      this.music = element;
    } catch {
      this.music = null;
    }
  }

  private fadeIn(element: HTMLAudioElement): void {
    const target = this.musicGain();
    this.animateVolume(element, element.volume, target, (done) => {
      if (!done) return;
    });
  }

  /** Apaga y pausa una pista al terminar su rampa; su timer es propio. */
  private fadeOut(element: HTMLAudioElement): void {
    this.animateVolume(element, element.volume, 0, (done) => {
      if (!done) return;
      element.pause();
      element.currentTime = 0;
      this.active.delete(element);
      if (this.music === element) this.music = null;
    });
  }

  private animateVolume(
    element: HTMLAudioElement,
    from: number,
    to: number,
    onDone: (completed: boolean) => void,
  ): void {
    const existing = this.fades.get(element);
    if (existing !== undefined) window.clearInterval(existing);
    const steps = Math.max(1, Math.round(AUDIO.crossFade * 30));
    let step = 0;
    const timer = window.setInterval(() => {
      step += 1;
      const t = step / steps;
      element.volume = Math.min(1, Math.max(0, from + (to - from) * t));
      if (step < steps) return;
      window.clearInterval(timer);
      this.fades.delete(element);
      onDone(true);
    }, 1000 / 30);
    this.fades.set(element, timer);
  }

  silence(): void {
    for (const timer of this.fades.values()) window.clearInterval(timer);
    this.fades.clear();
    for (const element of this.active) {
      element.pause();
      element.currentTime = 0;
    }
    this.active.clear();
    this.music = null;
  }

  toggleMute(): boolean {
    this.mutedFlag = !this.mutedFlag;
    if (!this.audibleMusic) {
      this.silence();
    } else if (this.desiredTrack) {
      this.silence();
      this.crossFadeTo(this.desiredTrack);
    }
    this.persist();
    return this.mutedFlag;
  }

  /** Blip del arma con el pitch que tiene cada una en el original. */
  weapon(id: string): void {
    const pitch = AUDIO.weaponPitch[id] ?? 600;
    this.tone(pitch, pitch * 0.35, id === "flame" ? 0.12 : 0.07, "square", 0.55);
  }

  hit(): void {
    this.tone(340, 240, 0.06, "triangle", 0.45);
  }

  kill(): void {
    this.tone(520, 70, 0.26, "sawtooth", 0.6);
  }

  coin(): void {
    this.tone(880, 1320, 0.08, "sine", 0.35);
  }

  levelUp(): void {
    this.tone(440, 880, 0.16, "sine", 0.5);
    this.tone(660, 1320, 0.18, "sine", 0.4, 0.12);
  }

  wave(): void {
    this.tone(300, 300, 0.1, "sine", 0.5);
    this.tone(450, 450, 0.12, "sine", 0.4, 0.11);
  }

  enemyShot(): void {
    this.tone(260, 200, 0.07, "sawtooth", 0.35);
  }

  /** El dano llega en golpes discretos: se limita igual para no saturar. */
  damage(): void {
    const now = performance.now();
    if (now - this.lastDamageAt < 90) return;
    this.lastDamageAt = now;
    this.tone(150, 90, 0.16, "sine", 0.7);
  }

  /** Rebote del proyectil contra un Pilar: chasquido agudo, decaimiento rapido. */
  ricochet(): void {
    if (!this.gate("ricochet", 45)) return;
    this.tone(2100, 980, 0.04, "square", 0.2);
    this.tone(3150, 1500, 0.03, "triangle", 0.14, 0.01);
  }

  /** Proyectil que muere contra cobertura: ruido apagado, mas grave que el rebote. */
  obstacle(): void {
    if (!this.gate("obstacle", 55)) return;
    this.noise(0.09, 0.5, "lowpass", 700, 180);
    this.tone(180, 90, 0.08, "triangle", 0.3, 0.005);
  }

  /** Esquiva: whoosh de ruido que baja, sin nota. */
  drift(): void {
    if (!this.gate("drift", 120)) return;
    this.noise(0.18, 0.45, "bandpass", 2600, 260);
  }

  /** Esquive al Limite: campanita de dos notas muy agudas y muy cortas. */
  nearMiss(): void {
    if (!this.gate("nearMiss", 140)) return;
    this.tone(1568, 1568, 0.06, "sine", 0.3);
    this.tone(2093, 2093, 0.07, "sine", 0.26, 0.055);
  }

  /** Hot-Swap: click metalico y una sexta ascendente corta. */
  hotSwap(): void {
    if (!this.gate("hotSwap", 120)) return;
    this.noise(0.03, 0.45, "highpass", 3200, 5200);
    this.tone(659, 1046, 0.09, "square", 0.24, 0.02);
  }

  /** Combustion: estallido con cuerpo grave y cola corta. */
  combustion(): void {
    if (!this.gate("combustion", 90)) return;
    this.noise(0.14, 0.7, "lowpass", 1400, 300);
    this.tone(130, 45, 0.26, "sine", 0.6, 0.01);
  }

  /** Arco en Cadena: chisporroteo electrico de barrido rapido. */
  arcChain(): void {
    if (!this.gate("arcChain", 70)) return;
    this.noise(0.07, 0.35, "highpass", 1800, 6000);
    this.tone(2400, 900, 0.05, "sawtooth", 0.16, 0.02);
    this.noise(0.05, 0.22, "highpass", 4000, 9000, 0.045);
  }

  /** Botin que no son Creditos: pop corto, distinto del de Moneda. */
  pickup(): void {
    if (!this.gate("pickup", 60)) return;
    this.tone(420, 780, 0.06, "triangle", 0.3);
    this.noise(0.02, 0.2, "bandpass", 900, 1800);
  }

  /** Capsula Overdrive: arpegio ascendente de tres notas. */
  overdrive(): void {
    if (!this.gate("overdrive", 200)) return;
    this.tone(523, 523, 0.07, "triangle", 0.34);
    this.tone(659, 659, 0.07, "triangle", 0.34, 0.07);
    this.tone(784, 784, 0.11, "triangle", 0.36, 0.14);
  }

  private tone(
    from: number,
    to: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
  ): void {
    if (this.mutedFlag || !this.context) return;
    try {
      const start = this.context.currentTime + delay;
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(to, 1), start + duration);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(AUDIO.sfxVolume * gain * this.volume * 2, start + 0.01);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(envelope);
      envelope.connect(this.context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch {
      /* sin audio disponible: el juego sigue */
    }
  }

  /**
   * Una senal puede pedirse varias veces en el mismo frame (rebotes, cadena):
   * se limita por clave igual que el dano, para no saturar.
   */
  private gate(key: string, minGap: number): boolean {
    const now = performance.now();
    if (now - (this.lastCue[key] ?? 0) < minGap) return false;
    this.lastCue[key] = now;
    return true;
  }

  /** Rafaga de ruido filtrado: la base de rebotes, cobertura, whoosh y chispazos. */
  private noise(
    duration: number,
    gain: number,
    filter: BiquadFilterType,
    from: number,
    to: number,
    delay = 0,
  ): void {
    if (this.mutedFlag || !this.context) return;
    try {
      const start = this.context.currentTime + delay;
      const frames = Math.max(1, Math.floor(this.context.sampleRate * duration));
      const buffer = this.context.createBuffer(1, frames, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
      const source = this.context.createBufferSource();
      const band = this.context.createBiquadFilter();
      const envelope = this.context.createGain();
      source.buffer = buffer;
      band.type = filter;
      band.frequency.setValueAtTime(Math.max(from, 30), start);
      band.frequency.exponentialRampToValueAtTime(Math.max(to, 30), start + duration);
      band.Q.value = 1.2;
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(AUDIO.sfxVolume * gain * this.volume * 2, start + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      source.connect(band);
      band.connect(envelope);
      envelope.connect(this.context.destination);
      source.start(start);
      source.stop(start + duration + 0.02);
    } catch {
      /* sin audio disponible: el juego sigue */
    }
  }

  private readPrefs(): AudioPrefs {
    try {
      const raw = window.localStorage.getItem(AUDIO.storageKey);
      if (!raw) return defaultPrefs();
      if (raw === "muted") return { ...defaultPrefs(), muted: true };
      if (raw === "on") return defaultPrefs();
      const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
      return {
        volume: typeof parsed.volume === "number" ? clampLevel(parsed.volume) : 0.5,
        muted: parsed.muted === true,
        // Un archivo viejo sin estos campos suena como antes: musica al nivel base y prendida.
        musicVolume:
          typeof parsed.musicVolume === "number" ? clampLevel(parsed.musicVolume) : DEFAULT_MUSIC_VOLUME,
        musicEnabled: parsed.musicEnabled !== false,
      };
    } catch {
      return defaultPrefs();
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(
        AUDIO.storageKey,
        JSON.stringify({
          volume: this.volume,
          muted: this.mutedFlag,
          musicVolume: this.musicVolumeLevel,
          musicEnabled: this.musicEnabledFlag,
        }),
      );
    } catch {
      /* almacenamiento no disponible */
    }
  }
}
