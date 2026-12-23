import type { PersistedBoardStateV1, StoredBoardStateV1 } from "./types";

/** The inline script in app.html reads the theme from the same key. */
const STORAGE_KEY = "lektionstavla.board.v1";

/** The board from the last visit, unchecked, or null. */
export function loadBoard(): StoredBoardStateV1 | null {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "null",
    ) as StoredBoardStateV1 | null;

    return stored?.version === 1 && Array.isArray(stored.widgets) ? stored : null;
  } catch (error) {
    console.warn("Failed to load saved board state", error);
    return null;
  }
}

let lastSaved: string | null = null;

/** False when the browser has no room, most likely because of large pictures. */
export function saveBoard(board: PersistedBoardStateV1): boolean {
  const serialized = JSON.stringify(board);
  if (serialized === lastSaved) return true;

  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
    lastSaved = serialized;
    return true;
  } catch (error) {
    console.warn("Failed to save board state", error);
    return false;
  }
}
