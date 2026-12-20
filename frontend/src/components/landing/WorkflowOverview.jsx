import {
  IconFileText,
  IconLayers,
  IconClipboardCheck,
} from '../ui/Icons.jsx';

const STEPS = [
  {
    number: '01',
    title: 'Paste the raw request',
    description:
      'Enter emails, chat notes, stakeholder messages, or rough feature ideas without formatting them first.',
    icon: IconFileText,
  },
  {
    number: '02',
    title: 'Classify requirement clarity',
    description:
      'Once connected to the backend AI engine, statements are sorted into Confirmed, Unclear, and Missing groups.',
    icon: IconLayers,
  },
  {
    number: '03',
    title: 'Align on next steps',
    description:
      'Review targeted clarification questions and track an actionable deliverables checklist before kickoff.',
    icon: IconClipboardCheck,
  },
];

export function WorkflowOverview() {
  return (
    <section
      id="overview"
      className="border-b border-navy-100 bg-white"
      aria-label="How BriefReady works"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-6 md:grid-cols-3 md:gap-8">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.number}
                className="group flex flex-col rounded-xl border border-slate-200/80 bg-navy-50/40 p-6 transition-all duration-150 hover:border-teal-200 hover:bg-white hover:shadow-card"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-navy-900 text-teal-300 transition-colors group-hover:bg-teal-600 group-hover:text-white">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="font-display text-xs font-bold tracking-widest text-slate-400">
                    STEP {step.number}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-navy-900">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {step.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
