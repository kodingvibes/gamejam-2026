import { AUDIO } from "../core/Constants";
import type { AudioController } from "../ui/SettingsOverlay";

interface AudioPrefs {
  volume: number;
  muted: boolean;
}

/**
 * Musica del juego original mas efectos sintetizados con WebAudio.
 * La musica es un HTMLAudioElement por tema con cross-fade; los efectos se
 * sintetizan localmente, asi que no hay assets de sonido nuevos.
 */
export class AudioEngine implements AudioController {
  private context: AudioContext | null = null;
  private music: HTMLAudioElement | null = null;
  private fading: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private trackIndex = 0;
  private volumeLevel: number;
  private mutedFlag: boolean;
  /** Ultimo tema pedido: se arranca recien cuando el navegador deja sonar. */
  private desiredTrack: string | null = null;
  private lastDamageAt = 0;

  constructor() {
    const prefs = this.readPrefs();
    this.volumeLevel = prefs.volume;
    this.mutedFlag = prefs.muted;
  }

  get volume(): number {
    return this.volumeLevel;
  }

  setVolume(value: number): void {
    this.volumeLevel = Math.min(1, Math.max(0, Math.round(value * 20) / 20));
    if (this.music) this.music.volume = this.mutedFlag ? 0 : AUDIO.musicVolume * this.volumeLevel * 2;
    this.persist();
  }

  get muted(): boolean {
    return this.mutedFlag;
  }

  get isMuted(): boolean {
    return this.mutedFlag;
  }

  /** Los navegadores no dejan sonar antes de un gesto: se llama al primero. */
  unlock(): void {
    try {
      if (!this.context) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctor) this.context = new Ctor();
      }
      if (this.context && this.context.state === "suspended") void this.context.resume();
      if (!this.music && this.desiredTrack) this.startMusic(false, this.desiredTrack);
    } catch {
      this.context = null;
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
    if (this.mutedFlag || !this.context) return;
    try {
      const next = new Audio(url);
      next.loop = true;
      next.volume = 0;
      void next.play().catch(() => undefined);
      this.fadeOutCurrent();
      this.music = next;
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
      element.volume = silent ? 0 : AUDIO.musicVolume * this.volume * 2;
      void element.play().catch(() => undefined);
      this.music = element;
    } catch {
      this.music = null;
    }
  }

  private fadeIn(element: HTMLAudioElement): void {
    const target = AUDIO.musicVolume * this.volume * 2;
    this.animateVolume(element, element.volume, target, (done) => {
      if (!done) return;
    });
  }

  private fadeOutCurrent(): void {
    if (!this.music) return;
    const previous = this.music;
    this.fading = previous;
    this.animateVolume(previous, previous.volume, 0, (done) => {
      if (!done) return;
      previous.pause();
      if (this.fading === previous) this.fading = null;
    });
  }

  private animateVolume(
    element: HTMLAudioElement,
    from: number,
    to: number,
    onDone: (completed: boolean) => void,
  ): void {
    if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
    const steps = Math.max(1, Math.round(AUDIO.crossFade * 30));
    let step = 0;
    this.fadeTimer = window.setInterval(() => {
      step += 1;
      const t = step / steps;
      element.volume = Math.min(1, Math.max(0, from + (to - from) * t));
      if (step < steps) return;
      if (this.fadeTimer !== null) window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
      onDone(true);
    }, 1000 / 30);
  }

  silence(): void {
    if (this.music) {
      this.music.pause();
      this.music = null;
    }
    if (this.fading) {
      this.fading.pause();
      this.fading = null;
    }
  }

  toggleMute(): boolean {
    this.mutedFlag = !this.mutedFlag;
    if (this.mutedFlag) {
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

  private readPrefs(): AudioPrefs {
    try {
      const raw = window.localStorage.getItem(AUDIO.storageKey);
      if (!raw) return { volume: 0.5, muted: false };
      if (raw === "muted") return { volume: 0.5, muted: true };
      if (raw === "on") return { volume: 0.5, muted: false };
      const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
      return {
        volume: typeof parsed.volume === "number" ? Math.min(1, Math.max(0, parsed.volume)) : 0.5,
        muted: parsed.muted === true,
      };
    } catch {
      return { volume: 0.5, muted: false };
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(AUDIO.storageKey, JSON.stringify({ volume: this.volume, muted: this.mutedFlag }));
    } catch {
      /* almacenamiento no disponible */
    }
  }
}
