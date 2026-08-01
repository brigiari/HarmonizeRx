import type {
  CategoryCount,
  ColumnProfile,
  DataDictionary,
  DatasetProfile,
  NumericSummary,
} from "@/domain/types";
import { columnValues, parseCsv, type ParsedTable } from "@/domain/csv/parseCsv";
import { detectDateFormat } from "@/domain/dates/dateFormats";
import { detectUnit } from "@/domain/units/detectUnit";
import { analyzeMissingness } from "./missingValues";
import { assessSensitivity } from "./sensitivity";
import { inferType, isNumericLiteral, isNumericType } from "./typeInference";

/**
 * Builds the profile that every later stage reads from: types, missingness,
 * units, ranges, category counts and sensitivity flags for each column.
 *
 * Profiling is pure and deterministic — the same CSV always yields the same
 * profile — which is what makes the mapping suggestions reproducible.
 */

const MAX_CATEGORIES = 25;
const MAX_SAMPLES = 6;

export interface ProfileOptions {
  id: string;
  name: string;
  fileName: string;
  dictionary?: DataDictionary;
  /** Injected so profiles are reproducible in tests. */
  now?: string;
}

export function profileCsv(csvText: string, options: ProfileOptions): DatasetProfile {
  return profileTable(parseCsv(csvText), options);
}

export function profileTable(table: ParsedTable, options: ProfileOptions): DatasetProfile {
  const warnings = [...table.warnings];

  const columns = table.headers.map((header, index) =>
    profileColumn(header, index, columnValues(table, index), options.dictionary),
  );

  const dictionaryKeys = Object.keys(options.dictionary ?? {});
  if (dictionaryKeys.length > 0) {
    const headerSet = new Set(table.headers.map((header) => header.toLowerCase()));
    const orphans = dictionaryKeys.filter((key) => !headerSet.has(key.toLowerCase()));
    if (orphans.length > 0) {
      warnings.push(
        `Data dictionary describes ${orphans.length} variable${orphans.length === 1 ? "" : "s"} not present in the file: ${orphans
          .slice(0, 5)
          .join(", ")}${orphans.length > 5 ? "…" : ""}.`,
      );
    }
  }

  const highMissing = columns.filter((column) => column.missingRate >= 0.4);
  if (highMissing.length > 0) {
    warnings.push(
      `${highMissing.length} column${highMissing.length === 1 ? "" : "s"} exceed 40% missingness: ${highMissing
        .map((column) => column.name)
        .slice(0, 5)
        .join(", ")}${highMissing.length > 5 ? "…" : ""}.`,
    );
  }

  return {
    id: options.id,
    name: options.name,
    fileName: options.fileName,
    rowCount: table.rows.length,
    columnCount: table.headers.length,
    columns,
    warnings,
    profiledAt: options.now ?? new Date().toISOString(),
  };
}

function profileColumn(
  name: string,
  index: number,
  raw: readonly string[],
  dictionary?: DataDictionary,
): ColumnProfile {
  const entry = lookupDictionary(dictionary, name);
  const missingness = analyzeMissingness(raw);
  const present = missingness.present;
  const distinct = new Set(present.map((value) => value.trim()));

  const inference = inferType(name, present);
  const declaredType = normalizeDeclaredType(entry?.type);
  const inferredType = declaredType ?? inference.type;

  const numeric = isNumericType(inferredType) ? summarizeNumeric(present) : undefined;

  const categories =
    inferredType === "categorical" || inferredType === "boolean"
      ? countCategories(present)
      : undefined;

  const dateFormat =
    inference.dateFormat ??
    (inferredType === "date" || inferredType === "datetime"
      ? detectDateFormat(present)?.format
      : undefined);

  const unit =
    numeric || inferredType === "integer" || inferredType === "decimal"
      ? detectUnit({
          columnName: name,
          dictionaryUnit: entry?.unit,
          numericRange: numeric ? { min: numeric.min, max: numeric.max } : undefined,
        })
      : undefined;

  const sampleValues = uniqueSamples(present, MAX_SAMPLES);

  return {
    name,
    index,
    inferredType,
    typeConfidence: declaredType ? 1 : inference.confidence,
    totalRows: raw.length,
    missingCount: missingness.missingCount,
    missingRate: missingness.missingRate,
    missingTokens: missingness.tokens,
    distinctCount: distinct.size,
    sampleValues,
    numeric,
    categories,
    dateFormat,
    unit,
    sensitivity: assessSensitivity({
      columnName: name,
      inferredType,
      distinctCount: distinct.size,
      rowCount: raw.length,
      sampleValues,
      label: entry?.label,
    }),
    label: entry?.label,
    description: entry?.description,
  };
}

function lookupDictionary(dictionary: DataDictionary | undefined, name: string) {
  if (!dictionary) return undefined;
  const direct = dictionary[name];
  if (direct) return direct;
  const key = Object.keys(dictionary).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : dictionary[key];
}

function normalizeDeclaredType(declared?: string): ColumnProfile["inferredType"] | undefined {
  if (!declared) return undefined;
  const value = declared.trim().toLowerCase();
  const table: Record<string, ColumnProfile["inferredType"]> = {
    int: "integer",
    integer: "integer",
    num: "decimal",
    number: "decimal",
    numeric: "decimal",
    float: "decimal",
    double: "decimal",
    decimal: "decimal",
    bool: "boolean",
    boolean: "boolean",
    cat: "categorical",
    category: "categorical",
    categorical: "categorical",
    factor: "categorical",
    code: "categorical",
    date: "date",
    datetime: "datetime",
    timestamp: "datetime",
    id: "identifier",
    identifier: "identifier",
    char: "text",
    string: "text",
    text: "text",
  };
  return table[value];
}

export function summarizeNumeric(values: readonly string[]): NumericSummary | undefined {
  const numbers = values
    .map((value) => value.trim())
    .filter(isNumericLiteral)
    .map(Number)
    .sort((a, b) => a - b);

  if (numbers.length === 0) return undefined;

  const sum = numbers.reduce((total, value) => total + value, 0);
  const mean = sum / numbers.length;
  const variance = numbers.reduce((total, value) => total + (value - mean) ** 2, 0) / numbers.length;

  return {
    min: numbers[0] ?? 0,
    max: numbers[numbers.length - 1] ?? 0,
    mean: round(mean, 4),
    median: round(quantile(numbers, 0.5), 4),
    stdDev: round(Math.sqrt(variance), 4),
    p25: round(quantile(numbers, 0.25), 4),
    p75: round(quantile(numbers, 0.75), 4),
  };
}

/** Linear-interpolated quantile over a pre-sorted array. */
function quantile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const position = (sorted.length - 1) * q;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const low = sorted[lower] ?? 0;
  const high = sorted[upper] ?? low;
  if (lower === upper) return low;
  return low + (high - low) * (position - lower);
}

export function countCategories(values: readonly string[]): CategoryCount[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = value.trim();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const total = values.length || 1;
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count, rate: count / total }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
    .slice(0, MAX_CATEGORIES);
}

function uniqueSamples(values: readonly string[], limit: number): string[] {
  const seen = new Set<string>();
  const samples: string[] = [];
  for (const value of values) {
    const key = value.trim();
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    samples.push(key);
    if (samples.length >= limit) break;
  }
  return samples;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
