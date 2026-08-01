import { describe, expect, it } from "vitest";
import { conversionFormula, convert, getUnit, resolveUnit, sameQuantity, unitLabel } from "./unitRegistry";

describe("resolveUnit", () => {
  it("resolves canonical symbols", () => {
    expect(resolveUnit("kg")?.symbol).toBe("kg");
  });

  it("is case and whitespace tolerant", () => {
    expect(resolveUnit(" MM Hg ")?.symbol).toBe("mmHg");
    expect(resolveUnit("POUNDS")?.symbol).toBe("lb");
  });

  it("strips bracketing used in dictionary headers", () => {
    expect(resolveUnit("(kg)")?.symbol).toBe("kg");
  });

  it("returns undefined for unknown units", () => {
    expect(resolveUnit("furlongs")).toBeUndefined();
  });
});

describe("sameQuantity", () => {
  it("groups units of the same physical quantity", () => {
    expect(sameQuantity("lb", "kg")).toBe(true);
    expect(sameQuantity("in", "cm")).toBe(true);
  });

  it("separates analyte-scoped concentrations", () => {
    expect(sameQuantity("mg/dL", "mmol/L[glucose]")).toBe(false);
    expect(sameQuantity("mg/dL[glucose]", "mmol/L[glucose]")).toBe(true);
  });

  it("rejects unrelated quantities", () => {
    expect(sameQuantity("kg", "mmHg")).toBe(false);
  });
});

describe("convert", () => {
  it("converts pounds to kilograms", () => {
    expect(convert(220.46, "lb", "kg")).toBeCloseTo(100, 2);
  });

  it("converts kilograms to pounds", () => {
    expect(convert(100, "kg", "lb")).toBeCloseTo(220.462, 2);
  });

  it("converts inches to centimetres", () => {
    expect(convert(70, "in", "cm")).toBeCloseTo(177.8, 4);
  });

  it("handles the affine temperature conversion", () => {
    expect(convert(98.6, "degF", "degC")).toBeCloseTo(37, 3);
    expect(convert(37, "degC", "degF")).toBeCloseTo(98.6, 3);
    expect(convert(0, "degC", "degF")).toBeCloseTo(32, 3);
  });

  it("uses the cholesterol molar factor for lipids", () => {
    expect(convert(5, "mmol/L", "mg/dL")).toBeCloseTo(193.35, 1);
  });

  it("uses a different molar factor for glucose", () => {
    expect(convert(5, "mmol/L[glucose]", "mg/dL[glucose]")).toBeCloseTo(90.08, 1);
  });

  it("round-trips within floating point tolerance", () => {
    const there = convert(183.4, "lb", "kg");
    expect(there).toBeDefined();
    expect(convert(there as number, "kg", "lb")).toBeCloseTo(183.4, 6);
  });

  it("returns undefined across incompatible quantities", () => {
    expect(convert(1, "kg", "mmHg")).toBeUndefined();
  });

  it("is the identity for a unit converted to itself", () => {
    expect(convert(72, "kg", "kg")).toBe(72);
  });
});

describe("conversionFormula", () => {
  it("exposes factor, offset and a readable expression", () => {
    const formula = conversionFormula("lb", "kg");
    expect(formula?.factor).toBeCloseTo(0.45359237, 6);
    expect(formula?.offset).toBe(0);
    expect(formula?.expression).toMatch(/value × 0\.4535/);
  });

  it("includes the offset in the expression for temperatures", () => {
    expect(conversionFormula("degF", "degC")?.expression).toMatch(/−/);
  });
});

describe("unitLabel", () => {
  it("strips the analyte scope for display", () => {
    expect(unitLabel("mg/dL[glucose]")).toBe("mg/dL");
    expect(unitLabel("kg")).toBe("kg");
  });

  it("passes through unknown symbols unchanged", () => {
    expect(unitLabel("widgets")).toBe("widgets");
  });
});

describe("getUnit", () => {
  it("looks units up case-insensitively", () => {
    expect(getUnit("MMHG")?.quantity).toBe("pressure");
  });
});
