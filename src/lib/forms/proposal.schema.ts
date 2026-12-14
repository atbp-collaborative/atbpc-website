import { z } from 'zod';
import { EMPTY_PH_ADDRESS, PhAddress } from '@/components/forms/form-fields/types';
import { hasMinText, isPhoneValid, isTextAreaValid, normalizePhone } from './inputValidation';
import { MAX_PROPOSAL_ATTACHMENTS, STANDARD_MAX_FILE_BYTES } from './fileValidation';
import { DocumentDelivery, EMPTY_DOCUMENT_DELIVERY, isDocumentSetValid } from './documents';

const filled = (value?: string | null) => Boolean(value?.trim());

export function isProposalAddressComplete(address?: PhAddress | null): boolean {
  if (!address || !filled(address.country) || !hasMinText(address.addressLine)) return false;
  if (address.country === 'Philippines') {
    return [address.regionCode, address.provinceCode, address.cityCode, address.barangayCode].every(filled);
  }
  return [address.regionName, address.provinceName, address.cityName, address.barangayName].every(hasMinText);
}

const addressSchema = z.custom<PhAddress>((value) => isProposalAddressComplete(value as PhAddress), 'Complete every address field');
const documentSchema = z.object({
  name: z.string().min(1),
  type: z.string(),
  size: z.number().max(STANDARD_MAX_FILE_BYTES),
  content: z.string().min(1),
});
const uploadedDocumentSchema = z.union([documentSchema, z.custom<File>(value => typeof File !== 'undefined' && value instanceof File && value.size <= STANDARD_MAX_FILE_BYTES)]);
const proposalDocumentFields = [
  { name: 'attachments', label: 'References / attachments', accept: '.pdf', multiple: true },
  { name: 'tctDocument', label: 'TCT / OCT / CCT', required: true, accept: '.pdf' },
  { name: 'lotPlanDocument', label: 'Lot Plan / Lease Plan', required: true, accept: '.pdf' },
  { name: 'dorDocument', label: 'Deed of Restrictions', required: true, accept: '.pdf' },
];
export const getProposalDocumentFields = () => proposalDocumentFields;

export const personSchema = z.object({
  firstName: z.string().trim().min(1, 'Given name is required'),
  middleName: z.string().optional(),
  lastName: z.string().trim().min(1, 'Last name is required'),
  title: z.string().optional(),
  contactNo: z.string().refine(isPhoneValid, 'Enter a valid contact number').transform(normalizePhone),
  email: z.string().email('Valid email is required'),
});

const contactFields = {
  clientAddress: addressSchema,
  principalDecisionMakers: z.array(personSchema).min(1, 'At least one principal decision maker is required').max(2),
};

const contactSchema = z.discriminatedUnion('businessEntity', [
  z.object({ ...contactFields, businessEntity: z.literal('Private Entity') }),
  z.object({
    ...contactFields,
    businessEntity: z.literal('Business'),
    businessName: z.string().refine(hasMinText, 'Business name must be at least 3 characters'),
    landline: z.string().refine(isPhoneValid, 'Enter a valid landline number').transform(normalizePhone),
    authorizedRepresentatives: z.array(personSchema).min(1, 'Authorized representative is required for a business entity').max(1),
  }),
]);

const servicesSchema = z.object({
  category: z.string().min(1, 'Category is required'),
  typology: z.string().min(1, 'Typology is required'),
  projectType: z.string().min(1, 'Project type is required'),
  services: z.string().optional(),
  scope: z.string().optional(),
});

const propertySchema = z.object({
  propertyAreaType: z.string().refine(value => ['tla', 'tua'].includes(value), 'Area type is required'),
  propertyAreaSize: z.string().min(1, 'Property area size is required'),
  projectAddress: addressSchema,
  mapCoordinates: z.object({
    lat: z.number(),
    lng: z.number(),
    address: z.string().min(1, 'Map address is required')
  }).optional().nullable(),

  constructionBudget: z.string().min(1, 'Construction budget is required'),
  targetDate: z.string().min(1, 'Target date is required'),
});

const additionalSchema = z.object({
  attachments: z.array(z.object({
    name: z.string(),
    type: z.string(),
    size: z.number().max(STANDARD_MAX_FILE_BYTES),
    content: z.string() // base64
  })).max(MAX_PROPOSAL_ATTACHMENTS).optional(),
  
  superstitions: z.string().refine(value => isTextAreaValid(value), 'Use 3 or more characters and at most 200 words').optional(),

  tctDocument: uploadedDocumentSchema.optional(),
  lotPlanDocument: uploadedDocumentSchema.optional(),
  dorDocument: uploadedDocumentSchema.optional(),
  documentDelivery: z.any().optional(),

  hasProjectManager: z.string().min(1, 'Project manager declaration is required'),
  additionalInfo: z.string().refine(value => isTextAreaValid(value), 'Use 3 or more characters and at most 200 words').optional(),
}).superRefine((data, ctx) => {
  if (!isDocumentSetValid(proposalDocumentFields, data.documentDelivery,
      { attachments: data.attachments, tctDocument: data.tctDocument, lotPlanDocument: data.lotPlanDocument, dorDocument: data.dorDocument })) {
    ctx.addIssue({ code: 'custom', message: 'Complete the required documents or shared folder information', path: ['documentDelivery'] });
  }
  if (data.hasProjectManager === 'Yes' && !isTextAreaValid(data.additionalInfo, true)) {
    ctx.addIssue({ code: 'custom', message: 'Project manager or builder details are required', path: ['additionalInfo'] });
  }
});

