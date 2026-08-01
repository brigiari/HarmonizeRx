import type {
  DatasetProfile,
  MappingRecord,
  UnifiedSchema,
  UnifiedSchemaField,
} from "@/domain/types";
import { sensitivityRank } from "@/domain/profiling/sensitivity";

/**
 * Builds the harmonized schema from the mappings a reviewer has accepted.
 *
 * Only `approved` and `modified` mappings contribute fields. Pending mappings
 * are deliberately excluded — an unreviewed suggestion must never silently
 * become part of a deliverable.
 */

export interface BuildSchemaInput {
  projectId: string;
  source: DatasetProfile;
  target: DatasetProfile;
  mappings: readonly MappingRecord[];
  now?: string;
}

export function buildUnifiedSchema(input: BuildSchemaInput): UnifiedSchema {
  const fields: UnifiedSchemaField[] = [];
  const excluded: UnifiedSchema["excluded"] = [];

  const usedNames = new Map<string, number>();

  for (const record of input.mappings) {
    const { suggestion, decision } = record;

    if (decision.status === "rejected") {
      if (suggestion.sourceColumn) {
        excluded.push({ column: suggestion.sourceColumn, dataset: "source", reason: rejectionReason(record) });
      }
      if (suggestion.targetColumn) {
        excluded.push({ column: suggestion.targetColumn, dataset: "target", reason: rejectionReason(record) });
      }
      continue;
    }

    if (decision.status === "pending") {
      if (suggestion.sourceColumn) {
        excluded.push({ column: suggestion.sourceColumn, dataset: "source", reason: "Mapping is still awaiting review." });
      }
      if (suggestion.targetColumn) {
        excluded.push({ column: suggestion.targetColumn, dataset: "target", reason: "Mapping is still awaiting review." });
      }
      continue;
    }

    const sourceColumn = findColumn(input.source, suggestion.sourceColumn);
    const targetColumn = findColumn(input.target, suggestion.targetColumn);

    const sensitivity =
      sensitivityRank(sourceColumn?.sensitivity.level ?? "none") >= sensitivityRank(targetColumn?.sensitivity.level ?? "none")
        ? sourceColumn?.sensitivity.level ?? "none"
        : targetColumn?.sensitivity.level ?? "none";

    const name = uniqueName(decision.unifiedName, usedNames);

    fields.push({
      name,
      type: suggestion.unifiedType,
      unit: decision.unifiedUnit ?? suggestion.unifiedUnit,
      description: describeField(record, sourceColumn?.label, targetColumn?.label),
      sourceColumn: suggestion.sourceColumn,
      targetColumn: suggestion.targetColumn,
      permissibleValues: permissibleValuesFor(record),
      sensitivity,
      provenanceRef: suggestion.id,
    });
  }

  fields.sort((a, b) => a.name.localeCompare(b.name));

  return {
    projectId: input.projectId,
    generatedAt: input.now ?? new Date().toISOString(),
    fields,
    excluded,
  };
}

function findColumn(profile: DatasetProfile, name: string | null) {
  if (!name) return undefined;
  return profile.columns.find((column) => column.name === name);
}

function uniqueName(name: string, used: Map<string, number>): string {
  const count = used.get(name) ?? 0;
  used.set(name, count + 1);
  return count === 0 ? name : `${name}_${count + 1}`;
}

function rejectionReason(record: MappingRecord): string {
  return record.decision.note?.trim()
    ? `Rejected by reviewer: ${record.decision.note.trim()}`
    : "Rejected by reviewer.";
}

function describeField(record: MappingRecord, sourceLabel?: string, targetLabel?: string): string {
  const label = sourceLabel ?? targetLabel;
  const base = label ? `${label}.` : record.suggestion.rationale;
  const modified = record.decision.status === "modified" ? " Mapping was modified by the reviewer." : "";
  return `${base}${modified}`;
}

function permissibleValuesFor(record: MappingRecord): string[] | undefined {
  for (const step of record.decision.transformation) {
    if (step.kind !== "recode-categories") continue;
    const map = step.params.map;
    if (typeof map !== "object" || map === null) continue;
    const values = [...new Set(Object.values(map).filter((value): value is string => typeof value === "string"))];
    if (values.length > 0) return values.sort();
  }
  return undefined;
}
