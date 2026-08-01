/**
 * Missing-value conventions.
 *
 * Datasets disagree about how absence is written down: blanks, `NA`, `N/A`,
 * `.` (SAS), `-99` (legacy epidemiology), `999`, `Unknown`. Treating a sentinel
 * like `-99` as a real measurement silently corrupts every downstream summary,
 * so detection happens once, up front, and is reported to the reviewer.
 */

/** Tokens always treated as missing, regardless of column. */
export const UNIVERSAL_MISSING_TOKENS = [
  "",
  ".",
  "na",
  "n/a",
  "n.a.",
  "nan",
  "null",
  "nil",
  "none",
  "missing",
  "unknown",
  "not reported",
  "not available",
  "#n/a",
  "-",
  "--",
];

/**
 * Numeric sentinels that only count as missing when they sit far outside the
 * rest of the column's distribution.
 */
export const NUMERIC_SENTINELS = ["-99", "-999", "-9999", "999", "9999", "-1"];

export function isUniversalMissing(value: string): boolean {
  return UNIVERSAL_MISSING_TOKENS.includes(value.trim().toLowerCase());
}

export interface MissingnessAnalysis {
  /** Distinct raw tokens judged to be missing, in first-seen order. */
  tokens: string[];
  missingCount: number;
  missingRate: number;
  /** Values that survived as real observations. */
  present: string[];
  /** Sentinels found, for reporting: `-99` used as missing in 12 rows. */
  sentinels: { token: string; count: number }[];
}

/**
 * Splits a raw column into present values and missing tokens.
 *
 * A numeric sentinel is only accepted as missing when the surrounding values are
 * numeric and the sentinel is a clear outlier — otherwise a legitimate `-1`
 * measurement would be discarded.
 */
export function analyzeMissingness(values: readonly string[]): MissingnessAnalysis {
  const tokens: string[] = [];
  const seenTokens = new Set<string>();
  const present: string[] = [];
  const sentinelCounts = new Map<string, number>();

  const addToken = (raw: string) => {
    const key = raw.trim();
    if (!seenTokens.has(key)) {
      seenTokens.add(key);
      tokens.push(key);
    }
  };

  const candidates: string[] = [];
  for (const value of values) {
    if (isUniversalMissing(value)) {
      addToken(value);
      continue;
    }
    candidates.push(value);
  }

  const sentinels = detectNumericSentinels(candidates);

  for (const value of candidates) {
    const trimmed = value.trim();
    if (sentinels.has(trimmed)) {
      addToken(trimmed);
      sentinelCounts.set(trimmed, (sentinelCounts.get(trimmed) ?? 0) + 1);
      continue;
    }
    present.push(value);
  }

  const missingCount = values.length - present.length;

  return {
    tokens,
    missingCount,
    missingRate: values.length === 0 ? 0 : missingCount / values.length,
    present,
    sentinels: [...sentinelCounts.entries()].map(([token, count]) => ({ token, count })),
  };
}

function detectNumericSentinels(values: readonly string[]): Set<string> {
  const found = new Set<string>();
  const numbers: number[] = [];
  const sentinelHits = new Map<string, number>();

  for (const value of values) {
    const trimmed = value.trim();
    const parsed = Number(trimmed);
    if (trimmed === "" || !Number.isFinite(parsed)) continue;
    if (NUMERIC_SENTINELS.includes(trimmed)) {
      sentinelHits.set(trimmed, (sentinelHits.get(trimmed) ?? 0) + 1);
    } else {
      numbers.push(parsed);
    }
  }

  // Without enough real observations there is no distribution to compare to.
  if (numbers.length < 5 || sentinelHits.size === 0) return found;

  const sorted = [...numbers].sort((a, b) => a - b);
  const low = sorted[0] ?? 0;
  const high = sorted[sorted.length - 1] ?? 0;
  const spread = Math.max(high - low, 1);

  for (const [token] of sentinelHits) {
    const parsed = Number(token);
    // Accept the sentinel when it sits at least one full spread away from the
    // observed range on either side.
    if (parsed < low - spread || parsed > high + spread) found.add(token);
  }

  return found;
}
