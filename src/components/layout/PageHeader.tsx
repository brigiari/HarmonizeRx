import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

interface Crumb {
  label: string;
  href?: Route;
}

interface PageHeaderProps {
  title: string;
  lede?: ReactNode;
  breadcrumbs?: Crumb[];
  actions?: ReactNode;
  eyebrow?: string;
}

export function PageHeader({ title, lede, breadcrumbs, actions, eyebrow }: PageHeaderProps) {
  return (
    <div className="border-b border-line bg-card">
      <div className="mx-auto max-w-[86rem] px-4 py-7 sm:px-6">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb" className="mb-3">
            <ol className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
              {breadcrumbs.map((crumb, index) => (
                <li key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
                  {index > 0 ? <span aria-hidden="true">/</span> : null}
                  {crumb.href ? (
                    <Link href={crumb.href} className="hover:text-accent-strong hover:underline">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current="page">{crumb.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : null}

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            {eyebrow ? (
              <p className="mb-1.5 text-xs font-semibold tracking-widest text-accent-strong uppercase">{eyebrow}</p>
            ) : null}
            <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
            {lede ? <div className="mt-2 text-sm text-ink-2">{lede}</div> : null}
          </div>
          {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function PageBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-[86rem] px-4 py-8 sm:px-6 ${className}`}>{children}</div>;
}
