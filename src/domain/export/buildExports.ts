import type { Project } from "@/domain/types";
import { buildReport } from "@/domain/harmonization/report";
import { buildTransformationSpec } from "@/domain/harmonization/transformationSpec";
import { buildUnifiedSchema } from "@/domain/harmonization/unifiedSchema";
import { toSectionedCsv, type CsvSection } from "./exportCsv";

/**
 * Assembles the exportable bundle: one JSON document containing every artefact,
 * and a flattened CSV for reviewers who work in spreadsheets.
 *
 * Both exports carry the same provenance log, so a JSON export and a CSV export
 * of the same project state can never tell different stories.
 */

export const EXPORT_FORMAT_VERSION = "1.0";

export interface ExportBundle {
  formatVersion: string;
  generatedAt: string;
  project: {
    id: string;
    name: string;
    description: string;
    createdAt: string;
    isDemo: boolean;
  };
  disclaimer: string;
  profiles: {
    source: Project["source"];
    target: Project["target"];
  };
  unifiedSchema: ReturnType<typeof buildUnifiedSchema>;
  transformationSpec: ReturnType<typeof buildTransformationSpec>;
  report: ReturnType<typeof buildReport>;
  mappings: Project["mappings"];
  provenance: Project["provenance"];
}

export const EXPORT_DISCLAIMER =
  "HarmonizeRx produces a proposed harmonization for human review. It is a research-data tool, not a clinical decision-support system. Outputs are not validated for clinical use and do not constitute a statement of regulatory or privacy compliance. All datasets in the bundled demonstration project are synthetic.";

export function buildExportBundle(project: Project, now?: string): ExportBundle {
  const generatedAt = now ?? new Date().toISOString();

  return {
    formatVersion: EXPORT_FORMAT_VERSION,
    generatedAt,
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
      createdAt: project.createdAt,
      isDemo: project.isDemo,
    },
    disclaimer: EXPORT_DISCLAIMER,
    profiles: { source: project.source, target: project.target },
    unifiedSchema: buildUnifiedSchema({
      projectId: project.id,
      source: project.source,
      target: project.target,
      mappings: project.mappings,
      now: generatedAt,
    }),
    transformationSpec: buildTransformationSpec({
      projectId: project.id,
      mappings: project.mappings,
      now: generatedAt,
    }),
    report: buildReport({
      projectId: project.id,
      projectName: project.name,
      source: project.source,
      target: project.target,
      mappings: project.mappings,
      now: generatedAt,
    }),
    mappings: project.mappings,
    provenance: project.provenance,
  };
}

export function exportBundleToJson(bundle: ExportBundle): string {
  return JSON.stringify(bundle, null, 2);
}

export function exportBundleToCsv(bundle: ExportBundle): string {
  const sections: CsvSection[] = [
    {
      name: "Unified schema",
      headers: ["field", "type", "unit", "source_column", "target_column", "permissible_values", "sensitivity", "description"],
      rows: bundle.unifiedSchema.fields.map((field) => [
        field.name,
        field.type,
        field.unit ?? "",
        field.sourceColumn ?? "",
        field.targetColumn ?? "",
        field.permissibleValues?.join("|") ?? "",
        field.sensitivity,
        field.description,
      ]),
    },
    {
      name: "Mappings",
      headers: ["unified_name", "source_column", "target_column", "status", "confidence", "conflicts", "rationale", "reviewer_note"],
      rows: bundle.mappings.map((record) => [
        record.decision.unifiedName,
        record.suggestion.sourceColumn ?? "",
        record.suggestion.targetColumn ?? "",
        record.decision.status,
        record.suggestion.confidence.toFixed(3),
        record.suggestion.conflicts.map((conflict) => conflict.code).join("|"),
        record.suggestion.rationale,
        record.decision.note ?? "",
      ]),
    },
    {
      name: "Transformation specification",
      headers: ["unified_name", "dataset", "source_column", "step_order", "step_kind", "step_description"],
      rows: bundle.transformationSpec.entries.flatMap((entry) =>
        entry.steps.map((step, index) => [
          entry.unifiedName,
          entry.dataset,
          entry.sourceColumn,
          index + 1,
          step.kind,
          step.description,
        ]),
      ),
    },
    {
      name: "Conflicts",
      headers: ["unified_name", "source_column", "target_column", "code", "severity", "message", "status"],
      rows: bundle.mappings.flatMap((record) =>
        record.suggestion.conflicts.map((conflict) => [
          record.decision.unifiedName,
          record.suggestion.sourceColumn ?? "",
          record.suggestion.targetColumn ?? "",
          conflict.code,
          conflict.severity,
          conflict.message,
          record.decision.status,
        ]),
      ),
    },
    {
      name: "Data quality",
      headers: ["dataset", "column", "missing_rate", "distinct_count", "sensitivity"],
      rows: bundle.report.quality.map((row) => [
        row.dataset,
        row.column,
        row.missingRate.toFixed(4),
        row.distinctCount,
        row.sensitivity,
      ]),
    },
    {
      name: "Provenance",
      headers: ["timestamp", "actor", "action", "subject", "summary", "before", "after", "note"],
      rows: bundle.provenance.map((entry) => [
        entry.timestamp,
        entry.actor,
        entry.action,
        entry.subject,
        entry.summary,
        entry.before ?? "",
        entry.after ?? "",
        entry.note ?? "",
      ]),
    },
  ];

  return [`# ${bundle.project.name} — HarmonizeRx export ${bundle.generatedAt}`, `# ${EXPORT_DISCLAIMER}`, "", toSectionedCsv(sections)].join("\n");
}
