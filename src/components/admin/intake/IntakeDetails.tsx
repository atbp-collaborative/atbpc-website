'use client';

import React from 'react';
import { ChevronDown, FileText } from 'lucide-react';
import { intakeDisplayValue } from '@/lib/admin/intake-display';
import { IntakeKind, IntakeRecord } from '@/lib/admin/intake-local';

type Field = [key: string, value: unknown];
type Group = { title: string; fields: Field[]; files?: boolean };

const LABELS: Record<string, string> = {
  businessEntity: 'Entity type', businessName: 'Business name', companyName: 'Registered business name',
  clientAddress: 'Client address', projectAddress: 'Project site address', applicantAddress: 'Applicant address',
  principalDecisionMakers: 'Principal decision makers', authorizedRepresentatives: 'Authorized representatives',
  contactNo: 'Contact number', contactNumber: 'Contact number', number: 'Phone number',
  firstName: 'Given name', middleName: 'Middle name', lastName: 'Last name',
  pseudonym: 'Pseudonym', pronoun: 'Pronouns', titles: 'Title',
  category: 'Project category / Product category', specialty: 'Specialty',
  typology: 'Project typology', projectType: 'Project type',
  propertyAreaType: 'Area basis', propertyAreaSize: 'Property area',
  constructionBudget: 'Construction budget', targetDate: 'Target start date',
  mapCoordinates: 'Map location', lat: 'Latitude', lng: 'Longitude',
  hasProjectManager: 'Project manager or builder on board', additionalInfo: 'Additional information',
  superstitions: 'Design beliefs or superstitions',
  formType: 'Application program', structure: 'Role / program structure', jobDescription: 'Role description',
  portfolioLink: 'Portfolio', coverVideoLink: 'Cover video',
  emergencyContactPerson: 'Emergency contact', sameAsApplicant: 'Same address as applicant',
  facultyContacts: 'Faculty contacts', ojtInstructor: 'OJT instructor', guidanceOfficer: 'Guidance officer',
  disciplineOfficer: 'Discipline officer', chairperson: 'Chairperson', dean: 'Dean',
  licenseLink: 'License link', websiteLink: 'Website', message: 'Message of intent',
  secRegistration: 'SEC registration', birRegistration: 'BIR registration', dtiRegistration: 'DTI registration',
  philgepsRegistration: 'PhilGEPS registration', prcLicense: 'PRC license', ptrLicense: 'PTR license',
  regionName: 'Region', provinceName: 'Province', cityName: 'City / municipality', barangayName: 'Barangay',
  addressLine: 'Street / unit address', streetAddress: 'Street address', mapLink: 'Map link',
  landline: 'Landline', description: 'Description', type: 'Type',
  sharedFolderUrl: 'Shared folder link',
  country: 'Country', email: 'Email address', facebook: 'Facebook', instagram: 'Instagram',
};

const FILE_KEYS = new Set([
  'attachments', 'tctDocument', 'lotPlanDocument', 'dorDocument', 'resumeFile', 'ojtRequirementsFile',
  'moaFile', 'contractFile', 'enrolmentFormFile', 'schoolIdFile', 'clearanceFile', 'diplomaFile',
  'prcIdFile', 'validIdFile', 'tinIdFile', 'catalog', 'document', 'secRegistration', 'birRegistration',
  'dtiRegistration', 'philgepsRegistration', 'prcLicense', 'ptrLicense',
]);

const GROUPS: Record<IntakeKind, { title: string; keys: string[] }[]> = {
  proposal: [
    { title: 'Client and decision makers', keys: ['businessEntity', 'businessName', 'clientAddress', 'landline', 'principalDecisionMakers', 'authorizedRepresentatives'] },
    { title: 'Project and services', keys: ['category', 'typology', 'projectType', 'services', 'scope'] },
    { title: 'Property and location', keys: ['propertyAreaType', 'propertyAreaSize', 'projectAddress', 'mapCoordinates'] },
    { title: 'Budget and timeline', keys: ['constructionBudget', 'targetDate'] },
    { title: 'Additional information', keys: ['hasProjectManager', 'superstitions', 'additionalInfo'] },
  ],
  application: [
    { title: 'Role and program', keys: ['formType', 'department', 'structure', 'jobDescription'] },
    { title: 'Applicant details', keys: ['firstName', 'pseudonym', 'middleName', 'lastName', 'pronoun', 'titles'] },
    { title: 'Address and contact', keys: ['applicantAddress', 'contactNumber', 'email', 'facebook', 'instagram', 'portfolioLink', 'coverVideoLink'] },
    { title: 'Emergency contact', keys: ['emergencyContactPerson'] },
    { title: 'Faculty contacts', keys: ['facultyContacts'] },
  ],
  partnership: [
    { title: 'Company and specialty', keys: ['variant', 'companyName', 'category', 'specialty', 'message', 'licenseLink'] },
    { title: 'Representative', keys: ['firstName', 'pseudonym', 'middleName', 'lastName', 'pronoun', 'titles'] },
    { title: 'Business addresses', keys: ['addresses'] },
    { title: 'Phone numbers and emails', keys: ['contacts', 'emails'] },
    { title: 'Online presence', keys: ['websiteLink', 'facebook', 'instagram'] },
  ],
};

function labelFor(key: string): string {
  if (key.endsWith('Folder')) return `${labelFor(key.slice(0, -6))} folder`;
  return LABELS[key] || key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').replace(/^./, letter => letter.toUpperCase());
}

function isFileValue(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.name === 'string' && typeof item.size === 'number' && typeof item.type === 'string';
}

