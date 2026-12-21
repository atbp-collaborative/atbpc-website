import React from 'react';
import { InfoModal } from '@/components/modals/InfoModal';
import { DiscoverySessionFormData, isProjectDetailsValid } from '@/lib/forms/discovery.schema';
import { ProjectDetailsFields } from './DiscoveryIntakeFields';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  formData: DiscoverySessionFormData;
  handleChange: (name: string, value: any) => void;
}

export const ProjectDetailsModal: React.FC<Props> = ({ isOpen, onClose, isDarkMode, formData, handleChange }) => (
  <InfoModal isOpen={isOpen} onClose={onClose} isDarkMode={isDarkMode} title="Project Details" subtitle="Project Classification & Site Address" closeLabel="Done" isCloseDisabled={!isProjectDetailsValid(formData)}>
    <ProjectDetailsFields isDarkMode={isDarkMode} formData={formData} handleChange={handleChange} />
  </InfoModal>
);
