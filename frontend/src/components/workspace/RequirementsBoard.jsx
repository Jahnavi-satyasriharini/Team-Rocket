import { SectionHeader } from '../ui/SectionHeader.jsx';
import { Badge } from '../ui/Badge.jsx';
import { RequirementColumn } from './RequirementColumn.jsx';
import {
  IconCheckCircle,
  IconAlertTriangle,
  IconAlertCircle,
} from '../ui/Icons.jsx';

export function RequirementsBoard({ result, isLoading }) {
  const hasAnalysis = Boolean(result);

  const columns = [
    {
      key: 'confirmed',
      variant: 'confirmed',
      title: 'Confirmed',
      subtitle: 'Clearly specified & ready',
      icon: IconCheckCircle,
      items: result?.confirmed ?? [],
      emptyTitle: 'Awaiting confirmed requirements',
      emptyDescription:
        'Unambiguous scope items, goals, and constraints returned by the AI API will appear here.',
    },
    {
      key: 'unclear',
      variant: 'unclear',
      title: 'Unclear',
      subtitle: 'Vague or ambiguous details',
      icon: IconAlertTriangle,
      items: result?.unclear ?? [],
      emptyTitle: 'Awaiting unclear items',
      emptyDescription:
        'Statements that need sharper definition, metrics, or stakeholder alignment will be listed here.',
    },
    {
      key: 'missing',
      variant: 'missing',
      title: 'Missing',
      subtitle: 'Key details not yet provided',
      icon: IconAlertCircle,
      items: result?.missing ?? [],
      emptyTitle: 'Awaiting missing requirements',
      emptyDescription:
        'Gaps such as timelines, target users, or success criteria detected by the backend will appear here.',
    },
  ];

  const totalItems = hasAnalysis
    ? result.confirmed.length + result.unclear.length + result.missing.length
    : 0;

  return (
    <section
      id="requirements"
      className="scroll-mt-20 border-y border-navy-100 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Requirements Breakdown"
          title="Confirmed, Unclear & Missing"
          description="Structured triage view designed to classify every part of an incoming project request once connected to the BriefReady analysis backend."
          action={
            <Badge variant={hasAnalysis ? 'teal' : 'slate'} className="px-3 py-1">
              {hasAnalysis
                ? `${totalItems} ${totalItems === 1 ? 'item' : 'items'} classified`
                : 'Ready for API data'}
            </Badge>
          }
        />

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          {columns.map((column) => (
            <RequirementColumn
              key={column.key}
              variant={column.variant}
              title={column.title}
              subtitle={column.subtitle}
              icon={column.icon}
              items={column.items}
              hasAnalysis={hasAnalysis}
              isLoading={isLoading}
              emptyTitle={column.emptyTitle}
              emptyDescription={column.emptyDescription}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
