"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Route } from "next";
import type { DataDictionary } from "@/domain/types";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Callout } from "@/components/ui/Callout";
import { TextArea, TextInput } from "@/components/ui/Field";
import { FileDropField, type LoadedFile } from "@/components/project/FileDropField";
import { DemoLaunchButton } from "@/components/project/DemoLaunchButton";
import { useProjectStore } from "@/store/projectStore";
import { fieldErrors, newProjectSchema, UPLOAD_LIMITS } from "@/domain/schemas";
import { parseDataDictionary } from "@/domain/dictionary/parseDictionary";
import { parseCsv } from "@/domain/csv/parseCsv";

interface DatasetSlot {
  name: string;
  file: LoadedFile | null;
  dictionaryFile: LoadedFile | null;
  dictionary: DataDictionary | undefined;
  dictionaryMessages: string[];
}

const EMPTY_SLOT: DatasetSlot = {
  name: "",
  file: null,
  dictionaryFile: null,
  dictionary: undefined,
  dictionaryMessages: [],
};

export default function NewProjectPage() {
  const router = useRouter();
  const createFromUpload = useProjectStore((state) => state.createFromUpload);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState<DatasetSlot>({ ...EMPTY_SLOT });
  const [target, setTarget] = useState<DatasetSlot>({ ...EMPTY_SLOT });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});

    const parsed = newProjectSchema.safeParse({
      name,
      description,
      sourceName: source.name || source.file?.name || "",
      targetName: target.name || target.file?.name || "",
    });

    const problems: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);

    if (!source.file) problems.sourceFile = "Choose the first dataset.";
    if (!target.file) problems.targetFile = "Choose the second dataset.";

    // Reject files that parse to nothing usable before creating a project.
    for (const [key, slot] of [["sourceFile", source], ["targetFile", target]] as const) {
      if (!slot.file || problems[key]) continue;
      const table = parseCsv(slot.file.text);
      if (table.headers.length < 2) {
        problems[key] = `"${slot.file.name}" does not look tabular — fewer than two columns were found.`;
      } else if (table.rows.length === 0) {
        problems[key] = `"${slot.file.name}" has a header but no data rows.`;
      } else if (table.rows.length > UPLOAD_LIMITS.maxRows) {
        problems[key] = `"${slot.file.name}" has ${table.rows.length.toLocaleString("en-GB")} rows. This demo profiles up to ${UPLOAD_LIMITS.maxRows.toLocaleString("en-GB")}.`;
      } else if (table.headers.length > UPLOAD_LIMITS.maxColumns) {
        problems[key] = `"${slot.file.name}" has ${table.headers.length} columns. This demo profiles up to ${UPLOAD_LIMITS.maxColumns}.`;
      }
    }

    if (Object.keys(problems).length > 0) {
      setErrors(problems);
      return;
    }

    if (!parsed.success || !source.file || !target.file) return;

    setBusy(true);
    requestAnimationFrame(() => {
      try {
        const id = createFromUpload({
          name: parsed.data.name,
          description: parsed.data.description,
          source: {
            name: parsed.data.sourceName,
            fileName: source.file!.name,
            csv: source.file!.text,
            dictionary: source.dictionary,
          },
          target: {
            name: parsed.data.targetName,
            fileName: target.file!.name,
            csv: target.file!.text,
            dictionary: target.dictionary,
          },
        });
        router.push(`/projects/${id}` as Route);
      } catch (error) {
        setBusy(false);
        setErrors({
          _form: `The datasets could not be profiled: ${error instanceof Error ? error.message : "unknown error"}.`,
        });
      }
    });
  }

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: "Projects", href: "/projects" }, { label: "New project" }]}
        title="New harmonization project"
        lede="Upload two CSV files describing the same kind of participants. Data dictionaries are optional but improve unit detection and mapping confidence considerably."
        actions={<DemoLaunchButton variant="secondary" label="Use the demo instead" />}
      />

      <PageBody className="max-w-4xl">
        <Callout tone="caution" title="Use synthetic or de-identified data only">
          Files are parsed in this browser tab and stored in this browser&rsquo;s local storage. Nothing is
          uploaded to a server. Even so, this is a portfolio demonstration and not an approved environment for
          real participant data — do not use it for identifiable information.
        </Callout>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
          {errors._form ? (
            <Callout tone="critical" title="Could not create the project">
              {errors._form}
            </Callout>
          ) : null}

          <Card as="section">
            <CardHeader title="Project" description="How this harmonization effort will appear on your dashboard." />
            <CardBody className="space-y-5">
              <TextInput
                label="Project name"
                required
                value={name}
                error={errors.name}
                placeholder="Cardiovascular cohort harmonization"
                onChange={(event) => setName(event.target.value)}
              />
              <TextArea
                label="Description"
                rows={3}
                value={description}
                error={errors.description}
                hint="What are you pooling, and why? This text appears in the exported report."
                placeholder="Pooling baseline characteristics from two observational cohorts to build a shared analysis dataset."
                onChange={(event) => setDescription(event.target.value)}
              />
            </CardBody>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <DatasetFieldset
              legend="First dataset"
              slotLabel="source"
              slot={source}
              onChange={setSource}
              nameError={errors.sourceName}
              fileError={errors.sourceFile}
            />
            <DatasetFieldset
              legend="Second dataset"
              slotLabel="target"
              slot={target}
              onChange={setTarget}
              nameError={errors.targetName}
              fileError={errors.targetFile}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? "Profiling datasets…" : "Profile datasets and propose mappings"}
            </Button>
            <p className="text-xs text-ink-3">
              Profiling and matching run locally and usually take under a second.
            </p>
          </div>
        </form>
      </PageBody>
    </>
  );
}

