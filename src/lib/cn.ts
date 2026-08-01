/**
 * Minimal class-name joiner. Deliberately dependency-free — the components in
 * this project never need conditional-variant merging beyond this.
 */
export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}
