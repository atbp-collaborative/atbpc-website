import React from 'react';
import { InfoModal } from '@/components/modals/InfoModal';
import { FormFieldRenderer } from '@/components/forms/form-fields';
import { DiscoverySessionFormData, isValidLocationUrl, isVenueDetailsValid } from '@/lib/forms/discovery.schema';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
  formData: DiscoverySessionFormData;
  handleChange: (name: string, value: any) => void;
}

export const MeetupVenueModal: React.FC<Props> = ({ isOpen, onClose, isDarkMode, formData, handleChange }) => {
  return (
    <InfoModal
      isOpen={isOpen}
      onClose={onClose}
      isDarkMode={isDarkMode}
      title="Venue Details"
      subtitle="Meet-up Location"
      closeLabel="Done"
      isCloseDisabled={!isVenueDetailsValid(formData)}
    >
      <div className="flex flex-col gap-4 text-left">
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-caption">
          <a href="https://www.google.com/maps" target="_blank" rel="noopener noreferrer" className="text-space-sparkle underline">Google Maps</a>
          <a href="https://www.bing.com/maps" target="_blank" rel="noopener noreferrer" className="text-space-sparkle underline">Bing Maps</a>
          <a href="https://www.waze.com/live-map" target="_blank" rel="noopener noreferrer" className="text-space-sparkle underline">Waze</a>
        </div>
        <FormFieldRenderer
          config={{
            type: 'text',
            name: 'venue',
            label: 'Venue',
            placeholder: 'Enter venue name or address',
            required: true,
          }}
          value={formData.venue}
          onChange={handleChange}
          isDarkMode={isDarkMode}
          theme="neutral"
        />
        
        <FormFieldRenderer
          config={{
            type: 'url',
            name: 'location',
            label: 'Location URL',
            placeholder: 'https://maps.example.com/…',
            required: true,
          }}
          value={typeof formData.location === 'string' ? formData.location : ''}
          onChange={handleChange}
          isDarkMode={isDarkMode}
          theme="neutral"
        />
        {typeof formData.location === 'string' && formData.location.trim() && !isValidLocationUrl(formData.location) && (
          <p role="alert" className="text-mini text-rose-600">Enter a valid http:// or https:// map URL.</p>
        )}
      </div>
    </InfoModal>
  );
};
