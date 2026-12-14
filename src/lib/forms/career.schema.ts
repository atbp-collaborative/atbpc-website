import {
  FieldConfig,
  PhAddress,
  EMPTY_PH_ADDRESS,
} from "@/components/forms/form-fields/types";
import { z } from "zod";
import { hasMinText, hasOptionalMinText, isHttpUrl, isOptionalHttpUrl, isPhoneValid, isTextAreaValid, isUrlOrHandle } from './inputValidation';
import { DocumentDelivery, EMPTY_DOCUMENT_DELIVERY, isDocumentSetValid } from './documents';

export interface FacultyContactInfo {
  name: string;
  contactNumber: string;
  landline: string;
  email: string;
}

export type FacultyContacts = {
  dean: FacultyContactInfo;
  chairperson: FacultyContactInfo;
  ojtInstructor: FacultyContactInfo;
  guidanceOfficer: FacultyContactInfo;
  disciplineOfficer: FacultyContactInfo;
};

export const EMPTY_FACULTY_CONTACT: FacultyContactInfo = { name: "", contactNumber: "", landline: "", email: "" };

/**
 * studio-regulars / internship-program / apprenticeship-program all render
 * CareerForm today with an identical field set — only the pre-selected
 * `structure` option differs (see CareerForm's `initialStructure` prop).
 * This is still keyed by program type so a future divergence (e.g. the
 * studio regulars type wanting a PRC-number field) is a data change here, not a
 * new component.
 */
export type CareerFormType = "internship" | "apprenticeship" | "studioRegulars";

const DEPARTMENTS = [
  "Architectural Design & Research",
  "Interior & Spatial Design",
  "Engineering & Construction Support",
  "Modular & F&B Practice",
  "Studio Operations & Administration",
];

const STRUCTURES = [
  "Full-Time Practice",
  "Apprenticeship / Junior Architect",
  "Project-Based Consultancy",
  "Internship Fellowship",
];

const LEFT_COLUMN_TOP: FieldConfig[] = [
  {
    type: "select",
    name: "department",
    label: "Department",
    required: true,
    options: DEPARTMENTS,
    placeholder: "[ Select Department ]",
  },
  {
    type: "select",
    name: "structure",
    label: "Role",
    required: true,
    options: STRUCTURES,
    placeholder: "[ Select a Department First ]",
  },
];

const JOB_DESCRIPTION_FIELD: FieldConfig = {
  type: "textarea",
  name: "jobDescription",
  label: "",
  placeholder: "Job Description Here",
  grow: true,
};

const UPLOAD_ROW: FieldConfig[] = [
  {
    type: "file",
    name: "resumeFile",
    label: "Resume",
    required: true,
    dropHint: "Click / Drag to Upload Resume",
    typeHint: "(PDF Only)",
  },
  {
    type: "url",
    name: "portfolioLink",
    label: "Portfolio",
    required: true,
    placeholder: "Paste Here Link to Flipbook. (Sorry No PDF)",
  },
  {
    type: "url",
    name: "coverVideoLink",
    label: "Cover Video",
    required: true,
    placeholder: "Paste Here Link to Cover Video",
  },
];

