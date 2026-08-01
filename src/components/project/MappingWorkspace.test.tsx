import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Project } from "@/domain/types";
import { createDemoProject } from "@/data/demo/demoProject";
import { useProjectStore } from "@/store/projectStore";
import { MappingWorkspace } from "./MappingWorkspace";

/**
 * Integration tests for the review interface.
 *
 * These cover the guarantees the product actually makes to a reviewer:
 * suggestions arrive undecided, a decision is required to accept one, a
 * critical conflict cannot be waved through silently, and every decision lands
 * in the provenance log.
 */

const NOW = "2026-08-01T10:00:00.000Z";

function seedProject(): Project {
  const project = createDemoProject(NOW);
  useProjectStore.setState({ projects: [project], hydrated: true });
  return project;
}

function currentProject(): Project {
  const project = useProjectStore.getState().projects[0];
  if (!project) throw new Error("no project in the store");
  return project;
}

function decisionFor(sourceColumn: string) {
  const record = currentProject().mappings.find(
    (item) => item.suggestion.sourceColumn === sourceColumn,
  );
  if (!record) throw new Error(`no mapping for ${sourceColumn}`);
  return record.decision;
}

/** Opens a mapping in the list panel by its source column name. */
async function selectMapping(user: ReturnType<typeof userEvent.setup>, sourceColumn: string) {
  const entry = screen
    .getAllByRole("button")
    .find((element) => element.closest("li") !== null && element.textContent?.includes(sourceColumn));
  if (!entry) throw new Error(`no list entry for ${sourceColumn}`);
  await user.click(entry);
}

describe("MappingWorkspace", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useProjectStore.setState({ projects: [], hydrated: true });
  });

  it("shows every suggestion as pending until a reviewer decides", () => {
    const project = seedProject();
    render(<MappingWorkspace project={project} />);

    expect(project.mappings.every((record) => record.decision.status === "pending")).toBe(true);
    expect(screen.getAllByText("Pending").length).toBeGreaterThan(0);
  });

  it("approves a mapping with no critical conflict in one click", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "sbp_mmhg");
    await user.click(screen.getByRole("button", { name: "Approve as suggested" }));

    expect(decisionFor("sbp_mmhg").status).toBe("approved");
  });

  it("blocks approving a critical conflict until a rationale is written", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    // weight_lb ↔ weight_kg carries a critical unit mismatch.
    await selectMapping(user, "weight_lb");

    const approve = screen.getByRole("button", { name: "Approve as suggested" });
    expect(approve).toBeDisabled();
    expect(screen.getByText(/Approving as suggested is unavailable/)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Reviewer note/), "Both scales calibrated identically.");

    expect(screen.getByRole("button", { name: "Approve as suggested" })).toBeEnabled();
  });

  it("does not require a rationale to reject a mapping with a critical conflict", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "weight_lb");
    await user.click(screen.getByRole("button", { name: "Reject mapping" }));

    expect(decisionFor("weight_lb").status).toBe("rejected");
  });

  it("records the reviewer note on the decision", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "weight_lb");
    await user.type(screen.getByLabelText(/Reviewer note/), "Verified against the protocol.");
    await user.click(screen.getByRole("button", { name: "Approve as suggested" }));

    expect(decisionFor("weight_lb")).toMatchObject({
      status: "approved",
      note: "Verified against the protocol.",
    });
  });

  it("treats an edited field name as a modification, not an approval", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "sbp_mmhg");
    const nameField = screen.getByLabelText("Harmonized field name");
    await user.clear(nameField);
    await user.type(nameField, "sbp_harmonized");

    await user.click(screen.getByRole("button", { name: "Save as modified" }));

    expect(decisionFor("sbp_mmhg")).toMatchObject({
      status: "modified",
      unifiedName: "sbp_harmonized",
    });
  });

  it("writes every decision to the provenance log with a before and after", async () => {
    const user = userEvent.setup();
    const before = seedProject().provenance.length;
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "sbp_mmhg");
    await user.click(screen.getByRole("button", { name: "Approve as suggested" }));

    const log = currentProject().provenance;
    expect(log.length).toBe(before + 1);

    const entry = log[log.length - 1];
    expect(entry).toMatchObject({ actor: "reviewer", action: "mapping-approved" });
    expect(entry?.before).toMatch(/^pending/);
    expect(entry?.after).toMatch(/^approved/);
  });

  it("restores the original suggestion when changes are discarded", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "sbp_mmhg");
    await user.click(screen.getByRole("button", { name: "Approve as suggested" }));
    expect(decisionFor("sbp_mmhg").status).toBe("approved");

    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(decisionFor("sbp_mmhg").status).toBe("pending");
  });

  it("explains the confidence score rather than only stating it", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "weight_lb");

    expect(screen.getByText("Research concept")).toBeInTheDocument();
    expect(screen.getByText("Unit compatibility")).toBeInTheDocument();
    expect(screen.getByText(/Both names resolve to the research concept "Body weight"/)).toBeInTheDocument();
  });

  it("previews the transformation on real values from the dataset", async () => {
    const user = userEvent.setup();
    render(<MappingWorkspace project={seedProject()} />);

    await selectMapping(user, "weight_lb");

    // 189.8 lb is the first sample value; converted and rounded it is 86.1 kg,
    // which is exactly what the target cohort recorded for the same participant.
    expect(screen.getByText("189.8")).toBeInTheDocument();
    expect(screen.getAllByText("86.1").length).toBeGreaterThan(0);
  });
});
