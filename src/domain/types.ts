/**
 * Core domain vocabulary for HarmonizeRx.
 *
 * Everything in `src/domain` is framework-free and side-effect free so that the
 * harmonization logic can be unit-tested, reused on a server, or lifted into a
 * different runtime without dragging React or the browser along with it.
 */

// ---------------------------------------------------------------------------
// Dataset profiling
// ---------------------------------------------------------------------------

/** Coarse semantic type inferred from raw CSV cells. */
export type InferredType =
  | "integer"
  | "decimal"
  | "boolean"
  | "categorical"
  | "date"
  | "datetime"
  | "identifier"
  | "text"
  | "empty";

/** How much re-identification risk a column carries on its own. */
export type SensitivityLevel =
  | "none"
  | "quasi-identifier"
  | "direct-identifier"
  | "sensitive";

export interface SensitivityAssessment {
  level: SensitivityLevel;
  reasons: string[];
}

export interface NumericSummary {
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  p25: number;
  p75: number;
}

export interface CategoryCount {
  value: string;
  count: number;
  rate: number;
}

/** Where a unit came from — dictionaries beat guesses from column names. */
export type UnitSource = "data-dictionary" | "column-name" | "value-heuristic";

export interface UnitAnnotation {
  /** Canonical unit symbol from the unit registry, e.g. `kg`, `mmHg`. */
  symbol: string;
  /** Physical quantity the unit measures, e.g. `mass`, `pressure`. */
  quantity: string;
  source: UnitSource;
  confidence: number;
}

export interface ColumnProfile {
  name: string;
  index: number;
  inferredType: InferredType;
  typeConfidence: number;
  totalRows: number;
  missingCount: number;
  missingRate: number;
  /** Literal tokens treated as missing, e.g. `["", "NA", "-99"]`. */
  missingTokens: string[];
  distinctCount: number;
  sampleValues: string[];
  numeric?: NumericSummary;
  categories?: CategoryCount[];
  /** Detected date pattern, e.g. `YYYY-MM-DD` or `DD/MM/YYYY`. */
  dateFormat?: string;
  unit?: UnitAnnotation;
  sensitivity: SensitivityAssessment;
  /** Human label supplied by an uploaded data dictionary. */
  label?: string;
  description?: string;
}

export interface DatasetProfile {
  id: string;
  /** Display name, e.g. "NORTHSTAR-CV baseline". */
  name: string;
  fileName: string;
  rowCount: number;
  columnCount: number;
  columns: ColumnProfile[];
  /** Non-fatal parsing observations surfaced to the user. */
  warnings: string[];
  profiledAt: string;
}

// ---------------------------------------------------------------------------
// Data dictionaries
// ---------------------------------------------------------------------------

export interface DataDictionaryEntry {
  variable: string;
  label?: string;
  description?: string;
  unit?: string;
  type?: string;
  /** `code=meaning` pairs, e.g. `{ "1": "Male", "2": "Female" }`. */
  permissibleValues?: Record<string, string>;
}

export type DataDictionary = Record<string, DataDictionaryEntry>;

// ---------------------------------------------------------------------------
// Mapping
// ---------------------------------------------------------------------------

export type MappingStatus = "pending" | "approved" | "modified" | "rejected";

export type ConflictCode =
  | "unit-mismatch"
  | "type-mismatch"
  | "date-format-mismatch"
  | "category-mismatch"
  | "category-cardinality"
  | "missing-value-convention"
  | "missingness-divergence"
  | "range-divergence"
  | "precision-loss"
  | "identifier-risk"
  | "unmapped-column"
  | "low-confidence";

export type ConflictSeverity = "info" | "warning" | "critical";

export interface Conflict {
  code: ConflictCode;
  severity: ConflictSeverity;
  /** One-line statement of the problem. */
  message: string;
  /** Optional longer explanation with the concrete values involved. */
  detail?: string;
}

export type TransformationKind =
  | "rename"
  | "cast"
  | "convert-unit"
  | "parse-date"
  | "recode-categories"
  | "normalize-missing"
  | "round"
  | "pseudonymize"
  | "review-required";

export interface TransformationStep {
  kind: TransformationKind;
  /** Which side of the mapping the step applies to. */
  appliesTo: "source" | "target" | "both";
  description: string;
  params: Record<string, unknown>;
}

