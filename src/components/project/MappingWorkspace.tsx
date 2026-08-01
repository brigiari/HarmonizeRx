"use client";

import { useEffect, useMemo, useState } from "react";
import type { MappingRecord, MappingStatus, Project, TransformationStep } from "@/domain/types";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { MetaChip, SeverityBadge, StatusBadge } from "@/components/ui/Badge";
import { ColumnFacts } from "./ColumnFacts";
import { ConfidenceBreakdown } from "./ConfidenceBreakdown";
import { TransformationEditor, stepKey } from "./TransformationEditor";
import { buildTransformation } from "@/domain/transform/buildTransformation";
import { unitLabel } from "@/domain/units/unitRegistry";
import { useProjectStore } from "@/store/projectStore";
import { conflictLabel } from "@/components/charts/ProjectCharts";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";

type Filter = "all" | MappingStatus | "conflicts";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "conflicts", label: "With conflicts" },
  { key: "approved", label: "Approved" },
  { key: "modified", label: "Modified" },
  { key: "rejected", label: "Rejected" },
];

export function MappingWorkspace({ project }: { project: Project }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(project.mappings[0]?.suggestion.id ?? null);

  const visible = useMemo(() => filterMappings(project.mappings, filter), [project.mappings, filter]);

  // Keep the selection valid when the filter narrows past the current row.
  useEffect(() => {
    if (visible.length === 0) return;
    if (!visible.some((record) => record.suggestion.id === selectedId)) {
      setSelectedId(visible[0]?.suggestion.id ?? null);
    }
  }, [visible, selectedId]);

  const selected = project.mappings.find((record) => record.suggestion.id === selectedId);

  return (
    // `min-w-0` on both columns: grid items default to min-width:auto, which
    // lets long monospaced column names push the whole page wider.
    <div className="grid gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <div className="min-w-0 xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader
            title="Proposed mappings"
            description={`${visible.length} of ${project.mappings.length} shown`}
          />
          <div className="flex flex-wrap gap-1 border-b border-line px-3 py-2.5">
            {FILTERS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={filter === option.key}
                onClick={() => setFilter(option.key)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs transition-colors",
                  filter === option.key
                    ? "border-accent bg-accent-soft font-medium text-accent-strong"
                    : "border-line text-ink-3 hover:border-line-strong hover:text-ink",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-3">No mappings match this filter.</p>
          ) : (
            <ul className="max-h-[70vh] overflow-y-auto">
              {visible.map((record) => (
                <MappingListItem
                  key={record.suggestion.id}
                  record={record}
                  selected={record.suggestion.id === selectedId}
                  onSelect={() => setSelectedId(record.suggestion.id)}
                />
              ))}
            </ul>
          )}
        </Card>
      </div>

      {selected ? (
        <MappingDetail key={selected.suggestion.id} project={project} record={selected} />
      ) : (
        <Card>
          <CardBody className="py-16 text-center text-sm text-ink-3">
            Select a mapping to review it.
          </CardBody>
        </Card>
      )}
    </div>
  );
}

function filterMappings(mappings: MappingRecord[], filter: Filter): MappingRecord[] {
  switch (filter) {
    case "all":
      return mappings;
    case "conflicts":
      return mappings.filter((record) =>
        record.suggestion.conflicts.some((conflict) => conflict.severity !== "info"),
      );
    default:
      return mappings.filter((record) => record.decision.status === filter);
  }
}

