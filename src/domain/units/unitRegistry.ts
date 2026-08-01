/**
 * A small unit registry covering the measures that show up most often in
 * cardiovascular and general clinical-research tables.
 *
 * Conversions are affine (`canonical = value * factor + offset`) which is enough
 * for every unit here, including temperature. Analyte-specific conversions such
 * as mg/dL to mmol/L depend on molar mass, so they are modelled as distinct
 * quantities (`cholesterol`, `glucose`) rather than a generic concentration.
 */

export interface UnitDefinition {
  symbol: string;
  quantity: string;
  label: string;
  /** Shown in the UI when the symbol carries an analyte scope, e.g. `mg/dL`. */
  display?: string;
  /** Multiplicative factor towards the quantity's canonical unit. */
  factor: number;
  /** Additive offset applied after the factor. */
  offset: number;
  /** Lowercase spellings and abbreviations seen in headers and dictionaries. */
  aliases: string[];
}

export const UNIT_DEFINITIONS: UnitDefinition[] = [
  // mass — canonical kg
  { symbol: "kg", quantity: "mass", label: "kilograms", factor: 1, offset: 0, aliases: ["kg", "kgs", "kilogram", "kilograms"] },
  { symbol: "g", quantity: "mass", label: "grams", factor: 0.001, offset: 0, aliases: ["g", "gram", "grams"] },
  { symbol: "lb", quantity: "mass", label: "pounds", factor: 0.45359237, offset: 0, aliases: ["lb", "lbs", "pound", "pounds"] },

  // length — canonical cm
  { symbol: "cm", quantity: "length", label: "centimetres", factor: 1, offset: 0, aliases: ["cm", "centimeter", "centimetre", "centimeters", "centimetres"] },
  { symbol: "m", quantity: "length", label: "metres", factor: 100, offset: 0, aliases: ["m", "meter", "metre", "meters", "metres"] },
  { symbol: "mm", quantity: "length", label: "millimetres", factor: 0.1, offset: 0, aliases: ["mm", "millimeter", "millimetre"] },
  { symbol: "in", quantity: "length", label: "inches", factor: 2.54, offset: 0, aliases: ["in", "inch", "inches"] },
  { symbol: "ft", quantity: "length", label: "feet", factor: 30.48, offset: 0, aliases: ["ft", "foot", "feet"] },

  // pressure — canonical mmHg
  { symbol: "mmHg", quantity: "pressure", label: "millimetres of mercury", factor: 1, offset: 0, aliases: ["mmhg", "mm hg", "mm_hg", "millimeters of mercury"] },
  { symbol: "kPa", quantity: "pressure", label: "kilopascals", factor: 7.50062, offset: 0, aliases: ["kpa", "kilopascal", "kilopascals"] },

  // temperature — canonical degC
  { symbol: "degC", quantity: "temperature", label: "degrees Celsius", factor: 1, offset: 0, aliases: ["c", "degc", "celsius", "°c", "deg c"] },
  { symbol: "degF", quantity: "temperature", label: "degrees Fahrenheit", factor: 5 / 9, offset: -32 * (5 / 9), aliases: ["f", "degf", "fahrenheit", "°f", "deg f"] },

  // duration — canonical years
  { symbol: "years", quantity: "duration", label: "years", factor: 1, offset: 0, aliases: ["y", "yr", "yrs", "year", "years"] },
  { symbol: "months", quantity: "duration", label: "months", factor: 1 / 12, offset: 0, aliases: ["mo", "mon", "month", "months"] },
  { symbol: "days", quantity: "duration", label: "days", factor: 1 / 365.25, offset: 0, aliases: ["d", "day", "days"] },

  // rate — canonical beats per minute
  { symbol: "bpm", quantity: "rate", label: "beats per minute", factor: 1, offset: 0, aliases: ["bpm", "beats/min", "beats per minute", "min-1", "/min"] },

  // body mass index — canonical kg/m2
  { symbol: "kg/m2", quantity: "bmi", label: "kilograms per square metre", factor: 1, offset: 0, aliases: ["kg/m2", "kg/m^2", "kgm2", "kg per m2"] },

  // cholesterol — canonical mg/dL (1 mmol/L ≈ 38.67 mg/dL)
  { symbol: "mg/dL", quantity: "cholesterol", label: "milligrams per decilitre", factor: 1, offset: 0, aliases: ["mg/dl", "mgdl", "mg per dl"] },
  { symbol: "mmol/L", quantity: "cholesterol", label: "millimoles per litre", factor: 38.67, offset: 0, aliases: ["mmol/l", "mmoll", "mmol per l"] },

  // glucose — canonical mg/dL (1 mmol/L ≈ 18.016 mg/dL). Scoped separately from
  // cholesterol because the molar conversion depends on the analyte.
  { symbol: "mg/dL[glucose]", display: "mg/dL", quantity: "glucose", label: "milligrams per decilitre (glucose)", factor: 1, offset: 0, aliases: [] },
  { symbol: "mmol/L[glucose]", display: "mmol/L", quantity: "glucose", label: "millimoles per litre (glucose)", factor: 18.016, offset: 0, aliases: [] },

  // percentage — canonical %
  { symbol: "%", quantity: "fraction", label: "percent", factor: 1, offset: 0, aliases: ["%", "percent", "pct"] },
];

