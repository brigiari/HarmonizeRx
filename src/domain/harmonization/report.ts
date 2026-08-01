import type {
  Conflict,
  ConflictCode,
  ConflictSeverity,
  DatasetProfile,
  HarmonizationReport,
  MappingRecord,
  MappingStatus,
} from "@/domain/types";

/**
 * Aggregates a project into the harmonization report: coverage, outstanding
 * conflicts, and a per-column data-quality table.
 *
 * The report is the honest summary of where a harmonization effort stands —
 * including what has *not* been resolved. Under-reporting unresolved conflicts
 * would defeat the purpose of the tool.
 */

export interface BuildReportInput {
  projectId: string;
  projectName: string;
  source: DatasetProfile;
  target: DatasetProfile;
  mappings: readonly MappingRecord[];
  now?: string;
}

export function buildReport(input: BuildReportInput): HarmonizationReport {
  const { mappings } = input;

  const statusCounts = countStatuses(mappings);
  const accepted = mappings.filter(
    (record) => record.decision.status === "approved" || record.decision.status === "modified",
  );

  const sourceMapped = new Set(
    accepted.map((record) => record.suggestion.sourceColumn).filter((name): name is string => name !== null),
  );
  const targetMapped = new Set(
    accepted.map((record) => record.suggestion.targetColumn).filter((name): name is string => name !== null),
  );

  const conflicts = collectConflicts(mappings);

  return {
    projectId: input.projectId,
    projectName: input.projectName,
    generatedAt: input.now ?? new Date().toISOString(),
    datasets: {
      source: { name: input.source.name, rows: input.source.rowCount, columns: input.source.columnCount },
      target: { name: input.target.name, rows: input.target.rowCount, columns: input.target.columnCount },
    },
    coverage: {
      totalSuggestions: mappings.length,
      approved: statusCounts.approved,
      modified: statusCounts.modified,
      rejected: statusCounts.rejected,
      pending: statusCounts.pending,
      sourceColumnsMapped: sourceMapped.size,
      targetColumnsMapped: targetMapped.size,
      sourceCoverageRate: rate(sourceMapped.size, input.source.columnCount),
      targetCoverageRate: rate(targetMapped.size, input.target.columnCount),
    },
    conflicts,
    quality: buildQualityTable(input.source, input.target),
    notes: buildNotes(input, statusCounts, conflicts),
  };
}

export function countStatuses(mappings: readonly MappingRecord[]): Record<MappingStatus, number> {
  const counts: Record<MappingStatus, number> = { pending: 0, approved: 0, modified: 0, rejected: 0 };
  for (const record of mappings) counts[record.decision.status] += 1;
  return counts;
}

/**
 * A conflict counts as unresolved while its mapping is still pending, or when a
 * critical conflict was approved without the reviewer modifying the plan.
 */
export function isConflictUnresolved(record: MappingRecord, conflict: Conflict): boolean {
  if (conflict.severity === "info") return false;
  const { status } = record.decision;
  if (status === "rejected") return false;
  if (status === "pending") return true;
  if (status === "modified") return false;
  // Approved as suggested: critical conflicts still need an explicit note.
  return conflict.severity === "critical" && !record.decision.note?.trim();
}

function collectConflicts(mappings: readonly MappingRecord[]): HarmonizationReport["conflicts"] {
  const bySeverity: Record<ConflictSeverity, number> = { info: 0, warning: 0, critical: 0 };
  const byCode = new Map<ConflictCode, { count: number; unresolved: number }>();
  let total = 0;
  let unresolved = 0;

  for (const record of mappings) {
    for (const conflict of record.suggestion.conflicts) {
      total += 1;
      bySeverity[conflict.severity] += 1;

      const entry = byCode.get(conflict.code) ?? { count: 0, unresolved: 0 };
      entry.count += 1;

      if (isConflictUnresolved(record, conflict)) {
        unresolved += 1;
        entry.unresolved += 1;
      }

      byCode.set(conflict.code, entry);
    }
  }

  return {
    total,
    unresolved,
    bySeverity,
    byCode: [...byCode.entries()]
      .map(([code, entry]) => ({ code, count: entry.count, unresolved: entry.unresolved }))
      .sort((a, b) => b.unresolved - a.unresolved || b.count - a.count || a.code.localeCompare(b.code)),
  };
}

function buildQualityTable(source: DatasetProfile, target: DatasetProfile): HarmonizationReport["quality"] {
  const rows: HarmonizationReport["quality"] = [];

  for (const [dataset, profile] of [["source", source], ["target", target]] as const) {
    for (const column of profile.columns) {
      rows.push({
        column: column.name,
        dataset,
        missingRate: Number(column.missingRate.toFixed(4)),
        distinctCount: column.distinctCount,
        sensitivity: column.sensitivity.level,
      });
    }
  }

  return rows.sort((a, b) => b.missingRate - a.missingRate || a.column.localeCompare(b.column));
}

function buildNotes(
  input: BuildReportInput,
  statuses: Record<MappingStatus, number>,
  conflicts: HarmonizationReport["conflicts"],
): string[] {
  const notes: string[] = [];

  if (statuses.pending > 0) {
    notes.push(
      `${statuses.pending} mapping${statuses.pending === 1 ? " is" : "s are"} still pending review and ${
        statuses.pending === 1 ? "is" : "are"
      } excluded from the unified schema.`,
    );
  }

  if (conflicts.unresolved > 0) {
    notes.push(
      `${conflicts.unresolved} conflict${conflicts.unresolved === 1 ? "" : "s"} remain unresolved. Pooled analysis should not proceed until each is addressed or explicitly accepted with a documented rationale.`,
    );
  } else if (statuses.approved + statuses.modified > 0) {
    notes.push("All detected conflicts on reviewed mappings have been resolved or explicitly accepted.");
  }

  const sensitiveColumns = [...input.source.columns, ...input.target.columns].filter(
    (column) => column.sensitivity.level === "direct-identifier",
  );
  if (sensitiveColumns.length > 0) {
    notes.push(
      `${sensitiveColumns.length} column${sensitiveColumns.length === 1 ? " was" : "s were"} flagged as a possible direct identifier. Confirm the disclosure-control approach before sharing any harmonized output.`,
    );
  }

  notes.push(
    "This report documents a proposed harmonization. It is not a statement of regulatory compliance, clinical validity, or fitness for any particular analysis.",
  );

  return notes;
}

function rate(part: number, total: number): number {
  return total === 0 ? 0 : Number((part / total).toFixed(4));
}
