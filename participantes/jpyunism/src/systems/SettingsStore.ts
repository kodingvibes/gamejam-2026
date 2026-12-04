import { SETTINGS } from "../core/Constants";

export interface GameSettings {
  screenShake: boolean;
}

export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Reads browser storage without letting privacy/quota failures escape. */
function browserStorage(): SettingsStorage | undefined {
  try {
    if (typeof window === "undefined") {
      return undefined;
    }
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function prefersReducedMotion(): boolean {
  try {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function defaultSettings(): GameSettings {
  return {
    screenShake: prefersReducedMotion()
      ? false
      : SETTINGS.DEFAULT_SCREEN_SHAKE,
  };
}

export function loadSettings(storage?: SettingsStorage): GameSettings {
  const fallback = defaultSettings();
  const target = storage ?? browserStorage();
  if (!target) {
    return fallback;
  }

  try {
    const raw = target.getItem(SETTINGS.STORAGE_KEY);
    if (raw === null) {
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return fallback;
    }
    const screenShake = (parsed as { screenShake?: unknown }).screenShake;
    if (typeof screenShake !== "boolean") {
      return fallback;
    }
    return { screenShake };
  } catch {
    return fallback;
  }
}

export function saveSettings(
  settings: GameSettings,
  storage?: SettingsStorage,
): void {
  const target = storage ?? browserStorage();
  if (!target) {
    return;
  }
  try {
    target.setItem(SETTINGS.STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be disabled or full; game settings remain in-memory.
  }
}
