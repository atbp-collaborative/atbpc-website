import { FieldConfig, PhAddress, EMPTY_PH_ADDRESS } from '@/components/forms/form-fields/types';
import { isAddressComplete } from '@/lib/forms/career.schema';
import { z } from 'zod';
import { hasMinText, hasOptionalMinText, isHttpUrl, isOptionalHttpUrl, isPhoneValid, isTextAreaValid, isUrlOrHandle } from './inputValidation';
import { DocumentDelivery, DocumentField, EMPTY_DOCUMENT_DELIVERY, isDocumentSetValid } from './documents';

export type PartnerFormVariant = 'supplier' | 'builder' | 'consultant';

export const PRONOUN_OPTIONS = ['He/Him', 'She/Her', 'They/Them', 'Prefer not to say'];

export interface PartnerFormFieldSet {
  leftColumnTop: FieldConfig[];
  leftColumnBottomGrid?: FieldConfig[]; // 2 cols for supplier, 3 cols for others
  rightColumnRowsTop: FieldConfig[][];
  rightColumnRowsMiddle?: FieldConfig[][];
  rightColumnRowsBottom?: FieldConfig[][];
}

const COMMON_RIGHT_TOP_ROWS: FieldConfig[][] = [
  [
    { type: 'text', name: 'firstName', label: 'First Name', required: true, wrapperClassName: 'sm:col-span-2' },
    { type: 'text', name: 'pseudonym', label: 'Pseudonym', wrapperClassName: 'sm:col-span-2' },
  ],
  [
    { type: 'text', name: 'middleName', label: 'Middle Name', note: "(Mother's Maiden Last Name)", wrapperClassName: 'sm:col-span-2' },
    { type: 'text', name: 'lastName', label: 'Last Name', required: true, wrapperClassName: 'sm:col-span-2' },
  ],
  [
    {
      type: 'select',
      name: 'pronoun',
      label: 'Pronoun',
      placeholder: '[ Select Pronouns ]',
      options: PRONOUN_OPTIONS,
      wrapperClassName: 'sm:col-span-2',
    },
    {
      type: 'select',
      name: 'titles',
      label: 'Titles',
      placeholder: '[ Select Title ]',
      options: ['Arch.', 'Engr.', 'IDr.', 'Atty.', 'Dr.'],
      wrapperClassName: 'sm:col-span-2',
    },
  ],
];

const COMMON_RIGHT_BOTTOM_ROWS: FieldConfig[][] = [
  [
    { type: 'text', name: 'facebook', label: 'Facebook', placeholder: 'Paste URL / Link / Handle', wrapperClassName: 'sm:col-span-1' },
    { type: 'text', name: 'instagram', label: 'Instagram', placeholder: 'Paste URL / Link / Handle', wrapperClassName: 'sm:col-span-1' },
  ],
];

export interface PartnerFormOptions {
  categories?: string[];
  specialties?: string[];
}

export const getPartnerFormFields = (
  variant: PartnerFormVariant,
  options: PartnerFormOptions = {}
): PartnerFormFieldSet => {
  const leftColumnTop: FieldConfig[] = [
    { type: 'text', name: 'companyName', label: 'Company Name / Registered Name', required: true },
  ];

  if (variant === 'supplier') {
    if (options.categories) {
      leftColumnTop.push({
        type: 'select',
        name: 'category',
        label: 'Product Category',
        required: true,
        placeholder: '[ Select Product Category ]',
        options: options.categories,
      });
    }

    leftColumnTop.push({
      type: 'textarea',
      name: 'message',
      label: 'Message of Intent',
      required: true,
      placeholder: 'Please limit your message to a 200-word count. Be brief about your intent (kindly make the composition friendly but professional)',
      grow: true,
    });

    return {
      leftColumnTop,
      rightColumnRowsTop: COMMON_RIGHT_TOP_ROWS,
    };
  }

  // builder or consultant
  if (options.specialties) {
    leftColumnTop.push({
      type: 'select',
      name: 'specialty',
      label: 'Specialty',
      required: true,
      placeholder: '[ Select Specialty ]',
      options: options.specialties,
      // @ts-ignore
      dense: true,
    });
  }

  leftColumnTop.push({
    type: 'textarea',
    name: 'message',
    label: 'Message of Intent',
    required: true,
    placeholder: 'Please limit your message to a 200-word count. Be brief about your intent (kindly make the composition friendly but professional)',
    grow: true,
  });

  return {
    leftColumnTop,
    rightColumnRowsTop: COMMON_RIGHT_TOP_ROWS,
  };
};

