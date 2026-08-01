import type {
  DataDictionary,
  MappingRecord,
  MappingSuggestion,
  Project,
  ProjectSummary,
  ProvenanceEntry,
} from "@/domain/types";
import { profileCsv } from "@/domain/profiling/profileDataset";
import { buildSuggestions } from "@/services/ai/deterministicSuggestionService";
import { appendProvenance, mappingSubject } from "@/domain/provenance/provenance";
import { isConflictUnresolved } from "@/domain/harmonization/report";

/**
 * Assembles a complete project from two CSV files.
 *
 * The same path serves uploads and the bundled demo, so the demo exercises
 * exactly the production code — there is no separate "demo mode" that could
 * drift from real behaviour.
 */

export interface CreateProjectInput {
  id: string;
  name: string;
  description: string;
  source: { name: string; fileName: string; csv: string; dictionary?: DataDictionary };
  target: { name: string; fileName: string; csv: string; dictionary?: DataDictionary };
  isDemo?: boolean;
  now?: string;
}

export function createProject(input: CreateProjectInput): Project {
  const now = input.now ?? new Date().toISOString();

  const source = profileCsv(input.source.csv, {
    id: `${input.id}_source`,
    name: input.source.name,
    fileName: input.source.fileName,
    dictionary: input.source.dictionary,
    now,
  });

  const target = profileCsv(input.target.csv, {
    id: `${input.id}_target`,
    name: input.target.name,
    fileName: input.target.fileName,
    dictionary: input.target.dictionary,
    now,
  });

  const suggestionResult = buildSuggestions({ source, target, now });
  const mappings = suggestionResult.suggestions.map((suggestion) => toPendingRecord(suggestion, now));

  let provenance: ProvenanceEntry[] = [];

  provenance = appendProvenance(provenance, {
    actor: "reviewer",
    action: "project-created",
    subject: input.name,
    summary: `Project "${input.name}" created${input.isDemo ? " from the bundled demonstration datasets" : ""}.`,
    now,
  });

  for (const [role, profile, file] of [
    ["Source", source, input.source],
    ["Target", target, input.target],
  ] as const) {
    provenance = appendProvenance(provenance, {
      actor: "system",
      action: "dataset-profiled",
      subject: profile.name,
      summary: `${role} dataset "${file.fileName}" profiled: ${profile.rowCount} rows, ${profile.columnCount} columns${
        file.dictionary ? ", with a data dictionary applied" : ", no data dictionary supplied"
      }.`,
      note: profile.warnings.length > 0 ? profile.warnings.join(" ") : undefined,
      now,
    });
  }

  provenance = appendProvenance(provenance, {
    actor: "system",
    action: "suggestions-generated",
    subject: `${suggestionResult.engine}@${suggestionResult.engineVersion}`,
    summary: suggestionResult.notes[0] ?? `${mappings.length} mappings proposed.`,
    note: suggestionResult.notes.slice(1).join(" "),
    now,
  });

  return {
    id: input.id,
    name: input.name,
    description: input.description,
    createdAt: now,
    updatedAt: now,
    isDemo: input.isDemo ?? false,
    source,
    target,
    mappings,
    provenance,
  };
}

/**
 * Every suggestion starts as `pending`. Nothing an engine proposes is treated
 * as a decision until a person makes it one.
 */
export function toPendingRecord(suggestion: MappingSuggestion, now: string): MappingRecord {
  return {
    suggestion,
    decision: {
      suggestionId: suggestion.id,
      status: "pending",
      unifiedName: suggestion.unifiedName,
      unifiedUnit: suggestion.unifiedUnit,
      transformation: suggestion.transformation,
      decidedAt: now,
    },
  };
}

export function summarizeProject(project: Project): ProjectSummary {
  const reviewed = project.mappings.filter((record) => record.decision.status !== "pending").length;

  const unresolvedConflicts = project.mappings.reduce(
    (total, record) =>
      total + record.suggestion.conflicts.filter((conflict) => isConflictUnresolved(record, conflict)).length,
    0,
  );

  return {
    id: project.id,
    name: project.name,
    description: project.description,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    isDemo: project.isDemo,
    sourceName: project.source.name,
    targetName: project.target.name,
    mappingCount: project.mappings.length,
    reviewedCount: reviewed,
    unresolvedConflicts,
  };
}

export { mappingSubject };