function isMeaningful(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  if (typeof value === 'string' && value.includes('[file content omitted')) return false;
  if (isFileValue(value)) return false;
  if (Array.isArray(value)) return value.some(isMeaningful);
  if (typeof value === 'object') return Object.values(value).some(isMeaningful);
  return true;
}

function visibleEntries(value: Record<string, unknown>): Field[] {
  return Object.entries(value).filter(([key, item]) => {
    if (FILE_KEYS.has(key) || key === 'content' || key === 'documentDelivery') return false;
    if (key.endsWith('Code') && isMeaningful(value[`${key.slice(0, -4)}Name`])) return false;
    return isMeaningful(item);
  });
}

function buildGroups(record: IntakeRecord): Group[] {
  const used = new Set<string>();
  const groups: Group[] = GROUPS[record.kind].map(group => {
    group.keys.forEach(key => used.add(key));
    return { title: group.title, fields: group.keys.flatMap(key => isMeaningful(record.details[key]) ? [[key, intakeDisplayValue(record.kind, key, record.details[key])] as Field] : []) };
  }).filter(group => group.fields.length > 0);
  const delivery = record.details.documentDelivery as { mode?: string; sharedFolderUrl?: string; folderNames?: Record<string, string> } | undefined;
  if (delivery?.mode === 'link' && delivery.sharedFolderUrl) {
    groups.push({ title: 'Shared documents', fields: [
      ['sharedFolderUrl', delivery.sharedFolderUrl],
      ...Object.entries(delivery.folderNames || {}).filter(([, value]) => Boolean(value?.trim())).map(([key, value]) => [`${key}Folder`, value] as Field),
    ] });
  }
  const other = visibleEntries(record.details).filter(([key]) => !used.has(key)).map(([key, value]) => [key, intakeDisplayValue(record.kind, key, value)] as Field);
  if (other.length) groups.push({ title: 'Other details', fields: other });
  if (record.files.length || delivery?.mode !== 'link') groups.push({ title: `Files (${record.files.length})`, fields: [], files: true });
  return groups;
}

function TextValue({ field, value }: { field: string; value: string | number | boolean }) {
  const display = typeof value === 'boolean' ? (value ? 'Yes' : 'No')
    : field === 'propertyAreaType' ? (value === 'tla' ? 'Total lot area (TLA)' : value === 'tua' ? 'Total usable area (TUA)' : value)
    : value;
  const text = String(display);
  if (typeof value === 'string' && /^https?:\/\//i.test(value)) return <a className="text-space-sparkle underline underline-offset-2 break-all" href={value} target="_blank" rel="noopener noreferrer">{text}</a>;
  if (field === 'email' && typeof value === 'string') return <a className="text-space-sparkle underline underline-offset-2 break-all" href={`mailto:${value}`}>{text}</a>;
  return <span className="whitespace-pre-wrap break-words">{text}</span>;
}

function FieldRows({ fields }: { fields: Field[] }) {
  return <div className="divide-y divide-current/10">
    {fields.map(([key, value]) => {
      if (Array.isArray(value)) return <div key={key} className="py-3 space-y-3">
        <h4 className="text-caption font-semibold text-space-sparkle">{labelFor(key)}</h4>
        {value.filter(isMeaningful).map((item, index) => <div key={index} className="rounded-lg border border-current/10 p-3 space-y-1">
          <p className="text-micro font-semibold uppercase tracking-wide opacity-60">{labelFor(key).replace(/s$/, '')} {index + 1}</p>
          {item && typeof item === 'object' && !Array.isArray(item) ? <FieldRows fields={visibleEntries(item as Record<string, unknown>)} /> : <p className="text-caption"><TextValue field={key} value={item as string | number | boolean} /></p>}
        </div>)}
      </div>;
      if (value && typeof value === 'object') return <div key={key} className="py-3">
        <h4 className="text-caption font-semibold text-space-sparkle mb-1">{labelFor(key)}</h4>
        <div><FieldRows fields={visibleEntries(value as Record<string, unknown>)} /></div>
      </div>;
      return <div key={key} className="py-3 flex flex-col sm:flex-row sm:gap-5">
        <span className="text-caption font-semibold sm:w-48 shrink-0">{labelFor(key)}</span>
        <span className="text-caption min-w-0 flex-1 mt-1 sm:mt-0"><TextValue field={key} value={value as string | number | boolean} /></span>
      </div>;
    })}
  </div>;
}

export function IntakeDetails({ record }: { record: IntakeRecord }) {
  const groups = buildGroups(record);
  return <div className="space-y-3">
    {groups.map((group, index) => <details key={group.title} open={index === 0} className="group rounded-xl border border-current/15 overflow-hidden">
      <summary className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer list-none bg-space-sparkle/5 hover:bg-space-sparkle/10 font-semibold text-caption [&::-webkit-details-marker]:hidden">
        <span>{group.title}</span><ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <div className="px-4 py-1">
        {group.files ? record.files.length ? <ul className="divide-y divide-current/10">{record.files.map((file, fileIndex) => <li key={`${file.field}-${fileIndex}`} className="flex items-start gap-3 py-3 text-caption"><FileText size={17} className="shrink-0 text-space-sparkle mt-0.5" /><div className="min-w-0"><p className="font-semibold break-all">{file.name}</p><p className="opacity-60">{labelFor(file.field)} · {(file.size / 1024).toFixed(1)} KB</p></div></li>)}</ul> : <p className="py-4 text-caption opacity-60">No files listed.</p>
          : <FieldRows fields={group.fields} />}
      </div>
    </details>)}
  </div>;
}
