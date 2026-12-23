/** Drawing names and making groups. `random` returns 0–1 like `Math.random`. */
type Random = () => number;

/**
 * One name per line. Commas only separate names written on a single line, since
 * class lists often read "Andersson, Alva".
 */
export function parseNames(list: string | undefined): string[] {
  const text = (list ?? "").trim();

  return text
    .split(/[\r\n]/.test(text) ? /[\r\n]+/ : /[;,]/)
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
}

export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result;
}

/**
 * Draws from the names left in the round. A new round starts when they are
 * out, and never with the name that was just drawn.
 */
export function drawName(
  names: string[],
  remaining: string[] | undefined,
  previous: string | undefined,
  random: Random = Math.random,
): { name: string; remaining: string[] } | null {
  if (names.length === 0) return null;

  const pool = remaining?.length ? remaining : names;
  const others = remaining?.length ? pool : pool.filter((name) => name !== previous);
  const candidates = others.length > 0 ? others : pool;
  const name = candidates[Math.floor(random() * candidates.length)];
  const index = pool.indexOf(name);

  return { name, remaining: pool.filter((_, i) => i !== index) };
}

/**
 * Even groups: sizes differ by one at most. With `size`, no group is larger
 * than `number`.
 */
export function makeGroups(
  names: string[],
  mode: "count" | "size",
  number: number,
  random: Random = Math.random,
): string[][] {
  if (names.length === 0) return [];

  const wanted = mode === "count" ? number : Math.ceil(names.length / Math.max(1, number));
  const count = Math.max(1, Math.min(names.length, Math.floor(wanted)));
  const groups: string[][] = Array.from({ length: count }, () => []);

  shuffle(names, random).forEach((name, i) => groups[i % count].push(name));

  return groups;
}
