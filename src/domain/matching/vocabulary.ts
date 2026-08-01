/**
 * A compact clinical-research vocabulary used to expand abbreviated column
 * names before they are compared.
 *
 * This stands in for the terminology services a production deployment would
 * call (LOINC, SNOMED CT, the OMOP concept tables). Keeping it as plain data
 * means the matcher stays deterministic and offline, and swapping in a real
 * service later only changes how these tokens are produced.
 */

/** Token-level expansions, e.g. `sbp` -> `systolic blood pressure`. */
export const TOKEN_SYNONYMS: Record<string, string[]> = {
  pt: ["patient"],
  subj: ["subject"],
  subjid: ["subject", "identifier"],
  usubjid: ["subject", "identifier"],
  pid: ["patient", "identifier"],
  id: ["identifier"],
  no: ["number"],
  num: ["number"],
  nbr: ["number"],
  dob: ["date", "birth"],
  birthdate: ["date", "birth"],
  yrs: ["years"],
  yr: ["years"],
  age: ["age"],
  sex: ["sex"],
  gender: ["sex"],
  bio: ["biological"],
  wt: ["weight"],
  ht: ["height"],
  bmi: ["body", "mass", "index"],
  bp: ["blood", "pressure"],
  sbp: ["systolic", "blood", "pressure"],
  dbp: ["diastolic", "blood", "pressure"],
  sys: ["systolic"],
  dia: ["diastolic"],
  syst: ["systolic"],
  diast: ["diastolic"],
  hr: ["heart", "rate"],
  pulse: ["heart", "rate"],
  ecg: ["electrocardiogram"],
  ekg: ["electrocardiogram"],
  lvef: ["left", "ventricular", "ejection", "fraction"],
  ef: ["ejection", "fraction"],
  chol: ["cholesterol"],
  tc: ["total", "cholesterol"],
  hdl: ["high", "density", "lipoprotein", "cholesterol"],
  ldl: ["low", "density", "lipoprotein", "cholesterol"],
  tg: ["triglycerides"],
  trig: ["triglycerides"],
  glu: ["glucose"],
  gluc: ["glucose"],
  fbg: ["fasting", "blood", "glucose"],
  hba1c: ["haemoglobin", "a1c"],
  a1c: ["haemoglobin", "a1c"],
  dm: ["diabetes"],
  diab: ["diabetes"],
  // Listed explicitly so the conservative de-pluraliser never rewrites them.
  diabetes: ["diabetes"],
  triglycerides: ["triglycerides"],
  centre: ["site"],
  center: ["site"],
  htn: ["hypertension"],
  hx: ["history"],
  smk: ["smoking"],
  smoke: ["smoking"],
  tob: ["tobacco", "smoking"],
  nyha: ["nyha", "functional", "class"],
  fu: ["follow", "up"],
  visit: ["visit"],
  dt: ["date"],
  date: ["date"],
  enroll: ["enrollment"],
  enrol: ["enrollment"],
  rand: ["randomization"],
  meds: ["medication"],
  med: ["medication"],
  rx: ["medication"],
  stat: ["status"],
  flg: ["flag"],
  ind: ["indicator"],
  cat: ["category"],
  grp: ["group"],
  bl: ["baseline"],
  base: ["baseline"],
  scr: ["screening"],
  egfr: ["estimated", "glomerular", "filtration", "rate"],
  crea: ["creatinine"],
  creat: ["creatinine"],
  bsa: ["body", "surface", "area"],
  race: ["race"],
  eth: ["ethnicity"],
  country: ["country"],
  site: ["site"],
};

/** Tokens carrying only unit or formatting information, not meaning. */
export const UNIT_TOKENS = new Set([
  "kg", "kgs", "lb", "lbs", "g", "cm", "mm", "in", "inch", "inches", "ft", "m",
  "mmhg", "kpa", "bpm", "mgdl", "mmoll", "pct", "percent", "degc", "degf",
  "years", "year", "yrs", "months", "month", "days", "day", "units", "unit",
  // Fragments left behind when a compound unit is split on punctuation,
  // e.g. `hdl_mmol_l` or `egfr_ml_min`.
  "mg", "dl", "mmol", "umol", "ml", "l", "min",
]);

/** Tokens that add no discriminating meaning to a variable name. */
export const STOP_TOKENS = new Set(["the", "of", "a", "an", "value", "val", "var", "field", "column", "data"]);

/**
 * Concept groups. Two columns whose expanded tokens land in the same group are
 * strong candidates even when their names share few characters
 * (`biological_sex` vs `sex_at_birth`).
 */
export interface ConceptDefinition {
  id: string;
  label: string;
  /** Every token must be present in the expanded name for the concept to fire. */
  required: string[][];
  /**
   * Preferred name in the harmonized output schema. Names are deliberately
   * unit-free — the unit lives in the schema's `unit` field, so changing the
   * canonical unit never leaves a stale unit baked into a field name.
   */
  unifiedName: string;
  /** Unit the harmonized field is expressed in, when the concept has one. */
  canonicalUnit?: string;
  /** Matching CDISC/OMOP-style common data element, for reviewer context. */
  commonDataElement?: string;
}

