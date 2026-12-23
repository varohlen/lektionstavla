import { clamp } from "./geometry";

/** Choices for this browser. Not part of the board, so they are never shared. */
export type Preferences = {
  soundEnabled: boolean;
  /** 0–1 */
  soundVolume: number;
};

const STORAGE_KEY = "lektionstavla.settings.v1";

export const defaultPreferences: Preferences = { soundEnabled: true, soundVolume: 0.7 };

export function parsePreferences(raw: string | null): Preferences {
  if (!raw) return { ...defaultPreferences };

  try {
    const stored = JSON.parse(raw) as Partial<Preferences> | null;

    return {
      soundEnabled:
        typeof stored?.soundEnabled === "boolean"
          ? stored.soundEnabled
          : defaultPreferences.soundEnabled,
      soundVolume:
        typeof stored?.soundVolume === "number"
          ? clamp(stored.soundVolume, 0, 1)
          : defaultPreferences.soundVolume,
    };
  } catch {
    return { ...defaultPreferences };
  }
}

export function loadPreferences(): Preferences {
  try {
    return parsePreferences(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return { ...defaultPreferences };
  }
}

export function savePreferences(preferences: Preferences) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch (error) {
    console.warn("Failed to save settings", error);
  }
}
