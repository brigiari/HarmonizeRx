import { describe, expect, it } from "vitest";
import { createDemoProject } from "@/data/demo/demoProject";
import { parseCsv } from "@/domain/csv/parseCsv";
import { persistedStateSchema } from "@/domain/schemas";
import { escapeCsvValue, toCsv } from "./exportCsv";
import { buildExportBundle, exportBundleToCsv, exportBundleToJson } from "./buildExports";

const NOW = "2026-08-01T10:00:00.000Z";

describe("escapeCsvValue", () => {
  it("leaves plain values alone", () => {
    expect(escapeCsvValue("age")).toBe("age");
  });

  it("quotes values containing a comma", () => {
    expect(escapeCsvValue("a,b")).toBe('"a,b"');
  });

  it("doubles embedded quotes", () => {
    expect(escapeCsvValue('say "hi"')).toBe('"say ""hi"""');
  });

  it("quotes values containing a newline", () => {
    expect(escapeCsvValue("a\nb")).toBe('"a\nb"');
  });

  it("renders null and undefined as empty", () => {
    expect(escapeCsvValue(null)).toBe("");
    expect(escapeCsvValue(undefined)).toBe("");
  });
});

describe("toCsv", () => {
  it("round-trips through the parser", () => {
    const csv = toCsv(["a", "b"], [["x,1", 'y"2']]);
    const parsed = parseCsv(csv);
    expect(parsed.headers).toEqual(["a", "b"]);
    expect(parsed.rows[0]).toEqual(["x,1", 'y"2']);
  });
});

describe("export bundle", () => {
  const project = createDemoProject(NOW);
  const approved = {
    ...project,
    mappings: project.mappings.map((record, index) =>
      index % 3 === 0
        ? { ...record, decision: { ...record.decision, status: "approved" as const, note: "Checked against the protocol." } }
        : record,
    ),
  };
  const bundle = buildExportBundle(approved, NOW);

  it("carries a version and a generation timestamp", () => {
    expect(bundle.formatVersion).toBe("1.0");
    expect(bundle.generatedAt).toBe(NOW);
  });

  it("states the responsible-use disclaimer", () => {
    expect(bundle.disclaimer).toMatch(/not a clinical decision-support system/);
  });

  it("includes every artefact", () => {
    expect(bundle.unifiedSchema.fields.length).toBeGreaterThan(0);
    expect(bundle.transformationSpec.entries.length).toBeGreaterThan(0);
    expect(bundle.report.coverage.totalSuggestions).toBe(project.mappings.length);
    expect(bundle.provenance.length).toBeGreaterThan(0);
  });

  it("serialises to valid JSON", () => {
    const json = exportBundleToJson(bundle);
    expect(() => JSON.parse(json)).not.toThrow();
    expect(JSON.parse(json).project.id).toBe(project.id);
  });

  it("is deterministic for the same project state", () => {
    expect(exportBundleToJson(buildExportBundle(approved, NOW))).toBe(exportBundleToJson(bundle));
  });

  it("writes a sectioned CSV containing every table", () => {
    const csv = exportBundleToCsv(bundle);
    for (const section of ["Unified schema", "Mappings", "Transformation specification", "Conflicts", "Data quality", "Provenance"]) {
      expect(csv).toContain(`# ${section}`);
    }
  });

  it("tells the same story in CSV as in JSON", () => {
    const csv = exportBundleToCsv(bundle);
    for (const field of bundle.unifiedSchema.fields) expect(csv).toContain(field.name);
    expect(csv.split("\n").filter((line) => line.startsWith("# ")).length).toBeGreaterThan(5);
  });

  it("escapes rationale text that contains commas", () => {
    const csv = exportBundleToCsv(bundle);
    // Every quoted field must have balanced quotes, otherwise the CSV is broken.
    const quoteCount = (csv.match(/"/g) ?? []).length;
    expect(quoteCount % 2).toBe(0);
  });
});

describe("persisted state validation", () => {
  it("accepts a freshly created project", () => {
    const result = persistedStateSchema.safeParse({ version: 1, projects: [createDemoProject(NOW)] });
    expect(result.success).toBe(true);
  });

  it("rejects a project missing required fields", () => {
    const project = createDemoProject(NOW) as unknown as Record<string, unknown>;
    delete project.mappings;
    expect(persistedStateSchema.safeParse({ version: 1, projects: [project] }).success).toBe(false);
  });
});
