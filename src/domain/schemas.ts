import { z } from "zod";

/**
 * Runtime schemas for everything that crosses a trust boundary: uploaded files,
 * data dictionaries, and anything read back out of browser storage.
 *
 * TypeScript types vanish at runtime, so persisted state from an older build —
 * or a hand-edited localStorage entry — would otherwise flow straight into the
 * domain logic. Every read is validated instead.
 */

// ---------------------------------------------------------------------------
// Upload constraints
// ---------------------------------------------------------------------------

/** Demo-scale guardrails: everything is parsed in the browser tab. */
export const UPLOAD_LIMITS = {
  maxFileBytes: 5 * 1024 * 1024,
  maxRows: 50_000,
  maxColumns: 300,
  acceptedExtensions: [".csv", ".tsv", ".txt"],
} as const;

export const uploadedFileSchema = z.object({
  name: z.string().min(1, "File name is required."),
  size: z
    .number()
    .int()
    .max(UPLOAD_LIMITS.maxFileBytes, `Files must be ${UPLOAD_LIMITS.maxFileBytes / (1024 * 1024)} MB or smaller.`),
  text: z.string().min(1, "File appears to be empty."),
});

export type UploadedFile = z.infer<typeof uploadedFileSchema>;

export const newProjectSchema = z.object({
  name: z.string().trim().min(3, "Give the project a name of at least 3 characters.").max(120),
  description: z.string().trim().max(600).default(""),
  sourceName: z.string().trim().min(1, "Name the first dataset.").max(120),
  targetName: z.string().trim().min(1, "Name the second dataset.").max(120),
});

export type NewProjectInput = z.infer<typeof newProjectSchema>;

// ---------------------------------------------------------------------------
// Data dictionaries
// ---------------------------------------------------------------------------

export const dataDictionaryEntrySchema = z.object({
  variable: z.string().min(1),
  label: z.string().optional(),
  description: z.string().optional(),
  unit: z.string().optional(),
  type: z.string().optional(),
  permissibleValues: z.record(z.string(), z.string()).optional(),
});

export const dataDictionarySchema = z.record(z.string(), dataDictionaryEntrySchema);

// ---------------------------------------------------------------------------
// Domain object schemas (used when rehydrating persisted projects)
// ---------------------------------------------------------------------------

export const inferredTypeSchema = z.enum([
  "integer",
  "decimal",
  "boolean",
  "categorical",
  "date",
  "datetime",
  "identifier",
  "text",
  "empty",
]);

export const sensitivityLevelSchema = z.enum([
  "none",
  "quasi-identifier",
  "direct-identifier",
  "sensitive",
]);

export const mappingStatusSchema = z.enum(["pending", "approved", "modified", "rejected"]);

export const conflictSeveritySchema = z.enum(["info", "warning", "critical"]);

export const conflictCodeSchema = z.enum([
  "unit-mismatch",
  "type-mismatch",
  "date-format-mismatch",
  "category-mismatch",
  "category-cardinality",
  "missing-value-convention",
  "missingness-divergence",
  "range-divergence",
  "precision-loss",
  "identifier-risk",
  "unmapped-column",
  "low-confidence",
]);

export const transformationStepSchema = z.object({
  kind: z.enum([
    "rename",
    "cast",
    "convert-unit",
    "parse-date",
    "recode-categories",
    "normalize-missing",
    "round",
    "pseudonymize",
    "review-required",
  ]),
  appliesTo: z.enum(["source", "target", "both"]),
  description: z.string(),
  params: z.record(z.string(), z.unknown()),
});

