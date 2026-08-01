"use client";

import type { ColumnProfile, TransformationStep } from "@/domain/types";
import { previewTransformation } from "@/domain/transform/applyTransformation";
import { UNIT_DEFINITIONS, getUnit, unitLabel } from "@/domain/units/unitRegistry";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { MetaChip } from "@/components/ui/Badge";

/**
 * The proposed transformation, as an editable checklist plus a live preview.
 *
 * A reviewer can exclude any step. The preview re-runs the *actual* transform
 * engine on real sample values from the dataset, so what is shown here is what
 * the exported specification will do — the plan and its behaviour cannot drift.
 */

export function stepKey(step: TransformationStep, index: number): string {
  return `${index}:${step.appliesTo}:${step.kind}`;
}

const KIND_LABELS: Record<TransformationStep["kind"], string> = {
  rename: "Rename",
  cast: "Cast type",
  "convert-unit": "Convert unit",
  "parse-date": "Parse date",
  "recode-categories": "Recode categories",
  "normalize-missing": "Normalise missing",
  round: "Round",
  pseudonymize: "Pseudonymise",
  "review-required": "Manual review",
};

interface TransformationEditorProps {
  /** The full plan, including steps the reviewer has excluded. */
  allSteps: TransformationStep[];
  /** Keys of steps currently excluded from the decision. */
  excluded: Set<string>;
  onToggle: (key: string) => void;
  sourceColumn?: ColumnProfile;
  targetColumn?: ColumnProfile;
  unifiedUnit?: string;
  onUnitChange: (unit: string | undefined) => void;
  readOnly?: boolean;
}

export function TransformationEditor({
  allSteps,
  excluded,
  onToggle,
  sourceColumn,
  targetColumn,
  unifiedUnit,
  onUnitChange,
  readOnly,
}: TransformationEditorProps) {
  const activeSteps = allSteps.filter((step, index) => !excluded.has(stepKey(step, index)));
  const unitOptions = compatibleUnits(sourceColumn, targetColumn);

  return (
    <div className="space-y-5">
      {unitOptions.length > 1 ? (
        <div>
          <label htmlFor="unified-unit" className="block text-xs font-medium text-ink-2">
            Harmonize to unit
          </label>
          <p className="mt-0.5 text-xs text-ink-3">
            Changing this rebuilds the conversion steps below. The default is the concept&rsquo;s canonical
            unit, not whichever dataset happened to be uploaded second.
          </p>
          <select
            id="unified-unit"
            disabled={readOnly}
            value={unifiedUnit ?? ""}
            onChange={(event) => onUnitChange(event.target.value || undefined)}
            className="mt-1.5 rounded-md border border-line-strong bg-card px-2.5 py-1.5 text-sm text-ink disabled:opacity-60"
          >
            {unitOptions.map((symbol) => (
              <option key={symbol} value={symbol}>
                {unitLabel(symbol)} — {getUnit(symbol)?.label ?? symbol}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Transformation steps</p>
        {allSteps.length === 0 ? (
          <p className="mt-2 text-sm text-ink-3">
            No transformation needed — both columns already share a name, type, unit and encoding.
          </p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {allSteps.map((step, index) => {
              const key = stepKey(step, index);
              const isExcluded = excluded.has(key);
              return (
                <li key={key}>
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 transition-colors ${
                      isExcluded ? "border-line bg-card-sunken opacity-60" : "border-line bg-card"
                    } ${readOnly ? "cursor-default" : "hover:border-line-strong"}`}
                  >
                    <input
                      type="checkbox"
                      checked={!isExcluded}
                      disabled={readOnly}
                      onChange={() => onToggle(key)}
                      className="mt-0.5 size-3.5 shrink-0 accent-[var(--color-accent)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <MetaChip>{KIND_LABELS[step.kind]}</MetaChip>
                        <span className="text-[11px] text-ink-3">
                          {step.appliesTo === "both" ? "both datasets" : `${step.appliesTo} dataset`}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-ink-2">{step.description}</span>
                      {step.kind === "recode-categories" ? <RecodeTable step={step} /> : null}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {sourceColumn || targetColumn ? (
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">
            Preview on real sample values
          </p>
          <p className="mt-0.5 text-xs text-ink-3">
            The engine that runs the exported specification produced these values.
          </p>
          <div className="mt-2 grid gap-4 lg:grid-cols-2">
            {sourceColumn ? (
              <PreviewTable column={sourceColumn} steps={activeSteps} side="source" />
            ) : null}
            {targetColumn ? (
              <PreviewTable column={targetColumn} steps={activeSteps} side="target" />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RecodeTable({ step }: { step: TransformationStep }) {
  const map = step.params.map;
  if (typeof map !== "object" || map === null) return null;
  const entries = Object.entries(map).filter(([, value]) => typeof value === "string");
  if (entries.length === 0) return null;

  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      {entries.map(([from, to]) => (
        <span
          key={from}
          className="inline-flex items-center gap-1 rounded border border-line bg-card-sunken px-1.5 py-0.5 font-mono text-[11px] text-ink-2"
        >
          {from}
          <span aria-hidden="true" className="text-accent">
            →
          </span>
          {String(to)}
        </span>
      ))}
    </span>
  );
}

function PreviewTable({
  column,
  steps,
  side,
}: {
  column: ColumnProfile;
  steps: TransformationStep[];
  side: "source" | "target";
}) {
  const samples = [
    ...column.sampleValues.slice(0, 4),
    ...column.missingTokens.filter((token) => token !== "").slice(0, 1),
  ];
  const rows = previewTransformation(samples, steps, side);

  return (
    <div className="rounded-md border border-line">
      <p className="border-b border-line bg-card-sunken px-3 py-1.5 font-mono text-[11px] text-ink-2">
        {column.name}
      </p>
      <Table caption={`Transformation preview for ${column.name}`}>
        <Thead>
          <Tr>
            <Th>Raw</Th>
            <Th>Harmonized</Th>
          </Tr>
        </Thead>
        <Tbody>
          {rows.map((row, index) => (
            <Tr key={`${row.raw}-${index}`}>
              <Td className="font-mono text-xs">{row.raw === "" ? "(blank)" : row.raw}</Td>
              <Td className="font-mono text-xs">
                {row.transformed === null ? (
                  <span className="text-ink-3 italic">null (missing)</span>
                ) : (
                  String(row.transformed)
                )}
                {row.note ? <span className="mt-0.5 block text-[11px] text-ink-3">{row.note}</span> : null}
              </Td>
            </Tr>
          ))}
        </Tbody>
      </Table>
    </div>
  );
}

/** Units both columns could be expressed in, given their detected quantity. */
function compatibleUnits(source?: ColumnProfile, target?: ColumnProfile): string[] {
  const quantities = new Set(
    [source?.unit?.quantity, target?.unit?.quantity].filter((value): value is string => Boolean(value)),
  );
  if (quantities.size === 0) return [];

  return UNIT_DEFINITIONS.filter((unit) => quantities.has(unit.quantity)).map((unit) => unit.symbol);
}
