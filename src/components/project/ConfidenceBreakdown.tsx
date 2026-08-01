"use client";

import type { MappingEvidence } from "@/domain/types";
import { formatPercent } from "@/lib/format";

const FACTOR_LABELS: Record<MappingEvidence["factor"], string> = {
  "name-similarity": "Name similarity",
  "vocabulary-synonym": "Research concept",
  "type-agreement": "Type agreement",
  "unit-compatibility": "Unit compatibility",
  "value-overlap": "Value overlap",
  "distribution-overlap": "Distribution overlap",
  "dictionary-label": "Dictionary label",
};

/**
 * The confidence score, decomposed.
 *
 * A number on its own is not reviewable, so every factor that contributed is
 * shown with its own score, its weight, and the sentence explaining what it
 * found. A reviewer can disagree with a specific piece of evidence rather than
 * with an opaque total.
 */
export function ConfidenceBreakdown({
  confidence,
  evidence,
}: {
  confidence: number;
  evidence: MappingEvidence[];
}) {
  const totalWeight = evidence.reduce((sum, item) => sum + item.weight, 0);

  if (evidence.length === 0) {
    return (
      <p className="text-sm text-ink-3">
        No evidence was gathered — this column had no counterpart above the matching threshold.
      </p>
    );
  }

  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="numeric text-2xl font-semibold tracking-tight text-ink">
          {formatPercent(confidence)}
        </span>
        <span className="text-xs text-ink-3">
          weighted average of {evidence.length} evidence factor{evidence.length === 1 ? "" : "s"}
        </span>
      </div>

      <ul className="mt-3 space-y-2.5">
        {evidence.map((item) => {
          const share = totalWeight === 0 ? 0 : item.weight / totalWeight;
          return (
            <li key={item.factor}>
              <div className="flex items-center gap-3">
                <span className="w-24 max-w-[40%] shrink-0 truncate text-xs font-medium text-ink-2 sm:w-36">
                  {FACTOR_LABELS[item.factor]}
                </span>
                <span
                  className="relative h-2.5 min-w-0 flex-1 rounded-[2px] bg-card-sunken"
                  title={`Scored ${formatPercent(item.score)} at ${formatPercent(share)} of the total weight`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 rounded-r-[4px]"
                    style={{
                      width: `${Math.max(item.score * 100, item.score > 0 ? 2 : 0)}%`,
                      backgroundColor:
                        item.score >= 0.6
                          ? "var(--color-accent)"
                          : item.score >= 0.3
                            ? "var(--color-severity-warning)"
                            : "var(--color-severity-critical)",
                    }}
                  />
                </span>
                <span className="numeric w-10 shrink-0 text-right text-xs text-ink-2">
                  {formatPercent(item.score)}
                </span>
                <span className="numeric hidden w-12 shrink-0 text-right text-[11px] text-ink-3 sm:block">
                  ×{share.toFixed(2)}
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-3 sm:ml-[9.75rem]">{item.explanation}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
