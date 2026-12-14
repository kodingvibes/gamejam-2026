import { afterEach, describe, expect, it, vi } from "vitest";
import { loadSettings, saveSettings } from "../../src/systems/SettingsStore";

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

function storageWith(value: string | null): StorageLike {
  return {
    getItem: () => value,
    setItem: () => undefined,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("settings store", () => {
  it("defaults screen shake on when nothing is stored", () => {
    expect(loadSettings(storageWith(null)).screenShake).toBe(true);
  });

  it("defaults screen shake off when the OS asks for reduced motion", () => {
    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: true }),
    });
    expect(loadSettings(storageWith(null)).screenShake).toBe(false);
  });

  it("honors an explicitly saved false value", () => {
    expect(
      loadSettings(storageWith(JSON.stringify({ screenShake: false }))).screenShake,
    ).toBe(false);
  });

  it("falls back when the stored JSON is malformed", () => {
    expect(loadSettings(storageWith("{not json")).screenShake).toBe(true);
  });

  it("falls back when the stored property has the wrong type", () => {
    expect(
      loadSettings(storageWith(JSON.stringify({ screenShake: "no" }))).screenShake,
    ).toBe(true);
  });

  it("survives a storage read that throws", () => {
    const storage: StorageLike = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
    };
    expect(() => loadSettings(storage)).not.toThrow();
    expect(loadSettings(storage).screenShake).toBe(true);
  });

  it("survives a storage write that throws", () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(() => saveSettings({ screenShake: false }, storage)).not.toThrow();
  });

  it("writes the documented storage key", () => {
    const setItem = vi.fn();
    saveSettings(
      { screenShake: false },
      { getItem: () => null, setItem },
    );
    expect(setItem).toHaveBeenCalledWith(
      "neon-drift:settings",
      JSON.stringify({ screenShake: false }),
    );
  });
});
