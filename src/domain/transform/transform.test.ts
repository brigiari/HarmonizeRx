import { describe, expect, it } from "vitest";
import type { ColumnProfile, InferredType, TransformationStep } from "@/domain/types";
import { buildTransformation, resolveUnifiedType } from "./buildTransformation";
import { applyTransformation, previewTransformation } from "./applyTransformation";

function column(name: string, overrides: Partial<ColumnProfile> = {}): ColumnProfile {
  return {
    name,
    index: 0,
    inferredType: "decimal" as InferredType,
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

const lb = { symbol: "lb", quantity: "mass", source: "column-name" as const, confidence: 0.95 };
const kg = { symbol: "kg", quantity: "mass", source: "column-name" as const, confidence: 0.95 };

describe("resolveUnifiedType", () => {
  it("keeps a shared type", () => {
    expect(resolveUnifiedType("integer", "integer")).toBe("integer");
  });

  it("widens integer and decimal to decimal", () => {
    expect(resolveUnifiedType("integer", "decimal")).toBe("decimal");
  });

  it("widens date and datetime to datetime", () => {
    expect(resolveUnifiedType("date", "datetime")).toBe("datetime");
  });

  it("widens boolean and categorical to categorical", () => {
    expect(resolveUnifiedType("boolean", "categorical")).toBe("categorical");
  });

  it("falls back to text for irreconcilable types", () => {
    expect(resolveUnifiedType("integer", "text")).toBe("text");
  });
});

describe("buildTransformation", () => {
  it("emits a unit conversion when units differ", () => {
    const plan = buildTransformation({
      source: column("weight_lb", { unit: lb }),
      target: column("weight_kg", { unit: kg }),
      unifiedName: "weight",
      preferredUnit: "kg",
    });

    const conversion = plan.steps.find((step) => step.kind === "convert-unit");
    expect(conversion?.appliesTo).toBe("source");
    expect(conversion?.params.factor).toBeCloseTo(0.45359237, 6);
    expect(plan.unifiedUnit).toBe("kg");
  });

  it("rounds a converted value back to the precision it was recorded at", () => {
    const plan = buildTransformation({
      source: column("weight_lb", { unit: lb, sampleValues: ["189.8", "163.4"] }),
      target: column("weight_kg", { unit: kg, sampleValues: ["86.1", "74.1"] }),
      unifiedName: "weight",
      preferredUnit: "kg",
    });

    const round = plan.steps.find((step) => step.kind === "round");
    expect(round?.params.digits).toBe(1);
    // Without the rounding step this would be 86.091832 — six decimals of
    // precision the scale never measured.
    expect(applyTransformation("189.8", plan.steps, "source").value).toBe(86.1);
  });

  it("keeps whole numbers whole when neither side records decimals", () => {
    const plan = buildTransformation({
      source: column("height_in", {
        unit: { symbol: "in", quantity: "length", source: "column-name", confidence: 1 },
        sampleValues: ["70", "66"],
      }),
      target: column("height_cm", {
        unit: { symbol: "cm", quantity: "length", source: "column-name", confidence: 1 },
        sampleValues: ["178", "168"],
      }),
      unifiedName: "height",
      preferredUnit: "cm",
    });
    expect(plan.steps.find((step) => step.kind === "round")?.params.digits).toBe(0);
    expect(applyTransformation("70", plan.steps, "source").value).toBe(178);
  });

  it("emits no rounding step when no conversion was needed", () => {
    const plan = buildTransformation({
      source: column("weight_a", { unit: kg, sampleValues: ["86.1"] }),
      target: column("weight_b", { unit: kg, sampleValues: ["74.1"] }),
      unifiedName: "weight",
    });
    expect(plan.steps.some((step) => step.kind === "round")).toBe(false);
  });

  it("emits no conversion when both sides already share a unit", () => {
    const plan = buildTransformation({
      source: column("weight_a", { unit: kg }),
      target: column("weight_b", { unit: kg }),
      unifiedName: "weight",
    });
    expect(plan.steps.some((step) => step.kind === "convert-unit")).toBe(false);
  });

  it("skips a rename when the column already has the unified name", () => {
    const plan = buildTransformation({
      source: column("weight", { unit: kg }),
      target: column("weight_kg", { unit: kg }),
      unifiedName: "weight",
    });
    const renames = plan.steps.filter((step) => step.kind === "rename");
    expect(renames).toHaveLength(1);
    expect(renames[0]?.appliesTo).toBe("target");
  });

  it("emits a date parse for non-ISO formats only", () => {
    const plan = buildTransformation({
      source: column("enroll_dt", { inferredType: "date", dateFormat: "MM/DD/YYYY" }),
      target: column("rand_date", { inferredType: "date", dateFormat: "YYYY-MM-DD" }),
      unifiedName: "enrollment_date",
    });
    const parses = plan.steps.filter((step) => step.kind === "parse-date");
    expect(parses).toHaveLength(1);
    expect(parses[0]?.appliesTo).toBe("source");
  });

  it("emits a recode table for divergent category encodings", () => {
    const plan = buildTransformation({
      source: column("biological_sex", {
        inferredType: "categorical",
        categories: [{ value: "M", count: 60, rate: 0.6 }, { value: "F", count: 40, rate: 0.4 }],
      }),
      target: column("sex_at_birth", {
        inferredType: "categorical",
        categories: [{ value: "1", count: 60, rate: 0.6 }, { value: "2", count: 40, rate: 0.4 }],
      }),
      unifiedName: "sex",
    });

    const recodes = plan.steps.filter((step) => step.kind === "recode-categories");
    expect(recodes).toHaveLength(2);
    expect(plan.permissibleValues).toEqual(["Female", "Male"]);
  });

  it("normalises missing-value conventions from both sides", () => {
    const plan = buildTransformation({
      source: column("a", { missingTokens: ["NA", "-99"] }),
      target: column("b", { missingTokens: ["."] }),
      unifiedName: "value",
    });
    const step = plan.steps.find((item) => item.kind === "normalize-missing");
    expect(step?.params.tokens).toEqual(["NA", "-99", "."]);
  });

  it("adds a pseudonymisation step for direct identifiers", () => {
    const plan = buildTransformation({
      source: column("email", { inferredType: "text", sensitivity: { level: "direct-identifier", reasons: ["Email"] } }),
      target: column("contact", { inferredType: "text" }),
      unifiedName: "contact",
    });
    expect(plan.steps.some((step) => step.kind === "pseudonymize")).toBe(true);
  });

  it("flags manual review when a unit cannot be resolved", () => {
    const plan = buildTransformation({
      source: column("lvef_pct", { unit: { symbol: "%", quantity: "fraction", source: "column-name", confidence: 0.9 } }),
      target: column("ejection_fraction"),
      unifiedName: "lvef",
    });
    expect(plan.steps.some((step) => step.kind === "review-required")).toBe(true);
  });
});

describe("applyTransformation", () => {
  const steps: TransformationStep[] = [
    { kind: "rename", appliesTo: "source", description: "", params: { from: "weight_lb", to: "weight" } },
    { kind: "normalize-missing", appliesTo: "both", description: "", params: { tokens: ["NA", "-99"] } },
    { kind: "convert-unit", appliesTo: "source", description: "", params: { from: "lb", to: "kg", factor: 0.45359237, offset: 0 } },
  ];

  it("applies the conversion", () => {
    const result = applyTransformation("220.46", steps, "source");
    expect(result.value).toBeCloseTo(100, 2);
    expect(result.applied).toContain("convert-unit");
  });

  it("maps a missing token to null and stops there", () => {
    const result = applyTransformation("NA", steps, "source");
    expect(result.value).toBeNull();
    expect(result.applied).toEqual(["normalize-missing"]);
  });

  it("maps a numeric sentinel to null", () => {
    expect(applyTransformation("-99", steps, "source").value).toBeNull();
  });

  it("leaves target values untouched by source-only steps", () => {
    expect(applyTransformation("80", steps, "target").value).toBe("80");
  });

  it("reports an issue instead of guessing when a value is not numeric", () => {
    const result = applyTransformation("heavy", steps, "source");
    expect(result.issues[0]?.kind).toBe("convert-unit");
    expect(result.value).toBe("heavy");
  });

  it("parses dates to ISO", () => {
    const result = applyTransformation(
      "07/22/2024",
      [{ kind: "parse-date", appliesTo: "source", description: "", params: { from: "MM/DD/YYYY", to: "YYYY-MM-DD" } }],
      "source",
    );
    expect(result.value).toBe("2024-07-22");
  });

  it("reports a date that does not match the declared format", () => {
    const result = applyTransformation(
      "2024-07-22",
      [{ kind: "parse-date", appliesTo: "source", description: "", params: { from: "MM/DD/YYYY", to: "YYYY-MM-DD" } }],
      "source",
    );
    expect(result.issues[0]?.kind).toBe("parse-date");
  });

  it("recodes categories", () => {
    const result = applyTransformation(
      "1",
      [{ kind: "recode-categories", appliesTo: "target", description: "", params: { map: { "1": "Male", "2": "Female" } } }],
      "target",
    );
    expect(result.value).toBe("Male");
  });

  it("reports a category with no recode rule", () => {
    const result = applyTransformation(
      "9",
      [{ kind: "recode-categories", appliesTo: "target", description: "", params: { map: { "1": "Male" } } }],
      "target",
    );
    expect(result.issues[0]?.reason).toMatch(/No recode rule/);
  });

  it("never executes pseudonymisation client-side", () => {
    const result = applyTransformation(
      "a@example.org",
      [{ kind: "pseudonymize", appliesTo: "both", description: "", params: {} }],
      "source",
    );
    expect(result.value).toBe("a@example.org");
    expect(result.issues[0]?.reason).toMatch(/never executed client-side/);
  });

  it("casts integers by rounding", () => {
    const result = applyTransformation(
      "3.7",
      [{ kind: "cast", appliesTo: "source", description: "", params: { from: "decimal", to: "integer" } }],
      "source",
    );
    expect(result.value).toBe(4);
  });

  it("chains a cast and a conversion in order", () => {
    const result = applyTransformation(
      "5",
      [
        { kind: "cast", appliesTo: "source", description: "", params: { from: "integer", to: "decimal" } },
        { kind: "convert-unit", appliesTo: "source", description: "", params: { factor: 18.016, offset: 0 } },
      ],
      "source",
    );
    expect(result.value).toBeCloseTo(90.08, 2);
  });
});

describe("previewTransformation", () => {
  it("returns one row per sample with the raw value preserved", () => {
    const rows = previewTransformation(
      ["220.46", "NA"],
      [
        { kind: "normalize-missing", appliesTo: "both", description: "", params: { tokens: ["NA"] } },
        { kind: "convert-unit", appliesTo: "source", description: "", params: { factor: 0.45359237, offset: 0 } },
      ],
      "source",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.raw).toBe("220.46");
    expect(rows[1]?.transformed).toBeNull();
  });
});
