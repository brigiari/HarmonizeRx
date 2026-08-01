import { describe, expect, it } from "vitest";
import { analyzeMissingness } from "./missingValues";
import { inferType } from "./typeInference";
import { assessSensitivity } from "./sensitivity";
import { profileCsv, summarizeNumeric } from "./profileDataset";

describe("analyzeMissingness", () => {
  it("treats blanks and common tokens as missing", () => {
    const result = analyzeMissingness(["1", "", "NA", "n/a", "2", "."]);
    expect(result.missingCount).toBe(4);
    expect(result.present).toEqual(["1", "2"]);
  });

  it("is case-insensitive about missing tokens", () => {
    expect(analyzeMissingness(["Na", "NULL", "5"]).missingCount).toBe(2);
  });

  it("recognises a -99 sentinel that sits far outside the distribution", () => {
    const values = ["41", "55", "62", "70", "48", "66", "-99"];
    const result = analyzeMissingness(values);
    expect(result.missingCount).toBe(1);
    expect(result.sentinels).toEqual([{ token: "-99", count: 1 }]);
  });

  it("keeps -1 when it is a plausible observation", () => {
    const values = ["-1", "0", "1", "2", "3", "-2", "4"];
    expect(analyzeMissingness(values).missingCount).toBe(0);
  });

  it("does not claim a sentinel without enough real observations", () => {
    expect(analyzeMissingness(["-99", "5", "6"]).missingCount).toBe(0);
  });

  it("reports a missing rate of zero for an empty column list", () => {
    expect(analyzeMissingness([]).missingRate).toBe(0);
  });
});

describe("inferType", () => {
  it("detects integers", () => {
    expect(inferType("count", ["1", "2", "3", "40", "51", "62", "73"]).type).toBe("integer");
  });

  it("detects decimals", () => {
    expect(inferType("weight", ["70.5", "82.1", "64.9", "91.3", "55.2", "78.8"]).type).toBe("decimal");
  });

  it("detects identifiers from the column name", () => {
    expect(inferType("subject_id", ["A1", "A2", "A3", "A4"]).type).toBe("identifier");
  });

  it("does not call a repeated numeric code an identifier", () => {
    expect(inferType("site_id", ["1", "1", "2", "2", "3", "3", "1", "2"]).type).toBe("categorical");
  });

  it("detects booleans", () => {
    expect(inferType("flag", ["Y", "N", "Y", "N"]).type).toBe("boolean");
  });

  it("detects low-cardinality integer codes as categorical", () => {
    const values = Array.from({ length: 60 }, (_, index) => String((index % 4) + 1));
    expect(inferType("nyha", values).type).toBe("categorical");
  });

  it("detects dates and reports the format", () => {
    const inference = inferType("visit", ["01/04/2023", "12/31/2023", "07/22/2024"]);
    expect(inference.type).toBe("date");
    expect(inference.dateFormat).toBe("MM/DD/YYYY");
  });

  it("detects free text", () => {
    const values = [
      "patient reported mild dyspnoea",
      "no adverse events recorded at visit",
      "follow up scheduled for next quarter",
      "reported occasional palpitations",
      "no change since baseline assessment",
    ];
    expect(inferType("comment", values).type).toBe("text");
  });

  it("reports an empty column", () => {
    expect(inferType("blank", []).type).toBe("empty");
  });
});

describe("summarizeNumeric", () => {
  it("computes order statistics", () => {
    const summary = summarizeNumeric(["1", "2", "3", "4", "5"]);
    expect(summary).toMatchObject({ min: 1, max: 5, mean: 3, median: 3 });
    expect(summary?.p25).toBe(2);
    expect(summary?.p75).toBe(4);
  });

  it("interpolates quantiles between observations", () => {
    expect(summarizeNumeric(["1", "2", "3", "4"])?.median).toBe(2.5);
  });

  it("ignores non-numeric cells", () => {
    expect(summarizeNumeric(["1", "abc", "3"])?.mean).toBe(2);
  });

  it("returns undefined when nothing is numeric", () => {
    expect(summarizeNumeric(["a", "b"])).toBeUndefined();
  });
});

