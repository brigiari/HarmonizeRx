"use client";

import { useMemo, useState } from "react";
import type { Route } from "next";
import type { Conflict, MappingRecord, Project } from "@/domain/types";
import { ProjectGate } from "@/components/project/ProjectGate";
import { ProjectShell } from "@/components/project/ProjectShell";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { MetaChip, SensitivityBadge, SeverityBadge, StatusBadge } from "@/components/ui/Badge";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { Meter } from "@/components/charts/BarRows";
import {
  ConfidenceHistogram,
  ConflictChart,
  CoverageChart,
  MissingnessChart,
  conflictLabel,
} from "@/components/charts/ProjectCharts";
import { buildReport, isConflictUnresolved } from "@/domain/harmonization/report";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/cn";

export default function QualityPage() {
  return (
    <ProjectGate>
      {(project) => (
        <ProjectShell
          project={project}
          actions={
            <ButtonLink href={`/projects/${project.id}/export` as Route} variant="primary">
              Export &amp; provenance
            </ButtonLink>
          }
        >
          <QualityReport project={project} />
        </ProjectShell>
      )}
    </ProjectGate>
  );
}

interface ConflictRow {
  record: MappingRecord;
  conflict: Conflict;
  unresolved: boolean;
}

function QualityReport({ project }: { project: Project }) {
  const [onlyUnresolved, setOnlyUnresolved] = useState(true);

  const report = useMemo(
    () =>
      buildReport({
        projectId: project.id,
        projectName: project.name,
        source: project.source,
        target: project.target,
        mappings: project.mappings,
      }),
    [project],
  );

  const conflictRows = useMemo<ConflictRow[]>(() => {
    const rows: ConflictRow[] = [];
    for (const record of project.mappings) {
      for (const conflict of record.suggestion.conflicts) {
        rows.push({ record, conflict, unresolved: isConflictUnresolved(record, conflict) });
      }
    }
    const severityOrder = { critical: 0, warning: 1, info: 2 } as const;
    return rows.sort(
      (a, b) =>
        Number(b.unresolved) - Number(a.unresolved) ||
        severityOrder[a.conflict.severity] - severityOrder[b.conflict.severity] ||
        a.record.decision.unifiedName.localeCompare(b.record.decision.unifiedName),
    );
  }, [project.mappings]);

  const visibleConflicts = onlyUnresolved ? conflictRows.filter((row) => row.unresolved) : conflictRows;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Mappings reviewed"
          value={`${report.coverage.approved + report.coverage.modified + report.coverage.rejected} / ${report.coverage.totalSuggestions}`}
          note={`${report.coverage.pending} still pending`}
        />
        <StatTile
          label="Source columns covered"
          value={formatPercent(report.coverage.sourceCoverageRate)}
          note={`${report.coverage.sourceColumnsMapped} of ${report.datasets.source.columns} columns`}
        />
        <StatTile
          label="Target columns covered"
          value={formatPercent(report.coverage.targetCoverageRate)}
          note={`${report.coverage.targetColumnsMapped} of ${report.datasets.target.columns} columns`}
        />
        <StatTile
          label="Unresolved conflicts"
          value={String(report.conflicts.unresolved)}
          note={`${report.conflicts.total} detected in total`}
          tone={report.conflicts.unresolved > 0 ? "critical" : "ok"}
        />
      </div>

      {report.notes.length > 0 ? (
        <Callout
          tone={report.conflicts.unresolved > 0 ? "caution" : "note"}
          title="Where this harmonization stands"
        >
          <ul className="mt-1 space-y-1">
            {report.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Callout>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardBody>
            <CoverageChart report={report} />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <ConflictChart report={report} />
          </CardBody>
        </Card>
      </div>

      <Card as="section">
        <CardHeader
          title="Conflict register"
          description="Every disagreement found between paired columns, with its current disposition."
          actions={
            <label className="flex items-center gap-2 text-xs text-ink-2">
              <input
                type="checkbox"
                checked={onlyUnresolved}
                onChange={(event) => setOnlyUnresolved(event.target.checked)}
                className="size-3.5 accent-[var(--color-accent)]"
              />
              Unresolved only
            </label>
          }
        />
        {visibleConflicts.length === 0 ? (
          <CardBody>
            <p className="py-6 text-center text-sm text-ink-3">
              {onlyUnresolved
                ? "No unresolved conflicts. Every detected conflict has been reviewed or explicitly accepted."
                : "No conflicts were detected."}
            </p>
          </CardBody>
        ) : (
          <Table caption="Conflicts detected between paired columns">
            <Thead>
              <Tr>
                <Th>Severity</Th>
                <Th>Type</Th>
                <Th>Mapping</Th>
                <Th>Finding</Th>
                <Th>Disposition</Th>
              </Tr>
            </Thead>
            <Tbody>
              {visibleConflicts.map((row, index) => (
                <Tr key={`${row.record.suggestion.id}-${row.conflict.code}-${index}`}>
                  <Td>
                    <SeverityBadge severity={row.conflict.severity} />
                  </Td>
                  <Td>
                    <MetaChip>{conflictLabel(row.conflict.code)}</MetaChip>
                  </Td>
                  <Td className="font-mono text-xs">
                    {row.record.suggestion.sourceColumn ?? "—"}
                    <span aria-hidden="true" className="mx-1 text-accent">
                      ↔
                    </span>
                    {row.record.suggestion.targetColumn ?? "—"}
                  </Td>
                  <Td className="max-w-md">
                    <p className="text-sm">{row.conflict.message}</p>
                    {row.conflict.detail ? (
                      <p className="mt-0.5 text-xs text-ink-3">{row.conflict.detail}</p>
                    ) : null}
                  </Td>
                  <Td>
                    <div className="flex flex-col items-start gap-1.5">
                      <StatusBadge status={row.record.decision.status} />
                      <span
                        className={cn(
                          "text-[11px]",
                          row.unresolved ? "text-[var(--color-severity-critical)]" : "text-ink-3",
                        )}
                      >
                        {row.unresolved ? "Unresolved" : "Resolved or accepted"}
                      </span>
                    </div>
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardBody>
            <MissingnessChart profile={project.source} />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <MissingnessChart profile={project.target} />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardBody>
          <ConfidenceHistogram
            confidences={project.mappings
              .filter((record) => record.suggestion.sourceColumn && record.suggestion.targetColumn)
              .map((record) => record.suggestion.confidence)}
          />
        </CardBody>
      </Card>

      <Card as="section">
        <CardHeader
          title="Column data quality"
          description="Completeness and disclosure screening across both datasets, worst completeness first."
        />
        <Table caption="Per-column data quality across both datasets">
          <Thead>
            <Tr>
              <Th>Dataset</Th>
              <Th>Column</Th>
              <Th numeric>Missing</Th>
              <Th numeric>Distinct</Th>
              <Th>Disclosure flag</Th>
            </Tr>
          </Thead>
          <Tbody>
            {report.quality.map((row) => (
              <Tr key={`${row.dataset}-${row.column}`}>
                <Td className="text-xs text-ink-3">
                  {row.dataset === "source" ? project.source.name : project.target.name}
                </Td>
                <Td className="font-mono text-xs">{row.column}</Td>
                <Td numeric>
                  <span className="inline-flex items-center gap-2">
                    <Meter
                      value={row.missingRate}
                      label={`${formatPercent(row.missingRate, 1)} missing`}
                      color={
                        row.missingRate >= 0.4
                          ? "var(--color-severity-critical)"
                          : row.missingRate >= 0.15
                            ? "var(--color-severity-warning)"
                            : "var(--color-accent)"
                      }
                    />
                    {formatPercent(row.missingRate, 1)}
                  </span>
                </Td>
                <Td numeric>{row.distinctCount}</Td>
                <Td>
                  <SensitivityBadge level={row.sensitivity} />
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Card>
    </div>
  );
}

function StatTile({
  label,
  value,
  note,
  tone = "neutral",
}: {
  label: string;
  value: string;
  note: string;
  tone?: "neutral" | "ok" | "critical";
}) {
  return (
    <Card>
      <CardBody>
        <p className="text-xs text-ink-3">{label}</p>
        <p
          className={cn(
            "numeric mt-1 text-2xl font-semibold tracking-tight",
            tone === "critical" ? "text-[var(--color-severity-critical)]" : "text-ink",
          )}
        >
          {value}
        </p>
        <p className="mt-1 text-xs text-ink-3">{note}</p>
      </CardBody>
    </Card>
  );
}
