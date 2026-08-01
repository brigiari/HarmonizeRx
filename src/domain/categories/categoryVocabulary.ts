/**
 * Canonical concepts for the categorical encodings that differ most often
 * between studies: sex, yes/no flags, smoking status, race/ethnicity rollups,
 * and NYHA-style ordinal scales.
 *
 * The vocabulary is intentionally small and explicit. It exists so that
 * `M`, `1`, `Male` and `MALE` can be recognised as the same permissible value
 * without hiding the recode from the reviewer.
 */

export interface CategoryConcept {
  id: string;
  label: string;
  /** Canonical permissible values, in display order. */
  values: string[];
  /** Lowercased raw token -> canonical value. */
  synonyms: Record<string, string>;
}

export const CATEGORY_CONCEPTS: CategoryConcept[] = [
  {
    id: "sex",
    label: "Biological sex",
    values: ["Male", "Female", "Intersex", "Unknown"],
    synonyms: {
      m: "Male", male: "Male", "1": "Male", man: "Male",
      f: "Female", female: "Female", "2": "Female", woman: "Female",
      i: "Intersex", intersex: "Intersex", "3": "Intersex",
      u: "Unknown", unknown: "Unknown", "9": "Unknown", "not reported": "Unknown", other: "Unknown",
    },
  },
  {
    id: "boolean",
    label: "Yes / no indicator",
    values: ["Yes", "No"],
    synonyms: {
      y: "Yes", yes: "Yes", true: "Yes", t: "Yes", "1": "Yes", present: "Yes", positive: "Yes",
      n: "No", no: "No", false: "No", f: "No", "0": "No", absent: "No", negative: "No",
    },
  },
  {
    id: "smoking-status",
    label: "Smoking status",
    values: ["Never", "Former", "Current", "Unknown"],
    synonyms: {
      never: "Never", "never smoker": "Never", nonsmoker: "Never", "non-smoker": "Never", "0": "Never",
      former: "Former", ex: "Former", "ex-smoker": "Former", "past smoker": "Former", quit: "Former", "1": "Former",
      current: "Current", "current smoker": "Current", smoker: "Current", active: "Current", "2": "Current",
      unknown: "Unknown", unk: "Unknown", "9": "Unknown",
    },
  },
  {
    id: "nyha-class",
    label: "NYHA functional class",
    values: ["I", "II", "III", "IV"],
    synonyms: {
      "1": "I", i: "I", "class i": "I", "class 1": "I",
      "2": "II", ii: "II", "class ii": "II", "class 2": "II",
      "3": "III", iii: "III", "class iii": "III", "class 3": "III",
      "4": "IV", iv: "IV", "class iv": "IV", "class 4": "IV",
    },
  },
  {
    id: "diabetes-status",
    label: "Diabetes status",
    values: ["None", "Type 1", "Type 2", "Unknown"],
    synonyms: {
      none: "None", no: "None", "non-diabetic": "None", "0": "None",
      "type 1": "Type 1", t1: "Type 1", t1dm: "Type 1", iddm: "Type 1", "1": "Type 1",
      "type 2": "Type 2", t2: "Type 2", t2dm: "Type 2", niddm: "Type 2", "2": "Type 2",
      unknown: "Unknown", unk: "Unknown", "9": "Unknown",
    },
  },
];

const CONCEPTS_BY_ID = new Map(CATEGORY_CONCEPTS.map((concept) => [concept.id, concept]));

