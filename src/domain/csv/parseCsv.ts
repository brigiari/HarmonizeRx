/**
 * A dependency-free RFC 4180 style CSV/TSV reader.
 *
 * Research exports are messy, so the parser is deliberately forgiving: it
 * auto-detects the delimiter, tolerates ragged rows, strips a UTF-8 BOM, and
 * reports every irregularity as a warning instead of throwing.
 */

export interface ParsedTable {
  headers: string[];
  rows: string[][];
  delimiter: string;
  warnings: string[];
}

const CANDIDATE_DELIMITERS = [",", ";", "\t", "|"] as const;

/**
 * Picks the delimiter that yields the most consistent column count across the
 * first few lines. Ties are broken by the order in CANDIDATE_DELIMITERS.
 */
export function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).filter((line) => line.trim() !== "").slice(0, 10);
  if (sample.length === 0) return ",";

  let best = ",";
  let bestScore = -1;

  for (const delimiter of CANDIDATE_DELIMITERS) {
    const counts = sample.map((line) => splitLine(line, delimiter).length);
    const first = counts[0] ?? 1;
    if (first < 2) continue;
    const consistent = counts.filter((count) => count === first).length;
    // Favour delimiters that split every sampled line the same way, then those
    // that produce more columns.
    const score = consistent * 100 + first;
    if (score > bestScore) {
      bestScore = score;
      best = delimiter;
    }
  }

  return best;
}

/** Splits a single line, honouring double-quoted fields. */
function splitLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  fields.push(current);
  return fields;
}

/**
 * Splits the document into logical rows, keeping newlines that sit inside
 * quoted fields attached to their field.
 */
function splitRecords(text: string): string[] {
  const records: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""';
        i += 1;
        continue;
      }
      inQuotes = !inQuotes;
      current += char;
      continue;
    }

    if (!inQuotes && (char === "\n" || char === "\r")) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      records.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  if (current !== "") records.push(current);
  return records;
}

export function parseCsv(input: string, delimiterOverride?: string): ParsedTable {
  const warnings: string[] = [];
  const text = input.replace(/^﻿/, "");

  if (text.trim() === "") {
    return { headers: [], rows: [], delimiter: delimiterOverride ?? ",", warnings: ["File is empty."] };
  }

  const delimiter = delimiterOverride ?? detectDelimiter(text);
  const records = splitRecords(text).filter((record) => record.trim() !== "");

  const headerRecord = records[0];
  if (headerRecord === undefined) {
    return { headers: [], rows: [], delimiter, warnings: ["File contains no header row."] };
  }

  const headers = dedupeHeaders(
    splitLine(headerRecord, delimiter).map((header) => header.trim()),
    warnings,
  );

  const rows: string[][] = [];
  let raggedRows = 0;

  for (let i = 1; i < records.length; i += 1) {
    const record = records[i];
    if (record === undefined) continue;
    const fields = splitLine(record, delimiter).map((field) => field.trim());

    if (fields.length !== headers.length) {
      raggedRows += 1;
      // Pad or truncate so downstream code can index by column safely.
      while (fields.length < headers.length) fields.push("");
      fields.length = headers.length;
    }

    rows.push(fields);
  }

  if (raggedRows > 0) {
    warnings.push(
      `${raggedRows} row${raggedRows === 1 ? "" : "s"} did not match the header column count and ${
        raggedRows === 1 ? "was" : "were"
      } padded or truncated.`,
    );
  }

  if (rows.length === 0) warnings.push("File contains a header but no data rows.");

  return { headers, rows, delimiter, warnings };
}

function dedupeHeaders(headers: string[], warnings: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((header, index) => {
    const base = header === "" ? `column_${index + 1}` : header;
    if (base !== header) warnings.push(`Column ${index + 1} had a blank name and was renamed to "${base}".`);

    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    if (count === 0) return base;

    const renamed = `${base}_${count + 1}`;
    warnings.push(`Duplicate column name "${base}" was renamed to "${renamed}".`);
    return renamed;
  });
}

/** Extracts a single column as an array of raw string cells. */
export function columnValues(table: ParsedTable, columnIndex: number): string[] {
  return table.rows.map((row) => row[columnIndex] ?? "");
}
