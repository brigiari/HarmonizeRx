/**
 * Date-format detection and normalisation.
 *
 * Study exports rarely agree on date layout: one site emits ISO 8601, another
 * emits US month-first slashes, and SAS-derived extracts emit `12-MAR-2021`.
 * Detection is intentionally conservative — an ambiguous value such as
 * `03/04/2021` matches both US and EU patterns, so the whole column has to be
 * consulted before a format is claimed.
 */

export const ISO_DATE = "YYYY-MM-DD";
export const US_DATE = "MM/DD/YYYY";
export const EU_DATE = "DD/MM/YYYY";
export const DMY_DASH = "DD-MM-YYYY";
export const SAS_DATE = "DD-MON-YYYY";
export const COMPACT_DATE = "YYYYMMDD";
export const ISO_DATETIME = "YYYY-MM-DDTHH:mm:ss";

const MONTH_ABBREVIATIONS = [
  "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
];

interface FormatMatcher {
  format: string;
  pattern: RegExp;
  /** Extracts `[year, month, day]`, or null when the value is not a real date. */
  extract: (match: RegExpMatchArray) => [number, number, number] | null;
  /** True when another format matches the same strings (e.g. US vs EU). */
  ambiguous: boolean;
}

const MATCHERS: FormatMatcher[] = [
  {
    format: ISO_DATETIME,
    pattern: /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/,
    extract: (m) => triple(m[1], m[2], m[3]),
    ambiguous: false,
  },
  {
    format: ISO_DATE,
    pattern: /^(\d{4})-(\d{1,2})-(\d{1,2})$/,
    extract: (m) => triple(m[1], m[2], m[3]),
    ambiguous: false,
  },
  {
    format: SAS_DATE,
    pattern: /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/,
    extract: (m) => {
      const monthIndex = MONTH_ABBREVIATIONS.indexOf((m[2] ?? "").toLowerCase());
      if (monthIndex < 0) return null;
      return triple(m[3], String(monthIndex + 1), m[1]);
    },
    ambiguous: false,
  },
  {
    format: US_DATE,
    pattern: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
    extract: (m) => triple(m[3], m[1], m[2]),
    ambiguous: true,
  },
  {
    format: EU_DATE,
    pattern: /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
    extract: (m) => triple(m[3], m[2], m[1]),
    ambiguous: true,
  },
  {
    format: DMY_DASH,
    pattern: /^(\d{1,2})-(\d{1,2})-(\d{4})$/,
    extract: (m) => triple(m[3], m[2], m[1]),
    ambiguous: true,
  },
  {
    format: COMPACT_DATE,
    pattern: /^(\d{4})(\d{2})(\d{2})$/,
    extract: (m) => triple(m[1], m[2], m[3]),
    ambiguous: false,
  },
];

function triple(y?: string, m?: string, d?: string): [number, number, number] | null {
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (day > daysInMonth(year, month)) return null;
  return [year, month, day];
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** True when the value parses under the given format. */
export function matchesFormat(value: string, format: string): boolean {
  const matcher = MATCHERS.find((candidate) => candidate.format === format);
  if (!matcher) return false;
  const match = value.trim().match(matcher.pattern);
  return match !== null && matcher.extract(match) !== null;
}

export interface DateFormatDetection {
  format: string;
  /** Share of non-missing values that parse under the chosen format. */
  coverage: number;
  /** Other formats that fit the same values, e.g. `MM/DD/YYYY` vs `DD/MM/YYYY`. */
  alternatives: string[];
}

/**
 * Detects the dominant date format in a column.
 *
 * When day-first and month-first both parse every value, the tie is broken by
 * looking for a value whose first component exceeds 12 — proof of day-first.
 */
export function detectDateFormat(values: readonly string[]): DateFormatDetection | undefined {
  const candidates = values.map((value) => value.trim()).filter((value) => value !== "");
  if (candidates.length === 0) return undefined;

  const scores = new Map<string, number>();
  for (const matcher of MATCHERS) {
    let hits = 0;
    for (const value of candidates) {
      const match = value.match(matcher.pattern);
      if (match && matcher.extract(match) !== null) hits += 1;
    }
    if (hits > 0) scores.set(matcher.format, hits / candidates.length);
  }

  if (scores.size === 0) return undefined;

  const best = [...scores.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 0.8) return undefined;

  const tied = [...scores.entries()].filter(([, coverage]) => coverage === best[1]).map(([format]) => format);
  let format = best[0];

  if (tied.includes(US_DATE) && tied.includes(EU_DATE)) {
    format = looksDayFirst(candidates) ? EU_DATE : US_DATE;
  }

  return {
    format,
    coverage: best[1],
    alternatives: tied.filter((candidate) => candidate !== format),
  };
}

function looksDayFirst(values: readonly string[]): boolean {
  for (const value of values) {
    const match = value.match(/^(\d{1,2})\/(\d{1,2})\/\d{4}$/);
    if (!match) continue;
    const first = Number(match[1]);
    const second = Number(match[2]);
    if (first > 12 && second <= 12) return true;
    if (second > 12 && first <= 12) return false;
  }
  return false;
}

/** Converts a value from a known format to ISO `YYYY-MM-DD`, or null. */
export function toIsoDate(value: string, format: string): string | null {
  const matcher = MATCHERS.find((candidate) => candidate.format === format);
  if (!matcher) return null;
  const match = value.trim().match(matcher.pattern);
  if (!match) return null;
  const parts = matcher.extract(match);
  if (!parts) return null;
  const [year, month, day] = parts;
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}