// Each entry is one visual row — 2 fields render as a 2-col grid, 1 renders full-width.
const RIGHT_COLUMN_ROWS: FieldConfig[][] = [
  [
    {
      type: "text",
      name: "firstName",
      label: "First Name",
      required: true,
      wrapperClassName: "sm:col-span-2",
    },
    {
      type: "text",
      name: "pseudonym",
      label: "Pseudonym",
      required: true,
      wrapperClassName: "sm:col-span-2",
    },
  ],
  [
    {
      type: "text",
      name: "middleName",
      label: "Middle Name",
      note: "(Mother's Maiden Last Name)",
      wrapperClassName: "sm:col-span-2",
    },
    {
      type: "text",
      name: "lastName",
      label: "Last Name",
      required: true,
      wrapperClassName: "sm:col-span-2",
    },
  ],
  [
    {
      type: "select",
      name: "pronoun",
      label: "Pronoun",
      required: true,
      placeholder: "[ Select Pronouns ]",
      options: ["He/Him", "She/Her", "They/Them", "Prefer not to say"],
      wrapperClassName: "sm:col-span-1",
    },
    {
      type: "text",
      name: "titles",
      label: "Titles",
      wrapperClassName: "sm:col-span-1",
    },
    {
      type: "email",
      name: "email",
      label: "Email Address",
      required: true,
      wrapperClassName: "sm:col-span-2",
    },
  ],
  [{ type: "address", name: "applicantAddress", label: "", dense: true, required: true }],
  [
    {
      type: "tel",
      name: "contactNumber",
      label: "Contact Number",
      required: true,
      placeholder: "Must be Viber & Whatsapp Ready",
      wrapperClassName: "sm:col-span-1",
    },
    {
      type: "div",
      name: "emergencyContact",
      label: "Emergency Contact",
      wrapperClassName: "sm:col-span-1",
    },
    {
      type: "text",
      name: "facebook",
      label: "Facebook",
      placeholder: "Paste URL / Link / Handle",
      wrapperClassName: "sm:col-span-1",
    },
    {
      type: "text",
      name: "instagram",
      label: "Instagram",
      placeholder: "Paste URL / Link / Handle",
      wrapperClassName: "sm:col-span-1",
    },
  ],
];

const APPRENTICESHIP_DEPARTMENTS = [
  "Admin Team (Finance, Marketing, Coordination)",
  "Production Team (Design & Technical)",
  "Project Management Team (Procurement, Logistics, Administration)",
  "Construction Team (Supervision, Manpower)",
];

const APPRENTICESHIP_STRUCTURES = [
  "Curriculum-based Internship (CHED Memorandum Order No. 104, Series of 2017)",
  "Vocational Internship (National Certificate Holder)",
  "Diversified Architectural Experience (3,840 logbook hours)",
];

export const STRUCTURE_DESCRIPTIONS: Record<string, string> = {
  "Curriculum-based Internship (CHED Memorandum Order No. 104, Series of 2017)":
    "This program is designed for current students seeking to fulfill their academic internship requirements under [CHED Memorandum Order No. 104, Series of 2017](https://legacy.ched.gov.ph/wp-content/uploads/2018/03/CMO-NO.-104-S.-2017.pdf). You will work on real-world projects under the guidance of licensed professionals, gaining practical experience in design, project coordination, and administration while earning academic credits.\n\nFor more details, refer to the official guidelines: [CMO-NO.-104-S.-2017.pdf](https://legacy.ched.gov.ph/wp-content/uploads/2018/03/CMO-NO.-104-S.-2017.pdf).",

  "Vocational Internship (National Certificate Holder)":
    "Designed for National Certificate (NC) holders from vocational institutions seeking practical training and competency reinforcement. This internship focuses on hands-on production, design implementation, and technical skill refinement, helping you bridge the gap between vocational certification and industry-standard production workflows.",

  "Diversified Architectural Experience (3,840 logbook hours)":
    "This program provides the 3,840 logbook hours of Diversified Architectural Experience required for BS Architecture graduates to qualify for the Architect Licensure Examination (ALE) in the Philippines. Under the mentorship of registered and licensed architects, you will gain comprehensive exposure to architectural design, construction supervision, project management, and contract documents as prescribed by the Professional Regulation Commission (PRC) guidelines."
};

const APPRENTICESHIP_LEFT_COLUMN_TOP: FieldConfig[] = [
  {
    type: "select",
    name: "department",
    label: "Department",
    required: true,
    options: APPRENTICESHIP_DEPARTMENTS,
    placeholder: "[ Select Team ]",
  },
  {
    type: "select",
    name: "structure",
    label: "Role",
    required: true,
    options: APPRENTICESHIP_STRUCTURES,
    placeholder: "[ Select a Department First ]",
  },
];