/** A single piece of evidence behind a confidence score. */
export interface MappingEvidence {
  factor:
    | "name-similarity"
    | "vocabulary-synonym"
    | "type-agreement"
    | "unit-compatibility"
    | "value-overlap"
    | "distribution-overlap"
    | "dictionary-label";
  /** Contribution to the score in the range 0..1. */
  score: number;
  weight: number;
  explanation: string;
}

export interface MappingSuggestion {
  id: string;
  sourceColumn: string | null;
  targetColumn: string | null;
  /** Proposed name in the harmonized output schema. */
  unifiedName: string;
  unifiedType: InferredType;
  unifiedUnit?: string;
  confidence: number;
  evidence: MappingEvidence[];
  rationale: string;
  conflicts: Conflict[];
  transformation: TransformationStep[];
  /** Identifier of the suggestion engine, recorded for provenance. */
  engine: string;
  engineVersion: string;
}

/** The reviewer's decision layered on top of a suggestion. */
export interface MappingDecision {
  suggestionId: string;
  status: MappingStatus;
  unifiedName: string;
  unifiedUnit?: string;
  transformation: TransformationStep[];
  note?: string;
  decidedAt: string;
}

/** A suggestion joined with its current decision — the unit the UI renders. */
export interface MappingRecord {
  suggestion: MappingSuggestion;
  decision: MappingDecision;
}

// ---------------------------------------------------------------------------
// Outputs
// ---------------------------------------------------------------------------

export interface UnifiedSchemaField {
  name: string;
  type: InferredType;
  unit?: string;
  description: string;
  sourceColumn: string | null;
  targetColumn: string | null;
  permissibleValues?: string[];
  sensitivity: SensitivityLevel;
  provenanceRef: string;
}

export interface UnifiedSchema {
  projectId: string;
  generatedAt: string;
  fields: UnifiedSchemaField[];
  /** Columns intentionally excluded, with the reason why. */
  excluded: { column: string; dataset: "source" | "target"; reason: string }[];
}

export interface TransformationSpecEntry {
  unifiedName: string;
  dataset: "source" | "target";
  sourceColumn: string;
  steps: TransformationStep[];
}

export interface TransformationSpec {
  projectId: string;
  version: string;
  generatedAt: string;
  entries: TransformationSpecEntry[];
}

export interface HarmonizationReport {
  projectId: string;
  projectName: string;
  generatedAt: string;
  datasets: {
    source: { name: string; rows: number; columns: number };
    target: { name: string; rows: number; columns: number };
  };
  coverage: {
    totalSuggestions: number;
    approved: number;
    modified: number;
    rejected: number;
    pending: number;
    sourceColumnsMapped: number;
    targetColumnsMapped: number;
    sourceCoverageRate: number;
    targetCoverageRate: number;
  };
  conflicts: {
    total: number;
    unresolved: number;
    bySeverity: Record<ConflictSeverity, number>;
    byCode: { code: ConflictCode; count: number; unresolved: number }[];
  };
  quality: {
    column: string;
    dataset: "source" | "target";
    missingRate: number;
    distinctCount: number;
    sensitivity: SensitivityLevel;
  }[];
  notes: string[];
}

// ---------------------------------------------------------------------------
// Provenance
// ---------------------------------------------------------------------------

export type ProvenanceActor = "system" | "reviewer";

export type ProvenanceAction =
  | "project-created"
  | "dataset-profiled"
  | "suggestions-generated"
  | "mapping-approved"
  | "mapping-rejected"
  | "mapping-modified"
  | "mapping-reset"
  | "transformation-edited"
  | "report-exported";

export interface ProvenanceEntry {
  id: string;
  timestamp: string;
  actor: ProvenanceActor;
  action: ProvenanceAction;
  /** What the entry is about — a column pair, a dataset, or the project. */
  subject: string;
  summary: string;
  before?: string;
  after?: string;
  note?: string;
}

// ---------------------------------------------------------------------------
// Project aggregate
// ---------------------------------------------------------------------------

export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  source: DatasetProfile;
  target: DatasetProfile;
  mappings: MappingRecord[];
  provenance: ProvenanceEntry[];
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  isDemo: boolean;
  sourceName: string;
  targetName: string;
  mappingCount: number;
  reviewedCount: number;
  unresolvedConflicts: number;
}
