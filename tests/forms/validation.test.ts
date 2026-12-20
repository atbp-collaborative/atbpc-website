import { describe, expect, it } from 'vitest';
import { addDemoDays, isPublicDateAllowed, todayInManila } from '@/lib/calendar/calendar-demo';
import { careerSchema, CAREER_FORM_INITIAL_DATA, getRequiredDocumentFields, isAddressComplete, isEmergencyContactComplete } from '@/lib/forms/career.schema';
import { discoverySchema, INITIAL_DISCOVERY_DATA, isClientDetailsValid, isDiscoveryFormComplete, isProjectDetailsValid } from '@/lib/forms/discovery.schema';
import { partnerSchema, PARTNER_FORM_INITIAL_DATA, isPartnerFormDataValid } from '@/lib/forms/partner.schema';
import { defaultProposalFormData, proposalSchema, isProposalAddressComplete, isProposalContactComplete, isProposalServicesComplete, isProposalPropertyComplete, isProposalAdditionalComplete } from '@/lib/forms/proposal.schema';
import { hasInput, hasUploadedFile, isEmailInputValid, isFullAddressComplete } from '@/lib/forms/modalValidation';
import { isHttpUrl, isPhoneValid, isTextAreaValid, isUrlOrHandle, normalizePhone } from '@/lib/forms/inputValidation';
import { CATALOG_MAX_FILE_BYTES, STANDARD_MAX_FILE_BYTES, validateUpload } from '@/lib/forms/fileValidation';
import { PDFDocument } from 'pdf-lib';
import { DOCUMENT_TOTAL_MAX_BYTES, documentDraftDirty, getDocumentTotalBytes, isDocumentSetValid, isSharedFolderUrl } from '@/lib/forms/documents';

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

describe('modal field completion', () => {
  it('checks every visible address field for Philippine and foreign addresses', () => {
    expect(isFullAddressComplete(address)).toBe(true);
    expect(isFullAddressComplete({ ...address, barangayCode: '' })).toBe(false);
    const foreign = { ...address, country: 'Albania', regionName: 'Tirana', provinceName: 'Tirana', cityName: 'Tirana', barangayName: 'Central' };
    expect(isFullAddressComplete(foreign)).toBe(true);
    expect(isFullAddressComplete({ ...foreign, provinceName: '' })).toBe(false);
  });

  it('rejects blank text and malformed email input', () => {
    expect(hasInput('  ')).toBe(false);
    expect(isEmailInputValid('invalid')).toBe(false);
    expect(isEmailInputValid('alex@example.com')).toBe(true);
    expect(hasUploadedFile({})).toBe(false);
    expect(hasUploadedFile(upload)).toBe(true);
  });
});

describe('shared intake rules', () => {
  it('normalizes mobile and landline inputs with the default +63 code', () => {
    expect(normalizePhone('0917 123 4567')).toBe('+639171234567');
    expect(normalizePhone('(02) 8123-4567')).toBe('+63281234567');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(isPhoneValid('phone 0917 123 4567')).toBe(false);
  });

  it('requires actual URLs for link fields while allowing social handles', () => {
    expect(isHttpUrl('https://example.com/portfolio')).toBe(true);
    expect(isHttpUrl('@atbpc')).toBe(false);
    expect(isUrlOrHandle('@atbpc')).toBe(true);
    expect(isTextAreaValid('Hi', true)).toBe(false);
    expect(isTextAreaValid('one '.repeat(201), true)).toBe(false);
  });

  it('accepts a valid PDF and rejects oversized and invalid PDFs', async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const valid = new File([Buffer.from(await pdf.save())], 'sample.pdf', { type: 'application/pdf' });
    expect(await validateUpload(valid, '.pdf')).toBeNull();
    expect(await validateUpload(new File(['not a pdf'], 'sample.pdf', { type: 'application/pdf' }), '.pdf')).toMatch(/valid PDF/);
    expect(await validateUpload(new File([new Uint8Array(STANDARD_MAX_FILE_BYTES + 1)], 'large.pdf', { type: 'application/pdf' }), '.pdf')).toMatch(/5 MB/);
    expect(CATALOG_MAX_FILE_BYTES).toBe(100 * 1024 * 1024);
  });
});

