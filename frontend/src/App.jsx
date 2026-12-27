import { useEffect, useRef } from 'react';
import { Navbar } from './components/layout/Navbar.jsx';
import { Footer } from './components/layout/Footer.jsx';
import { HeroSection } from './components/landing/HeroSection.jsx';
import { WorkflowOverview } from './components/landing/WorkflowOverview.jsx';
import { RequirementInputForm } from './components/workspace/RequirementInputForm.jsx';
import { RequirementsBoard } from './components/workspace/RequirementsBoard.jsx';
import { SavedBriefsSection } from './components/workspace/SavedBriefsSection.jsx';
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
    isEditingTitle,
    startTitleEdit,
    cancelTitleEdit,
    formResetKey,
    savedBriefs,
    savedBriefsTotal,
    savedBriefsLoading,
    savedBriefsError,
    savedBriefsSearch,
    setSavedBriefsSearch,
    loadSavedBriefs,
    openSavedBrief,
    removeSavedBrief,
  } = useBriefAnalysis();

  const titleInputRef = useRef(null);

  // When Update (title-editing mode) is entered, smooth-scroll to the existing
  // title input and focus it after the edit-mode render commits.
  useEffect(() => {
    if (!isEditingTitle) return;
    const input = titleInputRef.current;
    if (!input) return;
    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const frameId = window.requestAnimationFrame(() => {
      input.focus({ preventScroll: true });
      const end = input.value.length;
      try {
        input.setSelectionRange(end, end);
      } catch {
        // Non-text inputs don't support selection ranges; focus alone suffices.
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [isEditingTitle]);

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

  const handleOpenSavedBrief = async (briefId) => {
    const opened = await openSavedBrief(briefId);
    if (opened) {
      document
        .getElementById('requirements')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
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
          titleInputRef={titleInputRef}
          isEditingTitle={isEditingTitle}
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
          isEditingTitle={isEditingTitle}
          onStartTitleEdit={startTitleEdit}
          onCancelTitleEdit={cancelTitleEdit}
        />

        <ResultsSection
          result={result}
          isLoading={isLoading}
          lastSubmittedAt={lastSubmittedAt}
          onToggleDeliverable={toggleDeliverable}
        />

        <SavedBriefsSection
          briefs={savedBriefs}
          total={savedBriefsTotal}
          isLoading={savedBriefsLoading}
          error={savedBriefsError}
          activeBriefId={savedBriefId}
          search={savedBriefsSearch}
          onSearchChange={setSavedBriefsSearch}
          onRefresh={loadSavedBriefs}
          onOpenBrief={handleOpenSavedBrief}
          onDeleteBrief={removeSavedBrief}
        />
      </main>

      <Footer />
    </div>
  );
}
