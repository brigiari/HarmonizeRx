import { DeterministicSuggestionService } from "./deterministicSuggestionService";
import type { MappingSuggestionService } from "./types";

export type { MappingSuggestionService, SuggestionRequest, SuggestionResponse } from "./types";
export { DeterministicSuggestionService, buildSuggestions, proposeUnifiedName } from "./deterministicSuggestionService";
export { LlmSuggestionService, buildModelPayload } from "./llmSuggestionService";

let instance: MappingSuggestionService | undefined;

/**
 * Single entry point the application uses to obtain a suggestion service.
 *
 * Swapping engines is a one-line change here; nothing in the UI knows which
 * implementation it is talking to.
 */
export function getSuggestionService(): MappingSuggestionService {
  instance ??= new DeterministicSuggestionService();
  return instance;
}

/** Test seam for injecting a stub engine. */
export function setSuggestionService(service: MappingSuggestionService | undefined): void {
  instance = service;
}
