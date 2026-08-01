"use client";

import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import type { Project } from "@/domain/types";
import { useProject, useProjectStore } from "@/store/projectStore";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";

/**
 * Resolves the project in the route from local storage.
 *
 * Projects live only in the browser, so a project page has three states the
 * server cannot distinguish: storage not read yet, project found, and project
 * genuinely absent (a shared link, or a cleared workspace). Each is rendered
 * explicitly rather than flashing an error while storage loads.
 */
export function ProjectGate({ children }: { children: (project: Project) => ReactNode }) {
  const params = useParams<{ projectId: string }>();
  const hydrated = useProjectStore((state) => state.hydrated);
  const project = useProject(params?.projectId);

  if (!hydrated) {
    return (
      <PageBody>
        <p className="text-sm text-ink-3" role="status">
          Loading project…
        </p>
      </PageBody>
    );
  }

  if (!project) {
    return (
      <>
        <PageHeader
          breadcrumbs={[{ label: "Projects", href: "/projects" }, { label: "Not found" }]}
          title="Project not found"
          lede="Projects are stored in this browser only, so they cannot be opened from another device or from a shared link."
        />
        <PageBody>
          <Card>
            <CardBody className="space-y-4">
              <p className="text-sm text-ink-2">
                If you followed a link from somewhere else, the project it points at does not exist in this
                browser. You can load the bundled demonstration project instead, or start a new one from your
                own files.
              </p>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href="/projects" variant="primary">
                  Go to the dashboard
                </ButtonLink>
                <ButtonLink href="/projects/new">Start a new project</ButtonLink>
              </div>
            </CardBody>
          </Card>
        </PageBody>
      </>
    );
  }

  return <>{children(project)}</>;
}