const APPRENTICESHIP_JOB_DESCRIPTION_FIELD: FieldConfig = {
  type: "div",
  name: "jobDescription",
  label: "",
  placeholder: "Please select an apprenticeship/internship structure above to view the corresponding program description and requirements.",
  grow: true,
};

const APPRENTICESHIP_UPLOAD_ROW: FieldConfig[] = [
  {
    type: "file",
    name: "resumeFile",
    label: "Resumé",
    required: true,
    dropHint: "Click / Drag to Upload Resumé",
    typeHint: "(PDF Only)",
  },
  {
    type: "url",
    name: "portfolioLink",
    label: "Portfolio",
    placeholder: "Paste Here Link to Flipbook. (Sorry No PDF)",
  },
  {
    type: "url",
    name: "coverVideoLink",
    label: "Cover Video",
    placeholder: "Paste Here Link to Cover Video",
  },
];

export interface CareerFormFieldSet {
  leftColumnTop: FieldConfig[];
  jobDescriptionField: FieldConfig;
  uploadRow: FieldConfig[];
  rightColumnRows: FieldConfig[][];
}

const DEFAULT_FIELD_SET: CareerFormFieldSet = {
  leftColumnTop: LEFT_COLUMN_TOP,
  jobDescriptionField: JOB_DESCRIPTION_FIELD,
  uploadRow: UPLOAD_ROW,
  rightColumnRows: RIGHT_COLUMN_ROWS,
};

const APPRENTICESHIP_FIELD_SET: CareerFormFieldSet = {
  leftColumnTop: APPRENTICESHIP_LEFT_COLUMN_TOP,
  jobDescriptionField: APPRENTICESHIP_JOB_DESCRIPTION_FIELD,
  uploadRow: APPRENTICESHIP_UPLOAD_ROW,
  rightColumnRows: RIGHT_COLUMN_ROWS,
};

const STUDIO_REGULARS_DEPARTMENTS = [
  "Admin Team (Finance, Marketing, Coordination)",
  "Production Team (Design & Technical)",
  "Construction Team (Supervision, Manpower)",
];

const STUDIO_REGULARS_LEFT_COLUMN_TOP: FieldConfig[] = [
  {
    type: "select",
    name: "department",
    label: "Department",
    required: true,
    options: STUDIO_REGULARS_DEPARTMENTS,
    placeholder: "[ Select Department ]",
  },
  {
    type: "select",
    name: "structure",
    label: "Role",
    required: true,
    options: [],
    placeholder: "[ Select Role ]",
  },
];

const STUDIO_REGULARS_FIELD_SET: CareerFormFieldSet = {
  leftColumnTop: STUDIO_REGULARS_LEFT_COLUMN_TOP,
  jobDescriptionField: JOB_DESCRIPTION_FIELD,
  uploadRow: UPLOAD_ROW,
  rightColumnRows: RIGHT_COLUMN_ROWS,
};

export const CAREER_FORM_FIELDS: Record<CareerFormType, CareerFormFieldSet> = {
  internship: DEFAULT_FIELD_SET,
  apprenticeship: APPRENTICESHIP_FIELD_SET,
  studioRegulars: STUDIO_REGULARS_FIELD_SET,
};

