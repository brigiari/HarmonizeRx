import type { UnitAnnotation } from "@/domain/types";
import { getUnit, resolveUnit } from "./unitRegistry";

/**
 * Heuristics that recover the unit of a numeric column when nobody wrote a data
 * dictionary. Column names carry most of the signal (`weight_lb`, `height_cm`),
 * with a value-range fallback for the handful of measures where the plausible
 * ranges of two units do not overlap.
 */

interface NamePattern {
  /** Matched against the lowercased, underscore-normalised column name. */
  pattern: RegExp;
  symbol: string;
  confidence: number;
}

const NAME_PATTERNS: NamePattern[] = [
  { pattern: /(^|_)(lb|lbs|pounds?)($|_)/, symbol: "lb", confidence: 0.95 },
  { pattern: /(^|_)(kg|kgs|kilograms?)($|_)/, symbol: "kg", confidence: 0.95 },
  { pattern: /(^|_)(cm|centimet(er|re)s?)($|_)/, symbol: "cm", confidence: 0.95 },
  { pattern: /(^|_)(in|inch|inches)($|_)/, symbol: "in", confidence: 0.9 },
  { pattern: /(^|_)(m|met(er|re)s?)($|_)/, symbol: "m", confidence: 0.6 },
  { pattern: /(^|_)mmhg($|_)/, symbol: "mmHg", confidence: 0.95 },
  { pattern: /(^|_)kpa($|_)/, symbol: "kPa", confidence: 0.95 },
  { pattern: /(^|_)(years?|yrs?)($|_)/, symbol: "years", confidence: 0.9 },
  { pattern: /(^|_)months?($|_)/, symbol: "months", confidence: 0.9 },
  { pattern: /(^|_)days?($|_)/, symbol: "days", confidence: 0.85 },
  { pattern: /(^|_)bpm($|_)/, symbol: "bpm", confidence: 0.95 },
  { pattern: /(^|_)(mgdl|mg_dl)($|_)/, symbol: "mg/dL", confidence: 0.95 },
  { pattern: /(^|_)(mmoll|mmol_l)($|_)/, symbol: "mmol/L", confidence: 0.95 },
  { pattern: /(^|_)(pct|percent)($|_)/, symbol: "%", confidence: 0.85 },
  { pattern: /(^|_)(degc|celsius)($|_)/, symbol: "degC", confidence: 0.9 },
  { pattern: /(^|_)(degf|fahrenheit)($|_)/, symbol: "degF", confidence: 0.9 },
];

/** Concept-level defaults applied when the name has no explicit unit token. */
const CONCEPT_DEFAULTS: NamePattern[] = [
  { pattern: /(^|_)(bmi)($|_)/, symbol: "kg/m2", confidence: 0.8 },
  { pattern: /(^|_)(age)($|_)/, symbol: "years", confidence: 0.75 },
  { pattern: /(heart_?rate|pulse)/, symbol: "bpm", confidence: 0.75 },
  { pattern: /(blood_?pressure|_bp$|^bp_|systolic|diastolic)/, symbol: "mmHg", confidence: 0.7 },
  // Ejection fraction and HbA1c are conventionally reported as percentages even
  // when nothing in the column name says so.
  { pattern: /(ejection_?fraction|(^|_)lvef($|_)|(^|_)ef($|_))/, symbol: "%", confidence: 0.7 },
  { pattern: /(hba1c|(^|_)a1c($|_))/, symbol: "%", confidence: 0.7 },
];

/**
 * Ranges used only to disambiguate two candidate units for the same concept.
 * Each entry says: if the concept matches and values sit in `range`, the unit is
 * almost certainly `symbol`.
 */
interface RangeRule {
  concept: RegExp;
  symbol: string;
  min: number;
  max: number;
  confidence: number;
}

const RANGE_RULES: RangeRule[] = [
  { concept: /weight|mass|^wt$/, symbol: "kg", min: 30, max: 200, confidence: 0.6 },
  { concept: /weight|mass|^wt$/, symbol: "lb", min: 201, max: 500, confidence: 0.6 },
  { concept: /height|^ht$|stature/, symbol: "cm", min: 120, max: 220, confidence: 0.65 },
  { concept: /height|^ht$|stature/, symbol: "in", min: 40, max: 90, confidence: 0.6 },
  { concept: /cholesterol|hdl|ldl|triglyceride/, symbol: "mg/dL", min: 40, max: 500, confidence: 0.6 },
  { concept: /cholesterol|hdl|ldl|triglyceride/, symbol: "mmol/L", min: 0.5, max: 12, confidence: 0.6 },
];

function normalizeName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/([a-z])([A-Z])/g, "$1_$2")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export interface DetectUnitInput {
  columnName: string;
  /** Unit string from a data dictionary, if one was supplied. */
  dictionaryUnit?: string;
  /** Numeric statistics used for the range-based fallback. */
  numericRange?: { min: number; max: number };
}

/**
 * mg/dL and mmol/L convert with a different factor for glucose than for
 * cholesterol, so the analyte in the column name decides which scoped unit
 * applies. Getting this wrong silently mis-scales every converted value.
 */
const GLUCOSE_CONCEPT = /glucose|fbg|fpg|blood_sugar/;

function scopeToAnalyte(symbol: string, normalizedName: string): string {
  if (!GLUCOSE_CONCEPT.test(normalizedName)) return symbol;
  if (symbol === "mg/dL") return "mg/dL[glucose]";
  if (symbol === "mmol/L") return "mmol/L[glucose]";
  return symbol;
}

export function detectUnit(input: DetectUnitInput): UnitAnnotation | undefined {
  const normalized = normalizeName(input.columnName);

  if (input.dictionaryUnit) {
    const resolved = resolveUnit(input.dictionaryUnit);
    if (resolved) {
      const scoped = getUnit(scopeToAnalyte(resolved.symbol, normalized)) ?? resolved;
      return { symbol: scoped.symbol, quantity: scoped.quantity, source: "data-dictionary", confidence: 0.99 };
    }
  }

  for (const rule of NAME_PATTERNS) {
    if (!rule.pattern.test(normalized)) continue;
    const unit = getUnit(scopeToAnalyte(rule.symbol, normalized));
    if (!unit) continue;
    return { symbol: unit.symbol, quantity: unit.quantity, source: "column-name", confidence: rule.confidence };
  }

  if (input.numericRange) {
    for (const rule of RANGE_RULES) {
      if (!rule.concept.test(normalized)) continue;
      if (input.numericRange.min < rule.min || input.numericRange.max > rule.max) continue;
      const unit = getUnit(scopeToAnalyte(rule.symbol, normalized));
      if (!unit) continue;
      return { symbol: unit.symbol, quantity: unit.quantity, source: "value-heuristic", confidence: rule.confidence };
    }
  }

  for (const rule of CONCEPT_DEFAULTS) {
    if (!rule.pattern.test(normalized)) continue;
    const unit = getUnit(rule.symbol);
    if (!unit) continue;
    return { symbol: unit.symbol, quantity: unit.quantity, source: "column-name", confidence: rule.confidence };
  }

  return undefined;
}
