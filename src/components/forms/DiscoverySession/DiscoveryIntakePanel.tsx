'use client';

import { motion } from 'motion/react';
import { FormFieldRenderer } from '@/components/forms/form-fields';
import { MultiEntryButton } from '@/components/primitives/buttons/MultiEntryButton';
import { DiscoverySessionFormData, isClientDetailsValid, isProjectDetailsValid, isVenueDetailsValid } from '@/lib/forms/discovery.schema';

export function DiscoveryIntakePanel({ formData, isDarkMode, handleChange, onClientDetails, onProjectDetails, onVenueDetails }: {
  formData: DiscoverySessionFormData;
  isDarkMode: boolean;
  handleChange: (name: string, value: any) => void;
  onClientDetails: () => void;
  onProjectDetails: () => void;
  onVenueDetails: () => void;
}) {
  const clientValid = isClientDetailsValid(formData);
  const projectValid = isProjectDetailsValid(formData);
  const venueValid = isVenueDetailsValid(formData);
  return <>
    <div className="space-y-4">
      <FormFieldRenderer config={{ type: 'select', name: 'meetingType', label: 'Meeting Type', placeholder: '[ Select Meeting Type ]', options: [{ value: 'meet-up', label: 'Meet-up' }, { value: 'online', label: 'Online' }], required: true }} value={formData.meetingType} onChange={handleChange} isDarkMode={isDarkMode} theme="neutral" />
      {formData.meetingType === 'meet-up' && <div className="grid grid-cols-2 gap-2" role="group" aria-label="Meet-up duration">
        <button type="button" aria-pressed={formData.bookingMode === 'timed'} onClick={() => handleChange('bookingMode', 'timed')} className={`rounded-lg border px-3 py-2 text-caption font-semibold ${formData.bookingMode === 'timed' ? 'border-space-sparkle bg-space-sparkle text-white' : 'border-space-sparkle/30'}`}>Quick Meet-up</button>
        <button type="button" aria-pressed={formData.bookingMode === 'all-day'} onClick={() => handleChange('bookingMode', 'all-day')} className={`rounded-lg border px-3 py-2 text-caption font-semibold ${formData.bookingMode === 'all-day' ? 'border-space-sparkle bg-space-sparkle text-white' : 'border-space-sparkle/30'}`}>Multiple Days</button>
      </div>}
      {formData.meetingType === 'online' && <div className="border border-space-sparkle bg-transparent p-4 rounded-xl flex flex-col justify-center text-left text-caption font-medium min-h-[90px] animate-in fade-in slide-in-from-top-2 duration-300"><span className="font-bold mb-1">Reminders:</span><ul className="list-disc pl-4 space-y-0.5"><li>Online discovery session details will be arranged through your specified email after your request is approved.</li><li>30 minutes maximum only; charges apply once exceeded.</li></ul></div>}
      {formData.meetingType === 'meet-up' && <div className="border border-space-sparkle bg-transparent p-4 rounded-xl flex flex-col justify-center text-left text-caption font-medium min-h-[90px] animate-in fade-in slide-in-from-top-2 duration-300"><span className="font-bold mb-1">Reminders:</span><ul className="list-disc pl-4 space-y-0.5"><li>Charges apply. Different rates apply within and outside Metro Manila.</li></ul></div>}
    </div>
    <div className="space-y-3 pt-2">
      <MultiEntryButton fieldLabel="Client Details" label={formData.firstName || formData.email ? 'Edit Client Details' : 'Add Client Details'} count={clientValid ? 1 : 0} showCheck={clientValid} onClick={onClientDetails} isDarkMode={isDarkMode} />
      <MultiEntryButton fieldLabel="Project Details" label={formData.projectCategory ? 'Edit Project Details' : 'Add Project Details'} count={projectValid ? 1 : 0} showCheck={projectValid} onClick={onProjectDetails} isDarkMode={isDarkMode} />
      {formData.meetingType === 'meet-up' && <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}><MultiEntryButton fieldLabel="Venue Details" label={formData.venue || formData.location ? 'Edit Venue Details' : 'Add Venue Details'} count={venueValid ? 1 : 0} showCheck={venueValid} onClick={onVenueDetails} isDarkMode={isDarkMode} /></motion.div>}
    </div>
  </>;
}
