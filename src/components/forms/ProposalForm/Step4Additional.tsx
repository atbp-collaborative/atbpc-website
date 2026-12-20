'use client';

import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { ProposalFormData, getProposalDocumentFields } from '@/lib/forms/proposal.schema';
import { TextAreaField } from '@/components/forms/form-fields/TextAreaField';
import { SelectField } from '@/components/forms/form-fields/SelectField';
import { CentralizedDocumentsModal } from '@/components/modals/CentralizedDocumentsModal';
import { EMPTY_DOCUMENT_DELIVERY, isDocumentSetValid } from '@/lib/forms/documents';

interface Props {
  formData: ProposalFormData;
  updateField: (field: keyof ProposalFormData, value: any) => void;
  isDarkMode: boolean;
}

export const Step4Additional: React.FC<Props> = ({ formData, updateField, isDarkMode }) => {
  const [showDocumentsModal, setShowDocumentsModal] = useState(false);
  const documentFiles = { attachments: formData.attachments || [], tctDocument: formData.tctDocument, lotPlanDocument: formData.lotPlanDocument, dorDocument: formData.dorDocument };
  const documentsComplete = isDocumentSetValid(getProposalDocumentFields(), formData.documentDelivery, documentFiles);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="mb-8">
        <h2 className="font-sans text-body font-bold text-space-sparkle mb-2">Step 4. Additional Information</h2>
        <p className="text-caption opacity-60">Add the required documents and share any extra details. Reattach uploaded files if you reload this draft.</p>
      </div>

      <div className="space-y-10">
        <div>
          <h3 className="font-sans text-caption font-bold mb-4">4a. Documents</h3>
          <button type="button" onClick={() => setShowDocumentsModal(true)} className={`w-full flex items-center justify-between gap-2 rounded-xl border p-4 text-left text-caption font-medium hover:bg-space-sparkle/10 ${documentsComplete ? 'border-space-sparkle text-space-sparkle' : 'border-current/30'}`}>
            <span>{documentsComplete ? 'Documents added — edit' : 'Add Documents *'}</span>
            {documentsComplete && <span className="flex items-center justify-center text-emerald-500 font-bold shrink-0 ml-2">
              <Check size={18} className="stroke-[2.5]" />
            </span>}
          </button>
          <p className="text-xs opacity-60 mt-2">TCT/OCT/CCT, Lot Plan / Lease Plan, and Deed of Restrictions are required. References and attachments are optional.</p>
        </div>

        <div>
          <h3 className="font-sans text-caption font-bold mb-4">4b. References & Superstitions</h3>
          <TextAreaField
            name="superstitions"
            label="Pamahiin (Superstitions)"
            placeholder="List any design superstitions or beliefs we should consider..."
            value={formData.superstitions || ''}
            onChange={(name, val) => updateField('superstitions', val)}
            isDarkMode={isDarkMode}
            rows={3}
          />
        </div>

        <div>
          <h3 className="font-sans text-caption font-bold mb-4">4c. Declarations</h3>
          
          <div className="mb-6">
            <SelectField
              name="hasProjectManager"
              label={
                <span>
                  Do you have a Project Manager and/or Builder on board?
                </span>
              }
              placeholder="[ Select ]"
              options={[
                { value: 'Yes', label: 'Yes' },
                { value: 'No', label: 'No' }
              ]}
              value={formData.hasProjectManager || ''}
              onChange={(name, val) => updateField('hasProjectManager', val)}
              isDarkMode={isDarkMode}
              required
            />
          </div>

          {formData.hasProjectManager === 'Yes' && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-300">
              <TextAreaField
                type="textarea"
                name="additionalInfo"
                label="Please provide details"
                placeholder="List the project manager or builder details here..."
                value={formData.additionalInfo || ''}
                onChange={(name, val) => updateField('additionalInfo', val)}
                isDarkMode={isDarkMode}
                rows={4}
                required
              />
            </div>
          )}
        </div>
      </div>
      <CentralizedDocumentsModal isOpen={showDocumentsModal} onClose={() => setShowDocumentsModal(false)} title="Documents" fields={getProposalDocumentFields()} initialValue={{ delivery: formData.documentDelivery || EMPTY_DOCUMENT_DELIVERY, files: documentFiles }} isDarkMode={isDarkMode} onSave={({ delivery, files }) => {
        updateField('documentDelivery', delivery);
        updateField('attachments', (files.attachments || []) as ProposalFormData['attachments']);
        updateField('tctDocument', files.tctDocument as ProposalFormData['tctDocument']);
        updateField('lotPlanDocument', files.lotPlanDocument as ProposalFormData['lotPlanDocument']);
        updateField('dorDocument', files.dorDocument as ProposalFormData['dorDocument']);
      }} />
    </div>
  );
};