function MappingListItem({
  record,
  selected,
  onSelect,
}: {
  record: MappingRecord;
  selected: boolean;
  onSelect: () => void;
}) {
  const { suggestion, decision } = record;
  const actionable = suggestion.conflicts.filter((conflict) => conflict.severity !== "info").length;

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "block w-full border-b border-line px-4 py-3 text-left transition-colors",
          selected ? "border-l-2 border-l-accent bg-accent-soft/60" : "hover:bg-card-sunken",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 font-mono text-xs text-ink">
            <span className="block truncate">{suggestion.sourceColumn ?? "— none —"}</span>
            <span className="block truncate text-ink-3">
              <span aria-hidden="true" className="text-accent">
                ↔{" "}
              </span>
              {suggestion.targetColumn ?? "— none —"}
            </span>
          </p>
          <span className="numeric shrink-0 text-xs font-semibold text-ink-2">
            {formatPercent(suggestion.confidence)}
          </span>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StatusBadge status={decision.status} />
          {actionable > 0 ? (
            <span className="text-[11px] text-[var(--color-severity-warning-ink)]">
              <span aria-hidden="true">▲ </span>
              {actionable} conflict{actionable === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>
      </button>
    </li>
  );
}

function MappingDetail({ project, record }: { project: Project; record: MappingRecord }) {
  const updateDecision = useProjectStore((state) => state.updateDecision);
  const resetDecision = useProjectStore((state) => state.resetDecision);

  const sourceColumn = project.source.columns.find((column) => column.name === record.suggestion.sourceColumn);
  const targetColumn = project.target.columns.find((column) => column.name === record.suggestion.targetColumn);

  const [unifiedName, setUnifiedName] = useState(record.decision.unifiedName);
  const [unifiedUnit, setUnifiedUnit] = useState(record.decision.unifiedUnit);
  const [note, setNote] = useState(record.decision.note ?? "");
  const [excluded, setExcluded] = useState<Set<string>>(() => initialExclusions(record));

  // The full plan for the chosen name and unit; excluded steps are hidden from
  // the decision but stay visible so the reviewer can put them back.
  const allSteps = useMemo<TransformationStep[]>(() => {
    if (!sourceColumn || !targetColumn) return record.suggestion.transformation;
    return buildTransformation({
      source: sourceColumn,
      target: targetColumn,
      unifiedName,
      preferredUnit: unifiedUnit,
    }).steps;
  }, [sourceColumn, targetColumn, unifiedName, unifiedUnit, record.suggestion.transformation]);

  const activeSteps = allSteps.filter((step, index) => !excluded.has(stepKey(step, index)));

  // Only changes to the mapping itself count as a modification. A reviewer note
  // is metadata about the decision, not a change to the plan — typing one must
  // not turn "approve as suggested" into "save as modified".
  const planChanged =
    unifiedName !== record.decision.unifiedName ||
    unifiedUnit !== record.decision.unifiedUnit ||
    JSON.stringify(activeSteps) !== JSON.stringify(record.decision.transformation);

  const noteChanged = note !== (record.decision.note ?? "");

  function commit(status: MappingStatus) {
    updateDecision(project.id, record.suggestion.id, {
      status,
      unifiedName: unifiedName.trim() || record.suggestion.unifiedName,
      unifiedUnit,
      transformation: activeSteps,
      note: note.trim() || undefined,
    });
  }

  const actionable = record.suggestion.conflicts.filter((conflict) => conflict.severity !== "info");
  const hasCritical = record.suggestion.conflicts.some((conflict) => conflict.severity === "critical");

  // Approving a critical conflict *unchanged* is the one path that leaves a
  // known problem in the output, so it is the one path that requires a written
  // rationale. Modifying the plan or rejecting the mapping needs no note.
  const blockedFromApproving = hasCritical && !planChanged && note.trim() === "";

  return (
    <div className="min-w-0 space-y-6">
      <Card as="section">
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-mono">{record.suggestion.sourceColumn ?? "—"}</span>
              <span aria-hidden="true" className="text-accent">
                ↔
              </span>
              <span className="font-mono">{record.suggestion.targetColumn ?? "—"}</span>
            </span>
          }
          description={record.suggestion.rationale}
          actions={<StatusBadge status={record.decision.status} />}
        />
        <CardBody>
          <div className="grid gap-4 md:grid-cols-2">
            <ColumnFacts column={sourceColumn} role="source" datasetName={project.source.name} />
            <ColumnFacts column={targetColumn} role="target" datasetName={project.target.name} />
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card as="section">
          <CardHeader title="Why this was suggested" description="Confidence, decomposed into its evidence." />
          <CardBody>
            <ConfidenceBreakdown
              confidence={record.suggestion.confidence}
              evidence={record.suggestion.evidence}
            />
            <p className="mt-4 border-t border-line pt-3 text-xs text-ink-3">
              Generated by{" "}
              <span className="font-mono">
                {record.suggestion.engine}@{record.suggestion.engineVersion}
              </span>
              . Deterministic and offline — the same inputs always produce this same result.
            </p>
          </CardBody>
        </Card>

        <Card as="section">
          <CardHeader
            title="Detected conflicts"
            description={
              actionable.length === 0
                ? "Nothing that would corrupt a pooled analysis."
                : `${actionable.length} require a decision before these columns can be pooled.`
            }
          />
          <CardBody>
            {record.suggestion.conflicts.length === 0 ? (
              <p className="text-sm text-ink-3">No conflicts detected between these two columns.</p>
            ) : (
              <ul className="space-y-3">
                {record.suggestion.conflicts.map((conflict) => (
                  <li key={`${conflict.code}-${conflict.message}`} className="border-l-2 border-line pl-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={conflict.severity} />
                      <MetaChip>{conflictLabel(conflict.code)}</MetaChip>
                    </div>
                    <p className="mt-1.5 text-sm text-ink">{conflict.message}</p>
                    {conflict.detail ? (
                      <p className="mt-1 text-xs leading-relaxed text-ink-3">{conflict.detail}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <Card as="section">
        <CardHeader
          title="Harmonized output"
          description="What this pair becomes in the unified schema, and how each side gets there."
        />
        <CardBody className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <label htmlFor="unified-name" className="block text-xs font-medium text-ink-2">
                Harmonized field name
              </label>
              <input
                id="unified-name"
                value={unifiedName}
                onChange={(event) => setUnifiedName(event.target.value)}
                className="mt-1.5 w-full rounded-md border border-line-strong bg-card px-3 py-2 font-mono text-sm text-ink"
              />
            </div>
            <div className="self-end">
              <p className="text-xs text-ink-3">
                Type <MetaChip>{record.suggestion.unifiedType}</MetaChip>
                {unifiedUnit ? (
                  <>
                    {" "}
                    · Unit <MetaChip>{unitLabel(unifiedUnit)}</MetaChip>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <TransformationEditor
            allSteps={allSteps}
            excluded={excluded}
            onToggle={(key) =>
              setExcluded((current) => {
                const next = new Set(current);
                if (next.has(key)) next.delete(key);
                else next.add(key);
                return next;
              })
            }
            sourceColumn={sourceColumn}
            targetColumn={targetColumn}
            unifiedUnit={unifiedUnit}
            onUnitChange={(unit) => {
              setUnifiedUnit(unit);
              // Step identity depends on the plan, which the unit change rebuilds.
              setExcluded(new Set());
            }}
          />
        </CardBody>
      </Card>

      <Card as="section">
        <CardHeader
          title="Decision"
          description="Nothing reaches the unified schema until you decide. Your reasoning is recorded in the provenance log."
        />
        <CardBody className="space-y-4">
          <label htmlFor="reviewer-note" className="block text-xs font-medium text-ink-2">
            Reviewer note
            {hasCritical ? (
              <span className="ml-1.5 font-normal text-[var(--color-severity-warning-ink)]">
                — required to approve this mapping unchanged, because it carries a critical conflict
              </span>
            ) : null}
          </label>
          <textarea
            id="reviewer-note"
            rows={3}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-describedby={blockedFromApproving ? "reviewer-note-required" : undefined}
            placeholder="e.g. Confirmed with the data manager that both sites measured supine after five minutes' rest."
            className="w-full rounded-md border border-line-strong bg-card px-3 py-2 text-sm text-ink"
          />
          {blockedFromApproving ? (
            <p id="reviewer-note-required" className="text-xs text-[var(--color-severity-warning-ink)]">
              Approving as suggested is unavailable until you record why the critical conflict is acceptable.
              Editing the transformation, or rejecting the mapping, does not need a note.
            </p>
          ) : null}

          {planChanged || noteChanged ? (
            <Callout tone="note">
              {planChanged
                ? "You have edited this mapping. Saving records it as modified, along with your reasoning."
                : "Your note has not been saved yet. Choose a decision below to record it."}
            </Callout>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              disabled={blockedFromApproving}
              onClick={() => commit(planChanged ? "modified" : "approved")}
            >
              {planChanged ? "Save as modified" : "Approve as suggested"}
            </Button>
            <Button variant="danger" onClick={() => commit("rejected")}>
              Reject mapping
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                resetDecision(project.id, record.suggestion.id);
                setUnifiedName(record.suggestion.unifiedName);
                setUnifiedUnit(record.suggestion.unifiedUnit);
                setNote("");
                setExcluded(new Set());
              }}
            >
              Discard changes
            </Button>
          </div>

          {record.decision.status !== "pending" ? (
            <p className="border-t border-line pt-3 text-xs text-ink-3">
              Last decision: <strong>{record.decision.status}</strong> ·{" "}
              {new Date(record.decision.decidedAt).toLocaleString("en-GB")}
              {record.decision.note ? ` · “${record.decision.note}”` : ""}
            </p>
          ) : null}
        </CardBody>
      </Card>
    </div>
  );
}

/**
 * Reconstructs which steps the reviewer previously excluded by diffing the saved
 * decision against the suggested plan.
 */
function initialExclusions(record: MappingRecord): Set<string> {
  const kept = new Set(record.decision.transformation.map((step) => `${step.appliesTo}:${step.kind}`));
  const excluded = new Set<string>();
  record.suggestion.transformation.forEach((step, index) => {
    if (!kept.has(`${step.appliesTo}:${step.kind}`)) excluded.add(stepKey(step, index));
  });
  return excluded;
}
