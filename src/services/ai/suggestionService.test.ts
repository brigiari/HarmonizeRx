import { describe, expect, it } from "vitest";
import { createDemoProject } from "@/data/demo/demoProject";
import { applyTransformation } from "@/domain/transform/applyTransformation";
import { profileCsv } from "@/domain/profiling/profileDataset";
import { DeterministicSuggestionService, buildSuggestions } from "./deterministicSuggestionService";
import { buildModelPayload } from "./llmSuggestionService";
import { getSuggestionService, setSuggestionService } from "./index";

const NOW = "2026-08-01T10:00:00.000Z";

/**
 * End-to-end checks against the bundled demo datasets. These assert the
 * behaviour a reviewer actually sees: the right columns pair up, the planted
 * conflicts are found, and the generated transformations produce correct values.
 */
describe("deterministic suggestions over the demo datasets", () => {
  const project = createDemoProject(NOW);
  const byPair = new Map(
    project.mappings.map((record) => [`${record.suggestion.sourceColumn}→${record.suggestion.targetColumn}`, record]),
  );

  const expectedPairs: [string, string][] = [
    ["subject_id", "usubjid"],
    ["site_code", "centre_id"],
    ["enroll_dt", "randomization_date"],
    ["patient_age", "age_years"],
    ["biological_sex", "sex_at_birth"],
    ["weight_lb", "weight_kg"],
    ["height_in", "height_cm"],
    ["sbp_mmhg", "systolic_bp"],
    ["dbp_mmhg", "diastolic_bp"],
    ["heart_rate", "pulse_bpm"],
    ["total_chol_mgdl", "cholesterol_total_mmol_l"],
    ["hdl_mgdl", "hdl_mmol_l"],
    ["ldl_mgdl", "ldl_mmol_l"],
    ["glucose_mgdl", "fasting_glucose_mmol_l"],
    ["hba1c_pct", "hba1c"],
    ["smoking_status", "tobacco_use"],
    ["diabetes_flag", "diabetes_type"],
    ["nyha_class", "nyha"],
    ["lvef_pct", "ejection_fraction"],
  ];

  it.each(expectedPairs)("pairs %s with %s", (source, target) => {
    expect(byPair.has(`${source}→${target}`)).toBe(true);
  });

  it("leaves the study-specific columns unmapped", () => {
    expect(byPair.has("study_arm→null")).toBe(true);
    expect(byPair.has("null→egfr_ml_min")).toBe(true);
  });

  it("proposes every mapping as pending", () => {
    expect(project.mappings.every((record) => record.decision.status === "pending")).toBe(true);
  });

  it("attaches a rationale and evidence to every proposed pairing", () => {
    for (const record of project.mappings) {
      if (!record.suggestion.sourceColumn || !record.suggestion.targetColumn) continue;
      expect(record.suggestion.rationale.length).toBeGreaterThan(20);
      expect(record.suggestion.evidence.length).toBeGreaterThan(0);
    }
  });

  it("is fully deterministic", () => {
    expect(createDemoProject(NOW)).toEqual(project);
  });

  // --- the planted differences -------------------------------------------

  it("detects the pounds/kilograms unit conflict", () => {
    const record = byPair.get("weight_lb→weight_kg")!;
    expect(record.suggestion.conflicts.map((conflict) => conflict.code)).toContain("unit-mismatch");
    expect(record.suggestion.unifiedUnit).toBe("kg");
  });

  it("detects the ambiguous date-format conflict", () => {
    const record = byPair.get("enroll_dt→randomization_date")!;
    const conflict = record.suggestion.conflicts.find((item) => item.code === "date-format-mismatch");
    expect(conflict?.severity).toBe("critical");
  });

  it("detects the divergent sex encoding", () => {
    const record = byPair.get("biological_sex→sex_at_birth")!;
    expect(record.suggestion.conflicts.map((conflict) => conflict.code)).toContain("category-mismatch");
  });

  it("detects the NA/-99 vs blank/. missing-value conventions", () => {
    const record = byPair.get("patient_age→age_years")!;
    expect(record.suggestion.conflicts.map((conflict) => conflict.code)).toContain("missing-value-convention");
    const step = record.suggestion.transformation.find((item) => item.kind === "normalize-missing");
    expect(step?.params.tokens).toContain("-99");
  });

  it("detects the non-overlapping site codes", () => {
    const record = byPair.get("site_code→centre_id")!;
    expect(record.suggestion.conflicts.map((conflict) => conflict.code)).toContain("category-cardinality");
  });

  // --- the transformations actually work ----------------------------------

  it("converts pounds to kilograms correctly", () => {
    const record = byPair.get("weight_lb→weight_kg")!;
    const result = applyTransformation("220.5", record.suggestion.transformation, "source");
    expect(result.value).toBeCloseTo(100.02, 1);
  });

  it("converts inches to centimetres correctly", () => {
    const record = byPair.get("height_in→height_cm")!;
    expect(applyTransformation("70.0", record.suggestion.transformation, "source").value).toBeCloseTo(177.8, 2);
  });

  it("uses the glucose molar factor, not the cholesterol one", () => {
    const record = byPair.get("glucose_mgdl→fasting_glucose_mmol_l")!;
    // 5.0 mmol/L of glucose is ~90 mg/dL; using the cholesterol factor would give ~193.
    expect(applyTransformation("5.00", record.suggestion.transformation, "target").value).toBeCloseTo(90.08, 1);
  });

  it("uses the cholesterol molar factor for lipids", () => {
    const record = byPair.get("total_chol_mgdl→cholesterol_total_mmol_l")!;
    expect(applyTransformation("5.00", record.suggestion.transformation, "target").value).toBeCloseTo(193.35, 1);
  });

  it("parses both date layouts to the same ISO date", () => {
    const record = byPair.get("enroll_dt→randomization_date")!;
    const source = applyTransformation("07/22/2024", record.suggestion.transformation, "source");
    const target = applyTransformation("22/07/2024", record.suggestion.transformation, "target");
    expect(source.value).toBe("2024-07-22");
    expect(target.value).toBe("2024-07-22");
  });

  it("recodes both sex encodings to the same vocabulary", () => {
    const record = byPair.get("biological_sex→sex_at_birth")!;
    expect(applyTransformation("M", record.suggestion.transformation, "source").value).toBe("Male");
    expect(applyTransformation("1", record.suggestion.transformation, "target").value).toBe("Male");
  });

  it("recodes both smoking encodings to the same vocabulary", () => {
    const record = byPair.get("smoking_status→tobacco_use")!;
    expect(applyTransformation("Never", record.suggestion.transformation, "source").value).toBe("Never");
    expect(applyTransformation("0", record.suggestion.transformation, "target").value).toBe("Never");
  });

  it("recodes NYHA numerals and roman numerals to the same vocabulary", () => {
    const record = byPair.get("nyha_class→nyha")!;
    expect(applyTransformation("3", record.suggestion.transformation, "source").value).toBe("III");
    expect(applyTransformation("III", record.suggestion.transformation, "target").value).toBe("III");
  });

  it("normalises every missing-value convention to null", () => {
    const record = byPair.get("heart_rate→pulse_bpm")!;
    expect(applyTransformation("NA", record.suggestion.transformation, "source").value).toBeNull();
    expect(applyTransformation(".", record.suggestion.transformation, "target").value).toBeNull();
    expect(applyTransformation("", record.suggestion.transformation, "target").value).toBeNull();
  });
});

