import type { DatasetProfile } from "@/domain/types";
import type { MappingSuggestionService, SuggestionRequest, SuggestionResponse } from "./types";

/**
 * Placeholder adapter showing where a hosted language model would attach.
 *
 * It is intentionally **not wired up**: HarmonizeRx runs with no paid services
 * and no API keys, and a portfolio demo should not pretend otherwise. What this
 * file does provide is the contract a real integration would have to honour —
 * the prompt payload, the redaction rules, and the requirement that the model
 * return the same reviewable structure as the deterministic engine.
 *
 * Design constraints any future implementation must keep:
 *
 * 1. **Metadata only.** Only column names, inferred types, units, ranges and
 *    category *labels* leave the browser. Raw participant rows never do.
 * 2. **No silent application.** A model response is a suggestion with the same
 *    `pending` status as any other; approval remains a human action.
 * 3. **Attributed provenance.** `engine` and `engineVersion` are recorded on
 *    every suggestion so a report can state exactly what produced it.
 * 4. **Graceful degradation.** If the model is unavailable, the deterministic
 *    engine is the fallback, not an error state.
 */

export interface LlmSuggestionConfig {
  endpoint: string;
  model: string;
  /** Supplied by the deployment, never bundled into the client. */
  apiKey?: string;
}

/** The redacted payload that would be sent to a model. */
export interface ModelPromptPayload {
  instruction: string;
  source: RedactedProfile;
  target: RedactedProfile;
  responseSchema: string;
}

interface RedactedProfile {
  name: string;
  rowCount: number;
  columns: {
    name: string;
    label?: string;
    type: string;
    unit?: string;
    missingRate: number;
    distinctCount: number;
    /** Category *labels* only — never counts tied to individuals. */
    categories?: string[];
    range?: { min: number; max: number };
  }[];
}

/**
 * Builds the model payload. Exported and unit-tested so the redaction guarantee
 * is verifiable rather than aspirational.
 */
export function buildModelPayload(request: SuggestionRequest): ModelPromptPayload {
  return {
    instruction:
      "You are assisting a data manager harmonizing two research datasets. For each plausible pairing of a source column with a target column, return a confidence score in [0,1], the evidence supporting it, any conflicts in units, types, date formats, category encodings or missing-value conventions, and a proposed transformation. Never assert clinical validity or regulatory compliance. If a pairing is uncertain, say so and lower the confidence.",
    source: redact(request.source),
    target: redact(request.target),
    responseSchema: "MappingSuggestion[] as defined in src/domain/types.ts",
  };
}

function redact(profile: DatasetProfile): RedactedProfile {
  return {
    name: profile.name,
    rowCount: profile.rowCount,
    columns: profile.columns.map((column) => ({
      name: column.name,
      label: column.label,
      type: column.inferredType,
      unit: column.unit?.symbol,
      missingRate: Number(column.missingRate.toFixed(4)),
      distinctCount: column.distinctCount,
      // Direct identifiers contribute their name and type only.
      categories:
        column.sensitivity.level === "direct-identifier"
          ? undefined
          : column.categories?.map((category) => category.value),
      range: column.numeric ? { min: column.numeric.min, max: column.numeric.max } : undefined,
    })),
  };
}

export class LlmSuggestionService implements MappingSuggestionService {
  readonly id = "harmonizerx.llm";
  readonly version = "0.0.0-unconfigured";
  readonly description =
    "Model-backed matcher. Not enabled in this build — the deterministic engine handles all suggestions.";
  readonly isRemote = true;

  constructor(private readonly config: LlmSuggestionConfig) {}

  async suggest(_request: SuggestionRequest): Promise<SuggestionResponse> {
    throw new Error(
      `LlmSuggestionService is a design placeholder and is not enabled. Configure an endpoint (${this.config.endpoint || "none set"}) and implement the request before use.`,
    );
  }
}
