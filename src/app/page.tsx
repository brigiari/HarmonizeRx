import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { DemoLaunchButton } from "@/components/project/DemoLaunchButton";

const STEPS = [
  {
    title: "Profile both datasets",
    body: "Every column is read for type, missingness, units, value ranges, permissible values, and identifier risk — including the sentinels, like -99, that quietly corrupt pooled summaries.",
  },
  {
    title: "Propose mappings with evidence",
    body: "Candidate pairings are scored from name similarity, a clinical vocabulary, type and unit compatibility, and value overlap. Every score decomposes into the evidence behind it.",
  },
  {
    title: "Review, resolve, record",
    body: "Nothing is applied until a person approves it. Each decision — including the ones that overrule a suggestion — lands in an append-only provenance log.",
  },
  {
    title: "Export the plan",
    body: "A unified schema, an executable transformation specification, a harmonization report and the full decision log, as JSON or CSV.",
  },
];

const MISMATCHES = [
  { a: "patient_age", b: "age_years", note: "Same concept, different house style" },
  { a: "biological_sex", b: "sex_at_birth", note: "M/F versus 1/2 encoding" },
  { a: "weight_lb", b: "weight_kg", note: "Needs a documented unit conversion" },
  { a: "enroll_dt", b: "randomization_date", note: "MM/DD/YYYY versus DD/MM/YYYY" },
  { a: "hdl_mgdl", b: "hdl_mmol_l", note: "Molar conversion, analyte-specific" },
];

export default function LandingPage() {
  return (
    <>
      <section className="border-b border-line bg-card">
        <div className="mx-auto max-w-[86rem] px-4 py-16 sm:px-6 lg:py-20">
          <div className="grid gap-12 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold tracking-widest text-accent-strong uppercase">
                Research data harmonization
              </p>
              <h1 className="mt-3 text-4xl leading-[1.12] font-semibold tracking-tight text-ink text-balance sm:text-5xl">
                Two datasets. The same variables. <span className="text-accent">None of the same names.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-2">
                Pooling cohorts means reconciling variables that describe the same thing in different names,
                units, date layouts, coding systems and missing-value conventions. That reconciliation is
                usually done in a spreadsheet, by hand, and it is rarely written down.
              </p>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-2">
                HarmonizeRx profiles both datasets, proposes variable mappings with the evidence behind each
                one, surfaces the conflicts that would corrupt a pooled analysis, and produces a
                harmonization plan a reviewer can defend — including a record of every decision they made.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <DemoLaunchButton />
                <ButtonLink href="/projects/new">Start from your own files</ButtonLink>
                <Link href="/how-it-works" className="text-sm text-accent-strong hover:underline">
                  How it works →
                </Link>
              </div>

              <p className="mt-6 text-xs text-ink-3">
                Runs entirely in your browser. No account, no server upload, no API keys.
              </p>
            </div>

            <Card className="overflow-hidden shadow-[0_1px_2px_rgba(18,35,63,0.04),0_8px_24px_-12px_rgba(18,35,63,0.15)]">
              <div className="flex items-center justify-between border-b border-line bg-card-sunken px-4 py-2.5">
                <p className="text-xs font-semibold tracking-wide text-ink-2 uppercase">Proposed mappings</p>
                <p className="text-[11px] text-ink-3">NORTHSTAR-CV ↔ MERIDIAN-HF</p>
              </div>
              <ul className="divide-y divide-line">
                {MISMATCHES.map((row) => (
                  <li key={row.a} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[13px]">
                      <span className="text-ink">{row.a}</span>
                      <span aria-hidden="true" className="text-accent">
                        ↔
                      </span>
                      <span className="text-ink">{row.b}</span>
                    </div>
                    <p className="mt-1 text-xs text-ink-3">{row.note}</p>
                  </li>
                ))}
              </ul>
              <div className="border-t border-line bg-card-sunken px-4 py-2.5 text-[11px] text-ink-3">
                Every suggestion arrives pending. A reviewer decides.
              </div>
            </Card>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[86rem] px-4 py-14 sm:px-6">
        <h2 className="text-xl font-semibold tracking-tight text-ink">The workflow</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step.title}>
              <Card className="h-full">
                <CardBody>
                  <span className="numeric text-xs font-semibold text-accent">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-2 text-sm font-semibold text-ink">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{step.body}</p>
                </CardBody>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-[86rem] px-4 pb-16 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardBody className="space-y-4">
              <h2 className="text-lg font-semibold tracking-tight text-ink">
                Built around explainability, not automation
              </h2>
              <p className="text-sm leading-relaxed text-ink-2">
                A harmonization tool that silently applies its own guesses is worse than no tool at all: it
                produces a dataset nobody can defend. HarmonizeRx is designed the other way round. Suggestions
                are generated by a deterministic, offline engine, so the same inputs always produce the same
                recommendations and the same explanations. Every proposal carries a confidence score that
                decomposes into named evidence — and every proposal starts as <em>pending</em>.
              </p>
              <p className="text-sm leading-relaxed text-ink-2">
                The suggestion engine sits behind a service interface. A hosted model could be connected
                without changing a line of the review interface, because the reviewable structure — evidence,
                conflicts, proposed transformation, provenance — is the contract, not the implementation.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link href="/how-it-works" className="text-sm font-medium text-accent-strong hover:underline">
                  Method and limitations →
                </Link>
                <span aria-hidden="true" className="text-ink-3">
                  ·
                </span>
                <Link href="/case-study" className="text-sm font-medium text-accent-strong hover:underline">
                  Product case study →
                </Link>
              </div>
            </CardBody>
          </Card>

          <div className="space-y-4">
            <Callout tone="accent" title="FAIR by construction">
              Harmonized fields carry the common data element they map to — CDISC SDTM, LOINC, SNOMED CT — so
              the output is interoperable and reusable, not just consistent.
            </Callout>
            <Callout tone="caution" title="Research use only">
              HarmonizeRx is not a clinical decision-support system. It does not validate a dataset, certify
              compliance, or judge fitness for analysis. Every bundled dataset is synthetic. Do not upload real
              patient data.
            </Callout>
          </div>
        </div>
      </section>
    </>
  );
}
