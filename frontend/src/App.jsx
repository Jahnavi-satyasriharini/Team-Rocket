import { Navbar } from './components/layout/Navbar.jsx';
import { Footer } from './components/layout/Footer.jsx';
import { HeroSection } from './components/landing/HeroSection.jsx';
import { WorkflowOverview } from './components/landing/WorkflowOverview.jsx';
import { RequirementInputForm } from './components/workspace/RequirementInputForm.jsx';
import { RequirementsBoard } from './components/workspace/RequirementsBoard.jsx';
import { ResultsSection } from './components/results/ResultsSection.jsx';
import { useBriefAnalysis } from './hooks/useBriefAnalysis.js';

export default function App() {
  const {
    title,
    setTitle,
    requirements,
    setRequirements,
    isLoading,
    validationError,
    feedback,
    clearFeedback,
    result,
    lastSubmittedAt,
    canReset,
    submitAnalysis,
    resetForm,
    toggleDeliverable,
    handleSaveBrief,
    isSaving,
    saveFeedback,
    savedBriefId,
    formResetKey,
  } = useBriefAnalysis();

  const handleSubmit = async () => {
    const succeeded = await submitAnalysis();
    if (succeeded) {
      document
        .getElementById('requirements')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleNewBrief = () => {
    resetForm();
    document
      .getElementById('analyze')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.requestAnimationFrame(() => {
      document.getElementById('project-title')?.focus({ preventScroll: true });
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-navy-50 text-navy-900">
      <Navbar />

      <main className="flex-1">
        <HeroSection />
        <WorkflowOverview />

        <RequirementInputForm
          key={`input-form-${formResetKey}`}
          title={title}
          onTitleChange={setTitle}
          requirements={requirements}
          onRequirementsChange={setRequirements}
          isLoading={isLoading}
          validationError={validationError}
          feedback={feedback}
          canReset={canReset}
          onDismissFeedback={clearFeedback}
          onSubmit={handleSubmit}
          onReset={resetForm}
        />

        <RequirementsBoard
          key={`requirements-board-${formResetKey}`}
          result={result}
          isLoading={isLoading}
          projectTitle={title}
          onNewBrief={handleNewBrief}
          onSaveBrief={handleSaveBrief}
          isSaving={isSaving}
          saveFeedback={saveFeedback}
          savedBriefId={savedBriefId}
        />

        <ResultsSection
          result={result}
          isLoading={isLoading}
          lastSubmittedAt={lastSubmittedAt}
          onToggleDeliverable={toggleDeliverable}
        />
      </main>

      <Footer />
    </div>
  );
}
