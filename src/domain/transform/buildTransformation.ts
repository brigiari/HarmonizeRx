import type { ColumnProfile, InferredType, TransformationStep } from "@/domain/types";
import { conversionFormula, sameQuantity } from "@/domain/units/unitRegistry";
import { alignCategories } from "@/domain/categories/categoryVocabulary";
import { UNIVERSAL_MISSING_TOKENS } from "@/domain/profiling/missingValues";
import { isNumericType } from "@/domain/profiling/typeInference";
import { ISO_DATE } from "@/domain/dates/dateFormats";

/**
 * Produces the ordered list of steps that brings both columns onto a shared
 * representation.
 *
 * The plan is data, not code: it is rendered for review, exported as part of the
 * transformation specification, and executed by `applyTransformation`. Nothing
 * is applied without a reviewer approving the mapping first.
 */

export interface TransformationPlan {
  steps: TransformationStep[];
  unifiedType: InferredType;
  unifiedUnit?: string;
  /** Canonical permissible values when the pair is categorical. */
  permissibleValues?: string[];
}

export interface BuildTransformationInput {
  source: ColumnProfile;
  target: ColumnProfile;
  unifiedName: string;
  /** Which side's unit wins; defaults to the target dataset's unit. */
  preferredUnit?: string;
}

export function buildTransformation(input: BuildTransformationInput): TransformationPlan {
  const { source, target, unifiedName } = input;
  const steps: TransformationStep[] = [];

  // A rename is only worth recording when the name actually changes.
  if (source.name !== unifiedName) steps.push(renameStep(source.name, unifiedName, "source"));
  if (target.name !== unifiedName) steps.push(renameStep(target.name, unifiedName, "target"));

  const missingStep = normalizeMissingStep(source, target);
  if (missingStep) steps.push(missingStep);

  const unifiedType = resolveUnifiedType(source.inferredType, target.inferredType);
  steps.push(...castSteps(source, target, unifiedType));

  const unitPlan = unitSteps(source, target, input.preferredUnit);
  steps.push(...unitPlan.steps);

  const datePlan = dateSteps(source, target);
  steps.push(...datePlan);

  const categoryPlan = categorySteps(source, target);
  steps.push(...categoryPlan.steps);

  const privacyStep = pseudonymizeStep(source, target);
  if (privacyStep) steps.push(privacyStep);

  const reviewStep = reviewStep_(source, target, unitPlan.unresolved);
  if (reviewStep) steps.push(reviewStep);

  return {
    steps,
    unifiedType,
    unifiedUnit: unitPlan.unifiedUnit,
    permissibleValues: categoryPlan.permissibleValues,
  };
}

function renameStep(from: string, to: string, appliesTo: "source" | "target"): TransformationStep {
  return {
    kind: "rename",
    appliesTo,
    description: `Rename "${from}" to "${to}".`,
    params: { from, to },
  };
}

function normalizeMissingStep(source: ColumnProfile, target: ColumnProfile): TransformationStep | undefined {
  const tokens = [...new Set([...source.missingTokens, ...target.missingTokens])].filter((token) => token !== "");
  if (tokens.length === 0) return undefined;

  return {
    kind: "normalize-missing",
    appliesTo: "both",
    description: `Treat ${tokens.map((token) => `"${token}"`).join(", ")} as missing and emit an empty value.`,
    params: { tokens, emit: null, recognised: UNIVERSAL_MISSING_TOKENS },
  };
}

/** Chooses the least lossy type the two sides can share. */
export function resolveUnifiedType(a: InferredType, b: InferredType): InferredType {
  if (a === b) return a;

  const pair = new Set([a, b]);
  if (pair.has("decimal") && pair.has("integer")) return "decimal";
  if (pair.has("datetime") && pair.has("date")) return "datetime";
  if (pair.has("boolean") && pair.has("categorical")) return "categorical";
  if (pair.has("integer") && pair.has("categorical")) return "categorical";
  if (pair.has("identifier") && pair.has("text")) return "identifier";
  if (pair.has("date") && pair.has("text")) return "date";
  return "text";
}

function castSteps(source: ColumnProfile, target: ColumnProfile, unifiedType: InferredType): TransformationStep[] {
  const steps: TransformationStep[] = [];

  if (source.inferredType !== unifiedType) {
    steps.push({
      kind: "cast",
      appliesTo: "source",
      description: `Cast "${source.name}" from ${source.inferredType} to ${unifiedType}.`,
      params: { from: source.inferredType, to: unifiedType },
    });
  }

  if (target.inferredType !== unifiedType) {
    steps.push({
      kind: "cast",
      appliesTo: "target",
      description: `Cast "${target.name}" from ${target.inferredType} to ${unifiedType}.`,
      params: { from: target.inferredType, to: unifiedType },
    });
  }

  return steps;
}

interface UnitPlan {
  steps: TransformationStep[];
  unifiedUnit?: string;
  unresolved: boolean;
}

