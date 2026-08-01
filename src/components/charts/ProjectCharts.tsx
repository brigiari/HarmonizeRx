import type { DatasetProfile, HarmonizationReport } from "@/domain/types";
import { formatPercent } from "@/lib/format";
import { ChartFrame, type LegendItem } from "./ChartFrame";
import { BarRows, StackedBar, type BarRow } from "./BarRows";

/**
 * The three views the report needs: how complete the data is, how much of the
 * schema has been reviewed, and what remains unresolved.
 */

export const STATUS_COLORS = {
  approved: "var(--color-status-approved)",
  modified: "var(--color-status-modified)",
  pending: "var(--color-status-pending)",
  rejected: "var(--color-status-rejected)",
} as const;

/** Missingness is a magnitude, so one hue is stepped rather than recoloured. */
function missingnessColor(rate: number): string {
  if (rate >= 0.4) return "var(--color-severity-critical)";
  if (rate >= 0.15) return "var(--color-severity-warning)";
  return "var(--color-accent)";
}

interface MissingnessChartProps {
  profile: DatasetProfile;
  /** Show only the worst N columns; omit for all. */
  limit?: number;
}

export function MissingnessChart({ profile, limit }: MissingnessChartProps) {
  const ranked = [...profile.columns]
    .sort((a, b) => b.missingRate - a.missingRate || a.name.localeCompare(b.name))
    .slice(0, limit ?? profile.columns.length);

  const rows: BarRow[] = ranked.map((column) => ({
    label: column.name,
    value: column.missingRate,
    color: missingnessColor(column.missingRate),
    meta: column.missingTokens.filter((token) => token !== "").join(", ") || undefined,
    title: `${column.name}: ${column.missingCount} of ${column.totalRows} rows missing (${formatPercent(column.missingRate, 1)})`,
  }));

  return (
    <ChartFrame
      title="Missingness by column"
      description={`Share of rows with no observation, ${profile.name}. Bars are shaded once missingness passes 15% and again at 40%.`}
      legend={[
        { label: "Under 15%", color: "var(--color-accent)" },
        { label: "15–40%", color: "var(--color-severity-warning)" },
        { label: "Over 40%", color: "var(--color-severity-critical)" },
      ]}
      tableHeaders={["Column", "Missing rows", "Missing rate"]}
      tableRows={ranked.map((column) => [
        column.name,
        `${column.missingCount} / ${column.totalRows}`,
        formatPercent(column.missingRate, 1),
      ])}
      empty="No columns to profile."
    >
      <BarRows rows={rows} max={1} formatValue={(value) => formatPercent(value, 1)} />
    </ChartFrame>
  );
}

export function CoverageChart({ report }: { report: HarmonizationReport }) {
  const { coverage } = report;

  const segments = [
    { label: "Approved", value: coverage.approved, color: STATUS_COLORS.approved, glyph: "✓" },
    { label: "Modified", value: coverage.modified, color: STATUS_COLORS.modified, glyph: "✎" },
    { label: "Rejected", value: coverage.rejected, color: STATUS_COLORS.rejected, glyph: "✕" },
    { label: "Pending", value: coverage.pending, color: STATUS_COLORS.pending, glyph: "○" },
  ];

  const legend: LegendItem[] = segments.map((segment) => ({
    label: segment.label,
    color: segment.color,
    glyph: segment.glyph,
    value: String(segment.value),
  }));

  return (
    <ChartFrame
      title="Mapping review coverage"
      description={`${coverage.totalSuggestions} proposed mappings by review decision.`}
      legend={legend}
      tableHeaders={["Decision", "Mappings", "Share"]}
      tableRows={segments.map((segment) => [
        segment.label,
        segment.value,
        coverage.totalSuggestions === 0 ? "—" : formatPercent(segment.value / coverage.totalSuggestions, 0),
      ])}
    >
      <div className="space-y-4">
        <StackedBar segments={segments} emptyLabel="No mappings proposed" />
        <BarRows
          rows={[
            {
              label: report.datasets.source.name,
              value: coverage.sourceCoverageRate,
              title: `${coverage.sourceColumnsMapped} of ${report.datasets.source.columns} columns in ${report.datasets.source.name} are covered by an accepted mapping`,
              meta: `${coverage.sourceColumnsMapped}/${report.datasets.source.columns} columns`,
            },
            {
              label: report.datasets.target.name,
              value: coverage.targetCoverageRate,
              title: `${coverage.targetColumnsMapped} of ${report.datasets.target.columns} columns in ${report.datasets.target.name} are covered by an accepted mapping`,
              meta: `${coverage.targetColumnsMapped}/${report.datasets.target.columns} columns`,
            },
          ]}
          max={1}
          labelWidth="12rem"
          formatValue={(value) => formatPercent(value, 0)}
        />
        <p className="text-xs text-ink-3">
          Column coverage counts only approved and modified mappings. Pending suggestions are excluded from
          the harmonized schema until a reviewer decides on them.
        </p>
      </div>
    </ChartFrame>
  );
}

