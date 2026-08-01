import type { ColumnProfile, Conflict } from "@/domain/types";
import { sameQuantity } from "@/domain/units/unitRegistry";
import { alignCategories } from "@/domain/categories/categoryVocabulary";
import { rangeOverlap } from "@/domain/matching/similarity";
import { sensitivityRank } from "@/domain/profiling/sensitivity";

/**
 * Enumerates every disagreement between two columns that a reviewer has to see
 * before the pair can be pooled.
 *
 * Severity is about the consequence of ignoring the conflict:
 *  - `critical` — pooling without action produces wrong numbers.
 *  - `warning`  — pooling is defensible but changes the analysis population.
 *  - `info`     — worth recording in the report, no action strictly required.
 */

export interface ConflictContext {
  source: ColumnProfile;
  target: ColumnProfile;
  confidence: number;
  /** Confidence below which the pairing itself is flagged for scrutiny. */
  lowConfidenceThreshold?: number;
}

export function detectConflicts(context: ConflictContext): Conflict[] {
  const { source, target } = context;
  const conflicts: Conflict[] = [];

  conflicts.push(...unitConflicts(source, target));
  conflicts.push(...typeConflicts(source, target));
  conflicts.push(...dateConflicts(source, target));
  conflicts.push(...categoryConflicts(source, target));
  conflicts.push(...missingnessConflicts(source, target));
  conflicts.push(...rangeConflicts(source, target));
  conflicts.push(...sensitivityConflicts(source, target));

  const threshold = context.lowConfidenceThreshold ?? 0.6;
  if (context.confidence < threshold) {
    conflicts.push({
      code: "low-confidence",
      severity: "warning",
      message: `Suggested with ${Math.round(context.confidence * 100)}% confidence — verify before approving.`,
      detail:
        "The evidence supporting this pairing is weak. Confirm against the study protocol or data dictionary rather than accepting the suggestion as-is.",
    });
  }

  return conflicts;
}

function unitConflicts(source: ColumnProfile, target: ColumnProfile): Conflict[] {
  if (!source.unit || !target.unit) {
    if (source.numeric && target.numeric && (!source.unit || !target.unit)) {
      const missingSide = !source.unit ? source.name : target.name;
      return [
        {
          code: "unit-mismatch",
          severity: "warning",
          message: `No unit could be determined for "${missingSide}".`,
          detail:
            "Numeric values were pooled without a documented unit. Supply a data dictionary or set the unit manually before exporting the transformation specification.",
        },
      ];
    }
    return [];
  }

  if (source.unit.symbol === target.unit.symbol) return [];

  if (sameQuantity(source.unit.symbol, target.unit.symbol)) {
    return [
      {
        code: "unit-mismatch",
        severity: "critical",
        message: `Units differ: ${source.unit.symbol} vs ${target.unit.symbol}.`,
        detail: `Values cannot be pooled until one side is converted. Both units measure ${source.unit.quantity}, so a deterministic conversion is available.`,
      },
    ];
  }

  return [
    {
      code: "unit-mismatch",
      severity: "critical",
      message: `Units measure different quantities: ${source.unit.quantity} (${source.unit.symbol}) vs ${target.unit.quantity} (${target.unit.symbol}).`,
      detail: "No automatic conversion exists. These columns most likely do not describe the same variable.",
    },
  ];
}

function typeConflicts(source: ColumnProfile, target: ColumnProfile): Conflict[] {
  if (source.inferredType === target.inferredType) return [];

  const numericPair =
    (source.inferredType === "integer" && target.inferredType === "decimal") ||
    (source.inferredType === "decimal" && target.inferredType === "integer");

  if (numericPair) {
    return [
      {
        code: "precision-loss",
        severity: "warning",
        message: `One column stores whole numbers and the other stores decimals (${source.inferredType} vs ${target.inferredType}).`,
        detail: "Casting to a common numeric type is safe, but rounding to integers would discard precision. The plan keeps decimal precision by default.",
      },
    ];
  }

  return [
    {
      code: "type-mismatch",
      severity: "critical",
      message: `Inferred types differ: ${source.inferredType} vs ${target.inferredType}.`,
      detail: "An explicit cast is required. Confirm the cast preserves meaning — for example, a coded integer becoming a labelled category.",
    },
  ];
}

function dateConflicts(source: ColumnProfile, target: ColumnProfile): Conflict[] {
  if (!source.dateFormat || !target.dateFormat) return [];
  if (source.dateFormat === target.dateFormat) return [];

  const ambiguous =
    (source.dateFormat === "MM/DD/YYYY" && target.dateFormat === "DD/MM/YYYY") ||
    (source.dateFormat === "DD/MM/YYYY" && target.dateFormat === "MM/DD/YYYY");

  return [
    {
      code: "date-format-mismatch",
      severity: ambiguous ? "critical" : "warning",
      message: `Date formats differ: ${source.dateFormat} vs ${target.dateFormat}.`,
      detail: ambiguous
        ? "Day-first and month-first layouts are indistinguishable for days 1–12. Confirm the intended layout with the data provider before parsing."
        : "Both sides will be parsed to ISO 8601 (YYYY-MM-DD) in the harmonized output.",
    },
  ];
}