export const CAREER_FORM_INITIAL_DATA = {
  department: "",
  structure: "",
  jobDescription: "",
  resumeFile: null as File | null,
  portfolioLink: "",
  coverVideoLink: "",
  firstName: "",
  pseudonym: "",
  middleName: "",
  lastName: "",
  pronoun: "",
  titles: "",
  applicantAddress: EMPTY_PH_ADDRESS as PhAddress,
  contactNumber: "",
  email: "",
  facebook: "",
  instagram: "",
  emergencyContactPerson: {
    name: "",
    relationship: "",
    number: "",
    landline: "",
    email: "",
    sameAsApplicant: true,
    address: EMPTY_PH_ADDRESS as PhAddress,
  },
  // Dynamic Documents fields
  ojtRequirementsFile: null as File | null,
  moaFile: null as File | null,
  contractFile: null as File | null,
  enrolmentFormFile: null as File | null,
  schoolIdFile: null as File | null,
  clearanceFile: null as File | null,
  diplomaFile: null as File | null,
  prcIdFile: null as File | null,
  validIdFile: null as File | null,
  tinIdFile: null as File | null,
  documentDelivery: { ...EMPTY_DOCUMENT_DELIVERY, folderNames: {} } as DocumentDelivery,
  facultyContacts: {
    dean: { ...EMPTY_FACULTY_CONTACT },
    chairperson: { ...EMPTY_FACULTY_CONTACT },
    ojtInstructor: { ...EMPTY_FACULTY_CONTACT },
    guidanceOfficer: { ...EMPTY_FACULTY_CONTACT },
    disciplineOfficer: { ...EMPTY_FACULTY_CONTACT },
  } as FacultyContacts,
};

export type CareerFormData = typeof CAREER_FORM_INITIAL_DATA;

/** Scalar fields required for the existing internship and regular forms. */
export const CAREER_FORM_REQUIRED_FIELDS: (keyof CareerFormData)[] = [
  "department",
  "structure",
  "firstName",
  "pseudonym",
  "lastName",
  "pronoun",
  "contactNumber",
  "email",
  "portfolioLink",
  "coverVideoLink",
];

export const APPRENTICESHIP_REQUIRED_FIELDS: (keyof CareerFormData)[] = [
  "department", "structure", "firstName", "lastName", "contactNumber", "email",
];

export function getRequiredCareerFields(formType: CareerFormType): (keyof CareerFormData)[] {
  return formType === "apprenticeship" ? APPRENTICESHIP_REQUIRED_FIELDS : CAREER_FORM_REQUIRED_FIELDS;
}

export function getMissingAddressFields(address?: PhAddress | null): string[] {
  if (!address) return ["country", "city"];
  const missing: string[] = [];
  if (!address.country?.trim()) missing.push("country");
  if (!hasOptionalMinText(address.addressLine)) missing.push('address line');
  if (address.country === "Philippines") {
    if (!address.regionCode?.trim() && !address.regionName?.trim()) missing.push("region");
    if (!address.provinceCode?.trim() && !address.provinceName?.trim()) missing.push("province");
  }
  if (!address.cityCode?.trim() && !hasMinText(address.cityName)) missing.push("city");
  if (address.country !== 'Philippines' && [address.regionName, address.provinceName, address.barangayName].some(value => !hasOptionalMinText(value))) missing.push('address text');
  return missing;
}

export function isAddressComplete(address?: PhAddress | null): boolean {
  return getMissingAddressFields(address).length === 0;
}

export function isEmergencyContactComplete(
  contact?: CareerFormData['emergencyContactPerson'],
  applicantAddress?: PhAddress
): boolean {
  if (!contact) return false;
  if (!contact.name?.trim()) return false;
  if (!hasMinText(contact.relationship)) return false;
  if (!isPhoneValid(contact.number)) return false;
  if (contact.landline?.trim() && !isPhoneValid(contact.landline)) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (contact.email?.trim() && !emailRegex.test(contact.email.trim())) return false;

  const effectiveAddress = contact.sameAsApplicant ? applicantAddress : contact.address;
  return isAddressComplete(effectiveAddress);
}

const facultyContactSchema = z.object({
  name: z.string().refine(hasOptionalMinText, 'Name must be at least 3 characters').optional(),
  contactNumber: z.string().refine(value => !value || isPhoneValid(value), 'Enter a valid contact number').optional(),
  landline: z.string().refine(value => !value || isPhoneValid(value), 'Enter a valid landline').optional(),
  email: z.string().refine(value => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), 'Enter a valid email').optional(),
});