describe('centralized document delivery', () => {
  const fields = [{ name: 'license', label: 'License', required: true }, { name: 'extra', label: 'Extra' }];
  const uploadDelivery = { mode: 'upload' as const, sharedFolderUrl: '', folderNames: {} };
  const linkedDelivery = { mode: 'link' as const, sharedFolderUrl: 'https://drive.google.com/drive/folders/example', folderNames: { license: 'Licenses' } };

  it('enforces the combined 4 MiB upload limit', () => {
    const exact = { license: { name: 'license.pdf', type: 'application/pdf', size: DOCUMENT_TOTAL_MAX_BYTES - 10 }, extra: { name: 'extra.pdf', type: 'application/pdf', size: 10 } };
    expect(getDocumentTotalBytes(exact)).toBe(DOCUMENT_TOTAL_MAX_BYTES);
    expect(isDocumentSetValid(fields, uploadDelivery, exact)).toBe(true);
    expect(isDocumentSetValid(fields, uploadDelivery, { ...exact, extra: { ...exact.extra, size: 11 } })).toBe(false);
  });

  it('requires a supported sharing URL and a folder name for each required document', () => {
    expect(isDocumentSetValid(fields, linkedDelivery, {})).toBe(true);
    expect(isDocumentSetValid(fields, { ...linkedDelivery, folderNames: { license: '  ' } }, {})).toBe(false);
    expect(isDocumentSetValid(fields, { ...linkedDelivery, folderNames: { license: 'A/B' } }, {})).toBe(false);
    expect(isSharedFolderUrl('https://1drv.ms/f/example')).toBe(true);
    expect(isSharedFolderUrl('https://www.icloud.com/iclouddrive/example')).toBe(true);
    expect(isSharedFolderUrl('https://example.com/folder')).toBe(false);
    expect(isSharedFolderUrl('http://drive.google.com/drive/folders/example')).toBe(false);
  });

  it('detects edits to files, folders, links, and the selected method', () => {
    const saved = { delivery: uploadDelivery, files: { license: upload } };
    expect(documentDraftDirty(saved, { delivery: uploadDelivery, files: { license: upload } })).toBe(false);
    expect(documentDraftDirty(saved, { delivery: uploadDelivery, files: { license: null } })).toBe(true);
    expect(documentDraftDirty(saved, { delivery: linkedDelivery, files: {} })).toBe(true);
    expect(documentDraftDirty({ delivery: linkedDelivery, files: {} }, { delivery: { ...linkedDelivery, folderNames: { license: 'Other' } }, files: {} })).toBe(true);
  });
});

