/**
 * Generates the two synthetic demonstration datasets bundled with HarmonizeRx.
 *
 * Run with `node scripts/generate-demo-data.mjs`. Output is written to
 * `src/data/demo/` as TypeScript modules so the demo project loads with no
 * network access and no file-system reads.
 *
 * Everything here is fabricated. The generator uses a fixed-seed PRNG, so the
 * datasets are byte-for-byte reproducible and contain no real participant data.
 *
 * The two studies are deliberately inconsistent with each other:
 *   - different variable names for the same concepts
 *   - imperial vs metric units, mg/dL vs mmol/L
 *   - MM/DD/YYYY vs DD/MM/YYYY dates
 *   - "NA"/-99 vs ""/"." missing-value conventions
 *   - M/F vs 1/2, Never/Former/Current vs 0/1/2, 1–4 vs I–IV category codes
 *   - one study-specific variable on each side that has no counterpart
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../src/data/demo");
const N_ROWS = 120;

// --- deterministic PRNG -----------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20260401);

const uniform = (min, max) => min + rand() * (max - min);
const int = (min, max) => Math.floor(uniform(min, max + 1));
const pick = (items) => items[Math.floor(rand() * items.length)];
const chance = (p) => rand() < p;

/** Box–Muller normal draw, clamped to a plausible range. */
function normal(mean, sd, min, max) {
  const u1 = Math.max(rand(), 1e-9);
  const u2 = rand();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.min(max, Math.max(min, mean + z * sd));
}

const round1 = (value) => Math.round(value * 10) / 10;
const round2 = (value) => Math.round(value * 100) / 100;

// --- shared participant model ----------------------------------------------

/**
 * Draws one fictional participant on a neutral internal scale. Each study then
 * renders the same underlying quantities in its own units and conventions.
 */
function drawParticipant() {
  const age = Math.round(normal(64, 11, 40, 89));
  const male = chance(0.58);
  const heightCm = round1(normal(male ? 174 : 161, 7.5, 145, 196));
  const bmi = normal(28.4, 4.6, 17.5, 46);
  const weightKg = round1((bmi * (heightCm / 100) ** 2));
  const sbp = Math.round(normal(133, 17, 88, 195));
  const dbp = Math.round(Math.min(sbp - 25, normal(79, 11, 48, 115)));
  const heartRate = Math.round(normal(74, 13, 42, 128));
  const totalCholMgdl = Math.round(normal(191, 39, 96, 330));
  const hdlMgdl = Math.round(normal(male ? 45 : 55, 12, 22, 96));
  const ldlMgdl = Math.round(Math.max(40, totalCholMgdl - hdlMgdl - normal(28, 9, 8, 60)));
  const diabetic = chance(0.27);
  const glucoseMgdl = Math.round(diabetic ? normal(146, 34, 95, 265) : normal(96, 11, 68, 132));
  const hba1c = round1(diabetic ? normal(7.6, 1.1, 6.0, 11.4) : normal(5.5, 0.4, 4.4, 6.3));
  const lvef = Math.round(normal(41, 12, 15, 68));
  const nyha = lvef < 30 ? pick([2, 3, 3, 4]) : lvef < 45 ? pick([1, 2, 2, 3]) : pick([1, 1, 2, 2]);
  const smoking = pick(["never", "never", "never", "former", "former", "current"]);
  const egfr = Math.round(normal(72, 22, 18, 128));

  return {
    age,
    male,
    heightCm,
    weightKg,
    sbp,
    dbp,
    heartRate,
    totalCholMgdl,
    hdlMgdl,
    ldlMgdl,
    diabetic,
    diabetesType: diabetic ? (chance(0.12) ? 1 : 2) : 0,
    glucoseMgdl,
    hba1c,
    lvef,
    nyha,
    smoking,
    egfr,
  };
}

// --- formatting helpers -----------------------------------------------------

const pad = (value, width) => String(value).padStart(width, "0");

function makeDate(startYear, spreadDays, offset) {
  const base = Date.UTC(startYear, 0, 1);
  const date = new Date(base + Math.floor(offset * spreadDays) * 86400000);
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
}

const usDate = ({ y, m, d }) => `${pad(m, 2)}/${pad(d, 2)}/${y}`;
const euDate = ({ y, m, d }) => `${pad(d, 2)}/${pad(m, 2)}/${y}`;

