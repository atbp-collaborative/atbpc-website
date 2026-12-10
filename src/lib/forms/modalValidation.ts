import type { PhAddress } from '@/components/forms/form-fields/types';
import { hasMinText } from './inputValidation';

export const hasInput = (value?: string | null) => Boolean(value?.trim());
export const isEmailInputValid = (value?: string | null) => Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()));

export function hasUploadedFile(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const name = (value as { name?: unknown }).name;
  return typeof name === 'string' && hasInput(name);
}

export function isFullAddressComplete(address?: PhAddress | null): boolean {
  if (!address || !hasInput(address.country) || !hasMinText(address.addressLine)) return false;
  const fields = address.country === 'Philippines'
    ? [address.regionCode, address.provinceCode, address.cityCode, address.barangayCode]
    : [address.regionName, address.provinceName, address.cityName, address.barangayName];
  return address.country === 'Philippines' ? fields.every(hasInput) : fields.every(hasMinText);
}
