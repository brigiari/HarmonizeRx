import { describe, expect, it } from "vitest";
import { columnValues, detectDelimiter, parseCsv } from "./parseCsv";

describe("detectDelimiter", () => {
  it("detects commas", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
  });

  it("detects semicolons over commas when they split more consistently", () => {
    expect(detectDelimiter("a;b;c\n1;2;3")).toBe(";");
  });

  it("detects tabs", () => {
    expect(detectDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t");
  });

  it("falls back to a comma for single-column files", () => {
    expect(detectDelimiter("value\n1\n2")).toBe(",");
  });
});

describe("parseCsv", () => {
  it("parses headers and rows", () => {
    const table = parseCsv("id,age\n1,42\n2,55");
    expect(table.headers).toEqual(["id", "age"]);
    expect(table.rows).toEqual([
      ["1", "42"],
      ["2", "55"],
    ]);
    expect(table.warnings).toEqual([]);
  });

  it("strips a UTF-8 byte order mark", () => {
    const table = parseCsv("﻿id,age\n1,42");
    expect(table.headers).toEqual(["id", "age"]);
  });

  it("honours quoted fields containing the delimiter", () => {
    const table = parseCsv('id,note\n1,"hello, world"');
    expect(table.rows[0]).toEqual(["1", "hello, world"]);
  });

  it("unescapes doubled quotes", () => {
    const table = parseCsv('id,note\n1,"she said ""yes"""');
    expect(table.rows[0]?.[1]).toBe('she said "yes"');
  });

  it("keeps newlines that appear inside quoted fields", () => {
    const table = parseCsv('id,note\n1,"line one\nline two"\n2,plain');
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]?.[1]).toBe("line one\nline two");
  });

  it("pads ragged rows and warns", () => {
    const table = parseCsv("a,b,c\n1,2");
    expect(table.rows[0]).toEqual(["1", "2", ""]);
    expect(table.warnings.join(" ")).toMatch(/did not match the header column count/);
  });

  it("truncates over-long rows and warns", () => {
    const table = parseCsv("a,b\n1,2,3");
    expect(table.rows[0]).toEqual(["1", "2"]);
    expect(table.warnings).toHaveLength(1);
  });

  it("renames duplicate headers", () => {
    const table = parseCsv("age,age\n1,2");
    expect(table.headers).toEqual(["age", "age_2"]);
    expect(table.warnings.join(" ")).toMatch(/Duplicate column name/);
  });

  it("names blank headers", () => {
    const table = parseCsv("id,,b\n1,2,3");
    expect(table.headers).toEqual(["id", "column_2", "b"]);
  });

  it("reports empty input rather than throwing", () => {
    expect(parseCsv("").warnings).toEqual(["File is empty."]);
  });

  it("reports a header-only file", () => {
    const table = parseCsv("a,b");
    expect(table.rows).toEqual([]);
    expect(table.warnings).toContain("File contains a header but no data rows.");
  });

  it("ignores trailing blank lines", () => {
    expect(parseCsv("a,b\n1,2\n\n\n").rows).toHaveLength(1);
  });

  it("handles CRLF line endings", () => {
    const table = parseCsv("a,b\r\n1,2\r\n3,4");
    expect(table.rows).toEqual([
      ["1", "2"],
      ["3", "4"],
    ]);
  });
});

describe("columnValues", () => {
  it("extracts a column by index", () => {
    const table = parseCsv("a,b\n1,2\n3,4");
    expect(columnValues(table, 1)).toEqual(["2", "4"]);
  });
});
