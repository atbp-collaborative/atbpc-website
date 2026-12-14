'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, Shield, X } from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { InfoModal } from '@/components/modals/InfoModal';
import { getPartnerConditionsFromSupabase } from '@/services/supabase/settings.service';
import { ModalData } from '@/lib/modals/types';
import { FormFieldRenderer } from '@/components/forms/form-fields';
import { MultiEntryButton } from '@/components/primitives/buttons/MultiEntryButton';
import { MultiAddressModal } from '@/components/modals/MultiAddressModal';
import { MultiEmailModal } from '@/components/modals/MultiEmailModal';
import { MultiContactModal } from '@/components/modals/MultiContactModal';
import { CentralizedDocumentsModal } from '@/components/modals/CentralizedDocumentsModal';
import { SocialMediaModal } from '@/components/modals/SocialMediaModal';
import {
  getPartnerFormFields,
  PARTNER_FORM_INITIAL_DATA,
  PartnerFormData,
  PartnerFormVariant,
  isPartnerAddressValid,
  isPartnerEmailValid,
  isPartnerContactValid,
  isPartnerDocumentsValid,
  isPartnerSocialValid,
  isPartnerFormDataValid,
  getPartnerDocumentFields,
} from '@/lib/forms/partner.schema';
import { hasDocumentFile, isFolderName } from '@/lib/forms/documents';
import { useFormViewport } from '@/hooks/useFormViewport';
import { saveIntakeRecord } from '@/lib/admin/intake-local';
import { isHttpUrl, isUrlOrHandle } from '@/lib/forms/inputValidation';

export interface PartnerApplicationFormProps {
  variant: PartnerFormVariant;
  title: string;
  subtitle: string;
  categories?: string[];
  specialties?: string[];
  successTitle: string;
  successMessage: string;
  submitAnotherLabel: string;
  conditionsTitle: string;
  conditionsContent: string[];
}

