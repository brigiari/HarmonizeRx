import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Table primitives.
 *
 * Wide tables scroll inside their own container so the page body never scrolls
 * horizontally, and the wrapper is focusable so the scroll region is reachable
 * by keyboard.
 */

interface TableProps {
  children: ReactNode;
  /** Accessible description of what the table contains. */
  caption: string;
  /** Set false to render the caption visibly rather than for screen readers only. */
  hideCaption?: boolean;
  className?: string;
}

export function Table({ children, caption, hideCaption = true, className }: TableProps) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label={caption}
      className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-accent"
    >
      <table className={cn("w-full min-w-full border-collapse text-sm", className)}>
        <caption className={hideCaption ? "sr-only" : "px-1 pb-3 text-left text-sm text-ink-3"}>
          {caption}
        </caption>
        {children}
      </table>
    </div>
  );
}

export function Thead({ children }: { children: ReactNode }) {
  return <thead className="border-b border-line-strong">{children}</thead>;
}

export function Tbody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function Tr({ children, className }: { children: ReactNode; className?: string }) {
  return <tr className={cn("border-b border-line last:border-0", className)}>{children}</tr>;
}

interface CellProps {
  children: ReactNode;
  className?: string;
  numeric?: boolean;
  scope?: "col" | "row";
  colSpan?: number;
}

export function Th({ children, className, numeric, scope = "col", colSpan }: CellProps) {
  return (
    <th
      scope={scope}
      colSpan={colSpan}
      className={cn(
        "px-3 py-2 text-xs font-semibold tracking-wide text-ink-2 uppercase",
        numeric ? "text-right" : "text-left",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function Td({ children, className, numeric, colSpan }: CellProps) {
  return (
    <td
      colSpan={colSpan}
      className={cn("px-3 py-2 align-top text-ink", numeric && "numeric text-right", className)}
    >
      {children}
    </td>
  );
}
