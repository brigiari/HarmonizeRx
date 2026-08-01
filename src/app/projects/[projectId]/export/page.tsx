"use client";

import { useMemo, useState } from "react";
import type { Project } from "@/domain/types";
import { ProjectGate } from "@/components/project/ProjectGate";
import { ProjectShell } from "@/components/project/ProjectShell";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { MetaChip, SensitivityBadge } from "@/components/ui/Badge";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/Table";
import {
  EXPORT_DISCLAIMER,
  buildExportBundle,
  exportBundleToCsv,
  exportBundleToJson,
} from "@/domain/export/buildExports";
import { specToPseudocode } from "@/domain/harmonization/transformationSpec";
import { PROVENANCE_ACTION_LABELS } from "@/domain/provenance/provenance";
import { unitLabel } from "@/domain/units/unitRegistry";
import { useProjectStore } from "@/store/projectStore";
import { formatDateTime } from "@/lib/format";

export default function ExportPage() {
  return (
    <ProjectGate>
      {(project) => (
        <ProjectShell project={project}>
          <ExportView project={project} />
        </ProjectShell>
      )}
    </ProjectGate>
  );
}

function ExportView({ project }: { project: Project }) {
  const recordExport = useProjectStore((state) => state.recordExport);
  const [downloaded, setDownloaded] = useState<string | null>(null);

  // Rebuilt from current state on every render so the preview can never show a
  // stale schema after a decision changes.
  const bundle = useMemo(() => buildExportBundle(project), [project]);
  const pseudocode = useMemo(() => specToPseudocode(bundle.transformationSpec), [bundle]);

  function download(format: "json" | "csv") {
    const content = format === "json" ? exportBundleToJson(bundle) : exportBundleToCsv(bundle);
    const mime = format === "json" ? "application/json" : "text/csv";
    const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const fileName = `harmonizerx-${slug || "project"}-${bundle.generatedAt.slice(0, 10)}.${format}`;

    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    recordExport(project.id, format);
    setDownloaded(fileName);
  }

  const pending = bundle.report.coverage.pending;

  return (
    <div className="space-y-6">
      {pending > 0 ? (
        <Callout tone="caution" title={`${pending} mapping${pending === 1 ? "" : "s"} still pending`}>
          Pending mappings are deliberately excluded from the unified schema and the transformation
          specification. They appear in the export as unreviewed items so the record is complete, but nothing
          unreviewed becomes part of the harmonized output.
        </Callout>
      ) : null}

      <Card as="section">
        <CardHeader
          title="Export the harmonization bundle"
          description="One document containing the unified schema, the transformation specification, the report, every mapping decision, and the full provenance log."
          actions={
            <div className="flex gap-2">
              <Button variant="primary" onClick={() => download("json")}>
                Download JSON
              </Button>
              <Button onClick={() => download("csv")}>Download CSV</Button>
            </div>
          }
        />
        <CardBody className="space-y-4">
          {downloaded ? (
            <p role="status" className="text-sm text-accent-strong">
              <span aria-hidden="true">✓ </span>
              Saved <span className="font-mono">{downloaded}</span>. The download was recorded in the provenance
              log below.
            </p>
          ) : null}

          <dl className="grid gap-4 sm:grid-cols-4">
            <Stat label="Schema fields" value={String(bundle.unifiedSchema.fields.length)} />
            <Stat label="Excluded columns" value={String(bundle.unifiedSchema.excluded.length)} />
            <Stat label="Spec entries" value={String(bundle.transformationSpec.entries.length)} />
            <Stat label="Provenance entries" value={String(bundle.provenance.length)} />
          </dl>

          <Callout tone="note" title="What the export claims, and what it does not">
            {EXPORT_DISCLAIMER}
          </Callout>
        </CardBody>
      </Card>

      <Card as="section">
        <CardHeader
          title="Unified schema"
          description={`${bundle.unifiedSchema.fields.length} field(s) built from approved and modified mappings.`}
        />
        {bundle.unifiedSchema.fields.length === 0 ? (
          <CardBody>
            <p className="py-6 text-center text-sm text-ink-3">
              No mappings have been approved yet, so the harmonized schema is empty. Review the proposed
              mappings to populate it.
            </p>
          </CardBody>
        ) : (
          <Table caption="Fields in the harmonized schema">
            <Thead>
              <Tr>
                <Th>Field</Th>
                <Th>Type</Th>
                <Th>Unit</Th>
                <Th>Source column</Th>
                <Th>Target column</Th>
                <Th>Permissible values</Th>
                <Th>Flag</Th>
              </Tr>
            </Thead>
            <Tbody>
              {bundle.unifiedSchema.fields.map((field) => (
                <Tr key={field.name}>
                  <Td className="font-mono text-xs font-medium">{field.name}</Td>
                  <Td>
                    <MetaChip>{field.type}</MetaChip>
                  </Td>
                  <Td>{field.unit ? <MetaChip>{unitLabel(field.unit)}</MetaChip> : <span className="text-xs text-ink-3">—</span>}</Td>
                  <Td className="font-mono text-xs text-ink-2">{field.sourceColumn ?? "—"}</Td>
                  <Td className="font-mono text-xs text-ink-2">{field.targetColumn ?? "—"}</Td>
                  <Td className="max-w-xs text-xs text-ink-2">
                    {field.permissibleValues?.join(", ") ?? "—"}
                  </Td>
                  <Td>
                    <SensitivityBadge level={field.sensitivity} />
                  </Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        )}
        {bundle.unifiedSchema.excluded.length > 0 ? (
          <CardBody className="border-t border-line">
            <details>
              <summary className="cursor-pointer text-xs font-medium text-accent-strong hover:underline">
                {bundle.unifiedSchema.excluded.length} column(s) excluded, and why
              </summary>
              <ul className="mt-3 space-y-1 text-xs text-ink-2">
                {bundle.unifiedSchema.excluded.map((item, index) => (
                  <li key={`${item.dataset}-${item.column}-${index}`}>
                    <span className="font-mono">{item.column}</span>{" "}
                    <span className="text-ink-3">({item.dataset})</span> — {item.reason}
                  </li>
                ))}
              </ul>
            </details>
          </CardBody>
        ) : null}
      </Card>

      <Card as="section">
        <CardHeader
          title="Transformation specification"
          description="The hand-off artefact: what a data engineer runs, and what an auditor checks against the provenance log. The JSON export is the machine-readable contract; this is its readable form."
        />
        <CardBody>
          <pre className="max-h-96 overflow-auto rounded-md border border-line bg-card-sunken p-4 font-mono text-xs leading-relaxed text-ink-2">
            {pseudocode}
          </pre>
        </CardBody>
      </Card>

      <Card as="section">
        <CardHeader
          title="Provenance log"
          description="Append-only. Every automated proposal and every human decision, in order. A correction is a new entry, never an edit."
        />
        <Table caption="Provenance log of every decision in this project">
          <Thead>
            <Tr>
              <Th>When</Th>
              <Th>Actor</Th>
              <Th>Action</Th>
              <Th>Subject</Th>
              <Th>Detail</Th>
            </Tr>
          </Thead>
          <Tbody>
            {[...project.provenance].reverse().map((entry) => (
              <Tr key={entry.id}>
                <Td className="numeric text-xs whitespace-nowrap text-ink-3">
                  {formatDateTime(entry.timestamp)}
                </Td>
                <Td>
                  <MetaChip>{entry.actor}</MetaChip>
                </Td>
                <Td className="text-xs whitespace-nowrap">{PROVENANCE_ACTION_LABELS[entry.action]}</Td>
                <Td className="font-mono text-xs">{entry.subject}</Td>
                <Td className="max-w-lg">
                  <p className="text-sm">{entry.summary}</p>
                  {entry.before && entry.after ? (
                    <p className="mt-1 font-mono text-[11px] text-ink-3">
                      {entry.before} <span aria-hidden="true">→</span> {entry.after}
                    </p>
                  ) : null}
                  {entry.note ? <p className="mt-1 text-xs text-ink-3 italic">“{entry.note}”</p> : null}
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Card>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-3">{label}</dt>
      <dd className="numeric mt-0.5 text-xl font-semibold tracking-tight text-ink">{value}</dd>
    </div>
  );
}
