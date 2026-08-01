import type { ColumnProfile, MappingSuggestion } from "@/domain/types";
import { matchColumns, DEFAULT_MATCH_THRESHOLD } from "@/domain/matching/matchColumns";
import { bestConcept } from "@/domain/matching/vocabulary";
import { normalizeName, toSnakeCase } from "@/domain/matching/normalize";
import { detectConflicts } from "@/domain/conflicts/detectConflicts";
import { sameQuantity } from "@/domain/units/unitRegistry";
import { buildTransformation } from "@/domain/transform/buildTransformation";
import type { MappingSuggestionService, SuggestionRequest, SuggestionResponse } from "./types";

/**
 * The suggestion engine shipped with HarmonizeRx.
 *
 * It is deterministic by design: identical inputs always produce identical
 * suggestions, scores and explanations. For a review tool that is a feature, not
 * a limitation — a reviewer can re-run a project a year later and get the same
 * recommendations, and every score decomposes into evidence they can check.
 */

const ENGINE_ID = "harmonizerx.deterministic";
const ENGINE_VERSION = "1.0.0";

export class DeterministicSuggestionService implements MappingSuggestionService {
  readonly id = ENGINE_ID;
  readonly version = ENGINE_VERSION;
  readonly description =
    "Rule-based matcher combining name normalisation, a clinical-research vocabulary, type and unit compatibility, and value-distribution overlap.";
  readonly isRemote = false;

  async suggest(request: SuggestionRequest): Promise<SuggestionResponse> {
    return buildSuggestions(request);
  }
}

export function buildSuggestions(request: SuggestionRequest): SuggestionResponse {
  const threshold = request.threshold ?? DEFAULT_MATCH_THRESHOLD;
  const generatedAt = request.now ?? new Date().toISOString();

  const result = matchColumns(request.source, request.target, { threshold });
  const suggestions: MappingSuggestion[] = [];

  for (const pair of result.pairs) {
    const target = resolveUnifiedTarget(pair.source, pair.target);
    const conflicts = detectConflicts({
      source: pair.source,
      target: pair.target,
      confidence: pair.confidence,
    });
    const plan = buildTransformation({
      source: pair.source,
      target: pair.target,
      unifiedName: target.name,
      preferredUnit: target.canonicalUnit,
    });

    suggestions.push({
      id: `map_${pair.source.name}__${pair.target.name}`,
      sourceColumn: pair.source.name,
      targetColumn: pair.target.name,
      unifiedName: target.name,
      unifiedType: plan.unifiedType,
      unifiedUnit: plan.unifiedUnit,
      confidence: pair.confidence,
      evidence: pair.evidence,
      rationale: pair.rationale,
      conflicts,
      transformation: plan.steps,
      engine: ENGINE_ID,
      engineVersion: ENGINE_VERSION,
    });
  }

  for (const columnName of result.unmatchedSource) {
    const column = request.source.columns.find((candidate) => candidate.name === columnName);
    if (column) suggestions.push(unmatchedSuggestion(column, "source"));
  }

  for (const columnName of result.unmatchedTarget) {
    const column = request.target.columns.find((candidate) => candidate.name === columnName);
    if (column) suggestions.push(unmatchedSuggestion(column, "target"));
  }

  return {
    suggestions,
    engine: ENGINE_ID,
    engineVersion: ENGINE_VERSION,
    generatedAt,
    notes: [
      `Scored ${request.source.columnCount * request.target.columnCount} candidate pairings and proposed ${result.pairs.length} mappings above a ${Math.round(threshold * 100)}% confidence threshold.`,
      `${result.unmatchedSource.length} source and ${result.unmatchedTarget.length} target column(s) had no acceptable counterpart and are listed for manual handling.`,
      "Suggestions are advisory. Nothing is applied to a dataset until a reviewer approves the mapping.",
    ],
  };
}

export interface UnifiedTarget {
  name: string;
  /** Unit the harmonized field should be expressed in, when one is defined. */
  canonicalUnit?: string;
}

/**
 * Decides what the two columns should become in the harmonized schema.
 *
 * When both sides resolve to a known research concept, its preferred name and
 * canonical unit win — harmonizing to a documented standard rather than to
 * whichever dataset happened to be uploaded second. Otherwise the more
 * descriptive of the two column names is used and the unit decision is left to
 * `buildTransformation`.
 */
export function resolveUnifiedTarget(source: ColumnProfile, target: ColumnProfile): UnifiedTarget {
  const sourceName = normalizeName(source.name);
  const targetName = normalizeName(target.name);

  const concept = bestConcept(sourceName.expanded) ?? bestConcept(targetName.expanded);
  if (concept) {
    return { name: concept.unifiedName, canonicalUnit: canonicalUnitFor(concept.canonicalUnit, source, target) };
  }

  // Prefer the name with more meaningful tokens; ties go to the source column.
  const richer = targetName.expanded.length > sourceName.expanded.length ? targetName : sourceName;
  return { name: toSnakeCase(richer.expanded.join(" ")) };
}

/**
 * A concept's canonical unit only applies when at least one column actually
 * measures that quantity. Forcing `kg` onto a column profiled as a duration
 * would produce a nonsensical conversion rather than an honest conflict.
 */
function canonicalUnitFor(
  canonical: string | undefined,
  source: ColumnProfile,
  target: ColumnProfile,
): string | undefined {
  if (!canonical) return undefined;
  const applies = [source.unit, target.unit].some(
    (unit) => unit !== undefined && sameQuantity(unit.symbol, canonical),
  );
  return applies ? canonical : undefined;
}

/** Convenience wrapper retained for callers that only need the field name. */
export function proposeUnifiedName(source: ColumnProfile, target: ColumnProfile): string {
  return resolveUnifiedTarget(source, target).name;
}

function unmatchedSuggestion(column: ColumnProfile, side: "source" | "target"): MappingSuggestion {
  const dataset = side === "source" ? "source" : "target";
  return {
    id: `unmapped_${side}_${column.name}`,
    sourceColumn: side === "source" ? column.name : null,
    targetColumn: side === "target" ? column.name : null,
    unifiedName: toSnakeCase(column.name),
    unifiedType: column.inferredType,
    unifiedUnit: column.unit?.symbol,
    confidence: 0,
    evidence: [],
    rationale: `No column in the ${side === "source" ? "target" : "source"} dataset scored above the matching threshold for "${column.name}".`,
    conflicts: [
      {
        code: "unmapped-column",
        severity: "warning",
        message: `"${column.name}" has no counterpart in the ${side === "source" ? "target" : "source"} dataset.`,
        detail:
          "Decide whether the variable is genuinely study-specific, whether it should be mapped manually, or whether it should be carried through the harmonized schema with nulls for the other cohort.",
      },
    ],
    transformation: [
      {
        kind: "review-required",
        appliesTo: dataset,
        description: `Decide how to handle "${column.name}", which exists only in the ${dataset} dataset.`,
        params: { options: ["map-manually", "carry-through-with-nulls", "exclude"] },
      },
    ],
    engine: ENGINE_ID,
    engineVersion: ENGINE_VERSION,
  };
}
