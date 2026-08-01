# Security & privacy

HarmonizeRx is a portfolio demonstration of a research-data harmonization workflow. This
document states plainly what it does with data, what protections exist, and — more
importantly — which protections do **not** exist.

## Reporting a vulnerability

Please open a GitHub issue describing the problem and how to reproduce it. Do not include real
data, credentials, or anything sensitive in the report. There is no bug bounty; this is a
personal project.

## Where your data goes

**Nowhere.** HarmonizeRx has no backend.

- Files you select are read with the browser's `File.text()` API and parsed in the tab.
- Parsed projects are persisted to `localStorage` under the key `harmonizerx.workspace.v1`.
- Exports are generated in-page as a `Blob` and downloaded directly.
- There is no telemetry, no analytics, no error reporting service, no third-party script, and
  no font, image or stylesheet fetched from another origin.
- The application makes **no outbound network requests carrying your data**, and holds no API
  keys or credentials of any kind.

The `LlmSuggestionService` in `src/services/ai/llmSuggestionService.ts` is a design placeholder
that throws if called. It is not wired into the application, and no code path reaches it.

## Do not upload real patient data

An ordinary browser tab is not an approved processing environment for identifiable health
information, regardless of the fact that the data does not leave it. `localStorage` is
unencrypted, readable by any script running on the same origin, and persists until explicitly
cleared.

Use synthetic or fully de-identified data. Every dataset bundled with this repository is
synthetic and describes fictional participants.

## What is actually protected

| Control | What it does |
|---|---|
| Schema validation on read | Persisted state is parsed with Zod (`src/domain/schemas.ts`) on every load. Anything that fails validation is discarded and the workspace opens empty rather than feeding malformed state into the domain logic. |
| Upload bounds | 5 MB per file, 50,000 rows, 300 columns. Parsing is synchronous and on the main thread; these bounds stop a large file from hanging the tab. |
| No `dangerouslySetInnerHTML` | Uploaded values, column names and dictionary labels are rendered as React text nodes throughout. There is no HTML injection path from file content. |
| No `eval` of user content | The transformation "specification" is data — an ordered list of typed step objects — interpreted by `applyTransformation`. Nothing from a file is ever executed as code. |
| Pseudonymisation is never executed | When a direct identifier is detected the plan records a pseudonymisation step, and the client-side engine deliberately refuses to run it. Surrogate keys must be minted where the linkage table lives, not in a browser. |
| Export bounds the disclosure | Exports contain column *metadata*, profile statistics and decisions — not the participant rows themselves. |

## What is not protected

Read this section before drawing any conclusion about safety.

- **No authentication, no authorisation, no audit trail beyond the app.** Anyone with access to
  the browser profile has access to every project in it.
- **`localStorage` is not encrypted.** Anything you load is stored in plain text on disk.
- **No data-retention policy.** Projects persist until you delete them or clear site data.
  Equally, clearing site data destroys them with no backup and no recovery.
- **The sensitivity screen is advisory and incomplete.** It infers risk from column names, value
  shapes and cardinality. It will flag `patient_age` and miss an identifier buried in a
  free-text `notes` column. It cannot see linkage risk across files or across the wider release.
  **A flag is a reason to look. The absence of a flag is not clearance.**
- **No compliance claim of any kind.** Nothing in this application asserts that a dataset is
  de-identified under HIPAA Safe Harbor or Expert Determination, that processing is lawful
  under the GDPR, that an ethics approval covers a given use, or that any output is fit for
  analysis. Those determinations belong to your data-protection officer, your ethics committee
  and your statistician.
- **Not clinical software.** HarmonizeRx is not a medical device and not clinical decision
  support. It must not be used to inform the care of any individual.

## Dependencies

The runtime dependency set is deliberately small: Next.js, React, Zod and Zustand. Charts are
hand-built from HTML and SVG rather than pulled from a charting library, and there is no
date library, no CSV library and no HTTP client. Fewer dependencies means less to audit and a
smaller supply-chain surface.

Run `npm audit` after installing to check the current advisory state.

## Design notes for anyone deploying this

If you were to take this beyond a demonstration, the boundary that matters is that
**HarmonizeRx never touches the analysis dataset**. It produces a plan and a record; the
transformation is executed elsewhere, in the environment that is already approved to hold the
data. Keeping that boundary is what lets the tool stay out of the validated-software
conversation entirely — and it is why nothing here executes a transformation against your
files.
