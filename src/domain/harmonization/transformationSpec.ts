import type { MappingRecord, TransformationSpec, TransformationSpecEntry } from "@/domain/types";

/**
 * Serialises approved mappings into an executable transformation specification.
 *
 * The specification is the hand-off artefact: it is what a data engineer runs,
 * what a statistician reads to understand how variables were pooled, and what an
 * auditor checks against the provenance log.
 */

export const SPEC_VERSION = "1.0";

export interface BuildSpecInput {
  projectId: string;
  mappings: readonly MappingRecord[];
  now?: string;
}

export function buildTransformationSpec(input: BuildSpecInput): TransformationSpec {
  const entries: TransformationSpecEntry[] = [];

  for (const record of input.mappings) {
    if (record.decision.status !== "approved" && record.decision.status !== "modified") continue;

    const { suggestion, decision } = record;

    if (suggestion.sourceColumn) {
      entries.push({
        unifiedName: decision.unifiedName,
        dataset: "source",
        sourceColumn: suggestion.sourceColumn,
        steps: decision.transformation.filter((step) => step.appliesTo === "source" || step.appliesTo === "both"),
      });
    }

    if (suggestion.targetColumn) {
      entries.push({
        unifiedName: decision.unifiedName,
        dataset: "target",
        sourceColumn: suggestion.targetColumn,
        steps: decision.transformation.filter((step) => step.appliesTo === "target" || step.appliesTo === "both"),
      });
    }
  }

  entries.sort((a, b) => a.unifiedName.localeCompare(b.unifiedName) || a.dataset.localeCompare(b.dataset));

  return {
    projectId: input.projectId,
    version: SPEC_VERSION,
    generatedAt: input.now ?? new Date().toISOString(),
    entries,
  };
}

/**
 * Renders the specification as readable pseudocode for the export page.
 * It is documentation, not a runnable script — the JSON specification is the
 * machine-readable contract.
 */
export function specToPseudocode(spec: TransformationSpec): string {
  const lines: string[] = [
    `# HarmonizeRx transformation specification v${spec.version}`,
    `# project: ${spec.projectId}`,
    `# generated: ${spec.generatedAt}`,
    "",
  ];

  const byField = new Map<string, TransformationSpecEntry[]>();
  for (const entry of spec.entries) {
    const list = byField.get(entry.unifiedName) ?? [];
    list.push(entry);
    byField.set(entry.unifiedName, list);
  }

  for (const [unifiedName, entries] of byField) {
    lines.push(`field ${unifiedName}:`);
    for (const entry of entries) {
      lines.push(`  from ${entry.dataset}."${entry.sourceColumn}":`);
      if (entry.steps.length === 0) {
        lines.push("    passthrough");
        continue;
      }
      for (const step of entry.steps) {
        lines.push(`    ${step.kind}: ${step.description}`);
      }
    }
    lines.push("");
  }

  if (byField.size === 0) lines.push("# No approved mappings yet.");

  return lines.join("\n");
}
