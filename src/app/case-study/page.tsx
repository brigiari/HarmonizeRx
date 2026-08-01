import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { DemoLaunchButton } from "@/components/project/DemoLaunchButton";
import { ButtonLink } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Portfolio case study",
  description:
    "The product thinking behind HarmonizeRx: the problem, the users, the decisions, the success metrics, and the integration roadmap towards FHIR, OMOP, CDISC and terminology services.",
};

const USERS = [
  {
    role: "Research data manager",
    context: "Owns the pooled analysis dataset. Currently reconciles variables in a spreadsheet nobody else can read.",
    need: "A defensible record of what was mapped to what, and why — one they can hand to a statistician or an auditor without a two-hour conversation.",
  },
  {
    role: "Study statistician",
    context: "Inherits a harmonized dataset and has to state its provenance in a statistical analysis plan.",
    need: "To know which variables were pooled, which were dropped, and which conflicts were accepted rather than resolved.",
  },
  {
    role: "Data steward / DPO",
    context: "Reviews what leaves the secure environment.",
    need: "Early visibility of identifier and special-category risk, with the disclosure decision recorded next to the data decision.",
  },
  {
    role: "Consortium coordinator",
    context: "Runs harmonization across several contributing sites, repeatedly.",
    need: "Reproducibility — the same inputs producing the same recommendations, so review effort compounds instead of restarting.",
  },
];

const DECISIONS = [
  {
    decision: "Suggestions always arrive as pending",
    rationale:
      "The failure mode that matters is not a wrong suggestion — a reviewer catches those. It is a right-looking suggestion applied silently, which produces a dataset nobody audits. Making approval an explicit, attributed act costs a click and buys accountability.",
    tradeoff:
      "The demo therefore opens with zero coverage and visible work to do, which is less immediately impressive than a finished-looking schema. That is the correct trade.",
  },
  {
    decision: "A deterministic engine rather than a hosted model",
    rationale:
      "For a review tool, reproducibility is a feature: re-running a project a year later must give the same recommendations, and every score must decompose into evidence a human can dispute. A rule-based matcher does that natively, runs offline, costs nothing, and has no key to leak.",
    tradeoff:
      "It generalises worse than a language model on unfamiliar vocabulary. The mitigation is architectural, not algorithmic: the engine sits behind a service interface, so a model-backed implementation is a drop-in.",
  },
  {
    decision: "Confidence is decomposed, never presented as a bare number",
    rationale:
      "A single percentage invites either blind trust or blanket distrust. Showing the seven contributing factors with their weights and one-sentence explanations lets a reviewer disagree with a specific piece of evidence — which is a much cheaper conversation than disagreeing with a model.",
    tradeoff: "More screen space per mapping, and a review interface that cannot be reduced to a swipe.",
  },
  {
    decision: "Harmonize to a concept's canonical unit, not to the second dataset's",
    rationale:
      "Pooling towards whichever file was uploaded second makes the output depend on the order of operations. Mapping to a documented canonical unit per concept makes two independently harmonized cohorts compatible with each other.",
    tradeoff:
      "It requires maintaining a canonical-unit decision per concept, and reviewers must be able to override it — so the unit is editable on every mapping.",
  },
  {
    decision: "Conflicts are graded by consequence, not by type",
    rationale:
      "A unit mismatch that would corrupt the numbers is critical; a missingness gap that changes the analysis population is a warning; an identifier flag on a pseudonymous study ID is informational. Grading by consequence is what stops a register of forty findings from being ignored wholesale.",
    tradeoff:
      "Severity is a judgement encoded in the tool, and reasonable people will disagree with some of it. The detail text always states the reasoning so a reviewer can overrule it.",
  },
  {
    decision: "Local-only persistence",
    rationale:
      "A demonstration that asks for health data and posts it to a server is asking for trouble it does not need. Keeping everything in the browser tab makes the privacy claim simple and true, and removes accounts, hosting cost and a compliance surface from a portfolio project.",
    tradeoff:
      "No collaboration, no shareable project links, no cross-device access. A real deployment would need a backend — see the roadmap.",
  },
];

const METRICS = [
  {
    metric: "Median time to first reviewed mapping",
    why: "Measures whether the interface gets someone productive, rather than whether it looks complete.",
    target: "Under 2 minutes from opening a project.",
  },
  {
    metric: "Share of suggestions accepted unchanged",
    why: "The honest quality signal for the matcher. Too low means it is noise; suspiciously high may mean reviewers are rubber-stamping.",
    target: "60–85%, with modification rates tracked separately.",
  },
  {
    metric: "Critical conflicts closed with a written rationale",
    why: "The whole product thesis is that conflicts get addressed rather than clicked past.",
    target: "100% — enforced in the interface, not merely encouraged.",
  },
  {
    metric: "Re-derivation success rate",
    why: "Can a third party reproduce the harmonized dataset from the exported specification alone? If not, the export is documentation theatre.",
    target: "100% for approved mappings.",
  },
  {
    metric: "Identifier flags reviewed before export",
    why: "Disclosure risk should be handled at harmonization time, not discovered at publication time.",
    target: "Every flagged column has an explicit disposition.",
  },
];

