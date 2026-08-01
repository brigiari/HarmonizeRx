import { describe, expect, it } from "vitest";
import { detectDateFormat, matchesFormat, toIsoDate } from "./dateFormats";

describe("detectDateFormat", () => {
  it("detects ISO dates", () => {
    expect(detectDateFormat(["2023-01-04", "2023-11-30"])?.format).toBe("YYYY-MM-DD");
  });

  it("detects month-first US dates", () => {
    const detection = detectDateFormat(["01/04/2023", "12/31/2023", "07/22/2024"]);
    expect(detection?.format).toBe("MM/DD/YYYY");
  });

  it("detects day-first European dates from an unambiguous value", () => {
    const detection = detectDateFormat(["17/02/2023", "08/02/2023", "25/12/2022"]);
    expect(detection?.format).toBe("DD/MM/YYYY");
  });

  it("reports the ambiguous alternative when both layouts parse", () => {
    const detection = detectDateFormat(["01/04/2023", "02/05/2023"]);
    expect(detection?.alternatives).toContain("DD/MM/YYYY");
  });

  it("detects SAS-style DD-MON-YYYY dates", () => {
    expect(detectDateFormat(["12-MAR-2021", "03-JAN-2020"])?.format).toBe("DD-MON-YYYY");
  });

  it("detects compact YYYYMMDD dates", () => {
    expect(detectDateFormat(["20230104", "20231130"])?.format).toBe("YYYYMMDD");
  });

  it("detects ISO date-times", () => {
    expect(detectDateFormat(["2023-01-04T08:30:00", "2023-02-01T17:05:00"])?.format).toBe(
      "YYYY-MM-DDTHH:mm:ss",
    );
  });

  it("ignores blank values", () => {
    expect(detectDateFormat(["", "2023-01-04", "   "])?.format).toBe("YYYY-MM-DD");
  });

  it("returns undefined when most values do not parse", () => {
    expect(detectDateFormat(["apple", "banana", "2023-01-04"])).toBeUndefined();
  });

  it("returns undefined for an empty column", () => {
    expect(detectDateFormat([])).toBeUndefined();
  });

  it("rejects impossible calendar dates", () => {
    expect(detectDateFormat(["2023-02-30", "2023-02-31"])).toBeUndefined();
  });
});

describe("toIsoDate", () => {
  it("converts US dates", () => {
    expect(toIsoDate("07/22/2024", "MM/DD/YYYY")).toBe("2024-07-22");
  });

  it("converts European dates", () => {
    expect(toIsoDate("22/07/2024", "DD/MM/YYYY")).toBe("2024-07-22");
  });

  it("converts SAS dates case-insensitively", () => {
    expect(toIsoDate("12-mar-2021", "DD-MON-YYYY")).toBe("2021-03-12");
  });

  it("pads single-digit components", () => {
    expect(toIsoDate("1/4/2023", "MM/DD/YYYY")).toBe("2023-01-04");
  });

  it("returns null when the value does not match the declared format", () => {
    expect(toIsoDate("2024-07-22", "MM/DD/YYYY")).toBeNull();
  });

  it("returns null for an impossible date", () => {
    expect(toIsoDate("02/31/2023", "MM/DD/YYYY")).toBeNull();
  });

  it("returns null for an unknown format", () => {
    expect(toIsoDate("2024-07-22", "NOT_A_FORMAT")).toBeNull();
  });
});

describe("matchesFormat", () => {
  it("validates a value against a specific format", () => {
    expect(matchesFormat("31/12/2023", "DD/MM/YYYY")).toBe(true);
    expect(matchesFormat("31/12/2023", "MM/DD/YYYY")).toBe(false);
  });
});
