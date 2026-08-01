/**
 * String and set similarity primitives used by the mapping scorer.
 *
 * All functions are pure and return values in the range 0..1 so that the
 * weighted evidence model in `scoreMapping` stays easy to reason about.
 */

/** Levenshtein edit distance between two strings. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        (current[j - 1] ?? 0) + 1,
        (previous[j] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost,
      );
    }
    previous = current;
  }

  return previous[b.length] ?? 0;
}

/** Normalised edit similarity: 1 for identical strings, 0 for fully different. */
export function editSimilarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  if (longest === 0) return 1;
  return 1 - editDistance(a, b) / longest;
}

/** Jaccard index over two token sets. */
export function jaccard(a: readonly string[], b: readonly string[]): number {
  const left = new Set(a);
  const right = new Set(b);
  if (left.size === 0 && right.size === 0) return 1;
  let intersection = 0;
  for (const token of left) if (right.has(token)) intersection += 1;
  const union = left.size + right.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/** Share of the smaller token set that appears in the larger one. */
export function containment(a: readonly string[], b: readonly string[]): number {
  const left = new Set(a);
  const right = new Set(b);
  const smaller = left.size <= right.size ? left : right;
  const larger = left.size <= right.size ? right : left;
  if (smaller.size === 0) return 0;
  let hits = 0;
  for (const token of smaller) if (larger.has(token)) hits += 1;
  return hits / smaller.size;
}

/**
 * Overlap of two numeric intervals as a share of their union — a cheap proxy
 * for "do these two columns describe the same measurement scale?".
 */
export function rangeOverlap(
  a: { min: number; max: number },
  b: { min: number; max: number },
): number {
  const low = Math.max(a.min, b.min);
  const high = Math.min(a.max, b.max);
  const intersection = Math.max(0, high - low);
  const union = Math.max(a.max, b.max) - Math.min(a.min, b.min);
  if (union <= 0) return intersection === 0 ? 1 : 0;
  return intersection / union;
}

/** Clamps a value into the 0..1 range. */
export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}
