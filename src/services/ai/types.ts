import type { DatasetProfile, MappingSuggestion } from "@/domain/types";

/**
 * The seam between HarmonizeRx and whatever produces mapping suggestions.
 *
 * The application only ever depends on this interface. The shipped
 * implementation is deterministic and runs entirely in the browser; a
 * model-backed implementation can be dropped in without any UI change, because
 * both must return the same reviewable structure — a confidence score, the
 * evidence behind it, the conflicts it detected, and a proposed transformation.
 */

export interface SuggestionRequest {
  source: DatasetProfile;
  target: DatasetProfile;
  /** Minimum confidence for a pairing to be proposed at all. */
  threshold?: number;
  /** Injected clock so suggestion output is reproducible in tests. */
  now?: string;
}

export interface SuggestionResponse {
  suggestions: MappingSuggestion[];
  engine: string;
  engineVersion: string;
  generatedAt: string;
  /** Free-text notes about how the suggestions were produced. */
  notes: string[];
}

export interface MappingSuggestionService {
  readonly id: string;
  readonly version: string;
  /** Human-readable description shown in the UI next to suggestions. */
  readonly description: string;
  /** True when the service reaches an external model. */
  readonly isRemote: boolean;
  suggest(request: SuggestionRequest): Promise<SuggestionResponse>;
}
