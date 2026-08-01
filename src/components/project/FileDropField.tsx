"use client";

import { useId, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { UPLOAD_LIMITS } from "@/domain/schemas";

export interface LoadedFile {
  name: string;
  size: number;
  text: string;
}

interface FileDropFieldProps {
  label: string;
  hint: string;
  value: LoadedFile | null;
  onChange: (file: LoadedFile | null) => void;
  error?: string;
  accept?: string;
  required?: boolean;
}

/**
 * A file picker that is also a drop target.
 *
 * The drop zone is a labelled `<input type="file">` rather than a div with click
 * handlers, so keyboard and screen-reader users get the native control for free
 * and drag-and-drop is the enhancement, not the only route.
 */
export function FileDropField({
  label,
  hint,
  value,
  onChange,
  error,
  accept = ".csv,.tsv,.txt,text/csv",
  required,
}: FileDropFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  async function accept_(file: File | undefined) {
    setReadError(null);
    if (!file) {
      onChange(null);
      return;
    }

    if (file.size > UPLOAD_LIMITS.maxFileBytes) {
      setReadError(
        `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB. This demo parses files in the browser tab, so the limit is ${UPLOAD_LIMITS.maxFileBytes / (1024 * 1024)} MB.`,
      );
      onChange(null);
      return;
    }

    try {
      const text = await file.text();
      if (text.trim() === "") {
        setReadError(`"${file.name}" is empty.`);
        onChange(null);
        return;
      }
      onChange({ name: file.name, size: file.size, text });
    } catch {
      setReadError(`"${file.name}" could not be read.`);
      onChange(null);
    }
  }

  const message = error ?? readError;

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required ? (
          <span className="ml-1 text-[var(--color-status-rejected)]" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      <p id={hintId} className="mt-1 text-xs text-ink-3">
        {hint}
      </p>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void accept_(event.dataTransfer.files[0]);
        }}
        className={cn(
          "mt-2 rounded-md border border-dashed px-4 py-5 text-center transition-colors",
          dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-card",
          message && "border-[var(--color-status-rejected)]",
        )}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept={accept}
          required={required && !value}
          aria-describedby={[hintId, message ? errorId : null].filter(Boolean).join(" ")}
          aria-invalid={message ? true : undefined}
          onChange={(event) => void accept_(event.target.files?.[0])}
          className="mx-auto block w-full max-w-sm text-sm text-ink-2 file:mr-3 file:rounded file:border file:border-line-strong file:bg-card-sunken file:px-3 file:py-1.5 file:text-sm file:text-ink hover:file:bg-card"
        />
        <p className="mt-2 text-xs text-ink-3">or drop a file here</p>
      </div>

      {value ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-2">
          <span aria-hidden="true" className="text-accent">
            ✓
          </span>
          <span className="font-mono">{value.name}</span>
          <span className="text-ink-3">{(value.size / 1024).toFixed(1)} KB</span>
          <button
            type="button"
            className="text-accent-strong underline hover:no-underline"
            onClick={() => {
              onChange(null);
              if (inputRef.current) inputRef.current.value = "";
            }}
          >
            Remove
          </button>
        </p>
      ) : null}

      {message ? (
        <p id={errorId} role="alert" className="mt-2 text-xs font-medium text-[var(--color-status-rejected)]">
          {message}
        </p>
      ) : null}
    </div>
  );
}
