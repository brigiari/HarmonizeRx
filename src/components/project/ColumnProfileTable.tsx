"use client";

import { useMemo, useState } from "react";
import type { ColumnProfile, DatasetProfile } from "@/domain/types";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { MetaChip, SensitivityBadge } from "@/components/ui/Badge";
import { Meter } from "@/components/charts/BarRows";
import { unitLabel } from "@/domain/units/unitRegistry";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/cn";

type SortKey = "index" | "name" | "missing" | "distinct";

/**
 * The full profile of one dataset, one row per column.
 *
 * Each row expands to show the detail that does not fit in a table cell: the
 * distribution summary, the observed permissible values, the missing-value
 * tokens that were recognised, and why the column was flagged.
 */
export function ColumnProfileTable({ profile }: { profile: DatasetProfile }) {
  const [sort, setSort] = useState<SortKey>("index");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const rows = useMemo(() => {
    const filtered = profile.columns.filter((column) => {
      if (query.trim() === "") return true;
      const needle = query.trim().toLowerCase();
      return (
        column.name.toLowerCase().includes(needle) ||
        (column.label ?? "").toLowerCase().includes(needle) ||
        column.inferredType.includes(needle)
      );
    });

    const sorted = [...filtered];
    switch (sort) {
      case "name":
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "missing":
        sorted.sort((a, b) => b.missingRate - a.missingRate || a.name.localeCompare(b.name));
        break;
      case "distinct":
        sorted.sort((a, b) => b.distinctCount - a.distinctCount || a.name.localeCompare(b.name));
        break;
      default:
        sorted.sort((a, b) => a.index - b.index);
    }
    return sorted;
  }, [profile.columns, query, sort]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 px-5 py-3">
        <label className="text-xs text-ink-2">
          <span className="block font-medium">Filter columns</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="name, label or type"
            className="mt-1 w-56 rounded-md border border-line-strong bg-card px-2.5 py-1.5 text-sm text-ink"
          />
        </label>
        <label className="text-xs text-ink-2">
          <span className="block font-medium">Sort by</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            className="mt-1 rounded-md border border-line-strong bg-card px-2.5 py-1.5 text-sm text-ink"
          >
            <option value="index">File order</option>
            <option value="name">Name</option>
            <option value="missing">Missingness</option>
            <option value="distinct">Distinct values</option>
          </select>
        </label>
      </div>

      <Table caption={`Column profile for ${profile.name}`}>
        <Thead>
          <Tr>
            <Th>Column</Th>
            <Th>Type</Th>
            <Th>Unit</Th>
            <Th numeric>Missing</Th>
            <Th numeric>Distinct</Th>
            <Th>Summary</Th>
            <Th>Flag</Th>
          </Tr>
        </Thead>
        <Tbody>
          {rows.length === 0 ? (
            <Tr>
              <Td colSpan={7} className="py-6 text-center text-sm text-ink-3">
                No columns match &ldquo;{query}&rdquo;.
              </Td>
            </Tr>
          ) : (
            rows.map((column) => (
              <ColumnRow
                key={column.name}
                column={column}
                expanded={expanded === column.name}
                onToggle={() => setExpanded(expanded === column.name ? null : column.name)}
              />
            ))
          )}
        </Tbody>
      </Table>
    </div>
  );
}

function ColumnRow({
  column,
  expanded,
  onToggle,
}: {
  column: ColumnProfile;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <Tr className={cn(expanded && "bg-card-sunken")}>
        <Td>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="text-left font-mono text-[13px] text-ink hover:text-accent-strong hover:underline"
          >
            <span aria-hidden="true" className="mr-1.5 inline-block w-2 text-ink-3">
              {expanded ? "▾" : "▸"}
            </span>
            {column.name}
          </button>
          {column.label ? <p className="mt-0.5 ml-5 text-xs text-ink-3">{column.label}</p> : null}
        </Td>
        <Td>
          <MetaChip title={`Inferred with ${formatPercent(column.typeConfidence)} confidence`}>
            {column.inferredType}
          </MetaChip>
          {column.dateFormat ? (
            <span className="ml-1.5 font-mono text-[11px] text-ink-3">{column.dateFormat}</span>
          ) : null}
        </Td>
        <Td>
          {column.unit ? (
            <MetaChip title={`${column.unit.quantity} · detected from ${column.unit.source.replace("-", " ")}`}>
              {unitLabel(column.unit.symbol)}
            </MetaChip>
          ) : (
            <span className="text-xs text-ink-3">—</span>
          )}
        </Td>
        <Td numeric>
          <span className="inline-flex items-center gap-2">
            <Meter
              value={column.missingRate}
              label={`${formatPercent(column.missingRate, 1)} missing`}
              color={
                column.missingRate >= 0.4
                  ? "var(--color-severity-critical)"
                  : column.missingRate >= 0.15
                    ? "var(--color-severity-warning)"
                    : "var(--color-accent)"
              }
            />
            <span>{formatPercent(column.missingRate, 1)}</span>
          </span>
        </Td>
        <Td numeric>{column.distinctCount}</Td>
        <Td className="max-w-xs">
          <span className="text-xs text-ink-2">{summaryText(column)}</span>
        </Td>
        <Td>
          <SensitivityBadge level={column.sensitivity.level} />
        </Td>
      </Tr>

      {expanded ? (
        <Tr className="bg-card-sunken">
          <Td colSpan={7} className="px-5 py-4">
            <ColumnDetail column={column} />
          </Td>
        </Tr>
      ) : null}
    </>
  );
}

