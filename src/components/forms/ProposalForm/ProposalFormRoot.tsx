'use client';

import React, { useState } from 'react';
import { usePersistentForm } from '@/hooks/usePersistentForm';
import { defaultProposalFormData, ProposalFormData, proposalSchema, isProposalContactComplete, isProposalServicesComplete, isProposalPropertyComplete, isProposalAdditionalComplete } from '@/lib/forms/proposal.schema';
import { saveIntakeRecord } from '@/lib/admin/intake-local';
import { Step1Contact } from './Step1Contact';
import { Step2Services } from './Step2Services';
import { Step3Property } from './Step3Property';
import { Step4Additional } from './Step4Additional';
import { useTheme } from '@/context/ThemeContext';
import { Loader2, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { toast } from 'sonner';

export const ProposalFormRoot: React.FC = () => {
  const { isDarkMode } = useTheme();
  const [formData, setFormData, isLoaded, clearForm] = usePersistentForm<ProposalFormData>('proposal-form', defaultProposalFormData);
  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isDesktop = useMediaQuery('(min-width: 768px)');
  const totalSteps = isDesktop ? 2 : 4;
  const contactComplete = isProposalContactComplete(formData);
  const servicesComplete = isProposalServicesComplete(formData);
  const propertyComplete = isProposalPropertyComplete(formData);
  const additionalComplete = isProposalAdditionalComplete(formData);
  const currentStepComplete = isDesktop
    ? currentStep === 1 ? contactComplete && servicesComplete : propertyComplete && additionalComplete
    : [contactComplete, servicesComplete, propertyComplete, additionalComplete][currentStep - 1];
  const proposalComplete = proposalSchema.safeParse(formData).success;

  if (!isLoaded) return <div className="h-64 flex items-center justify-center"><Loader2 className="animate-spin text-space-sparkle opacity-60" size={32} /></div>;

  const updateField = (field: keyof ProposalFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleNext = () => {
    if (currentStepComplete) setCurrentStep(prev => Math.min(prev + 1, totalSteps));
  };
  const handlePrev = () => setCurrentStep(prev => Math.max(prev - 1, 1));

  const handleSubmit = async () => {
    setSubmitError(null);
    const result = proposalSchema.safeParse(formData);
    if (!result.success) {
      setSubmitError(result.error.issues[0]?.message || 'Please complete the required fields.');
      return;
    }
    setIsSubmitting(true);
    try {
      saveIntakeRecord('proposal', result.data as Record<string, unknown>);
      setSubmitSuccess(true);
      toast.success('Proposal saved to this browser.');
      clearForm();
    } catch (err) {
      const errorMsg = 'Could not save this proposal in this browser.';
      setSubmitError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (submitSuccess) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center text-green-500">
          <Check size={32} />
        </div>
        <div>
          <h2 className="font-sans text-h2 font-bold mb-2">Proposal Submitted Successfully</h2>
          <p className="text-caption opacity-60">Prototype: this request is saved only in this browser and can be viewed in the local admin panel.</p>
        </div>
      </div>
    );
  }

  // Adjust currentStep if viewport resizes down and currentStep is out of bounds
  if (currentStep > totalSteps) {
    setCurrentStep(totalSteps);
  }

  const stepsArray = Array.from({ length: totalSteps }, (_, i) => i + 1);

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto pt-0 pb-0">
      {/* Progress */}
      <div className="mb-6 flex space-x-2">
        {stepsArray.map(step => (
          <div key={step} className={`h-1.5 flex-1 rounded-full ${step <= currentStep ? 'bg-space-sparkle' : 'bg-space-sparkle/20'}`} />
        ))}
      </div>

      <div className="flex-1 min-h-0 mb-4">
        {!isDesktop ? (
          <div className="h-full overflow-y-auto pr-4 no-scrollbar">
            {currentStep === 1 && <Step1Contact formData={formData} updateField={updateField} isDarkMode={isDarkMode} />}
            {currentStep === 2 && <Step2Services formData={formData} updateField={updateField} isDarkMode={isDarkMode} />}
            {currentStep === 3 && <Step3Property formData={formData} updateField={updateField} isDarkMode={isDarkMode} />}
            {currentStep === 4 && <Step4Additional formData={formData} updateField={updateField} isDarkMode={isDarkMode} />}
          </div>
        ) : (
          <>
            {currentStep === 1 && (
              <div className="h-full grid grid-cols-2 gap-12">
                <div className="h-full overflow-y-auto pr-4 no-scrollbar">
                  <Step1Contact formData={formData} updateField={updateField} isDarkMode={isDarkMode} />
                </div>
                <div className="h-full overflow-y-auto pr-4 no-scrollbar">
                  <Step2Services formData={formData} updateField={updateField} isDarkMode={isDarkMode} />
                </div>
              </div>
            )}
            {currentStep === 2 && (
              <div className="h-full grid grid-cols-2 gap-12">
                <div className="h-full overflow-y-auto pr-4 no-scrollbar">
                  <Step3Property formData={formData} updateField={updateField} isDarkMode={isDarkMode} />
                </div>
                <div className="h-full overflow-y-auto pr-4 no-scrollbar">
                  <Step4Additional formData={formData} updateField={updateField} isDarkMode={isDarkMode} />
                </div>
              </div>
            )}
          </>
        )}
        {submitError && <p className="text-red-500 text-sm mt-4">{submitError}</p>}
      </div>

      <div className="grid grid-cols-2 gap-4 mt-auto pt-4 pb-6 border-t border-space-sparkle/10">
        {currentStep > 1 && <button
          type="button"
          onClick={handlePrev}
          disabled={isSubmitting}
          className={`justify-self-start w-full max-w-44 font-medium uppercase tracking-widest !text-mini rounded-xl transition-all flex items-center justify-center cursor-pointer whitespace-nowrap shrink-0 select-none py-2.5 px-5 space-x-2 border ${isDarkMode ? 'border-bright-gray/30 text-white hover:bg-white/10' : 'border-vintage-charcoal/30 text-vintage-charcoal hover:bg-vintage-charcoal/5'} disabled:cursor-not-allowed disabled:opacity-50`}
        >
          <ArrowLeft size={16} />
          <span>Back</span>
        </button>}

        {currentStep < totalSteps ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={!currentStepComplete || isSubmitting}
            className="col-start-2 justify-self-end w-full max-w-44 min-w-0 rounded-xl py-2.5 px-4 bg-space-sparkle text-bright-gray text-caption font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <span>Next Step</span>
            <ArrowRight size={16} />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!proposalComplete || isSubmitting}
            className="col-start-2 justify-self-end w-full max-w-44 shrink-0 rounded-xl bg-space-sparkle px-5 py-2.5 text-caption font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
          >{isSubmitting ? 'Submitting...' : 'Submit Proposal'}</button>
        )}
      </div>
    </div>
  );
};