describe("assessSensitivity", () => {
  const base = { inferredType: "text" as const, distinctCount: 3, rowCount: 100, sampleValues: [] };

  it("flags direct identifiers by name", () => {
    expect(assessSensitivity({ ...base, columnName: "patient_name" }).level).toBe("direct-identifier");
  });

  it("flags a column whose label reveals a date of birth", () => {
    const result = assessSensitivity({ ...base, columnName: "dt1", label: "date of birth" });
    expect(result.level).toBe("quasi-identifier");
  });

  it("flags age as a quasi-identifier", () => {
    expect(assessSensitivity({ ...base, columnName: "patient_age" }).level).toBe("quasi-identifier");
  });

  it("flags special-category topics", () => {
    expect(assessSensitivity({ ...base, columnName: "hiv_status" }).level).toBe("sensitive");
  });

  it("flags near-unique columns even without a revealing name", () => {
    const result = assessSensitivity({ ...base, columnName: "code", distinctCount: 100, rowCount: 100 });
    expect(result.level).toBe("quasi-identifier");
  });

  it("detects email values", () => {
    const result = assessSensitivity({
      ...base,
      columnName: "contact",
      sampleValues: ["a@example.org", "b@example.org"],
    });
    expect(result.level).toBe("direct-identifier");
  });

  it("returns none with an explanation for ordinary measurements", () => {
    const result = assessSensitivity({ ...base, columnName: "systolic_bp", inferredType: "integer" });
    expect(result.level).toBe("none");
    expect(result.reasons[0]).toMatch(/No identifier/);
  });
});

describe("profileCsv", () => {
  const csv = [
    "subject_id,weight_lb,visit_dt,sex",
    "S1,180.5,01/04/2023,M",
    "S2,NA,12/31/2023,F",
    "S3,204.1,07/22/2024,M",
    "S4,166.0,03/15/2023,F",
  ].join("\n");

  const profile = profileCsv(csv, { id: "p", name: "Test", fileName: "test.csv", now: "2026-01-01T00:00:00.000Z" });

  it("records dataset dimensions", () => {
    expect(profile.rowCount).toBe(4);
    expect(profile.columnCount).toBe(4);
  });

  it("profiles missingness per column", () => {
    const weight = profile.columns.find((column) => column.name === "weight_lb");
    expect(weight?.missingCount).toBe(1);
    expect(weight?.missingTokens).toContain("NA");
  });

  it("detects units from column names", () => {
    expect(profile.columns.find((column) => column.name === "weight_lb")?.unit?.symbol).toBe("lb");
  });

  it("detects date formats", () => {
    expect(profile.columns.find((column) => column.name === "visit_dt")?.dateFormat).toBe("MM/DD/YYYY");
  });

  it("counts categories", () => {
    const sex = profile.columns.find((column) => column.name === "sex");
    expect(sex?.categories?.map((category) => category.value).sort()).toEqual(["F", "M"]);
  });

  it("applies data-dictionary units and labels", () => {
    const withDictionary = profileCsv(csv, {
      id: "p",
      name: "Test",
      fileName: "test.csv",
      dictionary: { weight_lb: { variable: "weight_lb", label: "Body weight", unit: "kg" } },
    });
    const weight = withDictionary.columns.find((column) => column.name === "weight_lb");
    expect(weight?.unit).toMatchObject({ symbol: "kg", source: "data-dictionary" });
    expect(weight?.label).toBe("Body weight");
  });

  it("warns about dictionary variables that are not in the file", () => {
    const withDictionary = profileCsv(csv, {
      id: "p",
      name: "Test",
      fileName: "test.csv",
      dictionary: { not_here: { variable: "not_here" } },
    });
    expect(withDictionary.warnings.join(" ")).toMatch(/not present in the file/);
  });

  it("is deterministic", () => {
    const again = profileCsv(csv, { id: "p", name: "Test", fileName: "test.csv", now: "2026-01-01T00:00:00.000Z" });
    expect(again).toEqual(profile);
  });
});
