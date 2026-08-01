import { cn } from "@/lib/cn";

/**
 * Horizontal bar rows, built from plain elements rather than SVG.
 *
 * A label / track / value layout reads well at any width, keeps the text
 * selectable, and gives every bar a native hover tooltip through `title`.
 * Bars have a 4px rounded data-end anchored to a flat baseline at the left.
 */

export interface BarRow {
  label: string;
  value: number;
  /** Optional caption shown to the right of the value. */
  meta?: string;
  /** Overrides the default accent fill — used for magnitude thresholds. */
  color?: string;
  title?: string;
}

interface BarRowsProps {
  rows: BarRow[];
  /** Upper bound of the value axis. Defaults to the largest value present. */
  max?: number;
  formatValue: (value: number) => string;
  labelWidth?: string;
  className?: string;
}

export function BarRows({ rows, max, formatValue, labelWidth = "11rem", className }: BarRowsProps) {
  const upper = Math.max(max ?? Math.max(...rows.map((row) => row.value), 0), 1e-9);

  return (
    <ul className={cn("space-y-1.5", className)}>
      {rows.map((row) => {
        const share = Math.min(1, Math.max(0, row.value / upper));
        return (
          <li key={row.label} className="group flex items-center gap-3">
            {/* Capped as a share of the row so the fixed columns cannot add up
                to more than a narrow viewport. */}
            <span
              className="max-w-[42%] shrink-0 truncate font-mono text-[11px] text-ink-2"
              style={{ width: labelWidth }}
              title={row.label}
            >
              {row.label}
            </span>
            <span
              className="relative h-3.5 min-w-0 flex-1 rounded-[2px] bg-card-sunken"
              title={row.title ?? `${row.label}: ${formatValue(row.value)}`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[width] duration-300 group-hover:brightness-110"
                style={{
                  width: `${Math.max(share * 100, row.value > 0 ? 1.5 : 0)}%`,
                  backgroundColor: row.color ?? "var(--color-accent)",
                }}
              />
            </span>
            <span className="numeric w-12 shrink-0 text-right text-xs text-ink-2 sm:w-14">
              {formatValue(row.value)}
            </span>
            {row.meta ? (
              <span className="hidden w-24 shrink-0 truncate text-right text-[11px] text-ink-3 sm:block">
                {row.meta}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export interface StackSegment {
  label: string;
  value: number;
  color: string;
  glyph?: string;
}

interface StackedBarProps {
  segments: StackSegment[];
  /** Shown when every segment is zero. */
  emptyLabel?: string;
  height?: string;
}

/**
 * A single stacked bar. Segments are separated by a 2px surface gap so adjacent
 * fills never blend into one another.
 */
export function StackedBar({ segments, emptyLabel = "No data", height = "1.25rem" }: StackedBarProps) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);

  if (total === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[3px] bg-card-sunken text-[11px] text-ink-3"
        style={{ height }}
      >
        {emptyLabel}
      </div>
    );
  }

  const visible = segments.filter((segment) => segment.value > 0);

  return (
    <div className="flex gap-0.5 overflow-hidden rounded-[3px]" style={{ height }}>
      {visible.map((segment) => (
        <div
          key={segment.label}
          className="min-w-0 first:rounded-l-[3px] last:rounded-r-[3px]"
          style={{ width: `${(segment.value / total) * 100}%`, backgroundColor: segment.color }}
          title={`${segment.label}: ${segment.value} of ${total}`}
        />
      ))}
    </div>
  );
}

interface MeterProps {
  value: number;
  label: string;
  /** 0..1 */
  max?: number;
  color?: string;
}

/** A compact single-value meter used inside table cells. */
export function Meter({ value, label, max = 1, color = "var(--color-accent)" }: MeterProps) {
  const share = Math.min(1, Math.max(0, value / max));
  return (
    <span
      className="inline-flex h-2 w-16 overflow-hidden rounded-[2px] bg-card-sunken align-middle"
      role="img"
      aria-label={label}
      title={label}
    >
      <span
        className="h-full rounded-r-[3px]"
        style={{ width: `${Math.max(share * 100, value > 0 ? 3 : 0)}%`, backgroundColor: color }}
      />
    </span>
  );
}
