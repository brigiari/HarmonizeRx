import type { ColumnProfile, MappingEvidence } from "@/domain/types";
import { sameQuantity } from "@/domain/units/unitRegistry";
import { alignCategories } from "@/domain/categories/categoryVocabulary";
import { normalizeName, type NormalizedName } from "./normalize";
import { bestConcept, type ConceptDefinition } from "./vocabulary";
import { clamp01, containment, editSimilarity, jaccard, rangeOverlap } from "./similarity";

/**
 * Scores a candidate pairing of one source column with one target column.
 *
 * The score is a weighted average of independently computed evidence factors.
 * Every factor keeps its own explanation string, because the reviewer needs to
 * see *why* a pairing was proposed — a bare number is not reviewable.
 *
 * Weights are only applied to factors that are actually applicable, then
 * renormalised, so a pair of categorical columns is not penalised for having no
 * numeric distribution to compare.
 */

const WEIGHTS = {
  "name-similarity": 0.28,
  "vocabulary-synonym": 0.26,
  "type-agreement": 0.16,
  "unit-compatibility": 0.1,
  "value-overlap": 0.12,
  "distribution-overlap": 0.08,
  "dictionary-label": 0.14,
} as const satisfies Record<MappingEvidence["factor"], number>;

export interface ScoredPair {
  source: ColumnProfile;
  target: ColumnProfile;
  confidence: number;
  evidence: MappingEvidence[];
  rationale: string;
  concept?: ConceptDefinition;
}

export function scorePair(source: ColumnProfile, target: ColumnProfile): ScoredPair {
  const sourceName = normalizeName(source.name);
  const targetName = normalizeName(target.name);
  const evidence: MappingEvidence[] = [];

  evidence.push(nameSimilarityEvidence(sourceName, targetName));

  const sourceConcept = bestConcept(sourceName.expanded);
  const targetConcept = bestConcept(targetName.expanded);
  const concept =
    sourceConcept && targetConcept && sourceConcept.id === targetConcept.id ? sourceConcept : undefined;
  evidence.push(conceptEvidence(sourceConcept, targetConcept));

  evidence.push(typeEvidence(source, target));

  const unit = unitEvidence(source, target);
  if (unit) evidence.push(unit);

  const values = valueOverlapEvidence(source, target, concept?.id);
  if (values) evidence.push(values);

  const distribution = distributionEvidence(source, target);
  if (distribution) evidence.push(distribution);

  const labels = labelEvidence(source, target);
  if (labels) evidence.push(labels);

  const totalWeight = evidence.reduce((sum, item) => sum + item.weight, 0);
  const confidence = totalWeight === 0 ? 0 : evidence.reduce((sum, item) => sum + item.score * item.weight, 0) / totalWeight;

  return {
    source,
    target,
    confidence: round(clamp01(confidence), 4),
    evidence,
    rationale: buildRationale(source, target, evidence, concept),
    concept,
  };
}

function nameSimilarityEvidence(source: NormalizedName, target: NormalizedName): MappingEvidence {
  const tokenScore = Math.max(jaccard(source.expanded, target.expanded), containment(source.expanded, target.expanded) * 0.9);
  const literalScore = editSimilarity(source.slug, target.slug);
  const score = clamp01(Math.max(tokenScore, literalScore * 0.85));

  const shared = source.expanded.filter((token) => target.expanded.includes(token));

  return {
    factor: "name-similarity",
    score: round(score, 4),
    weight: WEIGHTS["name-similarity"],
    explanation:
      shared.length > 0
        ? `Names share the concept token${shared.length === 1 ? "" : "s"} ${shared.map((token) => `"${token}"`).join(", ")} after abbreviation expansion.`
        : `Names have little lexical overlap ("${source.slug}" vs "${target.slug}").`,
  };
}

function conceptEvidence(
  source: ConceptDefinition | undefined,
  target: ConceptDefinition | undefined,
): MappingEvidence {
  if (source && target && source.id === target.id) {
    return {
      factor: "vocabulary-synonym",
      score: 1,
      weight: WEIGHTS["vocabulary-synonym"],
      explanation: `Both names resolve to the research concept "${source.label}"${
        source.commonDataElement ? ` (${source.commonDataElement})` : ""
      }.`,
    };
  }

  if (source && target) {
    return {
      factor: "vocabulary-synonym",
      score: 0,
      weight: WEIGHTS["vocabulary-synonym"],
      explanation: `Names resolve to different concepts: "${source.label}" and "${target.label}".`,
    };
  }

  return {
    factor: "vocabulary-synonym",
    score: 0.2,
    weight: WEIGHTS["vocabulary-synonym"] * 0.5,
    explanation: "At least one column did not match a known research concept, so this pairing rests on name and value evidence alone.",
  };
}

/** Types that can be reconciled with a documented cast. */
const COMPATIBLE_TYPES: Record<string, string[]> = {
  integer: ["decimal", "categorical", "boolean"],
  decimal: ["integer"],
  categorical: ["boolean", "integer", "text"],
  boolean: ["categorical", "integer"],
  date: ["datetime", "text"],
  datetime: ["date"],
  text: ["categorical", "identifier"],
  identifier: ["text", "integer"],
};

