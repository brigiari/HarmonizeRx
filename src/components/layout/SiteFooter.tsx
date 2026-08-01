import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-card">
      <div className="mx-auto max-w-[86rem] px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-xl">
            <p className="text-sm font-semibold text-ink">HarmonizeRx</p>
            <p className="mt-1.5 text-sm text-ink-3">
              A research-data tool for proposing, reviewing and documenting dataset harmonizations. It is not a
              clinical decision-support system, and it makes no claim that a harmonized dataset is compliant,
              clinically validated, or fit for any particular analysis. All bundled data is synthetic.
            </p>
          </div>
          <nav aria-label="Footer" className="text-sm">
            <ul className="space-y-1.5">
              <li>
                <Link href="/how-it-works" className="text-ink-2 hover:text-accent-strong hover:underline">
                  How it works &amp; limitations
                </Link>
              </li>
              <li>
                <Link href="/case-study" className="text-ink-2 hover:text-accent-strong hover:underline">
                  Portfolio case study
                </Link>
              </li>
              <li>
                <Link href="/projects" className="text-ink-2 hover:text-accent-strong hover:underline">
                  Project dashboard
                </Link>
              </li>
            </ul>
          </nav>
        </div>
        <p className="mt-8 border-t border-line pt-5 text-xs text-ink-3">
          Demonstration project. Do not upload real patient data.
        </p>
      </div>
    </footer>
  );
}