describe("buildSuggestions", () => {
  const csvA = "age_years,weight_kg\n40,70\n55,82\n61,95\n48,66";
  const csvB = "patient_age,weight_lb\n42,180\n58,190\n63,150\n50,205";
  const a = profileCsv(csvA, { id: "a", name: "A", fileName: "a.csv", now: NOW });
  const b = profileCsv(csvB, { id: "b", name: "B", fileName: "b.csv", now: NOW });

  it("records the engine identity on every suggestion", () => {
    const response = buildSuggestions({ source: a, target: b, now: NOW });
    expect(response.engine).toBe("harmonizerx.deterministic");
    for (const suggestion of response.suggestions) {
      expect(suggestion.engine).toBe(response.engine);
      expect(suggestion.engineVersion).toBe(response.engineVersion);
    }
  });

  it("explains what it did in its notes", () => {
    const response = buildSuggestions({ source: a, target: b, now: NOW });
    expect(response.notes.join(" ")).toMatch(/Nothing is applied to a dataset until a reviewer approves/);
  });

  it("proposes nothing above an unreachable threshold, and flags every column instead", () => {
    const response = buildSuggestions({ source: a, target: b, threshold: 1.01, now: NOW });
    expect(response.suggestions).toHaveLength(a.columnCount + b.columnCount);
    expect(response.suggestions.every((suggestion) => suggestion.confidence === 0)).toBe(true);
  });
});

describe("service registry", () => {
  it("returns the deterministic engine by default", () => {
    setSuggestionService(undefined);
    const service = getSuggestionService();
    expect(service).toBeInstanceOf(DeterministicSuggestionService);
    expect(service.isRemote).toBe(false);
  });

  it("allows a different engine to be injected", () => {
    const stub = {
      id: "stub",
      version: "1",
      description: "stub",
      isRemote: true,
      suggest: async () => ({ suggestions: [], engine: "stub", engineVersion: "1", generatedAt: NOW, notes: [] }),
    };
    setSuggestionService(stub);
    expect(getSuggestionService().id).toBe("stub");
    setSuggestionService(undefined);
  });
});

describe("buildModelPayload", () => {
  const project = createDemoProject(NOW);
  const payload = buildModelPayload({ source: project.source, target: project.target, now: NOW });

  it("sends column metadata, never raw rows", () => {
    const serialised = JSON.stringify(payload);
    expect(serialised).not.toContain("NSC-0001");
    expect(serialised).not.toContain("MER-0201");
    expect(payload.source.columns.map((column) => column.name)).toContain("weight_lb");
  });

  it("omits category values for direct identifiers", () => {
    const withIdentifier = profileCsv("email\na@example.org\nb@example.org\na@example.org\nb@example.org", {
      id: "x",
      name: "X",
      fileName: "x.csv",
      now: NOW,
    });
    const result = buildModelPayload({ source: withIdentifier, target: project.target, now: NOW });
    expect(result.source.columns[0]?.categories).toBeUndefined();
  });

  it("instructs the model not to assert clinical validity", () => {
    expect(payload.instruction).toMatch(/Never assert clinical validity/);
  });
});