function typeEvidence(source: ColumnProfile, target: ColumnProfile): MappingEvidence {
  if (source.inferredType === target.inferredType) {
    return {
      factor: "type-agreement",
      score: 1,
      weight: WEIGHTS["type-agreement"],
      explanation: `Both columns profiled as ${source.inferredType}.`,
    };
  }

  const compatible = (COMPATIBLE_TYPES[source.inferredType] ?? []).includes(target.inferredType);
  return {
    factor: "type-agreement",
    score: compatible ? 0.6 : 0.05,
    weight: WEIGHTS["type-agreement"],
    explanation: compatible
      ? `Types differ (${source.inferredType} vs ${target.inferredType}) but can be reconciled with an explicit cast.`
      : `Types are not compatible (${source.inferredType} vs ${target.inferredType}).`,
  };
}

function unitEvidence(source: ColumnProfile, target: ColumnProfile): MappingEvidence | undefined {
  if (!source.unit || !target.unit) return undefined;

  if (source.unit.symbol === target.unit.symbol) {
    return {
      factor: "unit-compatibility",
      score: 1,
      weight: WEIGHTS["unit-compatibility"],
      explanation: `Both columns are recorded in ${source.unit.symbol}.`,
    };
  }

  if (sameQuantity(source.unit.symbol, target.unit.symbol)) {
    return {
      factor: "unit-compatibility",
      score: 0.85,
      weight: WEIGHTS["unit-compatibility"],
      explanation: `Units differ (${source.unit.symbol} vs ${target.unit.symbol}) but measure the same quantity (${source.unit.quantity}), so a conversion is available.`,
    };
  }

  return {
    factor: "unit-compatibility",
    score: 0,
    weight: WEIGHTS["unit-compatibility"],
    explanation: `Units measure different quantities (${source.unit.quantity} vs ${target.unit.quantity}).`,
  };
}

function valueOverlapEvidence(
  source: ColumnProfile,
  target: ColumnProfile,
  conceptHint?: string,
): MappingEvidence | undefined {
  if (!source.categories || !target.categories) return undefined;

  const sourceValues = source.categories.map((category) => category.value);
  const targetValues = target.categories.map((category) => category.value);
  const alignment = alignCategories(sourceValues, targetValues, conceptHint ?? source.name);

  const total = alignment.shared.length + alignment.sourceOnly.length + alignment.targetOnly.length;
  const score = total === 0 ? 0 : alignment.shared.length / total;

  return {
    factor: "value-overlap",
    score: round(score, 4),
    weight: WEIGHTS["value-overlap"],
    explanation:
      alignment.shared.length > 0
        ? `${alignment.shared.length} of ${total} permissible values align after recoding (${alignment.shared.slice(0, 4).join(", ")}${alignment.shared.length > 4 ? "…" : ""}).`
        : `No permissible values align between the two encodings.`,
  };
}

function distributionEvidence(source: ColumnProfile, target: ColumnProfile): MappingEvidence | undefined {
  if (!source.numeric || !target.numeric) return undefined;

  // Compare on a common scale where a conversion is known, otherwise compare raw.
  const overlap = rangeOverlap(source.numeric, target.numeric);

  return {
    factor: "distribution-overlap",
    score: round(clamp01(overlap), 4),
    weight: WEIGHTS["distribution-overlap"],
    explanation: `Observed ranges are ${formatRange(source.numeric)} and ${formatRange(target.numeric)} (${Math.round(overlap * 100)}% overlap before conversion).`,
  };
}

function labelEvidence(source: ColumnProfile, target: ColumnProfile): MappingEvidence | undefined {
  if (!source.label || !target.label) return undefined;

  const sourceLabel = normalizeName(source.label);
  const targetLabel = normalizeName(target.label);
  const score = clamp01(Math.max(jaccard(sourceLabel.expanded, targetLabel.expanded), editSimilarity(sourceLabel.slug, targetLabel.slug)));

  return {
    factor: "dictionary-label",
    score: round(score, 4),
    weight: WEIGHTS["dictionary-label"],
    explanation: `Data-dictionary labels compared: "${source.label}" vs "${target.label}".`,
  };
}

function buildRationale(
  source: ColumnProfile,
  target: ColumnProfile,
  evidence: MappingEvidence[],
  concept?: ConceptDefinition,
): string {
  const strongest = [...evidence].sort((a, b) => b.score * b.weight - a.score * a.weight)[0];
  const lead = concept
    ? `"${source.name}" and "${target.name}" both describe ${concept.label.toLowerCase()}.`
    : `"${source.name}" and "${target.name}" were paired on name and value evidence.`;

  const detail = strongest ? ` ${strongest.explanation}` : "";

  const caveat =
    source.unit && target.unit && source.unit.symbol !== target.unit.symbol
      ? ` A unit conversion from ${source.unit.symbol} to ${target.unit.symbol} is required before the columns can be pooled.`
      : "";

  return `${lead}${detail}${caveat}`;
}

function formatRange(summary: { min: number; max: number }): string {
  return `${trim(summary.min)}–${trim(summary.max)}`;
}

function trim(value: number): string {
  return Number.parseFloat(value.toFixed(2)).toString();
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