const MGDL_PER_MMOL_CHOL = 38.67;
const MGDL_PER_MMOL_GLUCOSE = 18.016;
const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

function toCsv(headers, rows) {
  return [headers.join(","), ...rows.map((row) => row.join(","))].join("\n") + "\n";
}

// --- study A: NORTHSTAR-CV (US sites, imperial, mg/dL) ----------------------

const NORTHSTAR_HEADERS = [
  "subject_id", "site_code", "enroll_dt", "patient_age", "biological_sex",
  "weight_lb", "height_in", "sbp_mmhg", "dbp_mmhg", "heart_rate",
  "total_chol_mgdl", "hdl_mgdl", "ldl_mgdl", "glucose_mgdl", "hba1c_pct",
  "smoking_status", "diabetes_flag", "nyha_class", "lvef_pct", "study_arm",
];

// Study A writes absent values as "NA", and uses the legacy -99 sentinel for age.
const naOr = (value, p = 0.05) => (chance(p) ? "NA" : value);

function buildNorthstar(participants) {
  const rows = participants.map((p, index) => [
    `NSC-${pad(index + 1, 4)}`,
    pick(["US-01", "US-02", "US-03", "US-04"]),
    usDate(makeDate(2023, 420, rand())),
    chance(0.03) ? "-99" : String(p.age),
    p.male ? "M" : "F",
    naOr(round1(p.weightKg / KG_PER_LB).toFixed(1), 0.04),
    round1(p.heightCm / CM_PER_IN).toFixed(1),
    String(p.sbp),
    String(p.dbp),
    naOr(String(p.heartRate), 0.07),
    String(p.totalCholMgdl),
    naOr(String(p.hdlMgdl), 0.09),
    String(p.ldlMgdl),
    String(p.glucoseMgdl),
    naOr(p.hba1c.toFixed(1), 0.06),
    p.smoking === "never" ? "Never" : p.smoking === "former" ? "Former" : "Current",
    p.diabetic ? "Y" : "N",
    String(p.nyha),
    chance(0.08) ? "NA" : String(p.lvef),
    pick(["A", "B"]),
  ]);

  return toCsv(NORTHSTAR_HEADERS, rows);
}

// --- study B: MERIDIAN-HF (EU sites, metric, mmol/L) ------------------------

const MERIDIAN_HEADERS = [
  "usubjid", "centre_id", "randomization_date", "age_years", "sex_at_birth",
  "weight_kg", "height_cm", "systolic_bp", "diastolic_bp", "pulse_bpm",
  "cholesterol_total_mmol_l", "hdl_mmol_l", "ldl_mmol_l", "fasting_glucose_mmol_l", "hba1c",
  "tobacco_use", "diabetes_type", "nyha", "ejection_fraction", "egfr_ml_min",
];

// Study B leaves cells blank, or writes the SAS-style "." for absent values.
const blankOr = (value, p = 0.05) => (chance(p) ? (chance(0.5) ? "" : ".") : value);

const NYHA_ROMAN = { 1: "I", 2: "II", 3: "III", 4: "IV" };

function buildMeridian(participants) {
  const rows = participants.map((p, index) => [
    `MER-${pad(index + 201, 4)}`,
    pick(["EU-11", "EU-12", "EU-13", "EU-14"]),
    euDate(makeDate(2022, 500, rand())),
    String(p.age),
    p.male ? "1" : "2",
    p.weightKg.toFixed(1),
    p.heightCm.toFixed(1),
    String(p.sbp),
    String(p.dbp),
    blankOr(String(p.heartRate), 0.04),
    round2(p.totalCholMgdl / MGDL_PER_MMOL_CHOL).toFixed(2),
    blankOr(round2(p.hdlMgdl / MGDL_PER_MMOL_CHOL).toFixed(2), 0.06),
    round2(p.ldlMgdl / MGDL_PER_MMOL_CHOL).toFixed(2),
    blankOr(round2(p.glucoseMgdl / MGDL_PER_MMOL_GLUCOSE).toFixed(2), 0.03),
    blankOr(p.hba1c.toFixed(1), 0.11),
    p.smoking === "never" ? "0" : p.smoking === "former" ? "1" : "2",
    String(p.diabetesType),
    NYHA_ROMAN[p.nyha],
    String(p.lvef),
    blankOr(String(p.egfr), 0.05),
  ]);

  return toCsv(MERIDIAN_HEADERS, rows);
}