export interface PartnerAddress extends PhAddress {
  type: string; // 'Office' | 'Warehouse' | 'Facility'
  landline: string;
  mapLink: string;
}

export interface PartnerContact {
  number: string;
  description: string;
}

export interface PartnerEmail {
  email: string;
  description: string; // 'Primary' | 'Personal' | 'Operations' etc
}

export const PARTNER_FORM_INITIAL_DATA = {
  companyName: '',
  category: '',
  message: '',
  specialty: '',
  licenseLink: '',
  firstName: '',
  pseudonym: '',
  middleName: '',
  lastName: '',
  pronoun: '',
  titles: '',
  addresses: [{ ...EMPTY_PH_ADDRESS, type: '', landline: '', mapLink: '' }] as PartnerAddress[],
  contacts: [{ number: '', description: '' }] as PartnerContact[],
  emails: [{ email: '', description: '' }] as PartnerEmail[],
  facebook: '',
  instagram: '',
  websiteLink: '',
  catalog: null as File | null,
  document: null as File | null,
  secRegistration: null as File | null,
  birRegistration: null as File | null,
  dtiRegistration: null as File | null,
  philgepsRegistration: null as File | null,
  prcLicense: null as File | null,
  ptrLicense: null as File | null,
  documentDelivery: { ...EMPTY_DOCUMENT_DELIVERY, folderNames: {} } as DocumentDelivery,
};

export type PartnerFormData = typeof PARTNER_FORM_INITIAL_DATA;

export const partnerSchema = z.object({
  variant: z.enum(['supplier', 'builder', 'consultant']),
  companyName: z.string().refine(hasMinText, 'Company name must be at least 3 characters'),
  category: z.string().optional(),
  message: z.string().refine(value => isTextAreaValid(value, true), 'Use 3 or more characters and at most 200 words'),
  specialty: z.string().optional(),
  licenseLink: z.string().refine(hasOptionalMinText, 'PCAB license must be at least 3 characters').optional(),
  firstName: z.string().min(1, "First Name is required"),
  pseudonym: z.string().optional(),
  middleName: z.string().optional(),
  lastName: z.string().min(1, "Last Name is required"),
  pronoun: z.string().optional(),
  titles: z.string().optional(),
  addresses: z.array(z.any()).min(1, "At least one address is required"),
  contacts: z.array(z.any()).min(1, "At least one contact is required"),
  emails: z.array(z.any()).min(1, "At least one email is required"),
  facebook: z.string().refine(isUrlOrHandle, 'Enter a URL or handle').optional(),
  instagram: z.string().refine(isUrlOrHandle, 'Enter a URL or handle').optional(),
  websiteLink: z.string().refine(isOptionalHttpUrl, 'Enter a valid website URL').optional(),
  catalog: z.any().optional(),
  document: z.any().optional(),
  secRegistration: z.any().optional(),
  birRegistration: z.any().optional(),
  dtiRegistration: z.any().optional(),
  philgepsRegistration: z.any().optional(),
  prcLicense: z.any().optional(),
  ptrLicense: z.any().optional(),
  documentDelivery: z.any().optional(),
}).superRefine((data, context) => {
  if (!isPartnerFormDataValid(data, data.variant)) {
    context.addIssue({ code: 'custom', message: 'Complete the required partner application fields' });
  }
});