export function getConcept(id: string): CategoryConcept | undefined {
  return CONCEPTS_BY_ID.get(id);
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

/** Maps a raw cell value to a concept's canonical value, if recognised. */
export function canonicalize(conceptId: string, value: string): string | undefined {
  const concept = CONCEPTS_BY_ID.get(conceptId);
  if (!concept) return undefined;
  const token = normalizeToken(value);
  const direct = concept.values.find((candidate) => candidate.toLowerCase() === token);
  if (direct) return direct;
  return concept.synonyms[token];
}

export interface ConceptMatch {
  conceptId: string;
  /** Share of the observed values the concept recognises. */
  coverage: number;
}

/**
 * Finds the concept that best explains an observed set of category values.
 * Numeric-only encodings (`0`/`1`) are ambiguous across concepts, so the caller
 * should combine this with the column name before acting on the result.
 */
export function matchConcept(values: readonly string[], hint?: string): ConceptMatch | undefined {
  const observed = values.map(normalizeToken).filter((value) => value !== "");
  if (observed.length === 0) return undefined;

  const hintToken = hint ? normalizeToken(hint) : "";
  const scored: ConceptMatch[] = [];

  for (const concept of CATEGORY_CONCEPTS) {
    const recognised = observed.filter(
      (value) =>
        concept.synonyms[value] !== undefined ||
        concept.values.some((candidate) => candidate.toLowerCase() === value),
    ).length;
    const coverage = recognised / observed.length;
    if (coverage < 0.9) continue;

    // A name hint breaks ties between concepts that share numeric codes.
    const hintBonus = hintToken !== "" && conceptMatchesHint(concept.id, hintToken) ? 0.5 : 0;
    scored.push({ conceptId: concept.id, coverage: coverage + hintBonus });
  }

  if (scored.length === 0) return undefined;
  scored.sort((a, b) => b.coverage - a.coverage);
  const best = scored[0];
  if (!best) return undefined;
  return { conceptId: best.conceptId, coverage: Math.min(1, best.coverage) };
}

/**
 * Hints are matched against a whitespace-normalised name, so stems are written
 * without a trailing `\b` — `diabet` has to match inside `diabetes`.
 */
const HINT_PATTERNS: Record<string, RegExp> = {
  sex: /(^|\s)(sex|gender)(\s|$)/,
  "smoking-status": /smok|tobacco|cigarette/,
  "nyha-class": /nyha|functional class/,
  "diabetes-status": /diabet|(^|\s)dm(\s|$)/,
  boolean: /flag|indicator|history|(^|\s)(has|is|hx|yn)(\s|$)/,
};

function conceptMatchesHint(conceptId: string, hint: string): boolean {
  const pattern = HINT_PATTERNS[conceptId];
  return pattern !== undefined && pattern.test(hint);
}

export interface CategoryAlignment {
  conceptId?: string;
  /** Raw source value -> canonical value. */
  sourceMap: Record<string, string>;
  /** Raw target value -> canonical value. */
  targetMap: Record<string, string>;
  /** Canonical values present in both datasets. */
  shared: string[];
  /** Canonical values present in only one dataset. */
  sourceOnly: string[];
  targetOnly: string[];
  /** Raw values no concept could explain. */
  unmapped: { dataset: "source" | "target"; value: string }[];
}

/**
 * Aligns two observed category sets through a shared concept, falling back to
 * case-insensitive literal matching when no concept applies.
 */
export function alignCategories(
  sourceValues: readonly string[],
  targetValues: readonly string[],
  hint?: string,
): CategoryAlignment {
  const sourceConcept = matchConcept(sourceValues, hint);
  const targetConcept = matchConcept(targetValues, hint);
  const conceptId =
    sourceConcept && targetConcept && sourceConcept.conceptId === targetConcept.conceptId
      ? sourceConcept.conceptId
      : undefined;

  const sourceMap: Record<string, string> = {};
  const targetMap: Record<string, string> = {};
  const unmapped: { dataset: "source" | "target"; value: string }[] = [];

  const mapValue = (value: string, dataset: "source" | "target"): string | undefined => {
    if (conceptId) {
      const canonical = canonicalize(conceptId, value);
      if (canonical) return canonical;
      unmapped.push({ dataset, value });
      return undefined;
    }
    return titleCase(value);
  };

  for (const value of sourceValues) {
    const canonical = mapValue(value, "source");
    if (canonical) sourceMap[value] = canonical;
  }
  for (const value of targetValues) {
    const canonical = mapValue(value, "target");
    if (canonical) targetMap[value] = canonical;
  }

  const sourceCanonical = new Set(Object.values(sourceMap));
  const targetCanonical = new Set(Object.values(targetMap));

  return {
    conceptId,
    sourceMap,
    targetMap,
    shared: [...sourceCanonical].filter((value) => targetCanonical.has(value)).sort(),
    sourceOnly: [...sourceCanonical].filter((value) => !targetCanonical.has(value)).sort(),
    targetOnly: [...targetCanonical].filter((value) => !sourceCanonical.has(value)).sort(),
    unmapped,
  };
}

function titleCase(value: string): string {
  const trimmed = value.trim();
  if (trimmed === "") return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}
