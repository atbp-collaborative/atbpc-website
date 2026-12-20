import type { IntakeKind } from './intake-local';

export const capitalizeIntakeText = (value: string) => value.trim().replace(/^./, letter => letter.toUpperCase());
export const unbracketRole = (value: string) => value.replace(/[\[\]]/g, '').trim();

export function intakeDisplayValue(kind: IntakeKind, field: string, value: unknown): unknown {
  if (typeof value !== 'string') return value;
  if (kind === 'application') {
    if (field === 'formType') return value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase());
    if (field === 'department') return capitalizeIntakeText(value);
    if (field === 'structure' || field === 'role') return unbracketRole(value);
  }
  if (kind === 'partnership' && field === 'variant') return capitalizeIntakeText(value);
  return value;
}