function unitSteps(source: ColumnProfile, target: ColumnProfile, preferredUnit?: string): UnitPlan {
  if (!source.unit && !target.unit) return { steps: [], unresolved: false };

  const unifiedUnit = preferredUnit ?? target.unit?.symbol ?? source.unit?.symbol;
  if (!unifiedUnit) return { steps: [], unresolved: false };

  const steps: TransformationStep[] = [];
  let unresolved = false;

  for (const [side, column] of [["source", source], ["target", target]] as const) {
    if (!column.unit) {
      // A numeric column with no resolvable unit cannot be converted, so the
      // gap has to reach the reviewer rather than be silently ignored.
      if (column.numeric || isNumericType(column.inferredType)) unresolved = true;
      continue;
    }
    if (column.unit.symbol === unifiedUnit) continue;

    if (!sameQuantity(column.unit.symbol, unifiedUnit)) {
      unresolved = true;
      continue;
    }

    const formula = conversionFormula(column.unit.symbol, unifiedUnit);
    if (!formula) {
      unresolved = true;
      continue;
    }

    steps.push({
      kind: "convert-unit",
      appliesTo: side,
      description: `Convert "${column.name}" from ${formula.from} to ${formula.to} (${formula.expression}).`,
      params: {
        from: formula.from,
        to: formula.to,
        factor: formula.factor,
        offset: formula.offset,
        expression: formula.expression,
      },
    });

    // A conversion multiplies away the recorded precision — 189.8 lb becomes
    // 86.091832... kg — implying an accuracy the measurement never had. The
    // rounding is an explicit, reviewable step rather than a hidden default.
    const digits = Math.max(decimalPlaces(source), decimalPlaces(target));
    steps.push({
      kind: "round",
      appliesTo: side,
      description: `Round the converted "${column.name}" to ${digits} decimal place${digits === 1 ? "" : "s"}, matching the precision the values were recorded at.`,
      params: { digits },
    });
  }

  return { steps, unifiedUnit, unresolved };
}

/**
 * Largest number of decimal places observed in a column's sample values, capped
 * so an unusual value cannot inflate the precision of the whole field.
 */
function decimalPlaces(column: ColumnProfile): number {
  let most = 0;
  for (const value of column.sampleValues) {
    const match = value.trim().match(/^[+-]?\d*\.(\d+)$/);
    if (match?.[1]) most = Math.max(most, match[1].length);
  }
  return Math.min(most, 4);
}

function dateSteps(source: ColumnProfile, target: ColumnProfile): TransformationStep[] {
  const steps: TransformationStep[] = [];

  for (const [side, column] of [["source", source], ["target", target]] as const) {
    if (!column.dateFormat || column.dateFormat === ISO_DATE) continue;
    steps.push({
      kind: "parse-date",
      appliesTo: side,
      description: `Parse "${column.name}" as ${column.dateFormat} and emit ISO 8601 (${ISO_DATE}).`,
      params: { from: column.dateFormat, to: ISO_DATE },
    });
  }

  return steps;
}

interface CategoryPlan {
  steps: TransformationStep[];
  permissibleValues?: string[];
}

function categorySteps(source: ColumnProfile, target: ColumnProfile): CategoryPlan {
  if (!source.categories || !target.categories) return { steps: [] };

  const alignment = alignCategories(
    source.categories.map((category) => category.value),
    target.categories.map((category) => category.value),
    source.name,
  );

  const steps: TransformationStep[] = [];

  const needsSourceRecode = Object.entries(alignment.sourceMap).some(([raw, canonical]) => raw !== canonical);
  const needsTargetRecode = Object.entries(alignment.targetMap).some(([raw, canonical]) => raw !== canonical);

  if (needsSourceRecode) {
    steps.push({
      kind: "recode-categories",
      appliesTo: "source",
      description: `Recode "${source.name}" values to the shared vocabulary${alignment.conceptId ? ` (${alignment.conceptId})` : ""}.`,
      params: { conceptId: alignment.conceptId ?? null, map: alignment.sourceMap },
    });
  }

  if (needsTargetRecode) {
    steps.push({
      kind: "recode-categories",
      appliesTo: "target",
      description: `Recode "${target.name}" values to the shared vocabulary${alignment.conceptId ? ` (${alignment.conceptId})` : ""}.`,
      params: { conceptId: alignment.conceptId ?? null, map: alignment.targetMap },
    });
  }

  const permissibleValues = [...new Set([...alignment.shared, ...alignment.sourceOnly, ...alignment.targetOnly])];

  return { steps, permissibleValues: permissibleValues.length > 0 ? permissibleValues : undefined };
}

function pseudonymizeStep(source: ColumnProfile, target: ColumnProfile): TransformationStep | undefined {
  const flagged = [source, target].filter((column) => column.sensitivity.level === "direct-identifier");
  if (flagged.length === 0) return undefined;

  return {
    kind: "pseudonymize",
    appliesTo: "both",
    description: `Replace values with a study-scoped surrogate key before the harmonized dataset leaves the secure environment.`,
    params: {
      reason: flagged[0]?.sensitivity.reasons[0] ?? "Direct identifier detected.",
      method: "surrogate-key",
      requiresHumanApproval: true,
    },
  };
}

function reviewStep_(source: ColumnProfile, target: ColumnProfile, unitUnresolved: boolean): TransformationStep | undefined {
  const reasons: string[] = [];

  if (unitUnresolved) reasons.push("A unit could not be resolved on one side, so no conversion was generated.");
  if (source.unit && target.unit && !sameQuantity(source.unit.symbol, target.unit.symbol)) {
    reasons.push(`Units measure different quantities (${source.unit.quantity} vs ${target.unit.quantity}).`);
  }
  if (source.inferredType === "text" || target.inferredType === "text") {
    reasons.push("Free-text values cannot be harmonized automatically.");
  }

  if (reasons.length === 0) return undefined;

  return {
    kind: "review-required",
    appliesTo: "both",
    description: `Manual review required: ${reasons.join(" ")}`,
    params: { reasons },
  };
}
