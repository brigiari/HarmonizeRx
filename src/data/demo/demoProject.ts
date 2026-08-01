import type { DataDictionary, Project } from "@/domain/types";
import { createProject } from "@/domain/project/createProject";
import { MERIDIAN_HF_CSV } from "./meridianHf";
import { NORTHSTAR_CV_CSV, NORTHSTAR_CV_DICTIONARY } from "./northstarCv";

/**
 * The bundled demonstration project: two fictional cardiovascular cohorts that
 * disagree in every way real cohorts disagree.
 *
 * NORTHSTAR-CV ships with a data dictionary; MERIDIAN-HF does not. That
 * asymmetry is deliberate — it is the common case, and it lets the demo show
 * both the dictionary-driven and the inference-driven profiling paths.
 */

export const DEMO_PROJECT_ID = "demo-cardio-harmonization";

export const DEMO_SOURCE_NAME = "NORTHSTAR-CV (baseline)";
export const DEMO_TARGET_NAME = "MERIDIAN-HF (baseline)";

export const DEMO_DESCRIPTION =
  "Pooling baseline characteristics from two fictional cardiovascular cohorts. NORTHSTAR-CV was collected at US sites in imperial units with mg/dL laboratory results; MERIDIAN-HF was collected at European sites in metric units with mmol/L results. Both datasets are synthetic.";

/**
 * Differences planted in the demo data, surfaced in the UI so a reviewer knows
 * what the tool is expected to find.
 */
export const DEMO_PLANTED_DIFFERENCES = [
  "Variable names differ throughout (`patient_age` vs `age_years`, `biological_sex` vs `sex_at_birth`).",
  "Body weight is recorded in pounds vs kilograms, and height in inches vs centimetres.",
  "Lipids and glucose are reported in mg/dL vs mmol/L, which need different molar factors.",
  "Enrollment dates use MM/DD/YYYY vs DD/MM/YYYY — indistinguishable for the first twelve days of a month.",
  "Missing values are written as `NA` and the legacy `-99` sentinel vs blanks and the SAS-style `.`.",
  "Categories are encoded as M/F vs 1/2, Never/Former/Current vs 0/1/2, and 1–4 vs I–IV.",
  "Each cohort carries one study-specific variable with no counterpart (`study_arm`, `egfr_ml_min`).",
];

const DEMO_DICTIONARY = NORTHSTAR_CV_DICTIONARY as unknown as DataDictionary;

export function createDemoProject(now?: string): Project {
  return createProject({
    id: DEMO_PROJECT_ID,
    name: "Cardiovascular cohort harmonization",
    description: DEMO_DESCRIPTION,
    isDemo: true,
    now,
    source: {
      name: DEMO_SOURCE_NAME,
      fileName: "northstar_cv_baseline.csv",
      csv: NORTHSTAR_CV_CSV,
      dictionary: DEMO_DICTIONARY,
    },
    target: {
      name: DEMO_TARGET_NAME,
      fileName: "meridian_hf_baseline.csv",
      csv: MERIDIAN_HF_CSV,
    },
  });
}

export { MERIDIAN_HF_CSV, NORTHSTAR_CV_CSV, NORTHSTAR_CV_DICTIONARY };
