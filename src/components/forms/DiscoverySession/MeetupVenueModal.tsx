import React from 'react';
import { InfoModal } from '@/components/modals/InfoModal';
import { DiscoverySessionFormData, isVenueDetailsValid } from '@/lib/forms/discovery.schema';
import { VenueDetailsFields } from './DiscoveryIntakeFields';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  formData: DiscoverySessionFormData;
  handleChange: (name: string, value: any) => void;
}

export const MeetupVenueModal: React.FC<Props> = ({ isOpen, onClose, isDarkMode, formData, handleChange }) => (
  <InfoModal isOpen={isOpen} onClose={onClose} isDarkMode={isDarkMode} title="Venue Details" subtitle="Meet-up Location" closeLabel="Done" isCloseDisabled={!isVenueDetailsValid(formData)}>
    <VenueDetailsFields isDarkMode={isDarkMode} formData={formData} handleChange={handleChange} />
  </InfoModal>
);