export function isPartnerAddressValid(address?: PartnerAddress | null): boolean {
  if (!address) return false;
  return Boolean(address.type?.trim() && isAddressComplete(address) && hasOptionalMinText(address.addressLine) &&
    (!address.landline?.trim() || isPhoneValid(address.landline)) && isOptionalHttpUrl(address.mapLink));
}

export function isPartnerEmailValid(item?: PartnerEmail | null): boolean {
  if (!item) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return Boolean(item.email?.trim() && emailRegex.test(item.email.trim()) && hasMinText(item.description));
}

export function isPartnerContactValid(item?: PartnerContact | null): boolean {
  if (!item) return false;
  return isPhoneValid(item.number) && hasMinText(item.description);
}

export function getPartnerDocumentFields(variant: PartnerFormVariant): DocumentField[] {
  const fields: DocumentField[] = [
    { name: 'secRegistration', label: 'SEC Registration', accept: '.pdf,.jpg,.jpeg,.gif,.png' },
    { name: 'birRegistration', label: 'BIR Registration', accept: '.pdf,.jpg,.jpeg,.gif,.png' },
    { name: 'dtiRegistration', label: 'DTI Registration', accept: '.pdf,.jpg,.jpeg,.gif,.png' },
    { name: 'philgepsRegistration', label: 'PhilGEPS Registration', accept: '.pdf,.jpg,.jpeg,.gif,.png' },
  ];
  if (variant === 'consultant') fields.push(
    { name: 'prcLicense', label: 'PRC License', accept: '.pdf,.jpg,.jpeg,.gif,.png' },
    { name: 'ptrLicense', label: 'PTR License', accept: '.pdf,.jpg,.jpeg,.gif,.png' },
  );
  if (variant === 'supplier') fields.push({ name: 'catalog', label: 'Catalog', required: true, accept: '.pdf' });
  return fields;
}

export function isPartnerDocumentsValid(
  docs: {
    secRegistration?: any;
    birRegistration?: any;
    dtiRegistration?: any;
    philgepsRegistration?: any;
    prcLicense?: any;
    ptrLicense?: any;
    catalog?: any;
    documentDelivery?: DocumentDelivery;
  },
  variant: PartnerFormVariant
): boolean {
  if (variant === 'builder') return true;
  const files = Object.fromEntries(getPartnerDocumentFields(variant).map(field => [field.name, docs[field.name as keyof typeof docs]]));
  return isDocumentSetValid(getPartnerDocumentFields(variant), docs.documentDelivery, files,
    variant === 'consultant' ? ['prcLicense', 'ptrLicense'] : [], variant === 'consultant' ? 3 : 1);
}

type PartnerValidationData = Pick<PartnerFormData, 'companyName' | 'firstName' | 'lastName' | 'message' | 'addresses' | 'emails' | 'contacts'> & Partial<PartnerFormData>;

export function isPartnerFormDataValid(data: PartnerValidationData, variant: PartnerFormVariant): boolean {
  const hasText = (value?: string) => Boolean(value?.trim());
  return Boolean(
    hasMinText(data.companyName) &&
    hasText(data.firstName) &&
    hasText(data.lastName) &&
    isTextAreaValid(data.message, true) &&
    data.addresses.length > 0 && data.addresses.every(isPartnerAddressValid) &&
    data.emails.length > 0 && data.emails.every(isPartnerEmailValid) &&
    data.contacts.length > 0 && data.contacts.every(isPartnerContactValid) &&
    isPartnerDocumentsValid(data, variant) &&
    (variant !== 'supplier' || hasText(data.category)) &&
    (variant !== 'builder' || (hasText(data.specialty) && hasMinText(data.licenseLink))) &&
    (variant !== 'consultant' || hasText(data.specialty))
  );
}

export function isPartnerSocialValid(links: {
  facebook?: string | null;
  instagram?: string | null;
  websiteLink?: string | null;
}): boolean {
  return Boolean(
    (links.facebook?.trim() && isUrlOrHandle(links.facebook)) ||
    (links.instagram?.trim() && isUrlOrHandle(links.instagram)) ||
    (links.websiteLink?.trim() && isHttpUrl(links.websiteLink))
  );
}