const BY_SYMBOL = new Map(UNIT_DEFINITIONS.map((unit) => [unit.symbol.toLowerCase(), unit]));

const BY_ALIAS = (() => {
  const map = new Map<string, UnitDefinition>();
  for (const unit of UNIT_DEFINITIONS) {
    map.set(unit.symbol.toLowerCase(), unit);
    for (const alias of unit.aliases) map.set(alias.toLowerCase(), unit);
  }
  return map;
})();

export function getUnit(symbol: string): UnitDefinition | undefined {
  return BY_SYMBOL.get(symbol.toLowerCase());
}

/** Display form of a unit symbol, stripping any analyte scope. */
export function unitLabel(symbol: string): string {
  return getUnit(symbol)?.display ?? symbol;
}

/** Resolves a free-text unit string such as "Kg" or "mm Hg" to a definition. */
export function resolveUnit(raw: string): UnitDefinition | undefined {
  const cleaned = raw.trim().toLowerCase().replace(/[()[\]]/g, "").replace(/\s+/g, " ");
  return BY_ALIAS.get(cleaned) ?? BY_ALIAS.get(cleaned.replace(/\s/g, ""));
}

export function sameQuantity(a: string, b: string): boolean {
  const left = getUnit(a);
  const right = getUnit(b);
  return left !== undefined && right !== undefined && left.quantity === right.quantity;
}

export interface ConversionFormula {
  from: string;
  to: string;
  /** Multiplicative factor of the combined `from -> to` transform. */
  factor: number;
  /** Additive offset of the combined `from -> to` transform. */
  offset: number;
  /** Human readable formula, e.g. `value * 0.4536`. */
  expression: string;
}

/**
 * Builds the affine formula converting values from one unit to another.
 * Returns `undefined` when the units measure different quantities.
 */
export function conversionFormula(from: string, to: string): ConversionFormula | undefined {
  const source = getUnit(from);
  const destination = getUnit(to);
  if (!source || !destination || source.quantity !== destination.quantity) return undefined;

  // canonical = v * sf + so  =>  target = (canonical - do) / df
  const factor = source.factor / destination.factor;
  const offset = (source.offset - destination.offset) / destination.factor;

  return {
    from: source.symbol,
    to: destination.symbol,
    factor: roundTo(factor, 8),
    offset: roundTo(offset, 8),
    expression: formatExpression(roundTo(factor, 6), roundTo(offset, 6)),
  };
}

export function convert(value: number, from: string, to: string): number | undefined {
  const formula = conversionFormula(from, to);
  if (!formula) return undefined;
  return value * formula.factor + formula.offset;
}

function formatExpression(factor: number, offset: number): string {
  const parts: string[] = [];
  parts.push(factor === 1 ? "value" : `value × ${trimNumber(factor)}`);
  if (offset !== 0) parts.push(offset > 0 ? `+ ${trimNumber(offset)}` : `− ${trimNumber(Math.abs(offset))}`);
  return parts.join(" ");
}

function trimNumber(value: number): string {
  return Number.parseFloat(value.toFixed(6)).toString();
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
