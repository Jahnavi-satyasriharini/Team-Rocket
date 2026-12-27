import { BrandLogo } from '../ui/BrandLogo.jsx';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-navy-800 bg-navy-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-md">
            <a
              href="#top"
              className="inline-flex rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-400/30"
              aria-label="Back to top"
            >
              <BrandLogo variant="light" size="lg" />
            </a>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              AI-powered project brief structuring for product, engineering, and
              agency teams. Built to turn vague project requests into clear,
              actionable specifications.
            </p>
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <a href="#overview" className="text-slate-300 transition-colors hover:text-teal-300">
              Overview
            </a>
            <a href="#analyze" className="text-slate-300 transition-colors hover:text-teal-300">
              Input Workspace
            </a>
            <a
              href="#requirements"
              className="text-slate-300 transition-colors hover:text-teal-300"
            >
              Requirements Board
            </a>
            <a href="#results" className="text-slate-300 transition-colors hover:text-teal-300">
              Brief Results
            </a>
            <a href="#saved-briefs" className="text-slate-300 transition-colors hover:text-teal-300">
              Saved Briefs
            </a>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-navy-800 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {year} BriefReady. AI-powered project requirements analysis and structured brief builder.</p>
          <p className="text-slate-500">Team-Rocket &middot; React &amp; Tailwind CSS</p>
        </div>
      </div>
    </footer>
  );
}
