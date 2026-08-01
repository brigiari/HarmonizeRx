import type { Metadata } from "next";
import Link from "next/link";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { MetaChip } from "@/components/ui/Badge";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/Table";
import { DemoLaunchButton } from "@/components/project/DemoLaunchButton";
import { CONCEPTS } from "@/domain/matching/vocabulary";
import { UNIT_DEFINITIONS } from "@/domain/units/unitRegistry";

export const metadata: Metadata = {
  title: "How it works & limitations",
  description:
    "How HarmonizeRx profiles datasets, scores candidate variable mappings, detects conflicts, and what it deliberately does not do.",
};

const PIPELINE = [
  {
    step: "Parse",
    body: "Delimiter detection, quoted-field handling, ragged-row recovery. Every irregularity becomes a warning rather than a silent correction.",
    caveat: "Files are parsed in the browser tab, so this demo caps input at 5 MB, 50,000 rows and 300 columns.",
  },
  {
    step: "Profile",
    body: "Per column: inferred type, distinct count, missingness, numeric distribution, permissible values, date layout, unit, and a disclosure screen.",
    caveat: "Types and units are inferred from names and values. A column named `value_2` with no dictionary entry will tell the profiler almost nothing.",
  },
  {
    step: "Match",
    body: "Every source column is scored against every target column. Names are normalised and expanded through a clinical vocabulary, then combined with type, unit, value-overlap and distribution evidence.",
    caveat: "Assignment is greedy: the strongest available pair wins, then both columns are consumed. This is easy to explain but is not guaranteed globally optimal.",
  },
  {
    step: "Detect conflicts",
    body: "Unit, type, date-format, category-encoding, missing-value-convention, missingness, range, precision and identifier-risk checks run on each pair.",
    caveat: "Only conflicts the profiler can see are reported. A protocol difference that leaves no trace in the data — a different measurement position, say — is invisible here.",
  },
  {
    step: "Plan",
    body: "An ordered, executable list of transformation steps that brings both columns onto a shared representation, with the conversion factors written out.",
    caveat: "The plan is data, not code. It is rendered for review and exported for execution elsewhere; nothing is applied to your files.",
  },
  {
    step: "Review",
    body: "A person approves, modifies or rejects each mapping. Only approved and modified mappings enter the unified schema.",
    caveat: "This step cannot be skipped or automated away. That is the design.",
  },
];

const LIMITATIONS = [
  {
    title: "It cannot tell you whether two variables mean the same thing",
    body: "Matching operates on names, types, units and value distributions. Two columns can agree on all four and still measure different constructs — seated versus supine blood pressure, fasting versus random glucose, a screening visit versus a baseline visit. Only the protocol can settle that, and the tool has never read it.",
  },
  {
    title: "Ambiguous dates cannot be resolved from the data alone",
    body: "When a column contains only days 1–12, `03/04/2021` is genuinely both March 4th and April 3rd. HarmonizeRx flags this as critical and refuses to guess. Ask the data provider.",
  },
  {
    title: "The sensitivity screen is a prompt, not a control",
    body: "Identifier flags come from column names, value shapes and cardinality. They will miss a direct identifier in a column called `notes`, and they cannot see linkage risk across files. A flag is a reason to look; the absence of one is not clearance.",
  },
  {
    title: "It makes no compliance claim",
    body: "Nothing here asserts that a dataset is de-identified, GDPR- or HIPAA-compliant, ethically approved, or fit for a particular analysis. Those determinations belong to your data-protection officer, your ethics committee and your statistician.",
  },
  {
    title: "The vocabulary is small and deliberately so",
    body: "The bundled concept list covers common cardiovascular and demographic variables. It stands in for the terminology services a production deployment would call. Variables outside it fall back to name and value evidence and will score lower — correctly, because the tool knows less about them.",
  },
  {
    title: "Numeric sentinels are detected heuristically",
    body: "A value like -99 is treated as missing only when it sits far outside the rest of the column's distribution and enough real observations exist to establish one. A legitimate -99 in a wide-ranging column will be kept; a sentinel in a tiny column may be missed.",
  },
];