interface DatasetFieldsetProps {
  legend: string;
  slotLabel: string;
  slot: DatasetSlot;
  onChange: (slot: DatasetSlot) => void;
  nameError?: string;
  fileError?: string;
}

function DatasetFieldset({ legend, slotLabel, slot, onChange, nameError, fileError }: DatasetFieldsetProps) {
  function handleDictionary(file: LoadedFile | null) {
    if (!file) {
      onChange({ ...slot, dictionaryFile: null, dictionary: undefined, dictionaryMessages: [] });
      return;
    }
    const result = parseDataDictionary(file.text, file.name);
    const count = Object.keys(result.dictionary).length;
    onChange({
      ...slot,
      dictionaryFile: file,
      dictionary: count > 0 ? result.dictionary : undefined,
      dictionaryMessages:
        count > 0
          ? [`${count} variable${count === 1 ? "" : "s"} read from the dictionary.`, ...result.warnings, ...result.errors]
          : [...result.errors, ...result.warnings],
    });
  }

  return (
    <Card as="section">
      <CardHeader title={legend} description="A CSV or TSV export, plus an optional codebook." />
      <CardBody className="space-y-5">
        <TextInput
          label="Dataset name"
          required
          value={slot.name}
          error={nameError}
          placeholder={slotLabel === "source" ? "NORTHSTAR-CV (baseline)" : "MERIDIAN-HF (baseline)"}
          onChange={(event) => onChange({ ...slot, name: event.target.value })}
        />

        <FileDropField
          label="Dataset file"
          required
          hint={`CSV, TSV or plain text, up to ${UPLOAD_LIMITS.maxFileBytes / (1024 * 1024)} MB.`}
          value={slot.file}
          error={fileError}
          onChange={(file) => onChange({ ...slot, file })}
        />

        <FileDropField
          label="Data dictionary (optional)"
          hint="JSON, or a codebook with variable / label / unit / type columns."
          accept=".csv,.tsv,.json,.txt,application/json,text/csv"
          value={slot.dictionaryFile}
          onChange={handleDictionary}
        />

        {slot.dictionaryMessages.length > 0 ? (
          <ul className="space-y-1 text-xs text-ink-3">
            {slot.dictionaryMessages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        ) : null}
      </CardBody>
    </Card>
  );
}
