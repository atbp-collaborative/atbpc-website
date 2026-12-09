'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useTheme } from '@/context/ThemeContext';
import { FormFieldRenderer } from '@/components/forms/form-fields';
import { MultiEntryButton } from '@/components/primitives/buttons/MultiEntryButton';
import { 
  DiscoverySessionFormData, 
  INITIAL_DISCOVERY_DATA, 
  isClientDetailsValid,
  isProjectDetailsValid,
  isVenueDetailsValid,
} from '@/lib/forms/discovery.schema';
import { EMPTY_PH_ADDRESS } from '@/components/forms/form-fields/types';

import { ClientDetailsModal } from './DiscoverySession/ClientDetailsModal';
import { ProjectDetailsModal } from './DiscoverySession/ProjectDetailsModal';
import { MeetupVenueModal } from './DiscoverySession/MeetupVenueModal';
import { CalendarPreview } from './DiscoverySession/CalendarPreview';

export const DiscoverySessionForm: React.FC = () => {
  const { isDarkMode } = useTheme();

  const [formData, setFormData] = useState<DiscoverySessionFormData>(INITIAL_DISCOVERY_DATA);
  const [isLoaded, setIsLoaded] = useState(false);

  // Modals state
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [isVenueModalOpen, setIsVenueModalOpen] = useState(false);

  // Load from local storage on mount with safe merging of legacy structures
  useEffect(() => {
    const saved = localStorage.getItem('discovery-session-form');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setFormData({
          ...INITIAL_DISCOVERY_DATA,
          ...parsed,
          address: {
            ...EMPTY_PH_ADDRESS,
            ...(parsed.address || {})
          },
          clientAddress: {
            ...EMPTY_PH_ADDRESS,
            ...(parsed.clientAddress || {})
          },
          location: typeof parsed.location === 'string' ? parsed.location : (parsed.location?.address || ''),
        });
      } catch (e) {
        console.error('Failed to parse saved form data', e);
      }
    }
    setIsLoaded(true);
  }, []);

  // Save to local storage on change
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('discovery-session-form', JSON.stringify(formData));
    }
  }, [formData, isLoaded]);

  const handleChange = (name: string, value: any) => {
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Real-time section validation & dirty change tracking
  const clientValid = isClientDetailsValid(formData);
  const projectValid = isProjectDetailsValid(formData);
  const venueValid = isVenueDetailsValid(formData);
  if (!isLoaded) return null; // Avoid hydration mismatch

  return (
    <div className="w-full max-w-7xl flex-1 min-h-0 max-h-[calc(100vh-80px)] mx-auto overflow-hidden flex flex-col py-3 select-none">
      {/* Title Header */}
      <div className="mb-3 lg:mb-2 shrink-0 flex flex-col md:flex-row md:justify-between md:items-start gap-4 px-4 sm:px-8">
        <div>
          <h1 className="font-sans text-h1 font-bold tracking-tight leading-none lowercase">
            schedule a discovery session
          </h1>
          <p className="text-caption sm:text-body font-light opacity-80 mt-1 lowercase">
            for project intake, site feasibility & spatial planning consultations
          </p>
        </div>
      </div>

          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-full flex-1 flex flex-col lg:flex-row gap-6 lg:gap-8 min-h-0 overflow-y-auto lg:overflow-hidden px-4 sm:px-8 pb-2"
          >
            {/* LEFT COLUMN - Form & Modals */}
            <div className="w-full lg:w-1/3 flex flex-col gap-5 justify-start lg:h-full lg:overflow-y-auto pr-2">
              
              <div className="space-y-4">
                <FormFieldRenderer
                  config={{
                    type: 'select',
                    name: 'meetingType',
                    label: 'Meeting Type',
                    placeholder: '[ Select Meeting Type ]',
                    options: [
                      { value: 'meet-up', label: 'Meet-up' },
                      { value: 'online', label: 'Online' }
                    ],
                    required: true
                  }}
                  value={formData.meetingType}
                  onChange={handleChange}
                  isDarkMode={isDarkMode}
                  theme="neutral"
                />

                {formData.meetingType === 'online' && (
                  <div className="border border-space-sparkle bg-transparent p-4 rounded-xl flex flex-col justify-center text-left text-caption font-medium min-h-[90px] animate-in fade-in slide-in-from-top-2 duration-300">
                    <span className="font-bold mb-1">Reminders:</span>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li>Online discovery sessions will use Microsoft Teams once calendar connection is live.</li>
                      <li>Reminder: 30 minutes maximum only.</li>
                    </ul>
                  </div>
                )}
                {formData.meetingType === 'meet-up' && (
                  <div className="border border-space-sparkle bg-transparent p-4 rounded-xl flex flex-col justify-center text-left text-caption font-medium min-h-[90px] animate-in fade-in slide-in-from-top-2 duration-300">
                    <span className="font-bold mb-1">Reminders:</span>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li>Charges apply. Different rates apply within and outside Metro Manila.</li>
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-3 pt-2">
                <MultiEntryButton 
                  fieldLabel="Client Details"
                  label={formData.firstName || formData.email ? "Edit Client Details" : "Add Client Details"} 
                  count={clientValid ? 1 : 0} 
                  showCheck={clientValid}
                  onClick={() => setIsClientModalOpen(true)} 
                  isDarkMode={isDarkMode} 
                />

                <MultiEntryButton 
                  fieldLabel="Project Details"
                  label={formData.projectCategory ? "Edit Project Details" : "Add Project Details"} 
                  count={projectValid ? 1 : 0} 
                  showCheck={projectValid}
                  onClick={() => setIsProjectModalOpen(true)} 
                  isDarkMode={isDarkMode} 
                />

                {formData.meetingType === 'meet-up' && (
                  <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                    <MultiEntryButton 
                      fieldLabel="Venue Details"
                      label={formData.venue || (typeof formData.location === 'string' && formData.location) ? "Edit Venue Details" : "Add Venue Details"} 
                      count={venueValid ? 1 : 0} 
                      showCheck={venueValid}
                      onClick={() => setIsVenueModalOpen(true)} 
                      isDarkMode={isDarkMode} 
                    />
                  </motion.div>
                )}
              </div>
            </div>

            {/* Native booking calendar in demo mode until Microsoft 365 is connected. */}
            <div className="w-full lg:w-2/3 flex flex-col lg:h-full overflow-y-auto no-scrollbar pl-0 lg:pl-4 border-t lg:border-t-0 border-space-sparkle/10 pt-6 lg:pt-0 min-h-[700px] lg:min-h-0">
              <CalendarPreview formData={formData} />
            </div>
          </motion.div>

      <ClientDetailsModal 
        isOpen={isClientModalOpen}
        onClose={() => setIsClientModalOpen(false)}
        isDarkMode={isDarkMode}
        formData={formData}
        handleChange={handleChange}
      />

      <ProjectDetailsModal 
        isOpen={isProjectModalOpen}
        onClose={() => setIsProjectModalOpen(false)}
        isDarkMode={isDarkMode}
        formData={formData}
        handleChange={handleChange}
      />

      <MeetupVenueModal 
        isOpen={isVenueModalOpen}
        onClose={() => setIsVenueModalOpen(false)}
        isDarkMode={isDarkMode}
        formData={formData}
        handleChange={handleChange}
      />
    </div>
  );
};
