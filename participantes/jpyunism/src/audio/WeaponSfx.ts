import type Phaser from "phaser";
import { FX } from "../core/Constants";

/**
 * Procedurally synthesized weapon-shot and combat-cue sounds via Web Audio API,
 * routed through `scene.sound.destination` so mute and volume controls apply.
 */

type WebAudioManager = {
  context: AudioContext;
  destination: AudioNode;
};

export type CombatAudioCue =
  | "hit"
  | "kill"
  | "ricochet"
  | "obstacle"
  | "drift"
  | "nearMiss"
  | "hotSwap"
  | "combustion"
  | "arcChain"
  | "pickup"
  | "overdrive";

const WEAPON_KEY_ALIASES: Record<string, string> = {
  PlasmaGun: "PlasmaGun",
  Plasma: "PlasmaGun",
  PulseRifle: "PulseRifle",
  Pulse: "PulseRifle",
  GrenadeLauncher: "GrenadeLauncher",
  Grenade: "GrenadeLauncher",
  Granada: "GrenadeLauncher",
  Flamethrower: "Flamethrower",
  Lanzallamas: "Flamethrower",
  ElectricBeam: "ElectricBeam",
  Electric: "ElectricBeam",
  "Eléctrico": "ElectricBeam",
};

/** Pitch (Hz) per canonical weapon key. */
const PITCH: Record<string, number> = {
  PlasmaGun: 520,
  PulseRifle: 880,
  GrenadeLauncher: 200,
  Flamethrower: 160,
  ElectricBeam: 1100,
};

const DEFAULT_PITCH = 480;
let lastElectricSfxAtMs = -Infinity;
let lastCueSfxAtMs = -Infinity;

/** Resolves any WeaponId or localized display name to its canonical pitch in Hz. */
export function resolveWeaponPitch(weaponKeyOrName: string): number {
  const canonical = WEAPON_KEY_ALIASES[weaponKeyOrName] ?? weaponKeyOrName;
  return PITCH[canonical] ?? DEFAULT_PITCH;
}

/** Returns true when the key refers to the continuous electric beam weapon. */
export function isElectricWeaponKey(weaponKeyOrName: string): boolean {
  return (WEAPON_KEY_ALIASES[weaponKeyOrName] ?? weaponKeyOrName) === "ElectricBeam";
}

/** Applies symmetric pitch variation `±jitter` given `randomUnit` in [0, 1]. */
export function applyPitchJitter(
  baseHz: number,
  randomUnit: number,
  jitter: number = FX.SFX_PITCH_JITTER,
): number {
  const clamped = Math.max(0, Math.min(1, randomUnit));
  return baseHz * (1 + (clamped * 2 - 1) * jitter);
}

/**
 * Play a short synthesized blip for the given weapon ID or name. Safe to call
 * every frame (e.g. ElectricBeam) — throttled and pitch-varied.
 */
export function playWeaponSfx(
  scene: Phaser.Scene,
  weaponKeyOrName: string,
): void {
  const sound = scene.sound as unknown as WebAudioManager;
  if (!sound.context || !sound.destination) {
    return;
  }
  const ctx = sound.context;
  if (ctx.state !== "running") {
    return;
  }

  const nowMs = ctx.currentTime * 1000;
  const electric = isElectricWeaponKey(weaponKeyOrName);
  if (electric) {
    if (nowMs < lastElectricSfxAtMs) {
      lastElectricSfxAtMs = -Infinity;
    }
    if (nowMs - lastElectricSfxAtMs < FX.ELECTRIC_SFX_MIN_INTERVAL_MS) {
      return;
    }
    lastElectricSfxAtMs = nowMs;
  }

  const canonical = WEAPON_KEY_ALIASES[weaponKeyOrName] ?? weaponKeyOrName;
  const baseFreq = resolveWeaponPitch(canonical);
  const freq = applyPitchJitter(baseFreq, Math.random(), FX.SFX_PITCH_JITTER);
  const duration = canonical === "Flamethrower" ? 0.12 : 0.07;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = canonical === "GrenadeLauncher" ? "sawtooth" : "square";
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(
    freq * 0.6,
    ctx.currentTime + duration,
  );

  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

  osc.connect(gain);
  gain.connect(sound.destination);

  osc.start();
  osc.stop(ctx.currentTime + duration + 0.02);
}

const CUE_PRESETS: Record<
  CombatAudioCue,
  { startHz: number; endHz: number; durationSec: number; peakGain: number; type: OscillatorType }
> = {
  hit: { startHz: 340, endHz: 180, durationSec: 0.04, peakGain: 0.08, type: "triangle" },
  kill: { startHz: 460, endHz: 780, durationSec: 0.07, peakGain: 0.12, type: "triangle" },
  ricochet: { startHz: 960, endHz: 1320, durationSec: 0.055, peakGain: 0.1, type: "sine" },
  obstacle: { startHz: 190, endHz: 110, durationSec: 0.04, peakGain: 0.07, type: "triangle" },
  drift: { startHz: 280, endHz: 620, durationSec: 0.07, peakGain: 0.11, type: "sine" },
  nearMiss: { startHz: 740, endHz: 1240, durationSec: 0.085, peakGain: 0.13, type: "triangle" },
  hotSwap: { startHz: 560, endHz: 940, durationSec: 0.06, peakGain: 0.11, type: "triangle" },
  combustion: { startHz: 220, endHz: 95, durationSec: 0.11, peakGain: 0.14, type: "sawtooth" },
  arcChain: { startHz: 1180, endHz: 1620, durationSec: 0.06, peakGain: 0.1, type: "sine" },
  pickup: { startHz: 760, endHz: 1120, durationSec: 0.045, peakGain: 0.08, type: "sine" },
  overdrive: { startHz: 420, endHz: 1260, durationSec: 0.12, peakGain: 0.14, type: "triangle" },
};

/**
 * Plays a short, rate-limited combat feedback sound (hit, kill, ricochet,
 * wall block, drift dash, near-miss).
 */
export function playCombatCue(scene: Phaser.Scene, cue: CombatAudioCue): void {
  const sound = scene.sound as unknown as WebAudioManager;
  if (!sound.context || !sound.destination) {
    return;
  }
  const ctx = sound.context;
  if (ctx.state !== "running") {
    return;
  }

  const nowMs = ctx.currentTime * 1000;
  const isPlayerMobilityCue =
    cue === "drift" ||
    cue === "nearMiss" ||
    cue === "hotSwap" ||
    cue === "overdrive";
  if (!isPlayerMobilityCue) {
    if (nowMs < lastCueSfxAtMs) {
      lastCueSfxAtMs = -Infinity;
    }
    if (nowMs - lastCueSfxAtMs < FX.COMBAT_CUE_MIN_INTERVAL_MS) {
      return;
    }
    lastCueSfxAtMs = nowMs;
  }

  const preset = CUE_PRESETS[cue];
  const startFreq = applyPitchJitter(preset.startHz, Math.random(), FX.SFX_PITCH_JITTER);
  const endFreq = applyPitchJitter(preset.endHz, Math.random(), FX.SFX_PITCH_JITTER);

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = preset.type;
  osc.frequency.setValueAtTime(startFreq, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(
    Math.max(40, endFreq),
    ctx.currentTime + preset.durationSec,
  );

  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(preset.peakGain, ctx.currentTime + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + preset.durationSec);

  osc.connect(gain);
  gain.connect(sound.destination);

  osc.start();
  osc.stop(ctx.currentTime + preset.durationSec + 0.015);
}
