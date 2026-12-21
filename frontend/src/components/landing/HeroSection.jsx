import { Badge } from '../ui/Badge.jsx';
import {
  IconArrowRight,
  IconCheckCircle,
  IconAlertTriangle,
  IconAlertCircle,
  IconHelpCircle,
  IconClipboardCheck,
} from '../ui/Icons.jsx';

const PIPELINE_SLOTS = [
  {
    label: 'Confirmed',
    detail: 'Clear, agreed-upon requirements',
    icon: IconCheckCircle,
    accent: 'text-teal-300',
    dot: 'bg-teal-400',
  },
  {
    label: 'Unclear',
    detail: 'Ambiguous statements needing refinement',
    icon: IconAlertTriangle,
    accent: 'text-amber-300',
    dot: 'bg-amber-400',
  },
  {
    label: 'Missing',
    detail: 'Critical gaps omitted from the request',
    icon: IconAlertCircle,
    accent: 'text-rose-300',
    dot: 'bg-rose-400',
  },
];

export function HeroSection() {
  return (
    <section
      id="top"
      className="relative overflow-hidden bg-navy-900 text-white"
    >
      <div
        className="hero-grid-pattern pointer-events-none absolute inset-0"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-teal-500/15 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-navy-500/25 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8 lg:py-28">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <Badge variant="dark" className="px-3 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-400" aria-hidden="true" />
              AI-Powered Project Brief Platform
            </Badge>

            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.35rem]">
              Turn vague project requests into{' '}
              <span className="text-teal-300">structured briefs</span>.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              BriefReady helps teams analyze raw client emails, notes, and rough
              project ideas—organizing them into confirmed, unclear, and missing
              requirements alongside clarification questions and a deliverables
              checklist.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href="#analyze"
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-teal-500 px-6 py-3 text-sm font-semibold text-navy-950 shadow-sm transition-all duration-150 hover:bg-teal-400 focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-300/40 sm:text-base"
              >
                Analyze Project Request
                <IconArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#requirements"
                className="inline-flex items-center justify-center rounded-lg border border-white/25 bg-white/5 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15 focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-300/40 sm:text-base"
              >
                Explore Brief Layout
              </a>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/15 bg-navy-800/75 p-5 shadow-2xl backdrop-blur-sm sm:p-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-teal-300">
                    BriefReady Output Structure
                  </p>
                  <p className="mt-1 text-sm text-slate-300">
                    Populated dynamically after API analysis
                  </p>
                </div>
                <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-200">
                  Awaiting input
                </span>
              </div>

              <div className="mt-5 space-y-3">
                {PIPELINE_SLOTS.map((slot) => {
                  const Icon = slot.icon;
                  return (
                    <div
                      key={slot.label}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-navy-900/60 px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className={`h-5 w-5 shrink-0 ${slot.accent}`} />
                        <div>
                          <p className="text-sm font-semibold text-white">{slot.label}</p>
                          <p className="text-xs text-slate-400">{slot.detail}</p>
                        </div>
                      </div>
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${slot.dot}`}
                        aria-hidden="true"
                      />
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-navy-900/60 p-3.5">
                  <div className="flex items-center gap-2 text-teal-300">
                    <IconHelpCircle className="h-4 w-4" />
                    <span className="text-xs font-semibold">Questions</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
                    Follow-up prompts to remove ambiguity
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-navy-900/60 p-3.5">
                  <div className="flex items-center gap-2 text-teal-300">
                    <IconClipboardCheck className="h-4 w-4" />
                    <span className="text-xs font-semibold">Deliverables</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
                    Actionable checklist of project outputs
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