export const proposalSchema = z.intersection(z.intersection(contactSchema, servicesSchema), z.intersection(propertySchema, additionalSchema));

export const isProposalContactComplete = (data: Partial<ProposalFormData>) => contactSchema.safeParse(data).success;
export const isProposalServicesComplete = (data: Partial<ProposalFormData>) => servicesSchema.safeParse(data).success;
export const isProposalPropertyComplete = (data: Partial<ProposalFormData>) => propertySchema.safeParse(data).success;
export const isProposalAdditionalComplete = (data: Partial<ProposalFormData>) => additionalSchema.safeParse(data).success;

type AdditionalData = z.infer<typeof additionalSchema>;
type DocumentKeys = 'tctDocument' | 'lotPlanDocument' | 'dorDocument';
export type ProposalFormData = {
  businessEntity: string;
  businessName?: string;
  clientAddress: PhAddress;
  landline?: string;
  principalDecisionMakers: z.infer<typeof personSchema>[];
  authorizedRepresentatives?: Partial<z.infer<typeof personSchema>>[];
} & z.infer<typeof servicesSchema> & z.infer<typeof propertySchema> &
  Omit<AdditionalData, DocumentKeys> & Partial<Pick<AdditionalData, DocumentKeys>>;

export const defaultProposalFormData: ProposalFormData = {
  businessEntity: '',
  businessName: '',
  clientAddress: { ...EMPTY_PH_ADDRESS } as any,
  landline: '',
  principalDecisionMakers: [{ firstName: '', lastName: '', contactNo: '', email: '' }] as any,
  authorizedRepresentatives: [{ firstName: '', lastName: '', contactNo: '', email: '' }] as any,
  category: '',
  typology: '',
  projectType: '',
  services: '',
  scope: '',
  propertyAreaType: '',
  propertyAreaSize: '',
  projectAddress: { ...EMPTY_PH_ADDRESS } as any,
  mapCoordinates: null,
  constructionBudget: '',
  targetDate: '',
  attachments: [],
  documentDelivery: { ...EMPTY_DOCUMENT_DELIVERY, folderNames: {} } as DocumentDelivery,
  superstitions: '',
  hasProjectManager: '',
  additionalInfo: '',
};

export const CATEGORY_OPTIONS = [
  { value: 'Shelter', label: 'Shelter' },
  { value: 'Livelihood', label: 'Livelihood' },
  { value: 'Community', label: 'Community' },
];

export const TYPOLOGY_MAPPING: Record<string, { value: string; label: string }[]> = {
  'Shelter': [
    { value: 'Tiny Living', label: 'Tiny Living' },
    { value: 'Multi-Generational', label: 'Multi-Generational' },
    { value: 'Vacation Homes', label: 'Vacation Homes' },
  ],
  'Livelihood': [
    { value: 'Food & Beverage', label: 'Food & Beverage' },
    { value: 'Retail & Lifestyle', label: 'Retail & Lifestyle' },
    { value: 'Workspaces', label: 'Workspaces' },
  ],
  'Community': [
    { value: 'Shared Spaces', label: 'Shared Spaces' },
    { value: 'Shared Places', label: 'Shared Places' },
    { value: 'Sacred Structures', label: 'Sacred Structures' },
  ]
};

export const PROJECT_TYPE_OPTIONS = [
  { value: 'New Structure', label: 'New Structure' },
  { value: 'Renovation', label: 'Renovation' },
  { value: 'Extension', label: 'Extension' },
  { value: 'Fit-out', label: 'Fit-out' },
];

export const SERVICES_OPTIONS = [
  { value: 'Comprehensive Services', label: 'Comprehensive Services' },
  { value: 'Piecework Services', label: 'Piecework Services' },
  { value: 'Consultation & Retainer Services', label: 'Consultation & Retainer Services' },
];

// Based on OUR_SERVICES_DATA
export const SCOPE_MAPPING: Record<string, { value: string; label: string; desc?: string }[]> = {
  'Comprehensive Services': [
    { value: 'Comprehensive Design Services', label: 'Comprehensive Design Services' },
    { value: 'Comprehensive Management Services', label: 'Comprehensive Management Services' },
    { value: 'Building Construction Services', label: 'Building Construction Services' },
  ],
  'Piecework Services': [
    { value: 'Architectural Interiors', label: 'Architectural Interiors' },
    { value: 'Lighting Design', label: 'Lighting Design' },
    { value: 'Site Planning', label: 'Site Planning' },
    { value: 'Document & Assessment', label: 'Document & Assessment' },
    { value: 'Code Compliance', label: 'Code Compliance' },
    { value: 'Permit Processing', label: 'Permit Processing' },
    { value: 'Masonry', label: 'Masonry' },
    { value: 'Paint Jobs', label: 'Paint Jobs' },
  ],
  'Consultation & Retainer Services': [
    { value: 'Consultation', label: 'Consultation' },
    { value: 'Retainer', label: 'Retainer' },
  ]
};

export const BUDGET_OPTIONS = [
  { value: '1M-3M', label: 'Php 1,000,000 - 3M' },
  { value: '4M-6M', label: 'Php 4,000,000 - 6M' },
  { value: '7M-12M', label: 'Php 7,000,000 - 12M' },
  { value: '12M+', label: 'Php 12,000,000 above' },
];
