import React from 'react';
import { InfoModal } from '@/components/modals/InfoModal';
import { DiscoverySessionFormData, isClientDetailsValid } from '@/lib/forms/discovery.schema';
import { ClientDetailsFields } from './DiscoveryIntakeFields';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  formData: DiscoverySessionFormData;
  handleChange: (name: string, value: any) => void;
}

export const ClientDetailsModal: React.FC<Props> = ({ isOpen, onClose, isDarkMode, formData, handleChange }) => (
  <InfoModal isOpen={isOpen} onClose={onClose} isDarkMode={isDarkMode} title="Client Details" subtitle="Personal Information & Address" closeLabel="Done" isCloseDisabled={!isClientDetailsValid(formData)}>
    <ClientDetailsFields isDarkMode={isDarkMode} formData={formData} handleChange={handleChange} />
  </InfoModal>
);