function proposal() {
  return {
    ...defaultProposalFormData,
    businessEntity: 'Business', businessName: 'Example Business', landline: '0212345678',
    clientAddress: { ...address }, projectAddress: { ...address },
    principalDecisionMakers: [{ ...person }],
    authorizedRepresentatives: [{ ...person }],
    category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure',
    services: 'Comprehensive Services', scope: 'Comprehensive Design Services',
    propertyAreaType: 'tla', propertyAreaSize: '100', constructionBudget: '1M-3M', targetDate: '2027-01-01',
    tctDocument: document, lotPlanDocument: document, dorDocument: document, hasProjectManager: 'No',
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
    secRegistration: upload, birRegistration: upload,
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

  it.each(['businessEntity', 'businessName', 'landline', 'category', 'typology', 'projectType', 'propertyAreaType', 'propertyAreaSize', 'constructionBudget', 'targetDate', 'hasProjectManager'] as const)(
    'rejects missing %s', (field) => {
      expect(proposalSchema.safeParse({ ...proposal(), [field]: '' }).success).toBe(false);
    },
  );

  it('requires a decision maker and an authorized representative', () => {
    expect(proposalSchema.safeParse({ ...proposal(), principalDecisionMakers: [] }).success).toBe(false);
    expect(proposalSchema.safeParse({ ...proposal(), authorizedRepresentatives: [] }).success).toBe(false);
  });

  it('accepts a private entity without an authorized representative', () => {
    const privateRequest = {
      ...proposal(), businessEntity: 'Private Entity', businessName: '', landline: '',
      authorizedRepresentatives: [{ email: 'stale-invalid-email' }],
    };
    expect(isProposalContactComplete(privateRequest)).toBe(true);
    const result = proposalSchema.safeParse(privateRequest);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).not.toHaveProperty('businessName');
      expect(result.data).not.toHaveProperty('landline');
      expect(result.data).not.toHaveProperty('authorizedRepresentatives');
    }
    expect(isProposalContactComplete({ ...privateRequest, principalDecisionMakers: [{ ...person, email: '' }] })).toBe(false);
    expect(isProposalContactComplete({ ...privateRequest, businessEntity: 'Business' })).toBe(false);
  });

  it('rejects invalid contact emails', () => {
    expect(proposalSchema.safeParse({ ...proposal(), principalDecisionMakers: [{ ...person, email: 'invalid' }] }).success).toBe(false);
  });

  it('requires every displayed address field and each added decision maker', () => {
    expect(isProposalAddressComplete({ ...address, barangayCode: '' })).toBe(false);
    expect(proposalSchema.safeParse({ ...proposal(), clientAddress: { ...address, addressLine: '' } }).success).toBe(false);
    expect(proposalSchema.safeParse({ ...proposal(), projectAddress: { ...address, cityCode: '' } }).success).toBe(false);
    expect(proposalSchema.safeParse({ ...proposal(), principalDecisionMakers: [person, { ...person, contactNo: '' }] }).success).toBe(false);
  });

  it('requires all documents and conditional declaration details', () => {
    for (const field of ['tctDocument', 'lotPlanDocument', 'dorDocument'] as const) {
      expect(proposalSchema.safeParse({ ...proposal(), [field]: undefined }).success).toBe(false);
    }
    expect(proposalSchema.safeParse({ ...proposal(), hasProjectManager: 'Yes', additionalInfo: '' }).success).toBe(false);
    expect(proposalSchema.safeParse({ ...proposal(), hasProjectManager: 'Yes', additionalInfo: 'Jane Smith' }).success).toBe(true);
  });

  it('accepts a shared folder in place of proposal uploads', () => {
    const linked = { ...proposal(), tctDocument: undefined, lotPlanDocument: undefined, dorDocument: undefined,
      documentDelivery: { mode: 'link', sharedFolderUrl: 'https://drive.google.com/drive/folders/proposal',
        folderNames: { tctDocument: 'Title', lotPlanDocument: 'Plans', dorDocument: 'Restrictions' } } };
    expect(proposalSchema.safeParse(linked).success).toBe(true);
    expect(proposalSchema.safeParse({ ...linked, documentDelivery: { ...linked.documentDelivery, folderNames: { tctDocument: 'Title' } } }).success).toBe(false);
  });

  it('uses the same rules for page progression and submission', () => {
    const complete = proposal();
    expect([isProposalContactComplete, isProposalServicesComplete, isProposalPropertyComplete, isProposalAdditionalComplete].every(check => check(complete))).toBe(true);
    expect(isProposalContactComplete({ ...complete, businessName: '' })).toBe(false);
    expect(isProposalServicesComplete({ ...complete, typology: '' })).toBe(false);
    expect(isProposalPropertyComplete({ ...complete, targetDate: '' })).toBe(false);
    expect(isProposalAdditionalComplete({ ...complete, dorDocument: undefined })).toBe(false);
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

  it('accepts the supplier catalog and consultant credentials by shared folder', () => {
    const supplier = { ...partner('supplier'), catalog: null, documentDelivery: { mode: 'link' as const, sharedFolderUrl: 'https://1drv.ms/f/example', folderNames: { catalog: 'Catalog' } } };
    expect(isPartnerFormDataValid(supplier, 'supplier')).toBe(true);
    const consultant = { ...partner('consultant'), prcLicense: null, ptrLicense: null,
      documentDelivery: { mode: 'link' as const, sharedFolderUrl: 'https://drive.google.com/drive/folders/credentials', folderNames: { prcLicense: 'PRC', secRegistration: 'SEC', birRegistration: 'BIR' } } };
    expect(isPartnerFormDataValid(consultant, 'consultant')).toBe(true);
  });

  it('requires builder specialty and license link', () => {
    expect(isPartnerFormDataValid({ ...partner('builder'), specialty: '' }, 'builder')).toBe(false);
    expect(isPartnerFormDataValid({ ...partner('builder'), licenseLink: '' }, 'builder')).toBe(false);
  });

  it('requires three consultant supporting documents in upload and link modes', () => {
    const data = { ...partner('consultant'), secRegistration: null, birRegistration: null };
    expect(isPartnerFormDataValid(data, 'consultant')).toBe(false);
    expect(isPartnerFormDataValid({ ...data, secRegistration: upload }, 'consultant')).toBe(false);
    expect(isPartnerFormDataValid({ ...data, secRegistration: upload, birRegistration: upload }, 'consultant')).toBe(true);
    const documentDelivery = { mode: 'link' as const, sharedFolderUrl: 'https://drive.google.com/drive/folders/credentials', folderNames: { prcLicense: 'PRC', secRegistration: 'SEC' } };
    expect(isPartnerFormDataValid({ ...partner('consultant'), documentDelivery }, 'consultant')).toBe(false);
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

  it('accepts the required career documents by shared folder', () => {
    const linked = { ...career('studioRegulars'), resumeFile: null, validIdFile: null, tinIdFile: null,
      documentDelivery: { mode: 'link', sharedFolderUrl: 'https://www.icloud.com/iclouddrive/example',
        folderNames: { resumeFile: 'Resume', validIdFile: 'ID', tinIdFile: 'Tax' } } };
    expect(careerSchema.safeParse(linked).success).toBe(true);
    expect(careerSchema.safeParse({ ...linked, documentDelivery: { ...linked.documentDelivery, sharedFolderUrl: 'https://example.com/files' } }).success).toBe(false);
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
    let weekend = date;
    while (new Date(`${weekend}T00:00:00Z`).getUTCDay() !== 6) weekend = addDemoDays(weekend, 1);
    expect(discoverySchema.safeParse({ ...allDay, date: weekend, endDate: addDemoDays(weekend, 1) }).success).toBe(true);
  });

  it('accepts Quick Meet-up All Day only for meet-ups', () => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    const allDay = { ...discovery(), meetingType: 'meet-up' as const, bookingMode: 'timed' as const,
      date, startTime: 'all-day', endTime: '', venue: 'ATBP office', location: 'https://maps.example.com/place' };
    expect(discoverySchema.safeParse(allDay).success).toBe(true);
    expect(discoverySchema.safeParse({ ...allDay, meetingType: 'online' }).success).toBe(false);
  });

  it('rejects past dates and reversed time ranges', () => {
    expect(discoverySchema.safeParse({ ...discovery(), date: addDemoDays(todayInManila(), -1) }).success).toBe(false);
    expect(discoverySchema.safeParse({ ...discovery(), startTime: '10:00', endTime: '09:30' }).success).toBe(false);
  });
});