export const careerSchema = z.object({
  formType: z.enum(["internship", "apprenticeship", "studioRegulars"]).optional(),
  department: z.string().min(1, "Department is required"),
  structure: z.string().min(1, "Structure is required"),
  jobDescription: z.string().refine(value => isTextAreaValid(value), 'Use 3 or more characters and at most 200 words').optional(),
  resumeFile: z.any().optional().nullable(),
  portfolioLink: z.string().refine(isOptionalHttpUrl, 'Enter a valid portfolio URL').optional(),
  coverVideoLink: z.string().refine(isOptionalHttpUrl, 'Enter a valid cover video URL').optional(),
  firstName: z.string().min(1, "First Name is required"),
  pseudonym: z.string().optional(),
  middleName: z.string().optional(),
  lastName: z.string().min(1, "Last Name is required"),
  pronoun: z.string().optional(),
  titles: z.string().optional(),
  applicantAddress: z.object({
    country: z.string().min(1, "Country is required"),
    regionCode: z.string().optional(),
    regionName: z.string().optional(),
    provinceCode: z.string().optional(),
    provinceName: z.string().optional(),
    cityCode: z.string().optional(),
    cityName: z.string().optional(),
    barangayCode: z.string().optional(),
    barangayName: z.string().optional(),
    addressLine: z.string().optional(),
  }).refine((data) => {
    return isAddressComplete({
      country: data.country,
      regionCode: data.regionCode || "",
      regionName: data.regionName || "",
      provinceCode: data.provinceCode || "",
      provinceName: data.provinceName || "",
      cityCode: data.cityCode || "",
      cityName: data.cityName || "",
      barangayCode: data.barangayCode || "",
      barangayName: data.barangayName || "",
      addressLine: data.addressLine || "",
    });
  }, {
    message: "Complete the required address fields for the selected country",
  }),
  contactNumber: z.string().refine(isPhoneValid, 'Enter a valid contact number'),
  email: z.string().email("Invalid email address"),
  facebook: z.string().refine(isUrlOrHandle, 'Enter a URL or handle').optional(),
  instagram: z.string().refine(isUrlOrHandle, 'Enter a URL or handle').optional(),
  emergencyContactPerson: z.object({
    name: z.string().refine(hasMinText, 'Emergency contact name must be at least 3 characters'),
    relationship: z.string().refine(hasMinText, 'Relationship must be at least 3 characters'),
    number: z.string().refine(isPhoneValid, 'Enter a valid phone number'),
    landline: z.string().refine(value => !value || isPhoneValid(value), 'Enter a valid landline number').optional(),
    email: z.string().refine((value) => !value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()), "Invalid Emergency Contact Email"),
    sameAsApplicant: z.boolean().optional(),
    address: z.any().optional(),
  }),
  // New Document fields
  ojtRequirementsFile: z.any().optional().nullable(),
  moaFile: z.any().optional().nullable(),
  contractFile: z.any().optional().nullable(),
  enrolmentFormFile: z.any().optional().nullable(),
  schoolIdFile: z.any().optional().nullable(),
  clearanceFile: z.any().optional().nullable(),
  diplomaFile: z.any().optional().nullable(),
  prcIdFile: z.any().optional().nullable(),
  validIdFile: z.any().optional().nullable(),
  tinIdFile: z.any().optional().nullable(),
  documentDelivery: z.any().optional(),
  facultyContacts: z.object({
    dean: facultyContactSchema,
    chairperson: facultyContactSchema,
    ojtInstructor: facultyContactSchema,
    guidanceOfficer: facultyContactSchema,
    disciplineOfficer: facultyContactSchema,
  }).optional(),
}).superRefine((data, context) => {
  const formType = data.formType || "internship";
  if (formType !== "apprenticeship") {
    for (const field of ["pseudonym", "pronoun", "portfolioLink", "coverVideoLink"] as const) {
      if (!(field === 'portfolioLink' || field === 'coverVideoLink' ? isHttpUrl(data[field]) : data[field]?.trim())) {
        context.addIssue({ code: "custom", path: [field], message: `${field} is required` });
      }
    }
  }
  const documentFields = getDocumentFieldsForStructure(data.structure, formType);
  if (!isDocumentSetValid(documentFields, data.documentDelivery,
      Object.fromEntries(documentFields.map(field => [field.name, data[field.name as keyof typeof data]])))) {
    context.addIssue({ code: 'custom', path: ['documentDelivery'], message: 'Complete the required documents or shared folder information' });
  }
  if (!isAddressComplete(data.emergencyContactPerson.sameAsApplicant ? data.applicantAddress as PhAddress : data.emergencyContactPerson.address as PhAddress)) {
    context.addIssue({ code: "custom", path: ["emergencyContactPerson", "address"], message: "Complete the emergency contact address" });
  }
});

