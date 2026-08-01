import { describe, expect, it } from "vitest";
import type { ColumnProfile, ConflictCode, InferredType } from "@/domain/types";
import { detectConflicts } from "./detectConflicts";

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

const codes = (source: ColumnProfile, target: ColumnProfile, confidence = 0.9): ConflictCode[] =>
  detectConflicts({ source, target, confidence }).map((conflict) => conflict.code);

describe("detectConflicts", () => {
  it("finds no conflicts between identical columns", () => {
    expect(codes(column("bp"), column("bp"))).toEqual([]);
  });

  it("flags convertible unit differences as critical", () => {
    const conflicts = detectConflicts({
      source: column("weight_lb", { unit: { symbol: "lb", quantity: "mass", source: "column-name", confidence: 1 } }),
      target: column("weight_kg", { unit: { symbol: "kg", quantity: "mass", source: "column-name", confidence: 1 } }),
      confidence: 0.9,
    });
    expect(conflicts[0]).toMatchObject({ code: "unit-mismatch", severity: "critical" });
    expect(conflicts[0]?.detail).toMatch(/deterministic conversion is available/);
  });

  it("flags units of different quantities without offering a conversion", () => {
    const conflicts = detectConflicts({
      source: column("a", { unit: { symbol: "kg", quantity: "mass", source: "column-name", confidence: 1 } }),
      target: column("b", { unit: { symbol: "mmHg", quantity: "pressure", source: "column-name", confidence: 1 } }),
      confidence: 0.9,
    });
    expect(conflicts[0]?.detail).toMatch(/No automatic conversion exists/);
  });

  it("warns when only one side has a resolvable unit", () => {
    const result = codes(
      column("lvef_pct", { numeric: { min: 15, max: 70, mean: 40, median: 40, stdDev: 8, p25: 34, p75: 46 }, unit: { symbol: "%", quantity: "fraction", source: "column-name", confidence: 1 } }),
      column("ef", { numeric: { min: 15, max: 70, mean: 40, median: 40, stdDev: 8, p25: 34, p75: 46 } }),
    );
    expect(result).toContain("unit-mismatch");
  });

  it("treats integer vs decimal as precision loss, not a type mismatch", () => {
    expect(codes(column("a", { inferredType: "integer" }), column("b", { inferredType: "decimal" }))).toEqual([
      "precision-loss",
    ]);
  });

  it("flags an irreconcilable type mismatch as critical", () => {
    const conflicts = detectConflicts({
      source: column("a", { inferredType: "date" }),
      target: column("b", { inferredType: "integer" }),
      confidence: 0.9,
    });
    expect(conflicts.find((conflict) => conflict.code === "type-mismatch")?.severity).toBe("critical");
  });

  it("escalates ambiguous day-first vs month-first dates to critical", () => {
    const conflicts = detectConflicts({
      source: column("a", { inferredType: "date", dateFormat: "MM/DD/YYYY" }),
      target: column("b", { inferredType: "date", dateFormat: "DD/MM/YYYY" }),
      confidence: 0.9,
    });
    const conflict = conflicts.find((item) => item.code === "date-format-mismatch");
    expect(conflict?.severity).toBe("critical");
    expect(conflict?.detail).toMatch(/indistinguishable for days 1–12/);
  });

  it("treats an unambiguous date-format difference as a warning", () => {
    const conflicts = detectConflicts({
      source: column("a", { inferredType: "date", dateFormat: "YYYY-MM-DD" }),
      target: column("b", { inferredType: "date", dateFormat: "DD-MON-YYYY" }),
      confidence: 0.9,
    });
    expect(conflicts.find((item) => item.code === "date-format-mismatch")?.severity).toBe("warning");
  });

  it("flags divergent category encodings", () => {
    const result = codes(
      column("biological_sex", { inferredType: "categorical", categories: [{ value: "M", count: 6, rate: 0.6 }, { value: "F", count: 4, rate: 0.4 }] }),
      column("sex_at_birth", { inferredType: "categorical", categories: [{ value: "1", count: 6, rate: 0.6 }, { value: "2", count: 4, rate: 0.4 }] }),
    );
    expect(result).toContain("category-mismatch");
  });

  it("flags asymmetric permissible values", () => {
    const result = codes(
      column("smoking_status", { inferredType: "categorical", categories: [{ value: "Never", count: 5, rate: 0.5 }, { value: "Current", count: 5, rate: 0.5 }] }),
      column("tobacco", { inferredType: "categorical", categories: [{ value: "0", count: 4, rate: 0.4 }, { value: "1", count: 3, rate: 0.3 }, { value: "2", count: 3, rate: 0.3 }] }),
    );
    expect(result).toContain("category-cardinality");
  });

  it("flags divergent missing-value conventions", () => {
    expect(codes(column("a", { missingTokens: ["NA"] }), column("b", { missingTokens: ["."] }))).toContain(
      "missing-value-convention",
    );
  });

  it("ignores a shared missing-value convention", () => {
    expect(codes(column("a", { missingTokens: ["NA"] }), column("b", { missingTokens: ["NA"] }))).toEqual([]);
  });

  it("flags a large difference in completeness", () => {
    expect(codes(column("a", { missingRate: 0.05 }), column("b", { missingRate: 0.4 }))).toContain(
      "missingness-divergence",
    );
  });

  it("flags non-overlapping numeric ranges", () => {
    const result = codes(
      column("a", { numeric: { min: 1, max: 3, mean: 2, median: 2, stdDev: 1, p25: 1.5, p75: 2.5 } }),
      column("b", { numeric: { min: 100, max: 300, mean: 200, median: 200, stdDev: 50, p25: 150, p75: 250 } }),
    );
    expect(result).toContain("range-divergence");
  });

  it("does not double-report a range gap that a unit difference already explains", () => {
    const result = codes(
      column("a", { unit: { symbol: "mg/dL", quantity: "cholesterol", source: "column-name", confidence: 1 }, numeric: { min: 100, max: 300, mean: 200, median: 200, stdDev: 40, p25: 170, p75: 230 } }),
      column("b", { unit: { symbol: "mmol/L", quantity: "cholesterol", source: "column-name", confidence: 1 }, numeric: { min: 2.5, max: 8, mean: 5, median: 5, stdDev: 1, p25: 4, p75: 6 } }),
    );
    expect(result).not.toContain("range-divergence");
  });

  it("reports identifier risk as informational for quasi-identifiers", () => {
    const conflicts = detectConflicts({
      source: column("subject_id", { sensitivity: { level: "quasi-identifier", reasons: ["Study identifier."] } }),
      target: column("usubjid", { sensitivity: { level: "quasi-identifier", reasons: ["Study identifier."] } }),
      confidence: 0.99,
    });
    expect(conflicts.find((item) => item.code === "identifier-risk")?.severity).toBe("info");
  });

  it("escalates direct identifiers to critical", () => {
    const conflicts = detectConflicts({
      source: column("email", { sensitivity: { level: "direct-identifier", reasons: ["Email pattern."] } }),
      target: column("contact", { sensitivity: { level: "none", reasons: [] } }),
      confidence: 0.99,
    });
    expect(conflicts.find((item) => item.code === "identifier-risk")?.severity).toBe("critical");
  });

  it("flags a weakly supported pairing", () => {
    expect(codes(column("a"), column("a"), 0.4)).toContain("low-confidence");
  });
});
