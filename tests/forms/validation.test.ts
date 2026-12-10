import { describe, expect, it } from 'vitest';
import { addDemoDays, isPublicDateAllowed, todayInManila } from '@/lib/calendar/calendar-demo';
import { careerSchema, CAREER_FORM_INITIAL_DATA, getRequiredDocumentFields, isAddressComplete, isEmergencyContactComplete } from '@/lib/forms/career.schema';
import { discoverySchema, INITIAL_DISCOVERY_DATA, isClientDetailsValid, isDiscoveryFormComplete, isProjectDetailsValid } from '@/lib/forms/discovery.schema';
import { partnerSchema, PARTNER_FORM_INITIAL_DATA, isPartnerFormDataValid } from '@/lib/forms/partner.schema';
import { defaultProposalFormData, proposalSchema } from '@/lib/forms/proposal.schema';

const address = {
  country: 'Philippines',
  regionCode: '130000000', regionName: 'National Capital Region',
  provinceCode: '137400000', provinceName: 'Metro Manila',
  cityCode: '137404000', cityName: 'Quezon City',
  barangayCode: '137404001', barangayName: 'Bagong Pag-asa',
  addressLine: '123 Example St',
};
const person = { firstName: 'Alex', lastName: 'Santos', contactNo: '09171234567', email: 'alex@example.com' };
const document = { name: 'test.pdf', type: 'application/pdf', size: 100, content: 'dGVzdA==' };
const upload = new File(['test'], 'test.pdf', { type: 'application/pdf' });

function proposal() {
  return {
    ...defaultProposalFormData,
    businessEntity: 'Business',
    principalDecisionMakers: [{ ...person }],
    authorizedRepresentatives: [{ ...person }],
    category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure',
    services: 'Comprehensive Services', scope: 'Comprehensive Design Services',
    propertyAreaSize: '100', constructionBudget: '1M-3M',
  };
}

function partner(variant: 'supplier' | 'builder' | 'consultant') {
  return {
    ...PARTNER_FORM_INITIAL_DATA,
    variant,
    companyName: 'Example Co', firstName: 'Alex', lastName: 'Santos', message: 'We would like to collaborate.',
    addresses: [{ ...address, type: 'Office', landline: '', mapLink: '' }],
    contacts: [{ number: '09171234567', description: 'Mobile' }],
    emails: [{ email: 'alex@example.com', description: 'Work' }],
    category: 'Division 03 — Concrete', catalog: upload,
    specialty: 'Architecture', licenseLink: 'https://example.com/license', prcLicense: upload,
  };
}

function career(formType: 'internship' | 'apprenticeship' | 'studioRegulars') {
  return {
    ...CAREER_FORM_INITIAL_DATA,
    formType,
    department: 'Architectural Design & Research',
    structure: formType === 'apprenticeship' ? 'Apprenticeship / Junior Architect' : 'Full-Time Practice',
    firstName: 'Alex', pseudonym: 'Lex', lastName: 'Santos', pronoun: 'They/Them',
    applicantAddress: { ...address }, contactNumber: '09171234567', email: 'alex@example.com',
    portfolioLink: 'https://example.com/portfolio', coverVideoLink: 'https://example.com/video',
    emergencyContactPerson: {
      ...CAREER_FORM_INITIAL_DATA.emergencyContactPerson,
      name: 'Jamie Santos', relationship: 'Sibling', number: '09179876543', sameAsApplicant: true,
    },
    resumeFile: document, validIdFile: document, tinIdFile: document,
  };
}

function discovery() {
  let date = addDemoDays(todayInManila(), 7);
  while (!isPublicDateAllowed(date, 'online')) date = addDemoDays(date, 1);
  return {
    ...INITIAL_DISCOVERY_DATA,
    firstName: 'Alex', lastName: 'Santos', email: 'alex@example.com', contactNumber: '09171234567',
    clientAddress: { ...address }, address: { ...address }, meetingType: 'online' as const,
    date, startTime: '10:00', endTime: '10:30',
    projectCategory: 'Shelter', projectTypology: 'Tiny Living', projectType: 'New Structure',
  };
}

describe('proposal', () => {
  it('accepts a complete request', () => expect(proposalSchema.safeParse(proposal()).success).toBe(true));

  it.each(['businessEntity', 'category', 'typology', 'projectType', 'services', 'scope', 'propertyAreaSize', 'constructionBudget'] as const)(
    'rejects missing %s', (field) => {
      expect(proposalSchema.safeParse({ ...proposal(), [field]: '' }).success).toBe(false);
    },
  );

  it('requires a decision maker and an authorized representative', () => {
    expect(proposalSchema.safeParse({ ...proposal(), principalDecisionMakers: [] }).success).toBe(false);
    expect(proposalSchema.safeParse({ ...proposal(), authorizedRepresentatives: [] }).success).toBe(false);
  });

  it('accepts a private entity without an authorized representative', () => {
    expect(proposalSchema.safeParse({ ...proposal(), businessEntity: 'Private Entity', authorizedRepresentatives: [] }).success).toBe(true);
  });

  it('rejects invalid contact emails', () => {
    expect(proposalSchema.safeParse({ ...proposal(), principalDecisionMakers: [{ ...person, email: 'invalid' }] }).success).toBe(false);
  });
});

