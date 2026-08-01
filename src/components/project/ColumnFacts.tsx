"use client";

import type { ColumnProfile } from "@/domain/types";
import { MetaChip, SensitivityBadge } from "@/components/ui/Badge";
import { Meter } from "@/components/charts/BarRows";
import { unitLabel } from "@/domain/units/unitRegistry";
import { formatNumber, formatPercent } from "@/lib/format";

/**
 * One side of the side-by-side comparison.
 *
 * The two panels are rendered from the same component so that differences
 * between the datasets are differences in the data, never differences in
 * presentation — that is the whole point of putting them next to each other.
 */
export function ColumnFacts({
  column,
  role,
  datasetName,
}: {
  column: ColumnProfile | undefined;
  role: "source" | "target";
  datasetName: string;
}) {
  if (!column) {
    return (
      <div className="rounded-md border border-dashed border-line-strong bg-card-sunken p-4">
        <p className="text-xs font-semibold tracking-wide text-ink-3 uppercase">{datasetName}</p>
        <p className="mt-2 text-sm text-ink-3">
          No counterpart in this dataset. The variable exists only in the other cohort.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-md border border-line bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{datasetName}</p>
          <p className="mt-1 truncate font-mono text-sm font-medium text-ink" title={column.name}>
            {column.name}
          </p>
          {column.label ? <p className="mt-0.5 text-xs text-ink-3">{column.label}</p> : null}
        </div>
        <SensitivityBadge level={column.sensitivity.level} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <MetaChip title={`Type inferred with ${formatPercent(column.typeConfidence)} confidence`}>
          {column.inferredType}
        </MetaChip>
        {column.unit ? (
          <MetaChip title={`${column.unit.quantity}, from ${column.unit.source.replace(/-/g, " ")}`}>
            {unitLabel(column.unit.symbol)}
          </MetaChip>
        ) : null}
        {column.dateFormat ? <MetaChip title="Detected date layout">{column.dateFormat}</MetaChip> : null}
      </div>

      <dl className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs">
        <Row label="Missing">
          <span className="inline-flex items-center gap-2">
            <Meter
              value={column.missingRate}
              label={`${formatPercent(column.missingRate, 1)} missing`}
              color={column.missingRate >= 0.15 ? "var(--color-severity-warning)" : "var(--color-accent)"}
            />
            <span className="numeric">
              {formatPercent(column.missingRate, 1)} ({column.missingCount})
            </span>
          </span>
        </Row>
        <Row label="Distinct">
          <span className="numeric">{column.distinctCount}</span>
        </Row>
        {column.numeric ? (
          <>
            <Row label="Range">
              <span className="numeric">
                {formatNumber(column.numeric.min)} – {formatNumber(column.numeric.max)}
              </span>
            </Row>
            <Row label="Median (IQR)">
              <span className="numeric">
                {formatNumber(column.numeric.median)} ({formatNumber(column.numeric.p25)}–
                {formatNumber(column.numeric.p75)})
              </span>
            </Row>
          </>
        ) : null}
        {column.missingTokens.filter((token) => token !== "").length > 0 ? (
          <Row label="Missing as">
            <span className="font-mono">
              {column.missingTokens
                .filter((token) => token !== "")
                .map((token) => `"${token}"`)
                .join(", ")}
            </span>
          </Row>
        ) : null}
      </dl>

      {column.categories ? (
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Permissible values</p>
          <ul className="mt-1.5 space-y-1">
            {column.categories.map((category) => (
              <li key={category.value} className="flex items-center gap-2 text-xs text-ink-2">
                <Meter value={category.rate} label={`${category.value}: ${formatPercent(category.rate, 1)}`} />
                <span className="truncate font-mono">{category.value}</span>
                <span className="numeric ml-auto shrink-0 text-ink-3">{formatPercent(category.rate, 0)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Sample values</p>
          <p className="mt-1.5 truncate font-mono text-xs text-ink-2" title={column.sampleValues.join(", ")}>
            {column.sampleValues.slice(0, 5).join(", ") || "—"}
          </p>
        </div>
      )}

      <p className="sr-only">
        Column {column.name} from {role} dataset {datasetName}.
      </p>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <dt className="shrink-0 text-ink-3">{label}</dt>
      <dd className="min-w-0 text-right break-words text-ink-2">{children}</dd>
    </div>
  );
}
