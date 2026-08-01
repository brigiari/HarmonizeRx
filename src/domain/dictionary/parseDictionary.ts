import type { DataDictionary, DataDictionaryEntry } from "@/domain/types";
import { dataDictionarySchema, dataDictionaryEntrySchema } from "@/domain/schemas";
import { parseCsv } from "@/domain/csv/parseCsv";

/**
 * Reads a data dictionary from either JSON or a CSV/TSV codebook.
 *
 * Real codebooks arrive in whatever shape the study used, so both a keyed JSON
 * object and a tabular export are accepted, and column headers are matched
 * loosely (`variable`, `variable_name`, `name`, `field`). Anything that cannot
 * be understood is reported rather than silently dropped.
 */

export interface DictionaryParseResult {
  dictionary: DataDictionary;
  warnings: string[];
  errors: string[];
}

const HEADER_ALIASES: Record<keyof DataDictionaryEntry, string[]> = {
  variable: ["variable", "variable_name", "varname", "name", "field", "field_name", "column"],
  label: ["label", "title", "short_label", "variable_label"],
  description: ["description", "definition", "notes", "comment"],
  unit: ["unit", "units", "uom", "measurement_unit"],
  type: ["type", "data_type", "datatype", "format"],
  permissibleValues: ["permissible_values", "permissiblevalues", "values", "codes", "codelist", "levels"],
};

export function parseDataDictionary(text: string, fileName = "dictionary"): DictionaryParseResult {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { dictionary: {}, warnings: [], errors: [`"${fileName}" is empty.`] };
  }

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return parseJsonDictionary(trimmed, fileName);
  return parseCsvDictionary(text, fileName);
}

function parseJsonDictionary(text: string, fileName: string): DictionaryParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { dictionary: {}, warnings: [], errors: [`"${fileName}" is not valid JSON.`] };
  }

  // An array of entries is normalised to a record keyed by variable name.
  if (Array.isArray(raw)) {
    const dictionary: DataDictionary = {};
    const errors: string[] = [];
    raw.forEach((item, index) => {
      const result = dataDictionaryEntrySchema.safeParse(item);
      if (!result.success) {
        errors.push(`Entry ${index + 1} in "${fileName}" is missing a usable "variable" field.`);
        return;
      }
      dictionary[result.data.variable] = result.data;
    });
    return { dictionary, warnings: [], errors };
  }

  const result = dataDictionarySchema.safeParse(raw);
  if (!result.success) {
    return {
      dictionary: {},
      warnings: [],
      errors: [`"${fileName}" does not match the expected data-dictionary shape.`],
    };
  }

  return { dictionary: result.data, warnings: [], errors: [] };
}

function parseCsvDictionary(text: string, fileName: string): DictionaryParseResult {
  const table = parseCsv(text);
  const warnings = [...table.warnings];

  const headerIndex = new Map<string, number>();
  table.headers.forEach((header, index) => {
    headerIndex.set(header.trim().toLowerCase().replace(/\s+/g, "_"), index);
  });

  const column = (field: keyof DataDictionaryEntry): number | undefined => {
    for (const alias of HEADER_ALIASES[field]) {
      const index = headerIndex.get(alias);
      if (index !== undefined) return index;
    }
    return undefined;
  };

  const variableIndex = column("variable");
  if (variableIndex === undefined) {
    return {
      dictionary: {},
      warnings,
      errors: [
        `"${fileName}" has no variable-name column. Expected one of: ${HEADER_ALIASES.variable.join(", ")}.`,
      ],
    };
  }

  const dictionary: DataDictionary = {};
  const errors: string[] = [];

  for (const [rowIndex, row] of table.rows.entries()) {
    const variable = row[variableIndex]?.trim();
    if (!variable) {
      errors.push(`Row ${rowIndex + 2} of "${fileName}" has no variable name and was skipped.`);
      continue;
    }

    const value = (field: keyof DataDictionaryEntry): string | undefined => {
      const index = column(field);
      if (index === undefined) return undefined;
      const cell = row[index]?.trim();
      return cell === "" ? undefined : cell;
    };

    dictionary[variable] = {
      variable,
      label: value("label"),
      description: value("description"),
      unit: value("unit"),
      type: value("type"),
      permissibleValues: parsePermissibleValues(value("permissibleValues")),
    };
  }

  if (Object.keys(dictionary).length === 0) {
    errors.push(`"${fileName}" contained no usable dictionary rows.`);
  }

  return { dictionary, warnings, errors };
}

/** Accepts `1=Male|2=Female`, `1:Male; 2:Female`, or a bare `Male|Female` list. */
function parsePermissibleValues(raw: string | undefined): Record<string, string> | undefined {
  if (!raw) return undefined;

  const pairs = raw
    .split(/[|;,]/)
    .map((part) => part.trim())
    .filter((part) => part !== "");

  if (pairs.length === 0) return undefined;

  const result: Record<string, string> = {};
  for (const pair of pairs) {
    const match = pair.match(/^(.+?)\s*[=:]\s*(.+)$/);
    if (match && match[1] && match[2]) {
      result[match[1].trim()] = match[2].trim();
    } else {
      result[pair] = pair;
    }
  }

  return result;
}