function categoryConflicts(source: ColumnProfile, target: ColumnProfile): Conflict[] {
  if (!source.categories || !target.categories) return [];

  const sourceValues = source.categories.map((category) => category.value);
  const targetValues = target.categories.map((category) => category.value);
  const alignment = alignCategories(sourceValues, targetValues, source.name);
  const conflicts: Conflict[] = [];

  const encodingsDiffer =
    sourceValues.length === targetValues.length &&
    sourceValues.some((value) => !targetValues.includes(value));

  if (encodingsDiffer && alignment.shared.length > 0) {
    conflicts.push({
      code: "category-mismatch",
      severity: "critical",
      message: `Category encodings differ (${sourceValues.slice(0, 3).join("/")} vs ${targetValues.slice(0, 3).join("/")}).`,
      detail: alignment.conceptId
        ? `Both encodings resolve to the "${alignment.conceptId}" concept, so a recode table can align them: ${alignment.shared.join(", ")}.`
        : "Values were aligned literally. Review the recode table before approving.",
    });
  }

  if (alignment.sourceOnly.length > 0 || alignment.targetOnly.length > 0) {
    conflicts.push({
      code: "category-cardinality",
      severity: "warning",
      message: `Permissible values are not symmetric (${alignment.sourceOnly.length} source-only, ${alignment.targetOnly.length} target-only).`,
      detail: [
        alignment.sourceOnly.length > 0 ? `Only in source: ${alignment.sourceOnly.join(", ")}.` : "",
        alignment.targetOnly.length > 0 ? `Only in target: ${alignment.targetOnly.join(", ")}.` : "",
        "Decide whether unmatched levels should be preserved, collapsed, or set to missing.",
      ]
        .filter(Boolean)
        .join(" "),
    });
  }

  if (alignment.unmapped.length > 0) {
    const values = [...new Set(alignment.unmapped.map((item) => item.value))];
    conflicts.push({
      code: "category-mismatch",
      severity: "warning",
      message: `${values.length} value${values.length === 1 ? "" : "s"} could not be resolved to the shared concept.`,
      detail: `Unresolved: ${values.slice(0, 6).join(", ")}${values.length > 6 ? "…" : ""}. Map these manually or exclude them.`,
    });
  }

  return conflicts;
}

function missingnessConflicts(source: ColumnProfile, target: ColumnProfile): Conflict[] {
  const conflicts: Conflict[] = [];

  const sourceTokens = source.missingTokens.filter((token) => token !== "");
  const targetTokens = target.missingTokens.filter((token) => token !== "");
  const differing = symmetricDifference(sourceTokens, targetTokens);

  if (differing.length > 0) {
    conflicts.push({
      code: "missing-value-convention",
      severity: "warning",
      message: `Missing values are written differently (${differing.map((token) => `"${token}"`).join(", ")}).`,
      detail:
        "Sentinels such as -99 or NA must be normalised to a single missing representation, otherwise they will be treated as real observations in pooled analysis.",
    });
  }

  const delta = Math.abs(source.missingRate - target.missingRate);
  if (delta >= 0.2) {
    conflicts.push({
      code: "missingness-divergence",
      severity: "warning",
      message: `Missingness differs by ${Math.round(delta * 100)} percentage points (${formatRate(source.missingRate)} vs ${formatRate(target.missingRate)}).`,
      detail:
        "Large differences in completeness change the effective analysis population. Document the difference or restrict the pooled cohort.",
    });
  }

  return conflicts;
}

function rangeConflicts(source: ColumnProfile, target: ColumnProfile): Conflict[] {
  if (!source.numeric || !target.numeric) return [];

  // A known unit difference already explains a range gap; skip the duplicate flag.
  if (source.unit && target.unit && source.unit.symbol !== target.unit.symbol) return [];

  const overlap = rangeOverlap(source.numeric, target.numeric);
  if (overlap >= 0.35) return [];

  return [
    {
      code: "range-divergence",
      severity: overlap === 0 ? "critical" : "warning",
      message: `Value ranges barely overlap (${Math.round(overlap * 100)}%).`,
      detail: `Source spans ${format(source.numeric.min)}–${format(source.numeric.max)}, target spans ${format(target.numeric.min)}–${format(target.numeric.max)}. This usually indicates an undocumented unit, a scaling difference, or a different measurement altogether.`,
    },
  ];
}

function sensitivityConflicts(source: ColumnProfile, target: ColumnProfile): Conflict[] {
  const level = sensitivityRank(source.sensitivity.level) >= sensitivityRank(target.sensitivity.level)
    ? source.sensitivity
    : target.sensitivity;

  if (level.level === "none") return [];

  const severity = level.level === "direct-identifier" ? "critical" : "info";

  return [
    {
      code: "identifier-risk",
      severity,
      message: `Flagged as ${level.level.replace("-", " ")}.`,
      detail: `${level.reasons[0] ?? ""} Decide whether to pseudonymise, generalise, or exclude this field before sharing the harmonized dataset.`,
    },
  ];
}

function symmetricDifference(a: readonly string[], b: readonly string[]): string[] {
  const left = new Set(a.map((value) => value.toLowerCase()));
  const right = new Set(b.map((value) => value.toLowerCase()));
  const result = new Set<string>();
  for (const value of a) if (!right.has(value.toLowerCase())) result.add(value);
  for (const value of b) if (!left.has(value.toLowerCase())) result.add(value);
  return [...result];
}

function formatRate(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

function format(value: number): string {
  return Number.parseFloat(value.toFixed(2)).toString();
}

export function unresolvedConflictCount(conflicts: readonly Conflict[]): number {
  return conflicts.filter((conflict) => conflict.severity !== "info").length;
}