function summaryText(column: ColumnProfile): string {
  if (column.numeric) {
    return `${formatNumber(column.numeric.min)} – ${formatNumber(column.numeric.max)} · median ${formatNumber(column.numeric.median)}`;
  }
  if (column.categories) {
    return column.categories
      .slice(0, 4)
      .map((category) => category.value)
      .join(" · ");
  }
  return column.sampleValues.slice(0, 2).join(" · ") || "—";
}

function ColumnDetail({ column }: { column: ColumnProfile }) {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      <div>
        <h4 className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Completeness</h4>
        <dl className="mt-2 space-y-1 text-xs text-ink-2">
          <div className="flex justify-between gap-4">
            <dt>Rows</dt>
            <dd className="numeric">{column.totalRows}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Missing</dt>
            <dd className="numeric">
              {column.missingCount} ({formatPercent(column.missingRate, 1)})
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>Distinct</dt>
            <dd className="numeric">{column.distinctCount}</dd>
          </div>
        </dl>
        {column.missingTokens.filter((token) => token !== "").length > 0 ? (
          <p className="mt-2 text-xs text-ink-3">
            Treated as missing:{" "}
            {column.missingTokens
              .filter((token) => token !== "")
              .map((token) => `"${token}"`)
              .join(", ")}
            .
          </p>
        ) : null}
      </div>

      <div>
        <h4 className="text-xs font-semibold tracking-wide text-ink-2 uppercase">
          {column.numeric ? "Distribution" : "Observed values"}
        </h4>
        {column.numeric ? (
          <dl className="mt-2 space-y-1 text-xs text-ink-2">
            {(
              [
                ["Minimum", column.numeric.min],
                ["25th percentile", column.numeric.p25],
                ["Median", column.numeric.median],
                ["75th percentile", column.numeric.p75],
                ["Maximum", column.numeric.max],
                ["Mean", column.numeric.mean],
                ["Std. deviation", column.numeric.stdDev],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt>{label}</dt>
                <dd className="numeric">{formatNumber(value)}</dd>
              </div>
            ))}
          </dl>
        ) : column.categories ? (
          <ul className="mt-2 space-y-1">
            {column.categories.map((category) => (
              <li key={category.value} className="flex items-center gap-2 text-xs text-ink-2">
                <Meter value={category.rate} label={`${category.value}: ${formatPercent(category.rate, 1)}`} />
                <span className="font-mono">{category.value}</span>
                <span className="numeric ml-auto text-ink-3">
                  {category.count} ({formatPercent(category.rate, 0)})
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-2 space-y-0.5 font-mono text-xs text-ink-2">
            {column.sampleValues.map((value) => (
              <li key={value}>{value}</li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h4 className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Disclosure screening</h4>
        <ul className="mt-2 space-y-1.5 text-xs text-ink-2">
          {column.sensitivity.reasons.map((reason) => (
            <li key={reason} className="flex gap-2">
              <span aria-hidden="true" className="text-ink-3">
                •
              </span>
              <span>{reason}</span>
            </li>
          ))}
        </ul>
        {column.description ? <p className="mt-3 text-xs text-ink-3">{column.description}</p> : null}
        {column.unit ? (
          <p className="mt-3 text-xs text-ink-3">
            Unit {unitLabel(column.unit.symbol)} ({column.unit.quantity}) determined from{" "}
            {column.unit.source.replace(/-/g, " ")} at {formatPercent(column.unit.confidence)} confidence.
          </p>
        ) : null}
      </div>
    </div>
  );
}
