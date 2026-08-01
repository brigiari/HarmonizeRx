import type { InferredType } from "@/domain/types";
import { detectDateFormat } from "@/domain/dates/dateFormats";

/**
 * Infers a coarse semantic type from a column's non-missing values.
 *
 * The order matters: identifiers are checked before integers so that a numeric
 * subject ID is not summarised as if it were a measurement, and dates are
 * checked before text so that `12-MAR-2021` is not filed as free text.
 */

export interface TypeInference {
  type: InferredType;
  confidence: number;
  dateFormat?: string;
}

const BOOLEAN_TOKENS = new Set(["true", "false", "t", "f", "yes", "no", "y", "n", "0", "1"]);

const ID_NAME_PATTERN = /(^|_)(id|uuid|guid|key|code|mrn|usubjid|subjid|pid|record)($|_)/i;

export function inferType(columnName: string, values: readonly string[]): TypeInference {
  const present = values.map((value) => value.trim()).filter((value) => value !== "");
  if (present.length === 0) return { type: "empty", confidence: 1 };

  const distinct = new Set(present);
  const distinctRatio = distinct.size / present.length;

  // Identifiers: name looks like a key AND values are close to unique.
  if (ID_NAME_PATTERN.test(columnName) && distinctRatio > 0.9) {
    return { type: "identifier", confidence: 0.95 };
  }

  const numericCount = present.filter(isNumericLiteral).length;
  const numericRatio = numericCount / present.length;

  // Free-text-looking unique values that are not numeric are also identifiers.
  if (distinctRatio > 0.98 && numericRatio < 0.5 && present.length > 10) {
    const dateGuess = detectDateFormat(present);
    if (!dateGuess) {
      const avgLength = present.reduce((sum, value) => sum + value.length, 0) / present.length;
      if (avgLength <= 32 && !present.some((value) => value.includes(" "))) {
        return { type: "identifier", confidence: 0.75 };
      }
    }
  }

  const dateGuess = detectDateFormat(present);
  if (dateGuess && dateGuess.coverage >= 0.9) {
    const isDateTime = dateGuess.format.includes("HH");
    return {
      type: isDateTime ? "datetime" : "date",
      confidence: dateGuess.coverage,
      dateFormat: dateGuess.format,
    };
  }

  if (numericRatio >= 0.95) {
    const allBooleanTokens = [...distinct].every((value) => BOOLEAN_TOKENS.has(value.toLowerCase()));
    if (allBooleanTokens && distinct.size <= 2) return { type: "boolean", confidence: 0.85 };

    const allIntegers = present.every((value) => !value.includes(".") && !value.toLowerCase().includes("e"));

    // A small set of repeated integer codes is a coded categorical, not a
    // measure. Both conditions matter: few distinct values *and* enough
    // repetition that they cannot be readings.
    if (allIntegers && distinct.size <= 8 && distinctRatio <= 0.5) {
      return { type: "categorical", confidence: 0.7 };
    }

    return { type: allIntegers ? "integer" : "decimal", confidence: numericRatio };
  }

  const allBoolean = [...distinct].every((value) => BOOLEAN_TOKENS.has(value.toLowerCase()));
  if (allBoolean && distinct.size <= 2) return { type: "boolean", confidence: 0.9 };

  // Low cardinality relative to row count means a coded category.
  if (distinct.size <= 20 && distinctRatio <= 0.5) {
    return { type: "categorical", confidence: 0.85 };
  }

  return { type: "text", confidence: 0.6 };
}

export function isNumericLiteral(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === "") return false;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) return false;
  return Number.isFinite(Number(trimmed));
}

/** True when the inferred type supports arithmetic summaries. */
export function isNumericType(type: InferredType): boolean {
  return type === "integer" || type === "decimal";
}
