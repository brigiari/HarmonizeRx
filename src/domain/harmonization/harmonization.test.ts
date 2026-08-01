import { describe, expect, it } from "vitest";
import type { MappingRecord, MappingStatus } from "@/domain/types";
import { createDemoProject } from "@/data/demo/demoProject";
import { buildUnifiedSchema } from "./unifiedSchema";
import { buildTransformationSpec, specToPseudocode } from "./transformationSpec";
import { buildReport, isConflictUnresolved } from "./report";

const NOW = "2026-08-01T10:00:00.000Z";

function decide(record: MappingRecord, status: MappingStatus, note?: string): MappingRecord {
  return { ...record, decision: { ...record.decision, status, note, decidedAt: NOW } };
}

describe("buildUnifiedSchema", () => {
  const project = createDemoProject(NOW);
  const mapped = project.mappings.filter((record) => record.suggestion.sourceColumn && record.suggestion.targetColumn);

  it("excludes pending mappings from the schema", () => {
    const schema = buildUnifiedSchema({ ...project, projectId: project.id, now: NOW });
    expect(schema.fields).toHaveLength(0);
    expect(schema.excluded.every((item) => item.reason.includes("awaiting review"))).toBe(true);
  });

  it("includes approved and modified mappings", () => {
    const mappings = [decide(mapped[0]!, "approved"), decide(mapped[1]!, "modified"), decide(mapped[2]!, "rejected")];
    const schema = buildUnifiedSchema({ ...project, projectId: project.id, mappings, now: NOW });
    expect(schema.fields).toHaveLength(2);
  });

  it("records the reviewer's rejection reason", () => {
    const mappings = [decide(mapped[0]!, "rejected", "Different measurement protocol.")];
    const schema = buildUnifiedSchema({ ...project, projectId: project.id, mappings, now: NOW });
    expect(schema.excluded[0]?.reason).toMatch(/Different measurement protocol/);
  });

  it("de-duplicates colliding field names", () => {
    const first = decide(mapped[0]!, "approved");
    const second = {
      ...decide(mapped[1]!, "approved"),
      decision: { ...decide(mapped[1]!, "approved").decision, unifiedName: first.decision.unifiedName },
    };
    const schema = buildUnifiedSchema({ ...project, projectId: project.id, mappings: [first, second], now: NOW });
    const names = schema.fields.map((field) => field.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("carries the strongest sensitivity level of the two source columns", () => {
    const subject = mapped.find((record) => record.suggestion.sourceColumn === "subject_id");
    const schema = buildUnifiedSchema({
      ...project,
      projectId: project.id,
      mappings: [decide(subject!, "approved")],
      now: NOW,
    });
    expect(schema.fields[0]?.sensitivity).toBe("quasi-identifier");
  });

  it("returns fields in a stable alphabetical order", () => {
    const mappings = mapped.slice(0, 5).map((record) => decide(record, "approved"));
    const names = buildUnifiedSchema({ ...project, projectId: project.id, mappings, now: NOW }).fields.map(
      (field) => field.name,
    );
    expect(names).toEqual([...names].sort());
  });
});

describe("buildTransformationSpec", () => {
  const project = createDemoProject(NOW);
  const weight = project.mappings.find((record) => record.suggestion.sourceColumn === "weight_lb")!;

  it("emits one entry per dataset for an approved mapping", () => {
    const spec = buildTransformationSpec({ projectId: project.id, mappings: [decide(weight, "approved")], now: NOW });
    expect(spec.entries).toHaveLength(2);
    expect(spec.entries.map((entry) => entry.dataset).sort()).toEqual(["source", "target"]);
  });

  it("gives each dataset only the steps that apply to it", () => {
    const spec = buildTransformationSpec({ projectId: project.id, mappings: [decide(weight, "approved")], now: NOW });
    const source = spec.entries.find((entry) => entry.dataset === "source");
    const target = spec.entries.find((entry) => entry.dataset === "target");
    expect(source?.steps.some((step) => step.kind === "convert-unit")).toBe(true);
    expect(target?.steps.some((step) => step.kind === "convert-unit")).toBe(false);
    // Steps marked `both` reach each side.
    expect(target?.steps.some((step) => step.kind === "normalize-missing")).toBe(true);
  });

  it("omits pending and rejected mappings", () => {
    const spec = buildTransformationSpec({
      projectId: project.id,
      mappings: [weight, decide(weight, "rejected")],
      now: NOW,
    });
    expect(spec.entries).toHaveLength(0);
  });

  it("renders readable pseudocode", () => {
    const spec = buildTransformationSpec({ projectId: project.id, mappings: [decide(weight, "approved")], now: NOW });
    const text = specToPseudocode(spec);
    expect(text).toMatch(/field weight:/);
    expect(text).toMatch(/convert-unit/);
  });

  it("says so when nothing has been approved", () => {
    const spec = buildTransformationSpec({ projectId: project.id, mappings: [], now: NOW });
    expect(specToPseudocode(spec)).toMatch(/No approved mappings yet/);
  });
});

describe("buildReport", () => {
  const project = createDemoProject(NOW);

  function report(mappings: MappingRecord[]) {
    return buildReport({
      projectId: project.id,
      projectName: project.name,
      source: project.source,
      target: project.target,
      mappings,
      now: NOW,
    });
  }

  it("counts every decision status", () => {
    const mappings = [
      decide(project.mappings[0]!, "approved"),
      decide(project.mappings[1]!, "modified"),
      decide(project.mappings[2]!, "rejected"),
      project.mappings[3]!,
    ];
    expect(report(mappings).coverage).toMatchObject({ approved: 1, modified: 1, rejected: 1, pending: 1 });
  });

  it("counts coverage only from accepted mappings", () => {
    const result = report([decide(project.mappings[0]!, "approved")]);
    expect(result.coverage.sourceColumnsMapped).toBe(1);
    expect(result.coverage.sourceCoverageRate).toBeCloseTo(1 / project.source.columnCount, 4);
  });

  const actionable = project.mappings.find((record) =>
    record.suggestion.conflicts.some((conflict) => conflict.severity !== "info"),
  )!;

  it("treats actionable conflicts on a pending mapping as unresolved", () => {
    expect(report([actionable]).conflicts.unresolved).toBeGreaterThan(0);
  });

  it("clears conflicts once the reviewer modifies the mapping", () => {
    expect(report([decide(actionable, "modified")]).conflicts.unresolved).toBe(0);
  });

  it("keeps a critical conflict unresolved when approved without a note", () => {
    const critical = project.mappings.find((record) =>
      record.suggestion.conflicts.some((conflict) => conflict.severity === "critical"),
    )!;
    expect(report([decide(critical, "approved")]).conflicts.unresolved).toBeGreaterThan(0);
    expect(report([decide(critical, "approved", "Confirmed with the data provider.")]).conflicts.unresolved).toBe(0);
  });

  it("does not count informational conflicts as unresolved", () => {
    const info = project.mappings.find((record) =>
      record.suggestion.conflicts.every((conflict) => conflict.severity === "info"),
    );
    if (info) expect(report([info]).conflicts.unresolved).toBe(0);
  });

  it("clears conflicts on a rejected mapping", () => {
    const withConflict = project.mappings.find((record) => record.suggestion.conflicts.length > 0)!;
    expect(report([decide(withConflict, "rejected")]).conflicts.unresolved).toBe(0);
  });

  it("lists quality rows for both datasets, worst missingness first", () => {
    const quality = report(project.mappings).quality;
    expect(quality).toHaveLength(project.source.columnCount + project.target.columnCount);
    const rates = quality.map((row) => row.missingRate);
    expect(rates).toEqual([...rates].sort((a, b) => b - a));
  });

  it("always carries the responsible-use note", () => {
    expect(report([]).notes.join(" ")).toMatch(/not a statement of regulatory compliance/);
  });
});

describe("isConflictUnresolved", () => {
  const project = createDemoProject(NOW);
  const record = project.mappings.find((item) =>
    item.suggestion.conflicts.some((conflict) => conflict.severity === "warning"),
  )!;
  const warning = record.suggestion.conflicts.find((conflict) => conflict.severity === "warning")!;

  it("is unresolved while pending", () => {
    expect(isConflictUnresolved(record, warning)).toBe(true);
  });

  it("is resolved once approved", () => {
    expect(isConflictUnresolved(decide(record, "approved"), warning)).toBe(false);
  });
});
