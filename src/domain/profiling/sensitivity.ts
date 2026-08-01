import type { InferredType, SensitivityAssessment } from "@/domain/types";

/**
 * Flags columns that carry re-identification or disclosure risk.
 *
 * This is a screening aid for reviewers, not a compliance control. It looks at
 * column names, inferred types and value shapes; it cannot see study context,
 * linkage risk across files, or anything the column name does not reveal. Every
 * flag is advisory and must be confirmed by a human.
 */

interface RiskRule {
  pattern: RegExp;
  level: SensitivityAssessment["level"];
  reason: string;
}

// Column names and dictionary labels are searched together, so word boundaries
// have to allow whitespace as well as the usual underscore separators.
const NAME_RULES: RiskRule[] = [
  { pattern: /(^|[\s_])(name|surname|firstname|lastname|fullname)($|[\s_])/i, level: "direct-identifier", reason: "Column name suggests a personal name." },
  { pattern: /(^|[\s_])(mrn|medical[\s_]?record|nhs[\s_]?number|ssn|insurance|policy)($|[\s_])/i, level: "direct-identifier", reason: "Column name suggests a record or account number." },
  { pattern: /(^|[\s_])(email|phone|telephone|mobile|fax)($|[\s_])/i, level: "direct-identifier", reason: "Column name suggests direct contact information." },
  { pattern: /(^|[\s_])(address|street|postcode|postal|zip)($|[\s_])/i, level: "direct-identifier", reason: "Column name suggests a residential address." },
  { pattern: /(^|[\s_])(dob|birth[\s_]?date|date[\s_]?of[\s_]?birth|birthday)($|[\s_])/i, level: "quasi-identifier", reason: "Full dates of birth are a standard quasi-identifier." },
  { pattern: /(^|[\s_])(zip3|zipcode|city|region|site|clinic|hospital|centre|center)($|[\s_])/i, level: "quasi-identifier", reason: "Geographic or site detail narrows the population." },
  { pattern: /(^|[\s_])(age)($|[\s_])/i, level: "quasi-identifier", reason: "Age combines with other fields to re-identify rare cases." },
  { pattern: /(^|[\s_])(sex|gender|race|ethnic)/i, level: "quasi-identifier", reason: "Demographic detail combines with other fields to re-identify rare cases." },
  { pattern: /(^|[\s_])(hiv|substance|alcohol|mental|psych|genetic|genomic|pregnan|abortion)/i, level: "sensitive", reason: "Column name suggests a special-category health topic." },
  { pattern: /(^|[\s_])(usubjid|subjid|subject[\s_]?id|patient[\s_]?id|participant[\s_]?id)($|[\s_])/i, level: "quasi-identifier", reason: "Study identifier — pseudonymous, but linkable if the key list is available." },
];

const RANK: Record<SensitivityAssessment["level"], number> = {
  none: 0,
  "quasi-identifier": 1,
  sensitive: 2,
  "direct-identifier": 3,
};

export interface SensitivityInput {
  columnName: string;
  inferredType: InferredType;
  distinctCount: number;
  rowCount: number;
  sampleValues: readonly string[];
  label?: string;
}

export function assessSensitivity(input: SensitivityInput): SensitivityAssessment {
  const reasons: string[] = [];
  let level: SensitivityAssessment["level"] = "none";

  const haystack = `${input.columnName} ${input.label ?? ""}`;

  for (const rule of NAME_RULES) {
    if (!rule.pattern.test(haystack)) continue;
    reasons.push(rule.reason);
    if (RANK[rule.level] > RANK[level]) level = rule.level;
  }

  // A near-unique column behaves like a key even when nothing in its name says so.
  if (
    input.inferredType === "identifier" ||
    (input.rowCount > 0 && input.distinctCount / input.rowCount > 0.95 && input.rowCount >= 10)
  ) {
    reasons.push("Values are near-unique across rows, so the column behaves as a record key.");
    if (RANK["quasi-identifier"] > RANK[level]) level = "quasi-identifier";
  }

  if (looksLikeEmail(input.sampleValues)) {
    reasons.push("Sample values match an email address pattern.");
    level = "direct-identifier";
  }

  if (reasons.length === 0) {
    reasons.push("No identifier or special-category signal detected in the column name or values.");
  }

  return { level, reasons };
}

function looksLikeEmail(values: readonly string[]): boolean {
  const candidates = values.filter((value) => value.trim() !== "");
  if (candidates.length === 0) return false;
  const hits = candidates.filter((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())).length;
  return hits / candidates.length > 0.5;
}

export function sensitivityRank(level: SensitivityAssessment["level"]): number {
  return RANK[level];
}
