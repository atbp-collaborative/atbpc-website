import { FieldConfig, PhAddress, EMPTY_PH_ADDRESS } from '@/components/forms/form-fields/types';
import { z } from 'zod';
import { DEMO_EVENT_TYPES, FIXED_SLOTS, isMultipleDaysDateAllowed, isPublicDateAllowed, meetUpDatesInRange, minutesFromTime, timeFromMinutes } from '@/lib/calendar/calendar-demo';
import { hasMinText, hasOptionalMinText, isHttpUrl, isPhoneValid } from './inputValidation';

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
  bookingMode: 'timed' | 'all-day';
  venue: string;
  location: string;
  date?: string;
  endDate?: string;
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
  bookingMode: 'timed',
  venue: '',
  location: '',
  date: '',
  endDate: '',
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
  if (!hasOptionalMinText(address.addressLine)) return false;
  if (address.country !== 'Philippines' && ![address.regionName, address.provinceName, address.barangayName].every(hasOptionalMinText)) return false;
  const hasCity = Boolean(address.cityCode?.trim() || hasMinText(address.cityName));
  if (!hasCity) return false;
  if (address.country !== 'Philippines') return true;
  return Boolean((address.regionCode?.trim() || address.regionName?.trim()) &&
    (address.provinceCode?.trim() || address.provinceName?.trim()));
}

export function isValidLocationUrl(value: string): boolean {
  return isHttpUrl(value);
}

function isValidBookingSelection(data: Pick<DiscoverySessionFormData, 'meetingType' | 'bookingMode' | 'date' | 'endDate' | 'startTime' | 'endTime'>): boolean {
  if (!data.meetingType || !data.date) return false;
  if (data.bookingMode === 'all-day') {
    return data.meetingType === 'meet-up' && Boolean(data.endDate &&
      isMultipleDaysDateAllowed(data.date) && isMultipleDaysDateAllowed(data.endDate) && data.endDate >= data.date &&
      meetUpDatesInRange(data.date, data.endDate).length);
  }
  if (!isPublicDateAllowed(data.date, data.meetingType)) return false;
  if (data.startTime === 'all-day') return data.meetingType === 'meet-up' && !data.endTime;
  if (!data.startTime || !FIXED_SLOTS.includes(data.startTime as typeof FIXED_SLOTS[number])) return false;
  return data.endTime === timeFromMinutes(minutesFromTime(data.startTime) + DEMO_EVENT_TYPES[data.meetingType].duration);
}

export const discoveryIntakeSchema = z.object({
  firstName: z.string().trim().min(1, "Given Name is required"),
  middleName: z.string().optional(),
  lastName: z.string().trim().min(1, "Last Name is required"),
  title: z.string().optional(),
  email: z.string().email("Invalid email address"),
  contactNumber: z.string().refine(isPhoneValid, 'Enter a valid contact number'),
  address: addressSchema,
  clientAddress: addressSchema,
  meetingType: z.enum(['meet-up', 'online', '']),
  bookingMode: z.enum(['timed', 'all-day']),
  venue: z.string().refine(hasOptionalMinText, 'Venue must be at least 3 characters').optional(),
  location: z.string().optional(),
  date: z.string().min(1, 'Date is required'),
  endDate: z.string().optional(),
  startTime: z.string(),
  endTime: z.string(),
  projectCategory: z.string().trim().min(1, "Project Category is required"),
  projectTypology: z.string().trim().min(1, "Project Typology is required"),
  projectType: z.string().trim().min(1, "Project Type is required"),
  calBookingId: z.string().optional(),
}).superRefine((data, ctx) => {
  if (!isAddressValid(data.clientAddress as PhAddress)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Client address is required', path: ['clientAddress'] });
  }
  if (!isAddressValid(data.address as PhAddress)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Project address is required', path: ['address'] });
  }
  if (data.meetingType === '') {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Meeting Type is required", path: ['meetingType'] });
  } else if (data.meetingType === 'meet-up') {
    const ven = typeof data.venue === 'string' ? data.venue.trim() : '';
    const loc = data.location?.trim() || '';
    if (!hasMinText(ven)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Venue is required for meet-up", path: ['venue'] });
    }
    if (!isValidLocationUrl(loc)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'A valid location URL is required for meet-up', path: ['location'] });
    }
  }
});

// Public and admin flows share intake validation; only scheduling policy differs.
export const discoverySchema = discoveryIntakeSchema.superRefine((data, ctx) => {
  if (!isValidBookingSelection(data)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Select an available schedule', path: ['date'] });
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

  if (!firstName || !lastName || !isPhoneValid(contactNumber) || !email) return false;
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
  return Boolean(hasMinText(ven) && isValidLocationUrl(loc));
}

export function isDiscoveryFormComplete(data: DiscoverySessionFormData): boolean {
  if (!data) return false;
  if (!isClientDetailsValid(data)) return false;
  if (!isProjectDetailsValid(data)) return false;
  if (!data.meetingType) return false;
  if (data.meetingType === 'meet-up' && !isVenueDetailsValid(data)) return false;
  return isValidBookingSelection(data);
}
