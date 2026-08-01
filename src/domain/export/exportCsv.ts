/**
 * CSV serialisation for the exportable artefacts.
 *
 * Values are always quoted when they contain a delimiter, quote or newline, and
 * embedded quotes are doubled, so the output round-trips through `parseCsv`.
 */

export function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" ? value : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const lines = [headers.map(escapeCsvValue).join(",")];
  for (const row of rows) lines.push(row.map(escapeCsvValue).join(","));
  return lines.join("\n");
}

export interface CsvSection {
  name: string;
  headers: string[];
  rows: unknown[][];
}

/** Renders several tables into one CSV file separated by titled blocks. */
export function toSectionedCsv(sections: readonly CsvSection[]): string {
  return sections
    .map((section) => `# ${section.name}\n${toCsv(section.headers, section.rows)}`)
    .join("\n\n");
}