export const columnProfileSchema = z.object({
  name: z.string(),
  index: z.number().int().nonnegative(),
  inferredType: inferredTypeSchema,
  typeConfidence: z.number().min(0).max(1),
  totalRows: z.number().int().nonnegative(),
  missingCount: z.number().int().nonnegative(),
  missingRate: z.number().min(0).max(1),
  missingTokens: z.array(z.string()),
  distinctCount: z.number().int().nonnegative(),
  sampleValues: z.array(z.string()),
  numeric: z
    .object({
      min: z.number(),
      max: z.number(),
      mean: z.number(),
      median: z.number(),
      stdDev: z.number(),
      p25: z.number(),
      p75: z.number(),
    })
    .optional(),
  categories: z
    .array(z.object({ value: z.string(), count: z.number().int().nonnegative(), rate: z.number().min(0).max(1) }))
    .optional(),
  dateFormat: z.string().optional(),
  unit: z
    .object({
      symbol: z.string(),
      quantity: z.string(),
      source: z.enum(["data-dictionary", "column-name", "value-heuristic"]),
      confidence: z.number().min(0).max(1),
    })
    .optional(),
  sensitivity: z.object({ level: sensitivityLevelSchema, reasons: z.array(z.string()) }),
  label: z.string().optional(),
  description: z.string().optional(),
});

export const datasetProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  fileName: z.string(),
  rowCount: z.number().int().nonnegative(),
  columnCount: z.number().int().nonnegative(),
  columns: z.array(columnProfileSchema),
  warnings: z.array(z.string()),
  profiledAt: z.string(),
});

export const mappingSuggestionSchema = z.object({
  id: z.string(),
  sourceColumn: z.string().nullable(),
  targetColumn: z.string().nullable(),
  unifiedName: z.string(),
  unifiedType: inferredTypeSchema,
  unifiedUnit: z.string().optional(),
  confidence: z.number().min(0).max(1),
  evidence: z.array(
    z.object({
      factor: z.enum([
        "name-similarity",
        "vocabulary-synonym",
        "type-agreement",
        "unit-compatibility",
        "value-overlap",
        "distribution-overlap",
        "dictionary-label",
      ]),
      score: z.number(),
      weight: z.number(),
      explanation: z.string(),
    }),
  ),
  rationale: z.string(),
  conflicts: z.array(
    z.object({
      code: conflictCodeSchema,
      severity: conflictSeveritySchema,
      message: z.string(),
      detail: z.string().optional(),
    }),
  ),
  transformation: z.array(transformationStepSchema),
  engine: z.string(),
  engineVersion: z.string(),
});

export const mappingDecisionSchema = z.object({
  suggestionId: z.string(),
  status: mappingStatusSchema,
  unifiedName: z.string(),
  unifiedUnit: z.string().optional(),
  transformation: z.array(transformationStepSchema),
  note: z.string().optional(),
  decidedAt: z.string(),
});

export const mappingRecordSchema = z.object({
  suggestion: mappingSuggestionSchema,
  decision: mappingDecisionSchema,
});

export const provenanceEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  actor: z.enum(["system", "reviewer"]),
  action: z.enum([
    "project-created",
    "dataset-profiled",
    "suggestions-generated",
    "mapping-approved",
    "mapping-rejected",
    "mapping-modified",
    "mapping-reset",
    "transformation-edited",
    "report-exported",
  ]),
  subject: z.string(),
  summary: z.string(),
  before: z.string().optional(),
  after: z.string().optional(),
  note: z.string().optional(),
});

export const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  isDemo: z.boolean(),
  source: datasetProfileSchema,
  target: datasetProfileSchema,
  mappings: z.array(mappingRecordSchema),
  provenance: z.array(provenanceEntrySchema),
});

export const persistedStateSchema = z.object({
  version: z.literal(1),
  projects: z.array(projectSchema),
});

export type PersistedState = z.infer<typeof persistedStateSchema>;

/**
 * Validates persisted state, discarding anything that no longer matches the
 * current shape rather than crashing the application on load.
 */
export function parsePersistedState(raw: unknown): PersistedState {
  const result = persistedStateSchema.safeParse(raw);
  if (result.success) return result.data;
  return { version: 1, projects: [] };
}

/** Collapses a Zod error into field-keyed messages for form display. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    errors[key] ??= issue.message;
  }
  return errors;
}
