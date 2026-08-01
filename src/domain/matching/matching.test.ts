import { describe, expect, it } from "vitest";
import type { ColumnProfile, DatasetProfile, InferredType } from "@/domain/types";
import { normalizeName, toSnakeCase } from "./normalize";
import { bestConcept } from "./vocabulary";
import { containment, editSimilarity, jaccard, rangeOverlap } from "./similarity";
import { scorePair } from "./scoreMapping";
import { alternativesFor, matchColumns } from "./matchColumns";

function column(name: string, overrides: Partial<ColumnProfile> = {}): ColumnProfile {
  return {
    name,
    index: 0,
    inferredType: "integer" as InferredType,
    typeConfidence: 1,
    totalRows: 100,
    missingCount: 0,
    missingRate: 0,
    missingTokens: [],
    distinctCount: 50,
    sampleValues: [],
    sensitivity: { level: "none", reasons: [] },
    ...overrides,
  };
}

function dataset(name: string, columns: ColumnProfile[]): DatasetProfile {
  return {
    id: name,
    name,
    fileName: `${name}.csv`,
    rowCount: 100,
    columnCount: columns.length,
    columns: columns.map((col, index) => ({ ...col, index })),
    warnings: [],
    profiledAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("normalizeName", () => {
  it("splits snake_case", () => {
    expect(normalizeName("patient_age_years").tokens).toEqual(["patient", "age", "years"]);
  });

  it("splits camelCase", () => {
    expect(normalizeName("patientAgeYears").tokens).toEqual(["patient", "age", "years"]);
  });

  it("splits consecutive capitals", () => {
    expect(normalizeName("HDLCholesterol").tokens).toEqual(["hdl", "cholesterol"]);
  });

  it("expands clinical abbreviations", () => {
    expect(normalizeName("sbp_mmhg").expanded).toEqual(["systolic", "blood", "pressure"]);
  });

  it("separates unit tokens from meaning tokens", () => {
    const normalized = normalizeName("weight_lb");
    expect(normalized.expanded).toEqual(["weight"]);
    expect(normalized.unitTokens).toEqual(["lb"]);
  });

  it("reduces different spellings of the same variable to the same tokens", () => {
    expect(normalizeName("pt age (yrs)").expanded).toEqual(normalizeName("PatientAge").expanded);
  });

  it("does not mangle domain words ending in s", () => {
    expect(normalizeName("diabetes_flag").expanded).toContain("diabetes");
  });
});

describe("toSnakeCase", () => {
  it("converts a label to an identifier", () => {
    expect(toSnakeCase("Systolic Blood Pressure")).toBe("systolic_blood_pressure");
  });

  it("falls back for an empty label", () => {
    expect(toSnakeCase("  ")).toBe("unnamed_field");
  });
});

describe("bestConcept", () => {
  it("resolves synonymous names to one concept", () => {
    expect(bestConcept(normalizeName("biological_sex").expanded)?.id).toBe("sex");
    expect(bestConcept(normalizeName("sex_at_birth").expanded)?.id).toBe("sex");
  });

  it("distinguishes HDL from LDL", () => {
    expect(bestConcept(normalizeName("hdl_mgdl").expanded)?.id).toBe("hdl");
    expect(bestConcept(normalizeName("ldl_mmol_l").expanded)?.id).toBe("ldl");
  });

  it("prefers the most specific concept", () => {
    expect(bestConcept(normalizeName("total_chol_mgdl").expanded)?.id).toBe("total-cholesterol");
  });

  it("returns undefined for an unknown variable", () => {
    expect(bestConcept(normalizeName("widget_count").expanded)).toBeUndefined();
  });
});

describe("similarity primitives", () => {
  it("scores identical strings as 1", () => {
    expect(editSimilarity("age", "age")).toBe(1);
  });

  it("scores empty strings as identical", () => {
    expect(editSimilarity("", "")).toBe(1);
  });

  it("computes jaccard over token sets", () => {
    expect(jaccard(["a", "b"], ["b", "c"])).toBeCloseTo(1 / 3, 6);
  });

  it("computes containment of the smaller set", () => {
    expect(containment(["a"], ["a", "b", "c"])).toBe(1);
  });

  it("computes range overlap", () => {
    expect(rangeOverlap({ min: 0, max: 10 }, { min: 5, max: 15 })).toBeCloseTo(5 / 15, 6);
    expect(rangeOverlap({ min: 0, max: 1 }, { min: 5, max: 6 })).toBe(0);
  });
});

describe("scorePair", () => {
  it("scores a synonym pair highly and explains why", () => {
    const result = scorePair(
      column("patient_age", { unit: { symbol: "years", quantity: "duration", source: "column-name", confidence: 0.9 } }),
      column("age_years", { unit: { symbol: "years", quantity: "duration", source: "column-name", confidence: 0.9 } }),
    );
    expect(result.confidence).toBeGreaterThan(0.8);
    expect(result.evidence.some((item) => item.factor === "vocabulary-synonym" && item.score === 1)).toBe(true);
    expect(result.rationale).toMatch(/age/i);
  });

  it("scores unrelated columns low", () => {
    expect(scorePair(column("study_arm"), column("egfr_ml_min")).confidence).toBeLessThan(0.4);
  });

  it("still pairs columns whose units differ but measure the same quantity", () => {
    const result = scorePair(
      column("weight_lb", { inferredType: "decimal", unit: { symbol: "lb", quantity: "mass", source: "column-name", confidence: 0.95 } }),
      column("weight_kg", { inferredType: "decimal", unit: { symbol: "kg", quantity: "mass", source: "column-name", confidence: 0.95 } }),
    );
    expect(result.confidence).toBeGreaterThan(0.7);
    expect(result.rationale).toMatch(/conversion/i);
  });

  it("penalises units that measure different quantities", () => {
    const compatible = scorePair(
      column("measure_kg", { unit: { symbol: "kg", quantity: "mass", source: "column-name", confidence: 0.9 } }),
      column("measure_g", { unit: { symbol: "g", quantity: "mass", source: "column-name", confidence: 0.9 } }),
    );
    const incompatible = scorePair(
      column("measure_kg", { unit: { symbol: "kg", quantity: "mass", source: "column-name", confidence: 0.9 } }),
      column("measure_mmhg", { unit: { symbol: "mmHg", quantity: "pressure", source: "column-name", confidence: 0.9 } }),
    );
    expect(incompatible.confidence).toBeLessThan(compatible.confidence);
  });

  it("attaches an explanation to every evidence item", () => {
    const result = scorePair(column("sbp_mmhg"), column("systolic_bp"));
    expect(result.evidence.length).toBeGreaterThan(0);
    for (const item of result.evidence) expect(item.explanation.length).toBeGreaterThan(10);
  });

  it("keeps confidence within 0..1", () => {
    const result = scorePair(column("a"), column("b"));
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
  });
});

describe("matchColumns", () => {
  const source = dataset("A", [
    column("patient_age"),
    column("biological_sex", { inferredType: "categorical", categories: [{ value: "M", count: 60, rate: 0.6 }, { value: "F", count: 40, rate: 0.4 }] }),
    column("study_arm", { inferredType: "categorical", categories: [{ value: "A", count: 50, rate: 0.5 }] }),
  ]);

  const target = dataset("B", [
    column("age_years"),
    column("sex_at_birth", { inferredType: "categorical", categories: [{ value: "1", count: 60, rate: 0.6 }, { value: "2", count: 40, rate: 0.4 }] }),
    column("egfr_ml_min"),
  ]);

  const result = matchColumns(source, target);

  it("pairs the columns that describe the same concept", () => {
    const pairs = result.pairs.map((pair) => [pair.source.name, pair.target.name]);
    expect(pairs).toContainEqual(["patient_age", "age_years"]);
    expect(pairs).toContainEqual(["biological_sex", "sex_at_birth"]);
  });

  it("leaves study-specific columns unmatched", () => {
    expect(result.unmatchedSource).toContain("study_arm");
    expect(result.unmatchedTarget).toContain("egfr_ml_min");
  });

  it("never reuses a column on either side", () => {
    const sources = result.pairs.map((pair) => pair.source.name);
    const targets = result.pairs.map((pair) => pair.target.name);
    expect(new Set(sources).size).toBe(sources.length);
    expect(new Set(targets).size).toBe(targets.length);
  });

  it("is deterministic across runs", () => {
    expect(matchColumns(source, target)).toEqual(result);
  });

  it("respects a raised threshold", () => {
    expect(matchColumns(source, target, { threshold: 0.99 }).pairs).toHaveLength(0);
  });

  it("offers alternative candidates for a column", () => {
    const alternatives = alternativesFor(result, "patient_age");
    expect(alternatives.every((pair) => pair.target.name !== "age_years")).toBe(true);
  });
});
