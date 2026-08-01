import type {
  MappingRecord,
  ProvenanceAction,
  ProvenanceActor,
  ProvenanceEntry,
} from "@/domain/types";

/**
 * An append-only decision log.
 *
 * Every automated proposal and every human decision lands here so that a
 * harmonization can be explained months later: what was suggested, what a
 * reviewer changed, and why. Entries are never edited or removed — a correction
 * is a new entry.
 */

/**
 * Ids are derived from the entry's position in its own log rather than from a
 * module-level counter. Because the log is append-only, position is stable, so
 * rebuilding the same project twice produces byte-identical provenance — which
 * is what makes an exported bundle comparable across runs.
 */
export function provenanceId(timestamp: string, sequence: number): string {
  const stamp = timestamp.replace(/[^0-9]/g, "").slice(0, 14);
  return `pv_${stamp}_${String(sequence).padStart(4, "0")}`;
}

export interface RecordEntryInput {
  actor: ProvenanceActor;
  action: ProvenanceAction;
  subject: string;
  summary: string;
  before?: string;
  after?: string;
  note?: string;
  now?: string;
  /** Position in the log this entry is being appended to. */
  sequence?: number;
}

export function createProvenanceEntry(input: RecordEntryInput): ProvenanceEntry {
  const timestamp = input.now ?? new Date().toISOString();
  return {
    id: provenanceId(timestamp, input.sequence ?? 0),
    timestamp,
    actor: input.actor,
    action: input.action,
    subject: input.subject,
    summary: input.summary,
    before: input.before,
    after: input.after,
    note: input.note,
  };
}

export function appendProvenance(
  log: readonly ProvenanceEntry[],
  input: RecordEntryInput,
): ProvenanceEntry[] {
  return [...log, createProvenanceEntry({ ...input, sequence: input.sequence ?? log.length })];
}

/** Human-readable subject for a mapping decision. */
export function mappingSubject(record: MappingRecord): string {
  const { sourceColumn, targetColumn } = record.suggestion;
  if (sourceColumn && targetColumn) return `${sourceColumn} ↔ ${targetColumn}`;
  return sourceColumn ?? targetColumn ?? record.suggestion.unifiedName;
}

/** Compact description of a transformation plan, used for before/after diffs. */
export function describeTransformation(record: MappingRecord): string {
  const steps = record.decision.transformation;
  if (steps.length === 0) return "no transformation";
  return steps.map((step) => step.kind).join(" → ");
}

export const PROVENANCE_ACTION_LABELS: Record<ProvenanceAction, string> = {
  "project-created": "Project created",
  "dataset-profiled": "Dataset profiled",
  "suggestions-generated": "Suggestions generated",
  "mapping-approved": "Mapping approved",
  "mapping-rejected": "Mapping rejected",
  "mapping-modified": "Mapping modified",
  "mapping-reset": "Mapping reset to pending",
  "transformation-edited": "Transformation edited",
  "report-exported": "Report exported",
};