describe('partner applications', () => {
  it.each(['supplier', 'builder', 'consultant'] as const)('accepts a complete %s application', (variant) => {
    const data = partner(variant);
    expect(isPartnerFormDataValid(data, variant)).toBe(true);
    expect(partnerSchema.safeParse(data).success).toBe(true);
  });

  it.each(['supplier', 'builder', 'consultant'] as const)('rejects incomplete contact details for %s', (variant) => {
    expect(isPartnerFormDataValid({ ...partner(variant), emails: [{ email: 'bad', description: 'Work' }] }, variant)).toBe(false);
    expect(isPartnerFormDataValid({ ...partner(variant), contacts: [] }, variant)).toBe(false);
    expect(isPartnerFormDataValid({ ...partner(variant), addresses: [] }, variant)).toBe(false);
  });

  it('requires supplier catalog and category', () => {
    expect(isPartnerFormDataValid({ ...partner('supplier'), catalog: null }, 'supplier')).toBe(false);
    expect(isPartnerFormDataValid({ ...partner('supplier'), category: '' }, 'supplier')).toBe(false);
  });

  it('requires builder specialty and license link', () => {
    expect(isPartnerFormDataValid({ ...partner('builder'), specialty: '' }, 'builder')).toBe(false);
    expect(isPartnerFormDataValid({ ...partner('builder'), licenseLink: '' }, 'builder')).toBe(false);
  });

  it('requires consultant credentials', () => {
    expect(isPartnerFormDataValid({ ...partner('consultant'), prcLicense: null, ptrLicense: null }, 'consultant')).toBe(false);
  });
});

describe('career applications', () => {
  it.each(['internship', 'apprenticeship', 'studioRegulars'] as const)('accepts a complete %s application', (formType) => {
    expect(careerSchema.safeParse(career(formType)).success).toBe(true);
  });

  it('requires all regular documents and only a résumé for apprenticeship', () => {
    expect(getRequiredDocumentFields('Full-Time Practice', 'studioRegulars')).toEqual(['resumeFile', 'validIdFile', 'tinIdFile']);
    expect(getRequiredDocumentFields('Apprenticeship / Junior Architect', 'apprenticeship')).toEqual(['resumeFile']);
    expect(careerSchema.safeParse({ ...career('studioRegulars'), tinIdFile: null }).success).toBe(false);
    expect(careerSchema.safeParse({ ...career('apprenticeship'), validIdFile: null, tinIdFile: null, portfolioLink: '', coverVideoLink: '' }).success).toBe(true);
  });

  it('rejects incomplete addresses and emergency contact', () => {
    expect(isAddressComplete({ ...address, cityCode: '', cityName: '' })).toBe(false);
    expect(isEmergencyContactComplete({ ...career('studioRegulars').emergencyContactPerson, number: '' }, address)).toBe(false);
    expect(careerSchema.safeParse({ ...career('studioRegulars'), applicantAddress: { ...address, cityCode: '', cityName: '' } }).success).toBe(false);
  });

  it('rejects invalid email and missing required text', () => {
    expect(careerSchema.safeParse({ ...career('studioRegulars'), email: 'invalid' }).success).toBe(false);
    expect(careerSchema.safeParse({ ...career('studioRegulars'), firstName: '' }).success).toBe(false);
  });
});

describe('discovery sessions', () => {
  it('accepts a complete online session', () => {
    expect(isDiscoveryFormComplete(discovery())).toBe(true);
    expect(discoverySchema.safeParse(discovery()).success).toBe(true);
  });

  it('requires a valid client and project address', () => {
    expect(isClientDetailsValid({ ...discovery(), email: 'invalid' })).toBe(false);
    expect(isProjectDetailsValid({ ...discovery(), address: { ...address, cityCode: '', cityName: '' } })).toBe(false);
    expect(discoverySchema.safeParse({ ...discovery(), clientAddress: { ...address, cityCode: '', cityName: '' } }).success).toBe(false);
  });

  it('requires venue and URL for meet-up', () => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    const meetUp = { ...discovery(), date, meetingType: 'meet-up' as const, endTime: '11:00', venue: 'ATBP office', location: 'https://maps.example.com/place' };
    expect(discoverySchema.safeParse(meetUp).success).toBe(true);
    expect(isDiscoveryFormComplete({ ...meetUp, location: 'not-a-url' })).toBe(false);
    expect(discoverySchema.safeParse({ ...meetUp, venue: '' }).success).toBe(false);
  });

  it('accepts an all-day meet-up and rejects an online all-day request', () => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    const allDay = { ...discovery(), meetingType: 'meet-up' as const, bookingMode: 'all-day' as const,
      date, endDate: date, startTime: '', endTime: '', venue: 'ATBP office', location: 'https://maps.example.com/place' };
    expect(discoverySchema.safeParse(allDay).success).toBe(true);
    expect(isDiscoveryFormComplete(allDay)).toBe(true);
    expect(discoverySchema.safeParse({ ...allDay, meetingType: 'online' }).success).toBe(false);
    expect(discoverySchema.safeParse({ ...allDay, endDate: addDemoDays(date, -1) }).success).toBe(false);
  });

  it('rejects past dates and reversed time ranges', () => {
    expect(discoverySchema.safeParse({ ...discovery(), date: addDemoDays(todayInManila(), -1) }).success).toBe(false);
    expect(discoverySchema.safeParse({ ...discovery(), startTime: '10:00', endTime: '09:30' }).success).toBe(false);
  });
});