const ROADMAP = [
  {
    phase: "Terminology services",
    body: "Replace the bundled concept list with live lookups against LOINC, SNOMED CT and the UMLS. Candidate mappings would carry a real concept code and a term-level confidence rather than a local vocabulary hit — and the code, not the label, would become the join key between studies.",
    unlocks: "Coverage of any clinical domain instead of the cardiovascular and demographic subset shipped here.",
  },
  {
    phase: "OMOP CDM as a harmonization target",
    body: "Rather than harmonizing two datasets to each other, map each to the OMOP Common Data Model — person, measurement, observation, condition_occurrence — with the concept vocabulary supplying standard concept IDs. The transformation specification already has the right shape to emit OMOP ETL stubs.",
    unlocks: "Compatibility with the OHDSI analytic ecosystem, and n-way rather than pairwise harmonization.",
  },
  {
    phase: "CDISC SDTM and Define-XML",
    body: "Emit the harmonization plan as a Define-XML dataset definition alongside the JSON bundle, with SDTM domain and variable assignments for regulated studies. Several concepts already carry their SDTM variable.",
    unlocks: "A path into regulated submission workflows, where the provenance log is a compliance asset rather than a nicety.",
  },
  {
    phase: "FHIR ingestion",
    body: "Accept FHIR Observation, Patient and Condition resources as an input alongside CSV, profiling coded values through their bound ValueSets. The profiler abstraction takes columns, so a FHIR reader would produce profiles the rest of the pipeline already understands.",
    unlocks: "Harmonizing an EHR extract against a study dataset — the case researchers ask for most often.",
  },
  {
    phase: "Model-assisted suggestions",
    body: "Implement the existing MappingSuggestionService against a hosted model for the long tail of variables no vocabulary covers, with the deterministic engine as the fallback and the arbiter. Only column metadata would leave the environment; raw rows never would.",
    unlocks: "Better recall on unfamiliar naming conventions, without changing what a reviewer sees or approves.",
  },
  {
    phase: "Collaboration and reuse",
    body: "A backend with project sharing, reviewer roles, and a mapping library so that a decision made once — `sbp_mmhg` maps to LOINC 8480-6 — is offered as prior art the next time either variable appears.",
    unlocks: "Review effort that compounds across studies instead of resetting with each one.",
  },
];

