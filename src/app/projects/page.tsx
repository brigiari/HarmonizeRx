"use client";

import Link from "next/link";
import type { Route } from "next";
import type { ProjectSummary } from "@/domain/types";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { StackedBar } from "@/components/charts/BarRows";
import { STATUS_COLORS } from "@/components/charts/ProjectCharts";
import { DemoLaunchButton } from "@/components/project/DemoLaunchButton";
import { useProjectStore } from "@/store/projectStore";
import { summarizeProject } from "@/domain/project/createProject";
import { formatRelative } from "@/lib/format";
import { countStatuses } from "@/domain/harmonization/report";

export default function ProjectDashboardPage() {
  const hydrated = useProjectStore((state) => state.hydrated);
  const projects = useProjectStore((state) => state.projects);
  const deleteProject = useProjectStore((state) => state.deleteProject);

  return (
    <>
      <PageHeader
        title="Harmonization projects"
        lede="Each project pairs two datasets and holds the profiling output, the proposed mappings, your decisions, and the provenance log. Projects are stored in this browser only."
        actions={
          <>
            <DemoLaunchButton variant="secondary" />
            <ButtonLink href="/projects/new" variant="primary">
              New project
            </ButtonLink>
          </>
        }
      />

      <PageBody>
        {!hydrated ? (
          <p role="status" className="text-sm text-ink-3">
            Loading your workspace…
          </p>
        ) : projects.length === 0 ? (
          <EmptyDashboard />
        ) : (
          <ul className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <li key={project.id}>
                <ProjectCard
                  summary={summarizeProject(project)}
                  statuses={countStatuses(project.mappings)}
                  onDelete={() => deleteProject(project.id)}
                />
              </li>
            ))}
          </ul>
        )}
      </PageBody>
    </>
  );
}

function EmptyDashboard() {
  return (
    <Card>
      <CardBody className="mx-auto max-w-2xl py-12 text-center">
        <h2 className="text-lg font-semibold text-ink">No projects yet</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-ink-2">
          Load the bundled demonstration project to see the whole workflow on two synthetic cardiovascular
          cohorts that disagree on names, units, date formats and category codes — or start from two CSV files
          of your own.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <DemoLaunchButton />
          <ButtonLink href="/projects/new">Upload two CSV files</ButtonLink>
        </div>
      </CardBody>
    </Card>
  );
}

interface ProjectCardProps {
  summary: ProjectSummary;
  statuses: Record<string, number>;
  onDelete: () => void;
}

function ProjectCard({ summary, statuses, onDelete }: ProjectCardProps) {
  const reviewShare = summary.mappingCount === 0 ? 0 : summary.reviewedCount / summary.mappingCount;

  return (
    <Card className="flex h-full flex-col">
      <CardBody className="flex flex-1 flex-col gap-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              <Link
                href={`/projects/${summary.id}` as Route}
                className="hover:text-accent-strong hover:underline"
              >
                {summary.name}
              </Link>
            </h2>
            {summary.isDemo ? (
              <Badge className="border-[#bfe0d4] bg-accent-soft text-accent-strong" glyph="◆">
                Demo
              </Badge>
            ) : null}
          </div>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-3">{summary.description}</p>
        </div>

        <p className="font-mono text-[11px] text-ink-2">
          {summary.sourceName} <span className="text-accent">↔</span> {summary.targetName}
        </p>

        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-xs">
            <span className="text-ink-2">Review progress</span>
            <span className="numeric text-ink-3">
              {summary.reviewedCount} / {summary.mappingCount} reviewed
            </span>
          </div>
          <StackedBar
            height="0.5rem"
            emptyLabel=""
            segments={[
              { label: "Approved", value: statuses.approved ?? 0, color: STATUS_COLORS.approved },
              { label: "Modified", value: statuses.modified ?? 0, color: STATUS_COLORS.modified },
              { label: "Rejected", value: statuses.rejected ?? 0, color: STATUS_COLORS.rejected },
              { label: "Pending", value: statuses.pending ?? 0, color: "var(--color-line-strong)" },
            ]}
          />
        </div>

        <dl className="grid grid-cols-3 gap-3 border-t border-line pt-3 text-xs">
          <div>
            <dt className="text-ink-3">Mappings</dt>
            <dd className="numeric mt-0.5 text-base font-semibold text-ink">{summary.mappingCount}</dd>
          </div>
          <div>
            <dt className="text-ink-3">Reviewed</dt>
            <dd className="numeric mt-0.5 text-base font-semibold text-ink">
              {Math.round(reviewShare * 100)}%
            </dd>
          </div>
          <div>
            <dt className="text-ink-3">Unresolved</dt>
            <dd
              className={`numeric mt-0.5 text-base font-semibold ${
                summary.unresolvedConflicts > 0 ? "text-[var(--color-severity-critical)]" : "text-ink"
              }`}
            >
              {summary.unresolvedConflicts}
            </dd>
          </div>
        </dl>
      </CardBody>

      <div className="flex items-center justify-between gap-2 border-t border-line px-5 py-3">
        <span className="text-xs text-ink-3">Updated {formatRelative(summary.updatedAt)}</span>
        <div className="flex items-center gap-1.5">
          <ButtonLink href={`/projects/${summary.id}/mappings` as Route} size="sm">
            Review
          </ButtonLink>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Delete project ${summary.name}`}
            onClick={() => {
              if (window.confirm(`Delete "${summary.name}"? This cannot be undone.`)) onDelete();
            }}
          >
            Delete
          </Button>
        </div>
      </div>
    </Card>
  );
}
