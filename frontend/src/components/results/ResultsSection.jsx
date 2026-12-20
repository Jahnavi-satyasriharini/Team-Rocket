import { SectionHeader } from '../ui/SectionHeader.jsx';
import { Badge } from '../ui/Badge.jsx';
import { ClarificationQuestions } from './ClarificationQuestions.jsx';
import { DeliverablesChecklist } from './DeliverablesChecklist.jsx';

export function ResultsSection({
  result,
  isLoading,
  lastSubmittedAt,
  onToggleDeliverable,
}) {
  const hasAnalysis = Boolean(result);

  const formattedTimestamp = lastSubmittedAt
    ? lastSubmittedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <section id="results" className="scroll-mt-20 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Structured Results"
          title="Clarification Questions & Deliverables"
          description="Actionable follow-up questions to align stakeholders alongside a trackable deliverables checklist populated directly from the backend analysis response."
          action={
            formattedTimestamp ? (
              <Badge variant="teal" className="px-3 py-1">
                Updated at {formattedTimestamp}
              </Badge>
            ) : (
              <Badge variant="slate" className="px-3 py-1">
                Waiting for first analysis
              </Badge>
            )
          }
        />

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <ClarificationQuestions
            questions={result?.clarificationQuestions ?? []}
            hasAnalysis={hasAnalysis}
            isLoading={isLoading}
          />
          <DeliverablesChecklist
            deliverables={result?.deliverables ?? []}
            hasAnalysis={hasAnalysis}
            isLoading={isLoading}
            onToggleDeliverable={onToggleDeliverable}
          />
        </div>
      </div>
    </section>
  );
}
