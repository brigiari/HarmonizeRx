"use client";

import { useState } from "react";
import type { Route } from "next";
import { ProjectGate } from "@/components/project/ProjectGate";
import { ProjectShell } from "@/components/project/ProjectShell";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { ColumnProfileTable } from "@/components/project/ColumnProfileTable";
import { MissingnessChart } from "@/components/charts/ProjectCharts";
import { cn } from "@/lib/cn";
import { formatPercent, pluralize } from "@/lib/format";
import { sensitivityRank } from "@/domain/profiling/sensitivity";
import type { DatasetProfile } from "@/domain/types";

export default function ProfilePage() {
  return (
    <ProjectGate>
      {(project) => (
        <ProjectShell
          project={project}
          actions={
            <ButtonLink href={`/projects/${project.id}/mappings` as Route} variant="primary">
              Review mappings
            </ButtonLink>
          }
        >
          <ProfileView source={project.source} target={project.target} />
        </ProjectShell>
      )}
    </ProjectGate>
  );
}

function ProfileView({ source, target }: { source: DatasetProfile; target: DatasetProfile }) {
  const [active, setActive] = useState<"source" | "target">("source");
  const profile = active === "source" ? source : target;
  const warnings = [...source.warnings, ...target.warnings];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <DatasetSummaryCard profile={source} role="First dataset" />
        <DatasetSummaryCard profile={target} role="Second dataset" />
      </div>

      {warnings.length > 0 ? (
        <Callout tone="caution" title={`${pluralize(warnings.length, "parsing observation")}`}>
          <ul className="mt-1 space-y-1">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </Callout>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardBody>
            <MissingnessChart profile={source} limit={12} />
          </CardBody>
        </Card>
        <Card>
          <CardBody>
            <MissingnessChart profile={target} limit={12} />
          </CardBody>
        </Card>
      </div>

      <Card as="section">
        <CardHeader
          title="Column profile"
          description="Select a row to see its distribution, permissible values, missing-value tokens and disclosure screening."
          actions={
            <div
              role="tablist"
              aria-label="Dataset"
              className="flex rounded-md border border-line-strong bg-card-sunken p-0.5"
            >
              {(
                [
                  ["source", source.name],
                  ["target", target.name],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  type="button"
                  aria-selected={active === key}
                  onClick={() => setActive(key)}
                  className={cn(
                    "max-w-[12rem] truncate rounded px-3 py-1 text-xs font-medium transition-colors",
                    active === key ? "bg-card text-ink shadow-sm" : "text-ink-3 hover:text-ink",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        />
        <ColumnProfileTable profile={profile} />
      </Card>

      <Callout tone="note" title="How to read this page">
        Types, units and sensitivity flags are inferred from column names, values and any supplied data
        dictionary. They are a starting point for review, not a verified description of the data. A unit that
        was guessed from a column name is labelled as such — check it before approving any conversion that
        depends on it.
      </Callout>
    </div>
  );
}

function DatasetSummaryCard({ profile, role }: { profile: DatasetProfile; role: string }) {
  const flagged = profile.columns.filter((column) => sensitivityRank(column.sensitivity.level) > 0);
  const totalCells = profile.rowCount * profile.columnCount;
  const missingCells = profile.columns.reduce((sum, column) => sum + column.missingCount, 0);
  const withUnits = profile.columns.filter((column) => column.unit).length;

  return (
    <Card as="section">
      <CardHeader title={profile.name} description={`${role} · ${profile.fileName}`} level={2} />
      <CardBody>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          <Stat label="Rows" value={profile.rowCount.toLocaleString("en-GB")} />
          <Stat label="Columns" value={String(profile.columnCount)} />
          <Stat
            label="Overall missing"
            value={totalCells === 0 ? "—" : formatPercent(missingCells / totalCells, 1)}
          />
          <Stat label="Units resolved" value={`${withUnits}/${profile.columnCount}`} />
        </dl>
        {flagged.length > 0 ? (
          <p className="mt-4 border-t border-line pt-3 text-xs text-ink-3">
            <span aria-hidden="true" className="mr-1 text-[var(--color-severity-warning-ink)]">
              ⚑
            </span>
            {pluralize(flagged.length, "column")} flagged for disclosure review:{" "}
            <span className="font-mono">{flagged.map((column) => column.name).join(", ")}</span>
          </p>
        ) : null}
      </CardBody>
    </Card>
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
