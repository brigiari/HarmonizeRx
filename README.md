# HarmonizeRx

**An AI-assisted workspace for harmonizing healthcare-research datasets — designed so the reviewer stays in charge.**

HarmonizeRx compares two research datasets, profiles every column, proposes variable
mappings with the evidence behind each one, surfaces the conflicts that would corrupt a
pooled analysis, and produces a harmonization plan a reviewer can defend — including an
append-only record of every decision they made.

Runs entirely in the browser. No account, no server, no API keys, no paid services.

> **Research-data tooling, not clinical software.** HarmonizeRx is not a medical device and
> not clinical decision support. It makes no claim that a dataset is compliant, de-identified,
> clinically validated, or fit for any particular analysis. All bundled data is synthetic.
> See [Security & privacy](#security--privacy) and [Limitations](#limitations).

---

## Contents

- [The problem](#the-problem)
- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [Repository layout](#repository-layout)
- [The demo datasets](#the-demo-datasets)
- [How suggestions are generated](#how-suggestions-are-generated)
- [FAIR principles and common data elements](#fair-principles-and-common-data-elements)
- [Testing and quality](#testing-and-quality)
- [Security & privacy](#security--privacy)
- [Limitations](#limitations)
- [Responsible use](#responsible-use)
- [Roadmap](#roadmap)
- [License](#license)

---

## The problem

Combining cohorts is one of the highest-value things a research group can do, and one of the
least supported. Two studies measure the same construct and record it as `weight_lb` and
`weight_kg`; as `M`/`F` and `1`/`2`; as `MM/DD/YYYY` and `DD/MM/YYYY`; as `NA` and `-99` and
`.` and blank. Someone reconciles all of it by hand, usually in a spreadsheet, usually alone.

The mapping work is tedious but tractable. What actually breaks is the **record**. Six months
later nobody can say why `glucose_mgdl` was pooled with `fasting_glucose_mmol_l`, whether the
fasting-state difference was noticed, or which of the two molar conversion factors was used —
because mg/dL to mmol/L is a *different* conversion for glucose than for cholesterol, and
getting it wrong silently mis-scales every value.

So the product question is not "can a machine guess the mappings" — it largely can. It is:
**how do you get the machine's help without losing the human reasoning that makes the result
defensible?**

## What it does

1. **Profiles both datasets** — inferred type, missingness, units, value ranges, permissible
   values, date layout, and a disclosure screen for identifier and special-category risk.
   Numeric sentinels such as `-99` are detected and separated from real observations.
2. **Proposes variable mappings** — every source column scored against every target column
   from name similarity, a clinical vocabulary, type and unit compatibility, value overlap
   and distribution overlap.
3. **Explains every proposal** — the confidence score decomposes into named evidence factors,
   each with its own score, weight and one-sentence explanation.
4. **Detects conflicts** — unit, type, date-format, category-encoding, missing-value
   convention, missingness, range, precision and identifier risk, graded by consequence.
5. **Plans the transformation** — an ordered, executable step list with the conversion factors
   written out, previewed against real sample values by the same engine that will run it.
6. **Records the decision** — approve, modify or reject, each attributed in an append-only
   provenance log. Nothing unreviewed reaches the harmonized schema.
7. **Exports the bundle** — unified schema, transformation specification, harmonization
   report, mapping decisions and provenance log, as JSON or CSV.

### Design principles

| Principle | How it shows up |
|---|---|
| **Nothing is applied silently** | Every suggestion arrives `pending`. Approval is an explicit, attributed act. |
| **A score must be arguable** | Confidence is never a bare number; the seven evidence factors are always visible. |
| **Reproducible by default** | The suggestion engine is deterministic — the same inputs always produce the same recommendations and explanations. |
| **Honest about conflicts** | Approving a *critical* conflict unchanged requires a written rationale; the button is disabled until one is given. |
| **The plan is the behaviour** | The step list shown on screen is executed to produce the preview and exported verbatim, so the two cannot drift. |

## Screenshots

> Screenshots live in `docs/screenshots/`. To regenerate them, run `npm run dev`, click
> **Load demo project**, and capture the pages below.

| Page | File | Shows |
|---|---|---|
| Landing | `docs/screenshots/01-landing.png` | The problem framing and the demo entry point |
| Dataset profile | `docs/screenshots/02-profile.png` | Per-column types, units, missingness, sensitivity flags |
| Mapping workspace | `docs/screenshots/03-mappings.png` | Side-by-side review, confidence breakdown, conflicts, transformation preview |
| Quality & conflicts | `docs/screenshots/04-quality.png` | Coverage, conflict register, missingness and confidence charts |
| Export & provenance | `docs/screenshots/05-export.png` | Unified schema, transformation specification, decision log |

## Quick start

Requires Node.js 20.9 or later.

```bash
npm install
npm run dev          # http://localhost:3000
```

Click **Load demo project** on the landing page to explore the whole workflow without
uploading anything.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Unit and integration tests (Vitest) |
| `npm run test:coverage` | Coverage over the domain and service layers |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run check` | Typecheck, lint and test together |
| `node scripts/generate-demo-data.mjs` | Regenerate the synthetic demo datasets |

## Architecture

The application is layered so the harmonization logic can be tested, reused on a server, or
lifted into a different runtime without dragging React or the browser along with it.
Everything under `src/domain` is framework-free and side-effect free.

```mermaid
flowchart TB
    subgraph UI["UI layer — src/app, src/components"]
        Pages["Pages<br/>landing · dashboard · upload<br/>profile · mappings · quality · export"]
        Components["Reusable components<br/>Card · Table · Badge · Field · Callout"]
        Charts["Charts<br/>hand-built HTML/SVG, no chart library"]
    end

    subgraph State["State — src/store"]
        Store["Zustand project store<br/>localStorage persistence<br/>Zod-validated on read"]
    end

    subgraph Services["Service layer — src/services"]
        Interface["MappingSuggestionService<br/><i>interface</i>"]
        Deterministic["DeterministicSuggestionService<br/>offline · reproducible · shipped"]
        Llm["LlmSuggestionService<br/><i>unwired design placeholder</i>"]
    end

    subgraph Domain["Domain layer — src/domain (framework-free)"]
        direction TB
        Parse["csv/ — parsing and delimiter detection"]
        Profile["profiling/ — types · missingness · sensitivity"]
        Units["units/ — registry and analyte-scoped conversions"]
        Dates["dates/ — format detection and ISO normalisation"]
        Cats["categories/ — permissible-value vocabulary"]
        Match["matching/ — normalisation · vocabulary · scoring"]
        Conflicts["conflicts/ — graded conflict detection"]
        Transform["transform/ — plan building and execution"]
        Harmonize["harmonization/ — schema · spec · report"]
        Prov["provenance/ — append-only decision log"]
        Export["export/ — JSON and CSV bundles"]
    end

    Data["src/data/demo — synthetic datasets<br/>generated from a fixed seed"]

    Pages --> Components
    Pages --> Charts
    Pages --> Store
    Store --> Interface
    Store --> Domain
    Interface --> Deterministic
    Interface -. not enabled .-> Llm
    Deterministic --> Match
    Deterministic --> Conflicts
    Deterministic --> Transform
    Parse --> Profile
    Profile --> Units
    Profile --> Dates
    Match --> Cats
    Transform --> Units
    Transform --> Dates
    Transform --> Cats
    Harmonize --> Export
    Prov --> Export
    Data --> Store

    classDef domain fill:#e7f1ef,stroke:#0f766e,color:#12233f
    classDef service fill:#f0edfb,stroke:#6247c9,color:#12233f
    classDef ui fill:#fdfdfb,stroke:#cfcfc3,color:#12233f
    class Parse,Profile,Units,Dates,Cats,Match,Conflicts,Transform,Harmonize,Prov,Export domain
    class Interface,Deterministic,Llm service
    class Pages,Components,Charts ui
```

### Data flow for one harmonization

```mermaid
sequenceDiagram
    actor R as Reviewer
    participant UI as Mapping workspace
    participant S as SuggestionService
    participant D as Domain
    participant P as Provenance log

    R->>UI: Upload two CSVs (or load the demo)
    UI->>D: parseCsv, then profileCsv
    D-->>UI: DatasetProfile x2
    UI->>P: dataset-profiled x2
    UI->>S: suggest({ source, target })
    S->>D: matchColumns, detectConflicts, buildTransformation
    S-->>UI: MappingSuggestion[] (all pending)
    UI->>P: suggestions-generated (engine and version)

    loop for each mapping
        R->>UI: Read evidence, conflicts, preview
        alt Accept as proposed
            R->>UI: Approve (rationale required if critical)
        else Change the plan
            R->>UI: Edit unit, field name or steps, then save as modified
        else Not the same variable
            R->>UI: Reject
        end
        UI->>P: mapping-approved, -modified or -rejected (before and after)
    end

    R->>UI: Export
    UI->>D: buildUnifiedSchema, buildTransformationSpec, buildReport
    Note over D: approved and modified only —<br/>pending mappings are excluded
    UI->>P: report-exported
    D-->>R: JSON / CSV bundle
```

## Repository layout

```
src/
├── app/                      # Next.js App Router pages
│   ├── page.tsx              # Landing
│   ├── projects/             # Dashboard, upload flow, and the project workspace
│   ├── how-it-works/         # Method and limitations
│   └── case-study/           # Portfolio case study
├── components/
│   ├── ui/                   # Accessible primitives: Card, Table, Badge, Field, Button, Callout
│   ├── layout/               # Header, footer, page chrome
│   ├── charts/               # Chart frame, bar rows, project charts
│   └── project/              # Workspace features: profile table, mapping review, editors
├── domain/                   # Framework-free harmonization logic  <- the core
│   ├── csv/                  # Parser with delimiter detection and ragged-row recovery
│   ├── profiling/            # Type inference, missing-value analysis, sensitivity screening
│   ├── units/                # Unit registry and affine conversions
│   ├── dates/                # Date-format detection and ISO normalisation
│   ├── categories/           # Permissible-value concepts and alignment
│   ├── matching/             # Name normalisation, clinical vocabulary, scoring, assignment
│   ├── conflicts/            # Conflict detection, graded by consequence
│   ├── transform/            # Transformation plan building and execution
│   ├── harmonization/        # Unified schema, transformation spec, report
│   ├── provenance/           # Append-only decision log
│   ├── export/               # JSON and CSV bundles
│   ├── dictionary/           # Data-dictionary parsing (JSON and tabular codebooks)
│   ├── project/              # Project assembly
│   ├── schemas.ts            # Zod schemas for every trust boundary
│   └── types.ts              # Domain vocabulary
├── services/ai/              # The suggestion seam
│   ├── types.ts              # MappingSuggestionService interface
│   ├── deterministicSuggestionService.ts
│   └── llmSuggestionService.ts   # Unwired; documents the contract an integration must honour
├── data/demo/                # Generated synthetic datasets
├── store/                    # Zustand store with validated local persistence
└── lib/                      # Formatting and class-name helpers
scripts/generate-demo-data.mjs  # Fixed-seed generator for the demo datasets
```

Tests are colocated with the code they cover (`*.test.ts`).

## The demo datasets

Two fictional cardiovascular cohorts, 120 synthetic participants each, generated from a fixed
seed by `scripts/generate-demo-data.mjs`. Both render the *same* underlying participants in
their own house style, so the correct harmonization is knowable and the transformations can be
checked against ground truth.

| | NORTHSTAR-CV | MERIDIAN-HF |
|---|---|---|
| Sites | US | European |
| Anthropometry | `weight_lb`, `height_in` | `weight_kg`, `height_cm` |
| Laboratory | mg/dL | mmol/L |
| Dates | `MM/DD/YYYY` | `DD/MM/YYYY` |
| Missing values | `NA`, legacy `-99` sentinel | blank, SAS-style `.` |
| Sex | `M` / `F` | `1` / `2` |
| Smoking | `Never` / `Former` / `Current` | `0` / `1` / `2` |
| NYHA class | `1`–`4` | `I`–`IV` |
| Data dictionary | Supplied | **Not supplied** |
| Study-specific column | `study_arm` | `egfr_ml_min` |

The dictionary asymmetry is deliberate: it is the common case, and it exercises both the
dictionary-driven and the inference-driven profiling paths.

The engine pairs all 19 shared variables correctly and leaves both study-specific columns
unmapped. `src/services/ai/suggestionService.test.ts` asserts every pairing, every planted
conflict, and that the generated transformations produce the right values — including that
glucose uses the 18.016 molar factor while cholesterol uses 38.67.

## How suggestions are generated

Confidence is a weighted average over the evidence factors that *apply* to a pair,
renormalised so a categorical pairing is not penalised for having no numeric distribution.

| Factor | Weight | Measures |
|---|---|---|
| Name similarity | 0.28 | Token overlap after abbreviation expansion, with literal edit similarity as a floor |
| Research concept | 0.26 | Whether both names resolve to the same entry in the clinical vocabulary |
| Type agreement | 0.16 | Identical, reconcilable-with-a-cast, or incompatible |
| Dictionary label | 0.14 | Similarity of human labels, when both datasets supplied a dictionary |
| Value overlap | 0.12 | Share of permissible values that align after recoding |
| Unit compatibility | 0.10 | Same unit, same quantity (convertible), or different quantity |
| Distribution overlap | 0.08 | Overlap of the two observed numeric ranges |

A pair must score above 42% to be proposed at all; anything under 60% additionally carries a
low-confidence conflict. Assignment is greedy — the strongest available pair wins, then both
columns are consumed — which is easy to explain but not guaranteed globally optimal.

### The AI seam

Suggestions come from `DeterministicSuggestionService`, a rule-based engine that runs entirely
offline. Determinism is a feature here, not a limitation: a project re-opened a year later
gives the same recommendations, and every number decomposes into evidence a reviewer can check.

That engine sits behind the `MappingSuggestionService` interface. A model-backed implementation
could be dropped in without changing a line of the review interface, because the reviewable
structure — confidence, evidence, conflicts, proposed transformation, engine attribution — is
the contract, not the implementation. `llmSuggestionService.ts` documents what such an
integration would have to honour:

- **Metadata only.** Column names, types, units, ranges and category *labels* — never raw
  participant rows. `buildModelPayload` is unit-tested to prove it.
- **No silent application.** A model response is still a `pending` suggestion.
- **Attributed provenance.** `engine` and `engineVersion` are recorded on every suggestion.
- **Graceful degradation.** If the model is unavailable, the deterministic engine is the
  fallback, not an error state.

It is deliberately **not wired up**. This application calls no external model and needs no keys.

## FAIR principles and common data elements

HarmonizeRx is built around [FAIR](https://www.go-fair.org/fair-principles/) data practice:

- **Findable** — every harmonized field carries a stable name, a description, and a provenance
  reference back to the mapping that produced it. The export is a self-describing document.
- **Accessible** — plain JSON and CSV, no proprietary format and no service dependency.
  Anything HarmonizeRx writes can be read without HarmonizeRx.
- **Interoperable** — fields map to **common data elements** from established vocabularies
  rather than to names invented for this tool: CDISC SDTM variables (`USUBJID`, `AGE`, `SEX`,
  `RFSTDTC`, `SITEID`), LOINC codes (29463-7 body weight, 8480-6 systolic BP, 2093-3 total
  cholesterol, 4548-4 HbA1c), and SNOMED CT concepts (73211009 diabetes, 420816009 NYHA class).
- **Reusable** — the transformation specification and provenance log travel with the schema, so
  a third party can reconstruct exactly how the harmonized dataset was derived and judge
  whether it suits their question.

Each concept also defines a **canonical unit**, so a pair is harmonized to a documented
standard rather than to whichever dataset happened to be uploaded second — which is what makes
two independently harmonized cohorts compatible with each other.

The bundled vocabulary (`src/domain/matching/vocabulary.ts`) is small and explicit; it stands
in for the terminology services a production deployment would call. See the roadmap.

## Testing and quality

262 tests across parsing, profiling, unit conversion, date handling, category alignment,
matching, conflict detection, transformation building and execution, schema and report
generation, exports, the review interface, and end-to-end behaviour on the demo datasets.

```bash
npm run check     # typecheck + lint + test
```

Two suites carry most of the weight:

- **`src/services/ai/suggestionService.test.ts`** asserts that the two demo cohorts pair up
  correctly, that every planted conflict is found, and that applying the generated
  transformations produces the right numbers. Because both demo datasets derive from the same
  synthetic participants, a converted source value must equal the target's own recorded value —
  a real correctness check rather than a snapshot.
- **`src/components/project/MappingWorkspace.test.tsx`** covers the guarantees the product
  makes to a reviewer: suggestions arrive undecided, a critical conflict cannot be approved
  without a written rationale, rejecting never needs one, and every decision lands in the
  provenance log with a before and after.

CI runs typecheck, lint, tests and a production build on every push, and additionally
regenerates the demo datasets to confirm the fixed-seed generator is still byte-for-byte
deterministic.

Strict TypeScript throughout, including `noUncheckedIndexedAccess`.

## Security & privacy

**Everything stays in your browser.** Uploaded files are parsed in the browser tab and
persisted to `localStorage` under the key `harmonizerx.workspace.v1`. There is no backend, no
network request carrying your data, no analytics, no third-party script, and no API key.

- **Validation at trust boundaries.** Persisted state is validated against a Zod schema on
  every read. A stale or hand-edited entry degrades to an empty workspace rather than flowing
  into the domain logic. Upload size, row count and column count are bounded, since parsing
  happens on the main thread.
- **Disclosure screening is advisory.** HarmonizeRx flags likely direct identifiers,
  quasi-identifiers and special-category fields from column names, value shapes and
  cardinality. A flag is a reason to look; the absence of one is **not** clearance. It cannot
  see linkage risk across files, and it will miss an identifier hidden in a free-text column.
- **Pseudonymisation is documented, never executed.** When a direct identifier is detected, the
  plan records a pseudonymisation step — and the client-side engine deliberately refuses to run
  it. Surrogate keys must be minted in the controlled environment that holds the linkage table.
- **Clearing browser storage deletes your projects.** There is no backup and no recovery.
  Export anything you want to keep.

**Do not upload real patient data.** A browser is not an approved processing environment, and
this is a portfolio demonstration. Use synthetic or fully de-identified data.

To report a security issue, please open a GitHub issue — without including sensitive data in it.

## Limitations

These are the things HarmonizeRx **cannot** do. A harmonization tool that overstates its reach
is worse than none, because it produces confident output nobody audits.

- **It cannot tell you whether two variables mean the same thing.** Matching operates on names,
  types, units and distributions. Two columns can agree on all four and still measure different
  constructs — seated versus supine blood pressure, fasting versus random glucose, screening
  versus baseline visit. Only the protocol settles that, and the tool has never read it.
- **Ambiguous dates cannot be resolved from data alone.** When a column holds only days 1–12,
  `03/04/2021` is genuinely both March 4th and April 3rd. This is flagged as critical and not
  guessed.
- **The sensitivity screen is a prompt, not a control.** See above.
- **No compliance claim is made.** Nothing asserts that a dataset is de-identified, GDPR- or
  HIPAA-compliant, ethically approved, or fit for a given analysis.
- **The vocabulary is small.** Variables outside the bundled concept list fall back to name and
  value evidence and score lower — correctly, because the tool knows less about them.
- **Numeric sentinels are heuristic.** A value like `-99` is treated as missing only when it
  sits far outside the rest of the distribution and enough real observations exist to establish
  one.
- **Mappings are one-to-one.** Real harmonization also needs one-to-many (splitting a composite
  blood-pressure string) and many-to-one (deriving BMI from height and weight). The
  transformation step list could express it; the mapping record currently cannot.
- **Greedy assignment is a shortcut.** It is explicable but not globally optimal, and on a
  schema with several near-identical variables it can strand a good pairing behind a slightly
  better one.

## Responsible use

- HarmonizeRx supports data managers and research staff preparing datasets for analysis. It is
  **not a medical device**, **not clinical decision support**, and must not be used to inform
  the care of any individual.
- Every dataset bundled with this repository is **synthetic**. It describes fictional
  participants in fictional studies and contains no real patient information.
- **Human review is not optional.** Suggestions are never applied automatically, approval is
  attributed in the provenance log, and critical conflicts require a written rationale before
  they can be closed by approving a suggestion unchanged.
- AI assistance here is scoped to *proposing* and *explaining*. It does not decide, and it is
  not presented as an authority.

## Roadmap

| | Direction | Unlocks |
|---|---|---|
| 1 | **Terminology services** — live lookups against LOINC, SNOMED CT and the UMLS in place of the bundled concept list, so mappings carry a real concept code as the join key | Any clinical domain, not just the cardiovascular and demographic subset shipped here |
| 2 | **OMOP CDM as a target** — map each dataset to the Common Data Model rather than to each other, with standard concept IDs | The OHDSI analytic ecosystem; n-way rather than pairwise harmonization |
| 3 | **CDISC SDTM and Define-XML** — emit the plan as a Define-XML dataset definition with SDTM domain assignments | Regulated submission workflows, where the provenance log becomes a compliance asset |
| 4 | **FHIR ingestion** — accept Observation, Patient and Condition resources alongside CSV, profiling coded values through their bound ValueSets | Harmonizing an EHR extract against a study dataset |
| 5 | **Model-assisted suggestions** — implement the existing service interface against a hosted model for the long tail, with the deterministic engine as fallback and arbiter | Better recall on unfamiliar naming conventions, without changing what a reviewer approves |
| 6 | **Collaboration and reuse** — a backend with project sharing, reviewer roles, and a mapping library offering prior decisions as precedent | Review effort that compounds across studies instead of resetting |

Also wanted: one-to-many and many-to-one mappings, a Hungarian assignment option, Web Worker
profiling to lift the file-size ceiling, and validation of the conflict severities against how
real reviewers actually triage them.

## License

[MIT](LICENSE).

---

Built with Next.js, TypeScript, Tailwind CSS, Zod, Zustand and Vitest. Charts are hand-built
from HTML and SVG — no charting library.