export function getRequiredDocumentFields(structure: string, formType: CareerFormType = "internship"): string[] {
  if (!structure) return [];
  if (formType === "apprenticeship") return ["resumeFile"];
  if (
    structure.includes("APP-ALE") ||
    structure.includes("Diversified Architectural Experience")
  ) {
    return ["resumeFile", "clearanceFile", "diplomaFile"];
  } else if (
    structure.includes("INT-") ||
    structure.includes("APP-ENG") ||
    structure.includes("Curriculum-based Internship") ||
    structure.includes("Vocational Internship") ||
    structure.toLowerCase().includes("intern")
  ) {
    return ["resumeFile", "ojtRequirementsFile", "moaFile", "contractFile", "enrolmentFormFile", "schoolIdFile"];
  } else {
    // Regular
    return ["resumeFile", "validIdFile", "tinIdFile"];
  }
}

export function getDocumentFieldsForStructure(structure: string, formType: CareerFormType = "internship"): { name: string; label: string; required: boolean }[] {
  if (!structure) return [];
  const optionalForApprenticeship = (name: string) => formType === "apprenticeship" ? name === "resumeFile" : true;
  if (
    structure.includes("APP-ALE") ||
    structure.includes("Diversified Architectural Experience")
  ) {
    return [
      { name: "resumeFile", label: "Resumé", required: true },
      { name: "clearanceFile", label: "Clearance", required: optionalForApprenticeship("clearanceFile") },
      { name: "diplomaFile", label: "Diploma", required: optionalForApprenticeship("diplomaFile") },
    ];
  } else if (
    structure.includes("INT-") ||
    structure.includes("APP-ENG") ||
    structure.includes("Curriculum-based Internship") ||
    structure.includes("Vocational Internship") ||
    structure.toLowerCase().includes("intern")
  ) {
    return [
      { name: "resumeFile", label: "Resumé", required: true },
      { name: "ojtRequirementsFile", label: "OJT Requirements", required: optionalForApprenticeship("ojtRequirementsFile") },
      { name: "moaFile", label: "Memorandum of Agreement", required: optionalForApprenticeship("moaFile") },
      { name: "contractFile", label: "Contract", required: optionalForApprenticeship("contractFile") },
      { name: "enrolmentFormFile", label: "Enrolment Form", required: optionalForApprenticeship("enrolmentFormFile") },
      { name: "schoolIdFile", label: "School ID", required: optionalForApprenticeship("schoolIdFile") },
    ];
  } else {
    // Regular
    const fields = [
      { name: "resumeFile", label: "Resumé", required: true },
      { name: "prcIdFile", label: "PRC ID", required: false },
      { name: "validIdFile", label: "Valid ID", required: optionalForApprenticeship("validIdFile") },
      { name: "tinIdFile", label: "TIN ID", required: optionalForApprenticeship("tinIdFile") },
    ];

    if (
      structure.includes("[HROA-") ||
      (structure.includes("[HRGM-") && !structure.includes("[HRGM-06"))
    ) {
      return fields.filter((f) => f.name !== "prcIdFile");
    }

    return fields;
  }
}
