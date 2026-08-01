import type { ReactNode } from "react";
import type { ConflictSeverity, MappingStatus, SensitivityLevel } from "@/domain/types";
import { cn } from "@/lib/cn";

/**
 * Status is never communicated by colour alone.
 *
 * Approved-green and rejected-red sit close together under deuteranopia, so
 * every badge carries a glyph and a word as well as its colour. The glyph is
 * decorative (`aria-hidden`); the word is the accessible name.
 */

interface BadgeProps {
  children: ReactNode;
  className?: string;
  glyph?: string;
}

export function Badge({ children, className, glyph }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      {glyph ? (
        <span aria-hidden="true" className="text-[11px] leading-none">
          {glyph}
        </span>
      ) : null}
      {children}
    </span>
  );
}

const STATUS_STYLES: Record<MappingStatus, { className: string; glyph: string; label: string }> = {
  pending: {
    className: "border-line-strong bg-card-sunken text-ink-2",
    glyph: "○",
    label: "Pending",
  },
  approved: {
    className: "border-[#bfe0d4] bg-[#eaf5f1] text-[#0d6b54]",
    glyph: "✓",
    label: "Approved",
  },
  modified: {
    className: "border-[#d4cdf1] bg-[#f0edfb] text-[#4b35a0]",
    glyph: "✎",
    label: "Modified",
  },
  rejected: {
    className: "border-[#eccbc9] bg-[#fbefee] text-[#93302f]",
    glyph: "✕",
    label: "Rejected",
  },
};

export function StatusBadge({ status }: { status: MappingStatus }) {
  const style = STATUS_STYLES[status];
  return (
    <Badge className={style.className} glyph={style.glyph}>
      {style.label}
    </Badge>
  );
}

export function statusLabel(status: MappingStatus): string {
  return STATUS_STYLES[status].label;
}

export function statusGlyph(status: MappingStatus): string {
  return STATUS_STYLES[status].glyph;
}

const SEVERITY_STYLES: Record<ConflictSeverity, { className: string; glyph: string; label: string }> = {
  critical: {
    className: "border-[#eccbc9] bg-[#fbefee] text-[#93302f]",
    glyph: "▲",
    label: "Critical",
  },
  warning: {
    className: "border-[#ecd9b4] bg-[#fdf5e7] text-[var(--color-severity-warning-ink)]",
    glyph: "▲",
    label: "Warning",
  },
  info: {
    className: "border-line-strong bg-card-sunken text-ink-2",
    glyph: "●",
    label: "Info",
  },
};

export function SeverityBadge({ severity }: { severity: ConflictSeverity }) {
  const style = SEVERITY_STYLES[severity];
  return (
    <Badge className={style.className} glyph={style.glyph}>
      {style.label}
    </Badge>
  );
}

const SENSITIVITY_LABELS: Record<SensitivityLevel, string> = {
  none: "No flag",
  "quasi-identifier": "Quasi-identifier",
  "direct-identifier": "Direct identifier",
  sensitive: "Special category",
};

const SENSITIVITY_STYLES: Record<SensitivityLevel, string> = {
  none: "border-line bg-card text-ink-3",
  "quasi-identifier": "border-[#ecd9b4] bg-[#fdf5e7] text-[var(--color-severity-warning-ink)]",
  "direct-identifier": "border-[#eccbc9] bg-[#fbefee] text-[#93302f]",
  sensitive: "border-[#eccbc9] bg-[#fbefee] text-[#93302f]",
};

export function SensitivityBadge({ level }: { level: SensitivityLevel }) {
  if (level === "none") {
    return (
      <span className="text-xs text-ink-3" aria-label="No sensitivity flag">
        —
      </span>
    );
  }
  return (
    <Badge className={SENSITIVITY_STYLES[level]} glyph="⚑">
      {SENSITIVITY_LABELS[level]}
    </Badge>
  );
}

export function sensitivityLabel(level: SensitivityLevel): string {
  return SENSITIVITY_LABELS[level];
}

/** A neutral chip for types, units and other metadata. */
export function MetaChip({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex items-center rounded border border-line bg-card-sunken px-1.5 py-0.5 font-mono text-[11px] text-ink-2"
    >
      {children}
    </span>
  );
}
