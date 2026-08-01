import type { DatasetProfile } from "@/domain/types";
import { scorePair, type ScoredPair } from "./scoreMapping";

/**
 * Turns a full score matrix into a one-to-one assignment between the two
 * datasets' columns.
 *
 * A greedy pass over pairs sorted by descending confidence is used rather than a
 * full Hungarian assignment: it is deterministic, easy to explain to a reviewer
 * ("the strongest available pair wins"), and on schema-matching problems of this
 * size the difference in quality is negligible. Ties break on column order so
 * results never depend on object iteration order.
 */

export const DEFAULT_MATCH_THRESHOLD = 0.42;

export interface MatchResult {
  pairs: ScoredPair[];
  unmatchedSource: string[];
  unmatchedTarget: string[];
  /** Every pair considered, retained so the UI can offer alternatives. */
  candidates: ScoredPair[];
}

export interface MatchOptions {
  threshold?: number;
  /** How many alternative candidates to keep per source column. */
  alternativesPerColumn?: number;
}

export function matchColumns(
  source: DatasetProfile,
  target: DatasetProfile,
  options: MatchOptions = {},
): MatchResult {
  const threshold = options.threshold ?? DEFAULT_MATCH_THRESHOLD;
  const alternatives = options.alternativesPerColumn ?? 3;

  const scored: ScoredPair[] = [];
  for (const sourceColumn of source.columns) {
    for (const targetColumn of target.columns) {
      scored.push(scorePair(sourceColumn, targetColumn));
    }
  }

  const sorted = [...scored].sort(
    (a, b) =>
      b.confidence - a.confidence ||
      a.source.index - b.source.index ||
      a.target.index - b.target.index,
  );

  const usedSource = new Set<string>();
  const usedTarget = new Set<string>();
  const pairs: ScoredPair[] = [];

  for (const pair of sorted) {
    if (pair.confidence < threshold) break;
    if (usedSource.has(pair.source.name) || usedTarget.has(pair.target.name)) continue;
    usedSource.add(pair.source.name);
    usedTarget.add(pair.target.name);
    pairs.push(pair);
  }

  pairs.sort((a, b) => a.source.index - b.source.index);

  const candidates = topCandidates(sorted, alternatives);

  return {
    pairs,
    unmatchedSource: source.columns.filter((column) => !usedSource.has(column.name)).map((column) => column.name),
    unmatchedTarget: target.columns.filter((column) => !usedTarget.has(column.name)).map((column) => column.name),
    candidates,
  };
}

function topCandidates(sorted: readonly ScoredPair[], perColumn: number): ScoredPair[] {
  const counts = new Map<string, number>();
  const kept: ScoredPair[] = [];

  for (const pair of sorted) {
    const seen = counts.get(pair.source.name) ?? 0;
    if (seen >= perColumn) continue;
    if (pair.confidence <= 0.15) continue;
    counts.set(pair.source.name, seen + 1);
    kept.push(pair);
  }

  return kept;
}

/** Alternative pairings for one source column, strongest first. */
export function alternativesFor(result: MatchResult, sourceColumn: string): ScoredPair[] {
  const chosen = result.pairs.find((pair) => pair.source.name === sourceColumn);
  return result.candidates
    .filter((pair) => pair.source.name === sourceColumn && pair.target.name !== chosen?.target.name)
    .sort((a, b) => b.confidence - a.confidence);
}
