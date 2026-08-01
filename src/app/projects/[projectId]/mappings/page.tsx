"use client";

import type { Route } from "next";
import { ProjectGate } from "@/components/project/ProjectGate";
import { ProjectShell } from "@/components/project/ProjectShell";
import { MappingWorkspace } from "@/components/project/MappingWorkspace";
import { ButtonLink } from "@/components/ui/Button";
import { Callout } from "@/components/ui/Callout";
import { countStatuses } from "@/domain/harmonization/report";

export default function MappingsPage() {
  return (
    <ProjectGate>
      {(project) => {
        const statuses = countStatuses(project.mappings);
        const reviewed = project.mappings.length - statuses.pending;

        return (
          <ProjectShell
            project={project}
            actions={
              <ButtonLink href={`/projects/${project.id}/quality` as Route} variant="primary">
                Quality report
              </ButtonLink>
            }
          >
            <div className="space-y-6">
              <Callout tone="accent" title="Suggestions are proposals, not decisions">
                {reviewed} of {project.mappings.length} mappings have been reviewed. Approving a mapping is what
                puts it into the harmonized schema — an unreviewed suggestion never reaches an export, no matter
                how confident it is.
              </Callout>

              <MappingWorkspace project={project} />
            </div>
          </ProjectShell>
        );
      }}
    </ProjectGate>
  );
}
