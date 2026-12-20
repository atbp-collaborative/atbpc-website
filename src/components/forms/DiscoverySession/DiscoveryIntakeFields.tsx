import React from 'react';
import { FormFieldRenderer } from '@/components/forms/form-fields';
import { SelectField } from '@/components/forms/form-fields/SelectField';
import { DISCOVERY_LEFT_FIELDS, DiscoverySessionFormData, isValidLocationUrl } from '@/lib/forms/discovery.schema';
import { CATEGORY_OPTIONS, TYPOLOGY_MAPPING, PROJECT_TYPE_OPTIONS } from '@/lib/forms/proposal.schema';

interface IntakeFieldsProps {
  isDarkMode: boolean;
  formData: DiscoverySessionFormData;
  handleChange: (name: string, value: any) => void;
}

export function ClientDetailsFields({ isDarkMode, formData, handleChange }: IntakeFieldsProps) {
  return (
      <div className="flex flex-col gap-4 text-left">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {DISCOVERY_LEFT_FIELDS.map((field) => (
            <div key={field.name}>
              <FormFieldRenderer
                config={field}
                value={(formData as any)[field.name]}
                onChange={handleChange}
                isDarkMode={isDarkMode}
                theme="neutral"
              />
            </div>
          ))}
        </div>
        
        <div className="mt-4">
          <h3 className="font-sans text-caption font-bold mb-2 opacity-80">Client Address</h3>
          <FormFieldRenderer
            config={{ type: 'address', name: 'clientAddress', label: '', required: true }}
            value={formData.clientAddress}
            onChange={handleChange}
            isDarkMode={isDarkMode}
            theme="neutral"
          />
        </div>
      </div>
  );
}

export function ProjectDetailsFields({ isDarkMode, formData, handleChange }: IntakeFieldsProps) {
  const currentTypologyOptions = formData.projectCategory ? TYPOLOGY_MAPPING[formData.projectCategory as keyof typeof TYPOLOGY_MAPPING] || [] : [];

  const handleCategoryChange = (name: string, value: string) => {
    handleChange('projectCategory', value);
    handleChange('projectTypology', '');
  };

  return (
      <div className="flex flex-col gap-6 text-left">
        <div>
          <h3 className="font-sans text-caption font-bold mb-4 opacity-80">Project Classification</h3>
          <div className="space-y-4">
            <SelectField
              name="projectCategory"
              label="Project Category"
              placeholder="[ Select Project Category ]"
              options={CATEGORY_OPTIONS}
              value={formData.projectCategory || ''}
              onChange={handleCategoryChange}
              isDarkMode={isDarkMode}
              required
            />

            <SelectField
              name="projectTypology"
              label="Project Typology"
              placeholder="[ Select Project Typology ]"
              options={currentTypologyOptions}
              value={formData.projectTypology || ''}
              onChange={(name, val) => handleChange('projectTypology', val)}
              isDarkMode={isDarkMode}
              disabled={!formData.projectCategory}
              required
            />

            <SelectField
              name="projectType"
              label="Project Type"
              placeholder="[ Select Project Type ]"
              options={PROJECT_TYPE_OPTIONS}
              value={formData.projectType || ''}
              onChange={(name, val) => handleChange('projectType', val)}
              isDarkMode={isDarkMode}
              required
            />
          </div>
        </div>

        <div>
          <h3 className="font-sans text-caption font-bold mb-4 opacity-80">Project Site Address</h3>
          <FormFieldRenderer
            config={{ type: 'address', name: 'address', label: '', required: true }}
            value={formData.address}
            onChange={handleChange}
            isDarkMode={isDarkMode}
            theme="neutral"
          />
        </div>
      </div>
  );
}

export function VenueDetailsFields({ isDarkMode, formData, handleChange }: IntakeFieldsProps) {
  return (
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
  );
}
