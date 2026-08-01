"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  DataDictionary,
  MappingRecord,
  MappingStatus,
  Project,
  TransformationStep,
} from "@/domain/types";
import { parsePersistedState } from "@/domain/schemas";
import { createProject, summarizeProject } from "@/domain/project/createProject";
import { appendProvenance, describeTransformation, mappingSubject } from "@/domain/provenance/provenance";
import { createDemoProject, DEMO_PROJECT_ID } from "@/data/demo/demoProject";

/**
 * Client-side project store.
 *
 * Persistence is intentionally local: nothing a user uploads leaves the browser
 * tab. That is a privacy property of the demo, not an implementation shortcut —
 * see SECURITY.md. State read back from storage is validated against the Zod
 * schema before use, so a stale or hand-edited entry degrades to an empty
 * workspace instead of crashing the app.
 */

const STORAGE_KEY = "harmonizerx.workspace.v1";

export interface CreateFromUploadInput {
  name: string;
  description: string;
  source: { name: string; fileName: string; csv: string; dictionary?: DataDictionary };
  target: { name: string; fileName: string; csv: string; dictionary?: DataDictionary };
}

export interface DecisionPatch {
  status?: MappingStatus;
  unifiedName?: string;
  unifiedUnit?: string;
  transformation?: TransformationStep[];
  note?: string;
}

interface ProjectState {
  projects: Project[];
  /**
   * False until persisted state has been read back. Components that render
   * persisted data wait for this so the server-rendered markup (always empty)
   * matches the first client render.
   */
  hydrated: boolean;
  setHydrated: () => void;
  loadDemoProject: () => string;
  createFromUpload: (input: CreateFromUploadInput) => string;
  deleteProject: (projectId: string) => void;
  updateDecision: (projectId: string, suggestionId: string, patch: DecisionPatch) => void;
  resetDecision: (projectId: string, suggestionId: string) => void;
  recordExport: (projectId: string, format: "json" | "csv") => void;
}

function newProjectId(): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `prj_${Date.now().toString(36)}_${random}`;
}

/** Human-readable summary of what changed, for the provenance log. */
function describeChange(before: MappingRecord, after: MappingRecord): string[] {
  const changes: string[] = [];
  if (before.decision.unifiedName !== after.decision.unifiedName) {
    changes.push(`renamed field to "${after.decision.unifiedName}"`);
  }
  if (before.decision.unifiedUnit !== after.decision.unifiedUnit) {
    changes.push(`set unit to ${after.decision.unifiedUnit ?? "none"}`);
  }
  if (describeTransformation(before) !== describeTransformation(after)) {
    changes.push("edited the transformation plan");
  }
  if ((before.decision.note ?? "") !== (after.decision.note ?? "")) {
    changes.push("recorded a reviewer note");
  }
  return changes;
}

