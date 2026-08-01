import { STOP_TOKENS, TOKEN_SYNONYMS, UNIT_TOKENS } from "./vocabulary";

/**
 * Turns a raw column name into comparable tokens.
 *
 * `PatientAgeYrs`, `patient_age_years` and `pt age (yrs)` all reduce to
 * `["patient", "age", "years"]`, which is what lets the matcher see past
 * house style.
 */

export interface NormalizedName {
  raw: string;
  /** Lowercased, punctuation-free form. */
  slug: string;
  /** Tokens after splitting, before synonym expansion. */
  tokens: string[];
  /** Tokens after synonym expansion, with stop words removed. */
  expanded: string[];
  /** Tokens that only encoded units, kept separately. */
  unitTokens: string[];
}

export function splitTokens(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token !== "");
}

export function normalizeName(name: string): NormalizedName {
  const tokens = splitTokens(name);
  const unitTokens: string[] = [];
  const expanded: string[] = [];

  for (const token of tokens) {
    if (UNIT_TOKENS.has(token)) {
      unitTokens.push(token);
      continue;
    }
    if (STOP_TOKENS.has(token)) continue;

    const synonyms = TOKEN_SYNONYMS[token];
    if (synonyms) {
      for (const synonym of synonyms) {
        if (!expanded.includes(synonym)) expanded.push(synonym);
      }
      continue;
    }

    const singular = depluralize(token);
    if (!expanded.includes(singular)) expanded.push(singular);
  }

  return {
    raw: name,
    slug: tokens.join("_"),
    tokens,
    expanded,
    unitTokens,
  };
}

/** Very conservative singularisation — only strips a trailing `s`. */
function depluralize(token: string): string {
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss") && !token.endsWith("us")) {
    return token.slice(0, -1);
  }
  return token;
}

/** Converts a free-form label into a snake_case identifier. */
export function toSnakeCase(value: string): string {
  return splitTokens(value).join("_") || "unnamed_field";
}