export default function CaseStudyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Portfolio case study"
        title="Designing a harmonization tool people will actually trust"
        lede="HarmonizeRx is a self-directed project exploring a question I find genuinely interesting: how do you build AI assistance into research data work without eroding the reviewer's judgement? This page covers the problem, the users, the decisions I made and what they cost, how I would measure success, and where it would go next."
        actions={
          <>
            <DemoLaunchButton variant="secondary" />
            <ButtonLink href="/how-it-works">Method &amp; limitations</ButtonLink>
          </>
        }
      />

      <PageBody className="max-w-5xl space-y-10">
        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">The problem</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardBody className="space-y-4 text-sm leading-relaxed text-ink-2">
                <p>
                  Combining cohorts is one of the highest-value things a research group can do and one of the
                  least supported. Two studies measure the same construct and record it as{" "}
                  <span className="font-mono text-ink">weight_lb</span> and{" "}
                  <span className="font-mono text-ink">weight_kg</span>; as{" "}
                  <span className="font-mono text-ink">M/F</span> and{" "}
                  <span className="font-mono text-ink">1/2</span>; as{" "}
                  <span className="font-mono text-ink">MM/DD/YYYY</span> and{" "}
                  <span className="font-mono text-ink">DD/MM/YYYY</span>. Someone reconciles all of it by hand,
                  usually in a spreadsheet, usually alone.
                </p>
                <p>
                  The mapping work is tedious but tractable. What actually breaks is the <em>record</em>: six
                  months later nobody can say why <span className="font-mono text-ink">glucose_mgdl</span> was
                  pooled with <span className="font-mono text-ink">fasting_glucose_mmol_l</span>, whether the
                  fasting-state difference was noticed, or which of the two molar conversion factors was used.
                  The dataset survives; the reasoning does not.
                </p>
                <p>
                  So the interesting product problem is not &ldquo;can a machine guess the mappings&rdquo; —
                  it largely can. It is: how do you get the machine&rsquo;s help without losing the human
                  reasoning that makes the result defensible?
                </p>
              </CardBody>
            </Card>
            <Callout tone="accent" title="The thesis">
              <p className="mt-1">
                Automation should compress the mechanical work — profiling, candidate generation, conflict
                detection — and expand the deliberate work: deciding, and recording why. A tool that inverts
                that produces datasets that are consistent and unaccountable.
              </p>
            </Callout>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Who it is for</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {USERS.map((user) => (
              <Card key={user.role}>
                <CardBody>
                  <h3 className="text-sm font-semibold text-ink">{user.role}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{user.context}</p>
                  <p className="mt-2 border-l-2 border-accent pl-3 text-sm leading-relaxed text-ink-2">
                    <span className="font-medium text-ink">Needs:</span> {user.need}
                  </p>
                </CardBody>
              </Card>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">The research workflow it maps onto</h2>
          <Card className="mt-4">
            <CardBody>
              <ol className="grid gap-4 md:grid-cols-3">
                {[
                  {
                    stage: "Before HarmonizeRx",
                    body: "Data-sharing agreements are signed, extracts are pulled, and each cohort arrives with whatever codebook the study happened to keep. Often only one side has one.",
                  },
                  {
                    stage: "Inside HarmonizeRx",
                    body: "Profile both extracts, review proposed mappings side by side, resolve unit, encoding and date conflicts, and record the disposition of every disclosure flag.",
                  },
                  {
                    stage: "After HarmonizeRx",
                    body: "The transformation specification is executed in the analysis environment; the report and provenance log go into the study documentation and the statistical analysis plan.",
                  },
                ].map((stage) => (
                  <li key={stage.stage}>
                    <p className="text-sm font-semibold text-ink">{stage.stage}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{stage.body}</p>
                  </li>
                ))}
              </ol>
              <p className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-ink-2">
                Note what this implies: HarmonizeRx never touches the analysis dataset. It produces a plan and
                a record. That boundary keeps the tool out of the validated-software conversation entirely, and
                it is why nothing here executes a transformation against your files.
              </p>
            </CardBody>
          </Card>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Product decisions, and what they cost</h2>
          <div className="mt-4 space-y-4">
            {DECISIONS.map((item) => (
              <Card key={item.decision}>
                <CardBody className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
                  <h3 className="text-sm font-semibold text-ink">{item.decision}</h3>
                  <div className="space-y-2">
                    <p className="text-sm leading-relaxed text-ink-2">{item.rationale}</p>
                    <p className="text-sm leading-relaxed text-ink-3">
                      <span className="font-medium">Trade-off:</span> {item.tradeoff}
                    </p>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">How I would measure success</h2>
          <p className="mt-1.5 max-w-3xl text-sm text-ink-2">
            Adoption metrics would flatter this product — anything that replaces a spreadsheet gets used. These
            measure whether it is doing the thing it claims to do.
          </p>
          <Card className="mt-4">
            <Table caption="Success metrics" >
              <Thead>
                <Tr>
                  <Th>Metric</Th>
                  <Th>Why it is the right thing to watch</Th>
                  <Th>Target</Th>
                </Tr>
              </Thead>
              <Tbody>
                {METRICS.map((metric) => (
                  <Tr key={metric.metric}>
                    <Td className="font-medium">{metric.metric}</Td>
                    <Td className="text-ink-2">{metric.why}</Td>
                    <Td className="text-ink-2">{metric.target}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </Card>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Where it goes next</h2>
          <p className="mt-1.5 max-w-3xl text-sm text-ink-2">
            Each step below is sequenced by what it unlocks, not by implementation difficulty. The architecture
            was built with these in mind: the profiler consumes columns rather than CSVs, and suggestion
            generation already sits behind an interface.
          </p>
          <ol className="mt-4 space-y-4">
            {ROADMAP.map((phase, index) => (
              <li key={phase.phase}>
                <Card>
                  <CardHeader
                    title={
                      <span className="flex items-baseline gap-2.5">
                        <span className="numeric text-xs font-semibold text-accent">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        {phase.phase}
                      </span>
                    }
                    level={3}
                  />
                  <CardBody>
                    <p className="text-sm leading-relaxed text-ink-2">{phase.body}</p>
                    <p className="mt-2 text-sm leading-relaxed text-ink-3">
                      <span className="font-medium">Unlocks:</span> {phase.unlocks}
                    </p>
                  </CardBody>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">What I would do differently</h2>
          <Card className="mt-4">
            <CardBody className="space-y-3 text-sm leading-relaxed text-ink-2">
              <p>
                <span className="font-medium text-ink">Greedy assignment is a shortcut.</span> It is easy to
                explain — the strongest available pair wins — but it is not globally optimal, and on a schema
                with several near-identical variables it can strand a good pairing behind a slightly better
                one. A Hungarian assignment would fix that at the cost of an explanation reviewers can follow.
                I chose explicability; I would revisit it with real user data.
              </p>
              <p>
                <span className="font-medium text-ink">One-to-one mappings are a modelling limit.</span> Real
                harmonization needs one-to-many (a composite blood-pressure string splitting into systolic and
                diastolic) and many-to-one (height and weight deriving BMI). The transformation step list could
                express it; the mapping record currently cannot.
              </p>
              <p>
                <span className="font-medium text-ink">Nothing here has met a real data manager yet.</span>{" "}
                Every conflict severity, every default and every threshold in this build is my judgement, not a
                validated one. The first thing I would do with this in front of users is watch which conflicts
                they consistently override, and move those thresholds.
              </p>
            </CardBody>
          </Card>
        </section>

        <Callout tone="caution" title="Scope reminder">
          HarmonizeRx is a demonstration built around synthetic data. It is a research-data tool, not clinical
          software, and it makes no compliance or validity claim about any dataset. See{" "}
          <Link href="/how-it-works" className="font-medium underline">
            how it works and limitations
          </Link>{" "}
          for the full statement.
        </Callout>
      </PageBody>
    </>
  );
}
