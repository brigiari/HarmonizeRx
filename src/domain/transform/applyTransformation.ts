import type { TransformationStep } from "@/domain/types";
import { toIsoDate } from "@/domain/dates/dateFormats";
import { isUniversalMissing } from "@/domain/profiling/missingValues";

/**
 * Executes a transformation plan against raw cell values.
 *
 * This is what makes the plan verifiable: the same step list the reviewer reads
 * on screen and exports in the specification is the one applied to the preview
 * values, so a plan that looks right and a plan that behaves right cannot drift
 * apart.
 */

export type CellValue = string | number | null;

export interface ApplyResult {
  value: CellValue;
  /** Steps that were actually applied, in order. */
  applied: TransformationStep["kind"][];
  /** Steps that could not be applied, with the reason. */
  issues: { kind: TransformationStep["kind"]; reason: string }[];
}

export function applyTransformation(
  raw: string,
  steps: readonly TransformationStep[],
  side: "source" | "target",
): ApplyResult {
  const relevant = steps.filter((step) => step.appliesTo === side || step.appliesTo === "both");
  const applied: ApplyResult["applied"] = [];
  const issues: ApplyResult["issues"] = [];

  let value: CellValue = raw;

  for (const step of relevant) {
    if (value === null && step.kind !== "normalize-missing") continue;

    switch (step.kind) {
      case "rename":
      case "review-required":
        // Structural or advisory only — no effect on the cell value.
        break;

      case "normalize-missing": {
        const tokens = asStringArray(step.params.tokens);
        const text = String(value ?? "").trim();
        if (text === "" || isUniversalMissing(text) || tokens.some((token) => token.toLowerCase() === text.toLowerCase())) {
          value = null;
          applied.push("normalize-missing");
        }
        break;
      }

      case "cast": {
        const to = String(step.params.to ?? "");
        const result = castValue(value, to);
        if (result.ok) {
          value = result.value;
          applied.push("cast");
        } else {
          issues.push({ kind: "cast", reason: result.reason });
        }
        break;
      }

      case "convert-unit": {
        const factor = asNumber(step.params.factor);
        const offset = asNumber(step.params.offset) ?? 0;
        const numeric = toNumber(value);
        if (factor === undefined || numeric === undefined) {
          issues.push({ kind: "convert-unit", reason: "Value is not numeric, so the conversion was skipped." });
          break;
        }
        value = roundTo(numeric * factor + offset, 6);
        applied.push("convert-unit");
        break;
      }

      case "parse-date": {
        const from = String(step.params.from ?? "");
        const iso = toIsoDate(String(value ?? ""), from);
        if (iso === null) {
          issues.push({ kind: "parse-date", reason: `Value does not match the declared format ${from}.` });
          break;
        }
        value = iso;
        applied.push("parse-date");
        break;
      }

      case "recode-categories": {
        const map = asStringRecord(step.params.map);
        // Annotated explicitly: `value` is reassigned from `mapped` below, and
        // without an annotation the inference becomes circular.
        const key: string = String(value ?? "").trim();
        const mapped: string | undefined = map[key] ?? map[key.toLowerCase()];
        if (mapped === undefined) {
          issues.push({ kind: "recode-categories", reason: `No recode rule for "${key}".` });
          break;
        }
        value = mapped;
        applied.push("recode-categories");
        break;
      }

      case "round": {
        const digits = asNumber(step.params.digits) ?? 0;
        const numeric = toNumber(value);
        if (numeric === undefined) {
          issues.push({ kind: "round", reason: "Value is not numeric." });
          break;
        }
        value = roundTo(numeric, digits);
        applied.push("round");
        break;
      }

      case "pseudonymize": {
        // Deliberately not executed in the browser demo: surrogate keys must be
        // minted in the controlled environment that holds the linkage table.
        issues.push({
          kind: "pseudonymize",
          reason: "Pseudonymisation is documented in the plan but is never executed client-side.",
        });
        break;
      }
    }
  }

  return { value, applied, issues };
}

type CastResult = { ok: true; value: CellValue } | { ok: false; reason: string };

function castValue(value: CellValue, to: string): CastResult {
  const text = String(value ?? "").trim();

  switch (to) {
    case "integer": {
      const numeric = Number(text);
      if (!Number.isFinite(numeric)) return { ok: false, reason: `"${text}" is not a number.` };
      return { ok: true, value: Math.round(numeric) };
    }
    case "decimal": {
      const numeric = Number(text);
      if (!Number.isFinite(numeric)) return { ok: false, reason: `"${text}" is not a number.` };
      return { ok: true, value: numeric };
    }
    case "boolean":
    case "categorical":
    case "text":
    case "identifier":
      return { ok: true, value: text };
    case "date":
    case "datetime":
      return { ok: true, value: text };
    default:
      return { ok: false, reason: `Unknown target type "${to}".` };
  }
}

function toNumber(value: CellValue): number | undefined {
  if (value === null) return undefined;
  const numeric = typeof value === "number" ? value : Number(String(value).trim());
  return Number.isFinite(numeric) ? numeric : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function asStringRecord(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null) return {};
  const result: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string") result[key] = entry;
  }
  return result;
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export interface PreviewRow {
  raw: string;
  transformed: CellValue;
  note?: string;
}

/** Applies a plan to a handful of sample values for the review panel. */
export function previewTransformation(
  samples: readonly string[],
  steps: readonly TransformationStep[],
  side: "source" | "target",
): PreviewRow[] {
  return samples.map((raw) => {
    const result = applyTransformation(raw, steps, side);
    return {
      raw,
      transformed: result.value,
      note: result.issues[0]?.reason,
    };
  });
}
