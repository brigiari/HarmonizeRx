import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "note" | "caution" | "critical" | "accent";

const TONES: Record<Tone, { className: string; glyph: string; label: string }> = {
  note: { className: "border-line-strong bg-card-sunken text-ink-2", glyph: "ℹ", label: "Note" },
  accent: { className: "border-[#bfe0d4] bg-accent-soft text-ink-2", glyph: "◆", label: "Note" },
  caution: {
    className: "border-[#ecd9b4] bg-[#fdf5e7] text-[#6d4a15]",
    glyph: "▲",
    label: "Caution",
  },
  critical: { className: "border-[#eccbc9] bg-[#fbefee] text-[#7d2e2d]", glyph: "▲", label: "Important" },
};

interface CalloutProps {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  className?: string;
}

/**
 * A short inline advisory. The glyph is decorative; the tone is always restated
 * in the title text so meaning never rests on colour alone.
 */
export function Callout({ tone = "note", title, children, className }: CalloutProps) {
  const style = TONES[tone];
  return (
    <div className={cn("rounded-md border px-4 py-3 text-sm", style.className, className)}>
      <div className="flex gap-2.5">
        <span aria-hidden="true" className="mt-0.5 shrink-0 text-xs">
          {style.glyph}
        </span>
        <div className="min-w-0">
          {title ? <p className="font-semibold">{title}</p> : null}
          <div className={cn(title && "mt-1")}>{children}</div>
        </div>
      </div>
    </div>
  );
}
