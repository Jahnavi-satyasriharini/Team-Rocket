import { useState } from 'react';
import { BrandLogo } from '../ui/BrandLogo.jsx';
import { IconMenu, IconX } from '../ui/Icons.jsx';

const NAV_LINKS = [
  { label: 'Overview', href: '#overview' },
  { label: 'Analyze', href: '#analyze' },
  { label: 'Requirements', href: '#requirements' },
  { label: 'Results', href: '#results' },
  { label: 'Saved Briefs', href: '#saved-briefs' },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-navy-100/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:h-20 sm:px-6 lg:px-8">
        <a
          href="#top"
          className="inline-flex shrink-0 items-center rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/30"
          aria-label="BriefReady home"
        >
          <BrandLogo variant="dark" size="md" showWordmark />
        </a>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-navy-50 hover:text-navy-900"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <a
            href="#analyze"
            className="inline-flex items-center justify-center rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/30"
          >
            Start a Brief
          </a>
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-navy-900 transition-colors hover:bg-navy-50 md:hidden"
          onClick={() => setMobileOpen((open) => !open)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <IconX className="h-5 w-5" /> : <IconMenu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <nav
          id="mobile-nav"
          className="border-t border-navy-100 bg-white px-4 py-4 md:hidden"
          aria-label="Mobile navigation"
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-navy-50 hover:text-navy-900"
              >
                {link.label}
              </a>
            ))}
            <a
              href="#analyze"
              onClick={() => setMobileOpen(false)}
              className="mt-2 inline-flex items-center justify-center rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-navy-800"
            >
              Start a Brief
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