export const CONCEPTS: ConceptDefinition[] = [
  { id: "subject-id", label: "Subject identifier", required: [["subject", "patient", "participant", "record"], ["identifier", "number"]], unifiedName: "subject_id", commonDataElement: "CDISC SDTM USUBJID" },
  { id: "age", label: "Age", required: [["age"]], unifiedName: "age", canonicalUnit: "years", commonDataElement: "CDISC SDTM AGE" },
  { id: "sex", label: "Biological sex", required: [["sex"]], unifiedName: "sex", commonDataElement: "CDISC SDTM SEX" },
  { id: "birth-date", label: "Date of birth", required: [["birth"], ["date"]], unifiedName: "birth_date", commonDataElement: "CDISC SDTM BRTHDTC" },
  { id: "weight", label: "Body weight", required: [["weight"]], unifiedName: "weight", canonicalUnit: "kg", commonDataElement: "LOINC 29463-7" },
  { id: "height", label: "Body height", required: [["height", "stature"]], unifiedName: "height", canonicalUnit: "cm", commonDataElement: "LOINC 8302-2" },
  { id: "bmi", label: "Body mass index", required: [["body"], ["mass"], ["index"]], unifiedName: "bmi", canonicalUnit: "kg/m2", commonDataElement: "LOINC 39156-5" },
  { id: "sbp", label: "Systolic blood pressure", required: [["systolic"]], unifiedName: "systolic_bp", canonicalUnit: "mmHg", commonDataElement: "LOINC 8480-6" },
  { id: "dbp", label: "Diastolic blood pressure", required: [["diastolic"]], unifiedName: "diastolic_bp", canonicalUnit: "mmHg", commonDataElement: "LOINC 8462-4" },
  { id: "heart-rate", label: "Heart rate", required: [["heart"], ["rate"]], unifiedName: "heart_rate", canonicalUnit: "bpm", commonDataElement: "LOINC 8867-4" },
  { id: "total-cholesterol", label: "Total cholesterol", required: [["total"], ["cholesterol"]], unifiedName: "total_cholesterol", canonicalUnit: "mg/dL", commonDataElement: "LOINC 2093-3" },
  { id: "hdl", label: "HDL cholesterol", required: [["high", "hdl"], ["cholesterol", "lipoprotein"]], unifiedName: "hdl_cholesterol", canonicalUnit: "mg/dL", commonDataElement: "LOINC 2085-9" },
  { id: "ldl", label: "LDL cholesterol", required: [["low", "ldl"], ["cholesterol", "lipoprotein"]], unifiedName: "ldl_cholesterol", canonicalUnit: "mg/dL", commonDataElement: "LOINC 2089-1" },
  { id: "triglycerides", label: "Triglycerides", required: [["triglycerides"]], unifiedName: "triglycerides", canonicalUnit: "mg/dL", commonDataElement: "LOINC 2571-8" },
  { id: "glucose", label: "Blood glucose", required: [["glucose"]], unifiedName: "glucose", canonicalUnit: "mg/dL[glucose]", commonDataElement: "LOINC 2345-7" },
  { id: "hba1c", label: "Haemoglobin A1c", required: [["haemoglobin"], ["a1c"]], unifiedName: "hba1c", canonicalUnit: "%", commonDataElement: "LOINC 4548-4" },
  { id: "smoking", label: "Smoking status", required: [["smoking", "tobacco"]], unifiedName: "smoking_status", commonDataElement: "LOINC 72166-2" },
  { id: "diabetes", label: "Diabetes status", required: [["diabetes"]], unifiedName: "diabetes_status", commonDataElement: "SNOMED CT 73211009" },
  { id: "hypertension", label: "Hypertension history", required: [["hypertension"]], unifiedName: "hypertension_history", commonDataElement: "SNOMED CT 38341003" },
  { id: "lvef", label: "Left ventricular ejection fraction", required: [["ejection"], ["fraction"]], unifiedName: "lvef", canonicalUnit: "%", commonDataElement: "LOINC 10230-1" },
  { id: "egfr", label: "Estimated glomerular filtration rate", required: [["glomerular"], ["filtration"]], unifiedName: "egfr", commonDataElement: "LOINC 33914-3" },
  { id: "creatinine", label: "Serum creatinine", required: [["creatinine"]], unifiedName: "creatinine", commonDataElement: "LOINC 2160-0" },
  { id: "nyha", label: "NYHA functional class", required: [["nyha"]], unifiedName: "nyha_class", commonDataElement: "SNOMED CT 420816009" },
  { id: "enrollment-date", label: "Enrollment date", required: [["enrollment", "randomization"], ["date"]], unifiedName: "enrollment_date", commonDataElement: "CDISC SDTM RFSTDTC" },
  { id: "visit-date", label: "Visit date", required: [["visit"], ["date"]], unifiedName: "visit_date", commonDataElement: "CDISC SDTM VISITDTC" },
  { id: "site", label: "Study site", required: [["site"]], unifiedName: "site_id", commonDataElement: "CDISC SDTM SITEID" },
  { id: "race", label: "Race", required: [["race"]], unifiedName: "race", commonDataElement: "CDISC SDTM RACE" },
  { id: "ethnicity", label: "Ethnicity", required: [["ethnicity"]], unifiedName: "ethnicity", commonDataElement: "CDISC SDTM ETHNIC" },
];

/**
 * Returns every concept whose required token groups are all satisfied.
 * A name may match more than one concept (`total cholesterol` matches both
 * `total-cholesterol` and, weakly, nothing else) — callers take the most
 * specific match, which is the one with the most required groups.
 */
export function matchConcepts(tokens: readonly string[]): ConceptDefinition[] {
  const set = new Set(tokens);
  return CONCEPTS.filter((concept) =>
    concept.required.every((group) => group.some((token) => set.has(token))),
  ).sort((a, b) => b.required.length - a.required.length);
}

export function bestConcept(tokens: readonly string[]): ConceptDefinition | undefined {
  return matchConcepts(tokens)[0];
}