const CONFLICT_LABELS: Record<string, string> = {
  "unit-mismatch": "Unit mismatch",
  "type-mismatch": "Type mismatch",
  "date-format-mismatch": "Date format",
  "category-mismatch": "Category encoding",
  "category-cardinality": "Category cardinality",
  "missing-value-convention": "Missing-value convention",
  "missingness-divergence": "Missingness divergence",
  "range-divergence": "Range divergence",
  "precision-loss": "Precision loss",
  "identifier-risk": "Identifier risk",
  "unmapped-column": "Unmapped column",
  "low-confidence": "Low confidence",
};

export function conflictLabel(code: string): string {
  return CONFLICT_LABELS[code] ?? code;
}

export function ConflictChart({ report }: { report: HarmonizationReport }) {
  const codes = report.conflicts.byCode;
  const max = Math.max(...codes.map((entry) => entry.count), 1);

  return (
    <ChartFrame
      title="Conflicts by type"
      description={`${report.conflicts.total} detected in total, ${report.conflicts.unresolved} still unresolved. A conflict counts as resolved once its mapping is reviewed — or explicitly accepted with a note, for critical conflicts.`}
      legend={[
        { label: "Unresolved", color: "var(--color-severity-critical)", glyph: "▲" },
        { label: "Resolved or accepted", color: "var(--color-line-strong)", glyph: "✓" },
      ]}
      tableHeaders={["Conflict type", "Detected", "Unresolved"]}
      tableRows={codes.map((entry) => [conflictLabel(entry.code), entry.count, entry.unresolved])}
      empty="No conflicts detected."
    >
      <ul className="space-y-2">
        {codes.map((entry) => (
          <li key={entry.code} className="flex items-center gap-3">
            <span
              className="w-28 max-w-[42%] shrink-0 truncate text-[11px] text-ink-2 sm:w-44"
              title={conflictLabel(entry.code)}
            >
              {conflictLabel(entry.code)}
            </span>
            <span
              className="min-w-0 flex-1"
              title={`${conflictLabel(entry.code)}: ${entry.unresolved} unresolved of ${entry.count} detected`}
            >
              <span className="flex h-3.5 gap-0.5" style={{ width: `${(entry.count / max) * 100}%` }}>
                {entry.unresolved > 0 ? (
                  <span
                    className="rounded-l-[2px] last:rounded-r-[4px]"
                    style={{
                      width: `${(entry.unresolved / entry.count) * 100}%`,
                      backgroundColor: "var(--color-severity-critical)",
                    }}
                  />
                ) : null}
                {entry.count - entry.unresolved > 0 ? (
                  <span
                    className="rounded-r-[4px] first:rounded-l-[2px]"
                    style={{
                      width: `${((entry.count - entry.unresolved) / entry.count) * 100}%`,
                      backgroundColor: "var(--color-line-strong)",
                    }}
                  />
                ) : null}
              </span>
            </span>
            <span className="numeric w-14 shrink-0 text-right text-xs text-ink-2 sm:w-20">
              {entry.unresolved} / {entry.count}
            </span>
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}

interface ConfidenceHistogramProps {
  confidences: number[];
}

/** Distribution of suggestion confidence, in ten-point bins. */
export function ConfidenceHistogram({ confidences }: ConfidenceHistogramProps) {
  const bins = Array.from({ length: 10 }, (_, index) => ({
    label: `${index * 10}–${index * 10 + 10}%`,
    value: 0,
  }));

  for (const confidence of confidences) {
    const index = Math.min(9, Math.max(0, Math.floor(confidence * 10)));
    const bin = bins[index];
    if (bin) bin.value += 1;
  }

  return (
    <ChartFrame
      title="Suggestion confidence"
      description="How many proposed mappings fall into each confidence band. Low-confidence proposals deserve the closest reading."
      tableHeaders={["Confidence band", "Mappings"]}
      tableRows={bins.map((bin) => [bin.label, bin.value])}
      empty="No suggestions generated."
    >
      <BarRows
        rows={bins.map((bin, index) => ({
          label: bin.label,
          value: bin.value,
          color: index < 6 ? "var(--color-severity-warning)" : "var(--color-accent)",
          title: `${bin.value} mapping(s) with ${bin.label} confidence`,
        }))}
        labelWidth="6rem"
        formatValue={(value) => String(value)}
      />
    </ChartFrame>
  );
}