// --- data dictionary (study A only, mirroring real-world asymmetry) ---------

const NORTHSTAR_DICTIONARY = {
  subject_id: { variable: "subject_id", label: "Subject identifier", type: "identifier", description: "Pseudonymous study identifier assigned at screening." },
  site_code: { variable: "site_code", label: "Enrolling site code", type: "categorical" },
  enroll_dt: { variable: "enroll_dt", label: "Enrollment date", type: "date", description: "Date of informed consent. Recorded as MM/DD/YYYY." },
  patient_age: { variable: "patient_age", label: "Age at enrollment", unit: "years", type: "integer", description: "Legacy extracts encode unknown age as -99." },
  biological_sex: { variable: "biological_sex", label: "Biological sex", type: "categorical", permissibleValues: { M: "Male", F: "Female" } },
  weight_lb: { variable: "weight_lb", label: "Body weight", unit: "lb", type: "decimal" },
  height_in: { variable: "height_in", label: "Body height", unit: "in", type: "decimal" },
  sbp_mmhg: { variable: "sbp_mmhg", label: "Systolic blood pressure", unit: "mmHg", type: "integer" },
  dbp_mmhg: { variable: "dbp_mmhg", label: "Diastolic blood pressure", unit: "mmHg", type: "integer" },
  heart_rate: { variable: "heart_rate", label: "Resting heart rate", unit: "bpm", type: "integer" },
  total_chol_mgdl: { variable: "total_chol_mgdl", label: "Total cholesterol", unit: "mg/dL", type: "integer" },
  hdl_mgdl: { variable: "hdl_mgdl", label: "HDL cholesterol", unit: "mg/dL", type: "integer" },
  ldl_mgdl: { variable: "ldl_mgdl", label: "LDL cholesterol", unit: "mg/dL", type: "integer" },
  glucose_mgdl: { variable: "glucose_mgdl", label: "Fasting plasma glucose", unit: "mg/dL", type: "integer" },
  hba1c_pct: { variable: "hba1c_pct", label: "Haemoglobin A1c", unit: "%", type: "decimal" },
  smoking_status: { variable: "smoking_status", label: "Smoking status", type: "categorical", permissibleValues: { Never: "Never smoked", Former: "Former smoker", Current: "Current smoker" } },
  diabetes_flag: { variable: "diabetes_flag", label: "Diabetes history", type: "boolean", permissibleValues: { Y: "Yes", N: "No" } },
  nyha_class: { variable: "nyha_class", label: "NYHA functional class", type: "categorical", permissibleValues: { 1: "Class I", 2: "Class II", 3: "Class III", 4: "Class IV" } },
  lvef_pct: { variable: "lvef_pct", label: "Left ventricular ejection fraction", unit: "%", type: "integer" },
  study_arm: { variable: "study_arm", label: "Randomized treatment arm", type: "categorical", description: "Study-specific variable with no counterpart in the comparison cohort." },
};

// --- emit -------------------------------------------------------------------

const participants = Array.from({ length: N_ROWS }, drawParticipant);
const northstarCsv = buildNorthstar(participants);
const meridianCsv = buildMeridian(participants);

const BANNER = `/**
 * GENERATED FILE — do not edit by hand.
 * Produced by scripts/generate-demo-data.mjs with a fixed random seed.
 *
 * This is entirely synthetic data describing fictional participants in a
 * fictional study. It contains no real patient information.
 */`;

mkdirSync(OUT_DIR, { recursive: true });

writeFileSync(
  resolve(OUT_DIR, "northstarCv.ts"),
  `${BANNER}\n\nexport const NORTHSTAR_CV_CSV = \`${northstarCsv.trimEnd()}\`;\n\nexport const NORTHSTAR_CV_DICTIONARY = ${JSON.stringify(NORTHSTAR_DICTIONARY, null, 2)} as const;\n`,
);

writeFileSync(
  resolve(OUT_DIR, "meridianHf.ts"),
  `${BANNER}\n\nexport const MERIDIAN_HF_CSV = \`${meridianCsv.trimEnd()}\`;\n`,
);

console.log(`Wrote ${N_ROWS} synthetic rows to ${OUT_DIR}`);