export default function HowItWorksPage() {
  const conceptsWithUnits = CONCEPTS.filter((concept) => concept.canonicalUnit);
  const quantities = [...new Set(UNIT_DEFINITIONS.map((unit) => unit.quantity))];

  return (
    <>
      <PageHeader
        eyebrow="Method"
        title="How it works, and what it will not do"
        lede="HarmonizeRx proposes a harmonization and documents the reasoning. It does not certify a dataset, and it does not decide anything on your behalf. This page describes the pipeline honestly, including where it is weak."
        actions={<DemoLaunchButton variant="secondary" />}
      />

      <PageBody className="max-w-5xl space-y-8">
        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">The pipeline</h2>
          <ol className="mt-4 space-y-3">
            {PIPELINE.map((stage, index) => (
              <li key={stage.step}>
                <Card>
                  <CardBody className="grid gap-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
                    <div>
                      <span className="numeric text-xs font-semibold text-accent">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <p className="mt-0.5 text-sm font-semibold text-ink">{stage.step}</p>
                    </div>
                    <div>
                      <p className="text-sm leading-relaxed text-ink-2">{stage.body}</p>
                      <p className="mt-2 text-xs leading-relaxed text-ink-3">
                        <span className="font-medium">Constraint:</span> {stage.caveat}
                      </p>
                    </div>
                  </CardBody>
                </Card>
              </li>
            ))}
          </ol>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">How confidence is computed</h2>
          <Card className="mt-4">
            <CardBody className="space-y-4">
              <p className="text-sm leading-relaxed text-ink-2">
                Confidence is a weighted average over the evidence factors that <em>apply</em> to a given pair,
                renormalised so a pair with no numeric distribution is not penalised for lacking one. Each
                factor contributes a score in 0–1 and carries its own explanation, which is what the review
                interface displays.
              </p>
              <Table caption="Evidence factors and their weights">
                <Thead>
                  <Tr>
                    <Th>Factor</Th>
                    <Th numeric>Weight</Th>
                    <Th>What it measures</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {[
                    ["Name similarity", "0.28", "Token overlap after abbreviation expansion, plus literal edit similarity as a floor."],
                    ["Research concept", "0.26", "Whether both names resolve to the same entry in the clinical vocabulary."],
                    ["Type agreement", "0.16", "Identical types score full marks; reconcilable types score partial; incompatible types score near zero."],
                    ["Dictionary label", "0.14", "Similarity of the human labels, when both datasets supplied a dictionary."],
                    ["Value overlap", "0.12", "Share of permissible values that align after recoding, for categorical pairs."],
                    ["Unit compatibility", "0.10", "Same unit, same quantity (convertible), or different quantity."],
                    ["Distribution overlap", "0.08", "Overlap of the two observed numeric ranges, before conversion."],
                  ].map(([factor, weight, meaning]) => (
                    <Tr key={factor}>
                      <Td className="font-medium">{factor}</Td>
                      <Td numeric>{weight}</Td>
                      <Td className="text-ink-2">{meaning}</Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
              <Callout tone="note">
                A pair must score above 42% to be proposed at all. Anything under 60% additionally carries a
                low-confidence conflict, because a weakly supported pairing needs a closer reading, not a
                faster approval.
              </Callout>
            </CardBody>
          </Card>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            FAIR principles and common data elements
          </h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Where FAIR shows up in the product" level={3} />
              <CardBody>
                <dl className="space-y-3 text-sm">
                  {[
                    [
                      "Findable",
                      "Every harmonized field carries a stable name, a description, and a provenance reference back to the mapping that produced it. The exported bundle is a self-describing document, not a loose spreadsheet.",
                    ],
                    [
                      "Accessible",
                      "Exports are plain JSON and CSV with no proprietary format and no service dependency. Anything HarmonizeRx writes can be read without HarmonizeRx.",
                    ],
                    [
                      "Interoperable",
                      "Fields are mapped to common data elements from established vocabularies — CDISC SDTM variables, LOINC codes, SNOMED CT concepts — rather than to names invented for this tool.",
                    ],
                    [
                      "Reusable",
                      "The transformation specification and the provenance log travel with the schema, so a third party can reconstruct exactly how the harmonized dataset was derived and judge whether it suits their question.",
                    ],
                  ].map(([term, meaning]) => (
                    <div key={term}>
                      <dt className="font-semibold text-ink">{term}</dt>
                      <dd className="mt-0.5 leading-relaxed text-ink-2">{meaning}</dd>
                    </div>
                  ))}
                </dl>
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Bundled common data elements"
                description={`${CONCEPTS.length} concepts, each mapped to a standard element.`}
                level={3}
              />
              <div className="max-h-[26rem] overflow-y-auto">
                <Table caption="Research concepts and the common data elements they map to">
                  <Thead>
                    <Tr>
                      <Th>Concept</Th>
                      <Th>Harmonized field</Th>
                      <Th>Common data element</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {CONCEPTS.map((concept) => (
                      <Tr key={concept.id}>
                        <Td className="text-xs">{concept.label}</Td>
                        <Td className="font-mono text-xs text-ink-2">
                          {concept.unifiedName}
                          {concept.canonicalUnit ? (
                            <span className="ml-1 text-ink-3">({concept.canonicalUnit})</span>
                          ) : null}
                        </Td>
                        <Td className="text-xs text-ink-2">{concept.commonDataElement ?? "—"}</Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </div>
            </Card>
          </div>
          <p className="mt-3 text-xs text-ink-3">
            {conceptsWithUnits.length} of these concepts define a canonical unit, so a pair is harmonized to a
            documented standard rather than to whichever dataset was uploaded second. The unit registry covers{" "}
            {quantities.length} quantities: {quantities.join(", ")}. Concentrations are scoped by analyte,
            because mg/dL to mmol/L uses a different molar factor for glucose than for cholesterol.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Where the AI sits</h2>
          <Card className="mt-4">
            <CardBody className="space-y-4">
              <p className="text-sm leading-relaxed text-ink-2">
                Suggestions come from a deterministic, rule-based engine that runs entirely in your browser.
                The same inputs always produce the same suggestions, the same scores and the same
                explanations — so a project re-opened a year later gives the same recommendations, and every
                number decomposes into evidence you can check.
              </p>
              <p className="text-sm leading-relaxed text-ink-2">
                That engine sits behind a service interface,{" "}
                <MetaChip>MappingSuggestionService</MetaChip>. A hosted model could implement the same
                interface without any change to the review interface, because the reviewable structure —
                confidence, evidence, conflicts, proposed transformation, engine attribution — is the contract.
                The repository includes an unwired adapter that documents what such an integration would have
                to honour: metadata only ever leaves the browser, never raw participant rows; a model response
                is still a <em>pending</em> suggestion; and the engine identity is recorded on every suggestion
                so a report can state exactly what produced it.
              </p>
              <Callout tone="accent" title="No API keys, no paid services">
                Nothing in this application calls an external model. The adapter is a design artefact showing
                where one would attach, not a disabled feature.
              </Callout>
            </CardBody>
          </Card>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Limitations</h2>
          <p className="mt-1.5 max-w-3xl text-sm text-ink-2">
            A harmonization tool that overstates its reach is worse than none, because it produces confident
            output nobody audits. These are the things HarmonizeRx cannot do.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {LIMITATIONS.map((limitation) => (
              <Card key={limitation.title}>
                <CardBody>
                  <h3 className="text-sm font-semibold text-ink">{limitation.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{limitation.body}</p>
                </CardBody>
              </Card>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Responsible use</h2>
          <div className="mt-4 space-y-4">
            <Callout tone="critical" title="Research data tooling — not clinical software">
              HarmonizeRx supports data managers and research staff preparing datasets for analysis. It is not
              a medical device, not clinical decision support, and must not be used to inform the care of any
              individual. No output should be read as a clinical judgement.
            </Callout>
            <Callout tone="caution" title="Do not upload real patient data">
              This is a portfolio demonstration running in an ordinary browser. Uploaded files are parsed
              locally and held in this browser&rsquo;s local storage — they are never sent to a server — but a
              browser is not an approved processing environment. Use synthetic or fully de-identified data.
            </Callout>
            <Callout tone="note" title="Human review is not optional">
              Suggestions are never applied automatically. Approving a mapping is an explicit act, it is
              attributed in the provenance log, and critical conflicts require a written rationale before they
              can be closed by approving a suggestion unchanged.
            </Callout>
          </div>
        </section>

        <p className="text-sm text-ink-2">
          For the product reasoning behind these decisions — target users, success metrics, and how this would
          integrate with FHIR, OMOP, CDISC and terminology services — see the{" "}
          <Link href="/case-study" className="font-medium text-accent-strong hover:underline">
            portfolio case study
          </Link>
          .
        </p>
      </PageBody>
    </>
  );
}