export const PartnerApplicationForm: React.FC<PartnerApplicationFormProps> = ({
  variant,
  title,
  subtitle,
  categories,
  specialties,
  successTitle,
  successMessage,
  submitAnotherLabel,
  conditionsTitle,
  conditionsContent,
}) => {
  const { isDarkMode } = useTheme();
  const formId = `partner-application-${variant}`;

  const [formData, setFormData] = useState<PartnerFormData>(PARTNER_FORM_INITIAL_DATA);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [showConditionsModal, setShowConditionsModal] = useState(false);
  const [conditionsAcknowledged, setConditionsAcknowledged] = useState(false);
  const [isModalCheckboxChecked, setIsModalCheckboxChecked] = useState(false);

  const [modalData, setModalData] = useState<ModalData>({
    title: conditionsTitle,
    subtitle: 'ATBP Collaborative',
    icon: Shield as any,
    items: conditionsContent,
  });

  React.useEffect(() => {
    let mounted = true;
    getPartnerConditionsFromSupabase().then((data) => {
      if (mounted && data && data[variant]) {
        const cat = data[variant];
        setModalData({
          title: cat.title || conditionsTitle,
          subtitle: cat.subtitle || 'ATBP Collaborative',
          icon: Shield as any,
          effectiveDate: cat.effectiveDate,
          bodyHtml: cat.bodyHtml,
          items: cat.items || conditionsContent,
        });
      }
    }).catch(() => {});
    return () => {
      mounted = false;
    };
  }, [variant, conditionsTitle, conditionsContent]);
  
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showContactModal, setShowContactModal] = useState(false);
  const [showRegistrationsModal, setShowRegistrationsModal] = useState(false);
  const [showSocialMediaModal, setShowSocialMediaModal] = useState(false);
  const isHeightConstrained = useFormViewport(680);

  const handleFieldChange = (name: string, value: any) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Validation calculations
  const validAddressesCount = formData.addresses.filter(isPartnerAddressValid).length;
  const areAddressesValid = formData.addresses.length > 0 && formData.addresses.every(isPartnerAddressValid);

  const validEmailsCount = formData.emails.filter(isPartnerEmailValid).length;
  const areEmailsValid = formData.emails.length > 0 && formData.emails.every(isPartnerEmailValid);

  const validContactsCount = formData.contacts.filter(isPartnerContactValid).length;
  const areContactsValid = formData.contacts.length > 0 && formData.contacts.every(isPartnerContactValid);

  const isDocumentsAccomplished = variant === 'consultant'
    ? isPartnerDocumentsValid(formData, variant)
    : ['secRegistration', 'birRegistration', 'dtiRegistration', 'philgepsRegistration'].some(name =>
      formData.documentDelivery.mode === 'link' ? isFolderName(formData.documentDelivery.folderNames[name]) :
        hasDocumentFile(formData[name as keyof PartnerFormData] as File | null));
  const isCatalogComplete = variant === 'supplier' && isPartnerDocumentsValid(formData, variant);
  const isSocialAccomplished = isPartnerSocialValid(formData);

  const isFormValid = isPartnerFormDataValid(formData, variant) &&
    isUrlOrHandle(formData.facebook) && isUrlOrHandle(formData.instagram) &&
    (!formData.websiteLink.trim() || isHttpUrl(formData.websiteLink));

  const canSubmit = isFormValid && conditionsAcknowledged;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !canSubmit) return;
    setIsSubmitting(true);
    try {
      saveIntakeRecord('partnership', { ...formData, variant });
      setIsSubmitted(true);
    } catch (error) {
      console.error('Could not save partner application locally', error);
      alert('Could not save this application in this browser. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData(PARTNER_FORM_INITIAL_DATA);
    setIsSubmitted(false);
  };

  const inputBorderClass = isDarkMode
    ? 'border-bright-gray/30 focus:border-bright-gray bg-vintage-charcoal/50 text-white placeholder-bright-gray/40'
    : 'border-vintage-charcoal/30 focus:border-vintage-charcoal bg-white/60 text-vintage-charcoal placeholder-vintage-charcoal/40';

  const fields = getPartnerFormFields(variant, { categories, specialties });

  const ActionButtons = ({ isTop }: { isTop?: boolean }) => (
    <div className={`grid grid-cols-2 gap-4 w-full ${isTop ? 'md:w-[75%] md:ml-auto' : ''}`}>
      <div className="relative min-w-0">
        <button
          type="button"
          onClick={() => setShowConditionsModal(true)}
          className={`relative z-10 w-full h-full py-2 px-4 rounded-xl border font-medium transition-all hover:opacity-80 cursor-pointer ${
            !conditionsAcknowledged ? 'border-space-sparkle' : inputBorderClass
          } ${isTop ? 'text-[1.75vw] lg:text-caption whitespace-nowrap truncate' : 'text-caption'}`}
        >
          <span className={!conditionsAcknowledged ? 'animate-text-glow-pulse text-space-sparkle font-semibold' : ''}>
            General Conditions *
          </span>
        </button>
      </div>
      <div className="relative min-w-0">
        <button
          type="submit"
          form={isTop ? formId : undefined}
          disabled={isSubmitting || !canSubmit}
          className={`w-full min-w-0 rounded-xl py-2 px-4 bg-space-sparkle text-bright-gray text-caption font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${isTop ? '!text-[1.75vw] lg:!text-caption whitespace-nowrap truncate' : ''}`}
        >
          {isSubmitting ? 'Submitting...' : 'Submit Application'}
        </button>
      </div>
    </div>
  );

  const documentsButtonLabel = variant === 'supplier' ? 'Registrations' : 'Add Documents';

  return (
    <div
      className="w-full max-w-7xl h-full max-h-[calc(100vh-80px)] mx-auto overflow-hidden flex flex-col py-3 select-none"
    >
      <div className="mb-3 shrink-0 flex flex-col md:flex-row md:justify-between md:items-start gap-4 px-4 sm:px-8">
        <div>
          <h1 className="font-sans text-h1 font-bold tracking-tight leading-none lowercase">
            {title}
          </h1>
          <p className="text-caption sm:text-body font-light opacity-80 mt-1 lowercase">
            {subtitle}
          </p>
        </div>
        {isHeightConstrained && !isSubmitted && (
          <div className="hidden md:block w-full md:w-[45%] shrink-0">
            <ActionButtons isTop />
          </div>
        )}
      </div>

      <AnimatePresence mode="wait">
        {!isSubmitted ? (
          <motion.form
            key="application-form"
            id={formId}
            onSubmit={handleSubmit}
            noValidate
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            className="w-full flex-1 flex flex-col lg:flex-row gap-6 min-h-0 overflow-y-auto no-scrollbar lg:overflow-hidden px-4 sm:px-8 pb-2"
          >
            {/* LEFT COLUMN */}
            <div className={`w-full lg:w-1/2 flex flex-col ${variant === 'supplier' ? 'gap-3' : 'gap-2.5'} justify-between lg:h-full lg:overflow-hidden`}>
              <div className="border border-space-sparkle bg-transparent p-4 rounded-xl flex flex-col justify-center text-left text-caption font-medium min-h-[90px]">
                <span className="font-bold mb-1">Reminders:</span>
                <ul className="list-disc pl-4 space-y-0.5">
                  {variant === 'supplier' && (
                    <>
                      <li>We need samples kept at our office.</li>
                      <li>We do not accept physical brochures, please send it as a soft copy.</li>
                    </>
                  )}
                  {variant === 'builder' && (
                    <>
                      <li>We require all building partners to hold an active PCAB license and submit valid business registrations.</li>
                      <li>Please share your project portfolio.</li>
                    </>
                  )}
                  {variant === 'consultant' && (
                    <>
                      <li>We collaborate with certified professionals (PRC/PTR).</li>
                      <li>Please share your credentials, sample contracts, and case studies.</li>
                    </>
                  )}
                </ul>
              </div>

              {fields.leftColumnTop.map((field) => (
                <FormFieldRenderer
                  key={field.name}
                  config={field}
                  value={(formData as any)[field.name]}
                  onChange={handleFieldChange}
                  isDarkMode={isDarkMode}
                />
              ))}
            </div>

            {/* RIGHT COLUMN */}
            <div className="w-full lg:w-1/2 flex flex-col gap-2.5 justify-between lg:h-full lg:overflow-y-auto no-scrollbar lg:pr-2">
              <div className="flex flex-col gap-2.5 justify-between flex-1">
                {fields.rightColumnRowsTop.map((row, idx) => (
                  <div key={idx} className={row.length > 1 ? 'grid grid-cols-1 sm:grid-cols-4 gap-3' : ''}>
                    {row.map((field) => (
                      <FormFieldRenderer
                        key={field.name}
                        config={field}
                        value={(formData as any)[field.name]}
                        onChange={handleFieldChange}
                        isDarkMode={isDarkMode}
                      />
                    ))}
                  </div>
                ))}

                <div className="flex flex-col gap-2.5 justify-between flex-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <MultiEntryButton 
                      fieldLabel="Address *"
                      label="Add Address/es" 
                      count={validAddressesCount}
                      showCheck={areAddressesValid}
                      onClick={() => setShowAddressModal(true)} 
                      isDarkMode={isDarkMode} 
                    />
                    <MultiEntryButton 
                      fieldLabel="Email *"
                      label="Add Email/s" 
                      count={validEmailsCount}
                      showCheck={areEmailsValid}
                      onClick={() => setShowEmailModal(true)} 
                      isDarkMode={isDarkMode} 
                    />
                  </div>

                  {variant !== 'supplier' ? (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col justify-end">
                          <MultiEntryButton 
                            fieldLabel="Contact Numbers *"
                            label="Add Contact Number/s" 
                            count={validContactsCount}
                            showCheck={areContactsValid}
                            onClick={() => setShowContactModal(true)} 
                            isDarkMode={isDarkMode} 
                          />
                        </div>
                        <div className="flex flex-col justify-end">
                          <MultiEntryButton
                            fieldLabel={variant === 'consultant' ? 'Documents *' : 'Documents'}
                            label={documentsButtonLabel}
                            count={0}
                            showCheck={isDocumentsAccomplished}
                            onClick={() => setShowRegistrationsModal(true)}
                            isDarkMode={isDarkMode}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {variant === 'builder' ? (
                          <>
                            <FormFieldRenderer
                              config={{ type: 'text', name: 'licenseLink', label: 'PCAB License', required: true }}
                              value={formData.licenseLink}
                              onChange={handleFieldChange}
                              isDarkMode={isDarkMode}
                            />
                            <MultiEntryButton 
                              fieldLabel="Social Media"
                              label="Add Links" 
                              count={0}
                              showCheck={isSocialAccomplished}
                              onClick={() => setShowSocialMediaModal(true)} 
                              isDarkMode={isDarkMode} 
                            />
                          </>
                        ) : (
                          <div className="sm:col-span-2">
                            <MultiEntryButton 
                              fieldLabel="Social Media"
                              label="Add Links" 
                              count={0}
                              showCheck={isSocialAccomplished}
                              onClick={() => setShowSocialMediaModal(true)} 
                              isDarkMode={isDarkMode} 
                            />
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col justify-end">
                          <MultiEntryButton 
                            fieldLabel="Contact Numbers *"
                            label="Add Contact Number/s" 
                            count={validContactsCount}
                            showCheck={areContactsValid}
                            onClick={() => setShowContactModal(true)} 
                            isDarkMode={isDarkMode} 
                          />
                        </div>
                        <div className="flex flex-col justify-end">
                          <MultiEntryButton
                            fieldLabel="Documents"
                            label={documentsButtonLabel}
                            count={0}
                            showCheck={isDocumentsAccomplished}
                            onClick={() => setShowRegistrationsModal(true)}
                            isDarkMode={isDarkMode}
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <MultiEntryButton
                          fieldLabel="Catalog *"
                          label="Add Catalog"
                          count={0}
                          showCheck={isCatalogComplete}
                          onClick={() => setShowRegistrationsModal(true)}
                          isDarkMode={isDarkMode}
                        />
                        <MultiEntryButton 
                          fieldLabel="Social Media"
                          label="Add Links" 
                          count={0}
                          showCheck={isSocialAccomplished}
                          onClick={() => setShowSocialMediaModal(true)} 
                          isDarkMode={isDarkMode} 
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className={`mt-2 md:mt-0 pt-2 md:pt-1 ${isHeightConstrained ? 'md:hidden' : ''}`}>
                <ActionButtons />
              </div>
            </div>
          </motion.form>
        ) : (
          <motion.div
            key="success-card"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className={`my-auto p-8 rounded-2xl border text-center space-y-4 max-w-md mx-auto ${inputBorderClass}`}
          >
            <CheckCircle size={40} className="mx-auto text-space-sparkle animate-bounce" />
            <h2 className="text-h2 font-bold tracking-tight">Saved in this browser</h2>
            <p className="text-caption opacity-80 leading-relaxed">
              Prototype: this application is saved only in this browser and can be viewed in the local admin panel.
            </p>
            <button
              onClick={resetForm}
              className={`py-2 px-6 rounded-xl border text-caption font-semibold cursor-pointer ${inputBorderClass}`}
            >
              {submitAnotherLabel}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <InfoModal
        isOpen={showConditionsModal}
        hideIcon
        onClose={() => setShowConditionsModal(false)}
        onConfirm={() => {
          setConditionsAcknowledged(true);
          setShowConditionsModal(false);
        }}
        isCloseDisabled={!isModalCheckboxChecked}
        closeLabel="Confirm"
        isDarkMode={isDarkMode}
        data={modalData}
      >
        <label className="flex items-center gap-2 mt-4 pt-4 border-t border-space-sparkle/20 text-caption cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isModalCheckboxChecked}
            onChange={(e) => setIsModalCheckboxChecked(e.target.checked)}
            className="h-4 w-4 accent-space-sparkle cursor-pointer"
          />
          I have read and agree to the {conditionsTitle}
        </label>
      </InfoModal>

      <MultiAddressModal
        isOpen={showAddressModal}
        onClose={() => setShowAddressModal(false)}
        initialAddresses={formData.addresses}
        onSave={(addresses: any) => setFormData(prev => ({ ...prev, addresses }))}
        isDarkMode={isDarkMode}
      />

      <MultiEmailModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        initialEmails={formData.emails}
        onSave={(emails: any) => setFormData(prev => ({ ...prev, emails }))}
        isDarkMode={isDarkMode}
      />

      <MultiContactModal
        isOpen={showContactModal}
        onClose={() => setShowContactModal(false)}
        initialContacts={formData.contacts}
        onSave={(contacts: any) => setFormData(prev => ({ ...prev, contacts }))}
        isDarkMode={isDarkMode}
      />

      <CentralizedDocumentsModal
        isOpen={showRegistrationsModal}
        onClose={() => setShowRegistrationsModal(false)}
        title={variant === 'consultant' ? 'Documents & Licenses' : variant === 'builder' ? 'Documents' : 'Business Registrations'}
        fields={getPartnerDocumentFields(variant)}
        requireAnyOf={variant === 'consultant' ? ['prcLicense', 'ptrLicense'] : []}
        saveLabel={variant === 'supplier' ? 'Save Registrations' : 'Save Documents'}
        initialValue={{ delivery: formData.documentDelivery, files: {
          secRegistration: formData.secRegistration,
          birRegistration: formData.birRegistration,
          dtiRegistration: formData.dtiRegistration,
          philgepsRegistration: formData.philgepsRegistration,
          prcLicense: formData.prcLicense,
          ptrLicense: formData.ptrLicense,
          catalog: formData.catalog,
        } }}
        onSave={({ delivery, files }) => setFormData(prev => ({ ...prev,
          documentDelivery: delivery,
          secRegistration: files.secRegistration as File || null,
          birRegistration: files.birRegistration as File || null,
          dtiRegistration: files.dtiRegistration as File || null,
          philgepsRegistration: files.philgepsRegistration as File || null,
          prcLicense: files.prcLicense as File || null,
          ptrLicense: files.ptrLicense as File || null,
          catalog: files.catalog as File || null,
        }))}
        isDarkMode={isDarkMode}
      />

      <SocialMediaModal
        isOpen={showSocialMediaModal}
        onClose={() => setShowSocialMediaModal(false)}
        initialValues={{
          facebook: formData.facebook,
          instagram: formData.instagram,
          websiteLink: formData.websiteLink,
        }}
        onSave={(vals: any) => setFormData(prev => ({ ...prev, ...vals }))}
        isDarkMode={isDarkMode}
      />
    </div>
  );
};
