import { FieldConfig, PhAddress, EMPTY_PH_ADDRESS } from '@/components/forms/form-fields/types';
import { z } from 'zod';
import { todayInManila } from '@/lib/calendar/calendar-demo';

export interface DiscoverySessionFormData {
  title: string;
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  contactNumber: string;
  address: PhAddress;
  clientAddress: PhAddress;
  meetingType: 'meet-up' | 'online' | '';
  venue: string;
  location: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  projectCategory: string;
  projectTypology: string;
  projectType: string;
  calBookingId?: string;
}

export const INITIAL_DISCOVERY_DATA: DiscoverySessionFormData = {
  title: '',
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  contactNumber: '',
  address: EMPTY_PH_ADDRESS,
  clientAddress: EMPTY_PH_ADDRESS,
  meetingType: '',
  venue: '',
  location: '',
  date: '',
  startTime: '',
  endTime: '',
  projectCategory: '',
  projectTypology: '',
  projectType: '',
};

export const DISCOVERY_LEFT_FIELDS: FieldConfig[] = [
  { type: 'text', name: 'firstName', label: 'Given Name', required: true },
  { type: 'text', name: 'middleName', label: 'Middle Name' },
  { type: 'text', name: 'lastName', label: 'Last Name', required: true },
  { type: 'text', name: 'title', label: 'Title / Suffix / Prefix', placeholder: 'e.g. Mr., Ms., Dr., Jr.' },
  { type: 'tel', name: 'contactNumber', label: 'Contact No.', required: true },
  { type: 'email', name: 'email', label: 'Email Address', required: true },
];

const addressSchema = z.object({
  country: z.string(),
  regionCode: z.string().optional(),
  regionName: z.string().optional(),
  provinceCode: z.string().optional(),
  provinceName: z.string().optional(),
  cityCode: z.string().optional(),
  cityName: z.string().optional(),
  barangayCode: z.string().optional(),
  barangayName: z.string().optional(),
  addressLine: z.string().optional(),
}).passthrough();

export function isAddressValid(address?: PhAddress | null): boolean {
  if (!address?.country?.trim()) return false;
  const hasCity = Boolean(address.cityCode?.trim() || address.cityName?.trim());
  if (!hasCity) return false;
  if (address.country !== 'Philippines') return true;
  return Boolean((address.regionCode?.trim() || address.regionName?.trim()) &&
    (address.provinceCode?.trim() || address.provinceName?.trim()));
}

export function isValidLocationUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

function isValidTimeRange(data: Pick<DiscoverySessionFormData, 'date' | 'startTime' | 'endTime'>): boolean {
  if (!data.date || !/^\d{4}-\d{2}-\d{2}$/.test(data.date) || data.date < todayInManila()) return false;
  const parsedDate = new Date(`${data.date}T00:00:00Z`);
  if (Number.isNaN(parsedDate.valueOf()) || parsedDate.toISOString().slice(0, 10) !== data.date) return false;
  if (!data.startTime || !data.endTime || !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.endTime)) return false;
  return data.endTime > data.startTime;
}

export const discoverySchema = z.object({
  firstName: z.string().min(1, "Given Name is required"),
  middleName: z.string().optional(),
  lastName: z.string().min(1, "Last Name is required"),
  title: z.string().optional(),
  email: z.string().email("Invalid email address"),
  contactNumber: z.string().min(1, "Contact Number is required"),
  address: addressSchema,
  clientAddress: addressSchema,
  meetingType: z.enum(['meet-up', 'online', '']),
  venue: z.string().optional(),
  location: z.string().optional(),
  date: z.string().min(1, 'Date is required'),
  startTime: z.string().min(1, 'Timeslot is required'),
  endTime: z.string().min(1, 'End time is required'),
  projectCategory: z.string().min(1, "Project Category is required"),
  projectTypology: z.string().min(1, "Project Typology is required"),
  projectType: z.string().min(1, "Project Type is required"),
  calBookingId: z.string().optional(),
}).superRefine((data, ctx) => {
  if (!isAddressValid(data.clientAddress as PhAddress)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Client address is required', path: ['clientAddress'] });
  }
  if (!isAddressValid(data.address as PhAddress)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Project address is required', path: ['address'] });
  }
  if (!isValidTimeRange(data)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Select a valid date and timeslot', path: ['date'] });
  }
  if (data.meetingType === '') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Meeting Type is required", path: ['meetingType'] });
  } else if (data.meetingType === 'meet-up') {
    const ven = typeof data.venue === 'string' ? data.venue.trim() : '';
    const loc = data.location?.trim() || '';
    if (!ven) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Venue is required for meet-up", path: ['venue'] });
    }
    if (!isValidLocationUrl(loc)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A valid location URL is required for meet-up', path: ['location'] });
    }
  }
});

/**
 * Validation helpers for individual discovery form sections (DRY & SoC)
 */
export function isClientDetailsValid(data: DiscoverySessionFormData): boolean {
  if (!data) return false;
  const firstName = typeof data.firstName === 'string' ? data.firstName.trim() : '';
  const lastName = typeof data.lastName === 'string' ? data.lastName.trim() : '';
  const contactNumber = typeof data.contactNumber === 'string' ? data.contactNumber.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim() : '';

  if (!firstName || !lastName || !contactNumber || !email) return false;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email) && isAddressValid(data.clientAddress);
}

export function isProjectDetailsValid(data: DiscoverySessionFormData): boolean {
  if (!data) return false;
  const cat = typeof data.projectCategory === 'string' ? data.projectCategory.trim() : '';
  const typ = typeof data.projectTypology === 'string' ? data.projectTypology.trim() : '';
  const pType = typeof data.projectType === 'string' ? data.projectType.trim() : '';
  if (!cat || !typ || !pType) return false;

  return isAddressValid(data.address);
}

export function isVenueDetailsValid(data: DiscoverySessionFormData): boolean {
  if (!data) return false;
  const ven = typeof data.venue === 'string' ? data.venue.trim() : '';
  const loc = typeof data.location === 'string' ? data.location.trim() : '';
  return Boolean(ven && isValidLocationUrl(loc));
}

export function isDiscoveryFormComplete(data: DiscoverySessionFormData): boolean {
  if (!data) return false;
  if (!isClientDetailsValid(data)) return false;
  if (!isProjectDetailsValid(data)) return false;
  if (!data.meetingType) return false;
  if (data.meetingType === 'meet-up' && !isVenueDetailsValid(data)) return false;
  return isValidTimeRange(data);
}
