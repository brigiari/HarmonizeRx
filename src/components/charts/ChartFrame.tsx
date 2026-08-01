import type { ReactNode } from "react";
import { Table, Tbody, Td, Th, Thead, Tr } from "@/components/ui/Table";

/**
 * Shared shell for every chart in the application.
 *
 * It supplies the three things a chart needs to be readable by everyone: a
 * legend whenever more than one series is present, a caption explaining what is
 * being measured, and an equivalent data table that anyone can open. Colour is
 * never the only channel carrying meaning.
 */

export interface LegendItem {
  label: string;
  color: string;
  /** Decorative glyph repeated in badges and tables for the same series. */
  glyph?: string;
  value?: string;
}

interface ChartFrameProps {
  title: string;
  description?: string;
  legend?: LegendItem[];
  /** Column headers for the equivalent data table. */
  tableHeaders?: string[];
  tableRows?: (string | number)[][];
  tableCaption?: string;
  empty?: string;
  children: ReactNode;
}

export function ChartFrame({
  title,
  description,
  legend,
  tableHeaders,
  tableRows,
  tableCaption,
  empty,
  children,
}: ChartFrameProps) {
  const isEmpty = tableRows !== undefined && tableRows.length === 0;

  return (
    <figure className="m-0">
      <figcaption className="mb-3">
        <p className="text-sm font-semibold text-ink">{title}</p>
        {description ? <p className="mt-0.5 text-xs text-ink-3">{description}</p> : null}
      </figcaption>

      {legend && legend.length > 1 ? <ChartLegend items={legend} /> : null}

      {isEmpty ? (
        <p className="rounded-md border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-3">
          {empty ?? "Nothing to display yet."}
        </p>
      ) : (
        children
      )}

      {tableHeaders && tableRows && tableRows.length > 0 ? (
        <details className="mt-4 border-t border-line pt-3">
          <summary className="cursor-pointer text-xs font-medium text-accent-strong hover:underline">
            View as a table
          </summary>
          <div className="mt-3">
            <Table caption={tableCaption ?? `${title} — data table`}>
              <Thead>
                <Tr>
                  {tableHeaders.map((header, index) => (
                    <Th key={header} numeric={index > 0}>
                      {header}
                    </Th>
                  ))}
                </Tr>
              </Thead>
              <Tbody>
                {tableRows.map((row) => (
                  <Tr key={String(row[0])}>
                    {row.map((cell, index) => (
                      <Td key={`${String(row[0])}-${index}`} numeric={index > 0}>
                        {cell}
                      </Td>
                    ))}
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
        </details>
      ) : null}
    </figure>
  );
}

export function ChartLegend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 text-xs text-ink-2">
          <span
            aria-hidden="true"
            className="inline-block size-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: item.color }}
          />
          <span>
            {item.glyph ? (
              <span aria-hidden="true" className="mr-1 text-[10px]">
                {item.glyph}
              </span>
            ) : null}
            {item.label}
            {item.value ? <span className="numeric ml-1 text-ink-3">{item.value}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}
