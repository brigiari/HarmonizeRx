"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Route } from "next";
import type { ReactNode } from "react";
import type { Project } from "@/domain/types";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";
import { formatRelative, pluralize } from "@/lib/format";

const TABS = [
  { segment: "", label: "Dataset profile" },
  { segment: "mappings", label: "Mapping workspace" },
  { segment: "quality", label: "Quality & conflicts" },
  { segment: "export", label: "Export & provenance" },
] as const;

interface ProjectShellProps {
  project: Project;
  actions?: ReactNode;
  children: ReactNode;
}

export function ProjectShell({ project, actions, children }: ProjectShellProps) {
  const pathname = usePathname();
  const base = `/projects/${project.id}`;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Projects", href: "/projects" }, { label: project.name }]}
        title={project.name}
        actions={actions}
        lede={
          <div className="space-y-2">
            <p>{project.description}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
              {project.isDemo ? (
                <Badge className="border-[#bfe0d4] bg-accent-soft text-accent-strong" glyph="◆">
                  Synthetic demo data
                </Badge>
              ) : null}
              <span>
                {project.source.name} · {pluralize(project.source.rowCount, "row")} ·{" "}
                {pluralize(project.source.columnCount, "column")}
              </span>
              <span aria-hidden="true">↔</span>
              <span>
                {project.target.name} · {pluralize(project.target.rowCount, "row")} ·{" "}
                {pluralize(project.target.columnCount, "column")}
              </span>
              <span>Updated {formatRelative(project.updatedAt)}</span>
            </p>
          </div>
        }
      />

      <div className="border-b border-line bg-card">
        <div className="mx-auto max-w-[86rem] px-4 sm:px-6">
          <nav aria-label="Project sections">
            <ul className="-mb-px flex gap-1 overflow-x-auto">
              {TABS.map((tab) => {
                const href = (tab.segment ? `${base}/${tab.segment}` : base) as Route;
                const active = pathname === href;
                return (
                  <li key={tab.label}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "block border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors",
                        active
                          ? "border-accent font-medium text-accent-strong"
                          : "border-transparent text-ink-2 hover:border-line-strong hover:text-ink",
                      )}
                    >
                      {tab.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </div>

      <PageBody>{children}</PageBody>
    </>
  );
}