const ACTION_BY_STATUS = {
  approved: "mapping-approved",
  rejected: "mapping-rejected",
  modified: "mapping-modified",
  pending: "mapping-reset",
} as const;

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      projects: [],
      hydrated: false,

      setHydrated: () => set({ hydrated: true }),

      loadDemoProject: () => {
        const existing = get().projects.find((project) => project.id === DEMO_PROJECT_ID);
        // Re-loading the demo restores it to its pristine, all-pending state.
        const demo = createDemoProject();
        set((state) => ({
          projects: existing
            ? state.projects.map((project) => (project.id === DEMO_PROJECT_ID ? demo : project))
            : [demo, ...state.projects],
        }));
        return demo.id;
      },

      createFromUpload: (input) => {
        const project = createProject({ id: newProjectId(), ...input });
        set((state) => ({ projects: [project, ...state.projects] }));
        return project.id;
      },

      deleteProject: (projectId) => {
        set((state) => ({ projects: state.projects.filter((project) => project.id !== projectId) }));
      },

      updateDecision: (projectId, suggestionId, patch) => {
        set((state) => ({
          projects: state.projects.map((project) => {
            if (project.id !== projectId) return project;

            const now = new Date().toISOString();
            let changed: { before: MappingRecord; after: MappingRecord } | undefined;

            const mappings = project.mappings.map((record) => {
              if (record.suggestion.id !== suggestionId) return record;

              const after: MappingRecord = {
                ...record,
                decision: {
                  ...record.decision,
                  ...patch,
                  // An edit to the plan or the field name is a modification,
                  // even when the reviewer did not press "approve".
                  status: patch.status ?? record.decision.status,
                  decidedAt: now,
                },
              };
              changed = { before: record, after };
              return after;
            });

            if (!changed) return project;

            const status = changed.after.decision.status;
            const edits = describeChange(changed.before, changed.after);
            const subject = mappingSubject(changed.after);

            const summary =
              patch.status && patch.status !== changed.before.decision.status
                ? `Reviewer set "${subject}" to ${status}${edits.length > 0 ? ` and ${edits.join(", ")}` : ""}.`
                : `Reviewer ${edits.length > 0 ? edits.join(", ") : "reviewed the mapping"} for "${subject}".`;

            return {
              ...project,
              updatedAt: now,
              mappings,
              provenance: appendProvenance(project.provenance, {
                actor: "reviewer",
                action: ACTION_BY_STATUS[status],
                subject,
                summary,
                before: `${changed.before.decision.status} · ${changed.before.decision.unifiedName} · ${describeTransformation(changed.before)}`,
                after: `${status} · ${changed.after.decision.unifiedName} · ${describeTransformation(changed.after)}`,
                note: changed.after.decision.note,
                now,
              }),
            };
          }),
        }));
      },

      resetDecision: (projectId, suggestionId) => {
        set((state) => ({
          projects: state.projects.map((project) => {
            if (project.id !== projectId) return project;

            const now = new Date().toISOString();
            const record = project.mappings.find((item) => item.suggestion.id === suggestionId);
            if (!record) return project;

            const mappings = project.mappings.map((item) =>
              item.suggestion.id === suggestionId
                ? {
                    ...item,
                    decision: {
                      suggestionId,
                      status: "pending" as const,
                      unifiedName: item.suggestion.unifiedName,
                      unifiedUnit: item.suggestion.unifiedUnit,
                      transformation: item.suggestion.transformation,
                      decidedAt: now,
                    },
                  }
                : item,
            );

            return {
              ...project,
              updatedAt: now,
              mappings,
              provenance: appendProvenance(project.provenance, {
                actor: "reviewer",
                action: "mapping-reset",
                subject: mappingSubject(record),
                summary: `Reviewer discarded their changes and restored the original suggestion for "${mappingSubject(record)}".`,
                before: `${record.decision.status} · ${record.decision.unifiedName}`,
                after: `pending · ${record.suggestion.unifiedName}`,
                now,
              }),
            };
          }),
        }));
      },

      recordExport: (projectId, format) => {
        set((state) => ({
          projects: state.projects.map((project) => {
            if (project.id !== projectId) return project;
            const now = new Date().toISOString();
            return {
              ...project,
              updatedAt: now,
              provenance: appendProvenance(project.provenance, {
                actor: "reviewer",
                action: "report-exported",
                subject: project.name,
                summary: `Harmonization bundle exported as ${format.toUpperCase()}.`,
                now,
              }),
            };
          }),
        }));
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state) => ({ version: 1 as const, projects: state.projects }),
      // Anything that fails validation is dropped rather than trusted.
      merge: (persisted, current) => ({
        ...current,
        projects: parsePersistedState(persisted).projects,
      }),
      onRehydrateStorage: () => (state) => {
        // Runs whether or not stored state was found, so an empty workspace
        // still reaches the hydrated state.
        state?.setHydrated();
      },
    },
  ),
);

export function useProjects() {
  return useProjectStore((state) => state.projects);
}

export function useProject(projectId: string | undefined): Project | undefined {
  return useProjectStore((state) => state.projects.find((project) => project.id === projectId));
}

export function useProjectSummaries() {
  const projects = useProjects();
  return projects.map(summarizeProject);
}
