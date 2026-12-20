import { capitalizeIntakeText, unbracketRole } from './intake-display';
import type { IntakeRecord } from './intake-local';

export function intakeCsv(record: IntakeRecord): string {
  const fields: [string, unknown][] = [];
  function flatten(value: unknown, path: string) {
    if (value && typeof value === 'object') {
      Object.entries(value).forEach(([key, item]) => flatten(item, path ? `${path}.${key}` : key));
    } else fields.push([path, value ?? '']);
  }
  flatten(record, '');
  const escape = (value: unknown) => {
    const text = String(value);
    // Keep spreadsheet programs from treating user input as formulas.
    return `"${(/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`;
  };
  return '\ufeff' + [fields.map(([key]) => escape(key)).join(','), fields.map(([, value]) => escape(value)).join(',')].join('\r\n');
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function proposalCells(record: IntakeRecord): string[] {
  const makers = record.details.principalDecisionMakers;
  const names = Array.isArray(makers) ? makers.map(person => [person.lastName, person.firstName].filter(Boolean).join(', ')).filter(Boolean).join('; ') : '';
  const address = record.details.projectAddress as Record<string, unknown> | undefined;
  return [names || '—', String(record.details.businessEntity || '—'), String(record.details.constructionBudget || record.secondary || '—'),
    String(record.details.category || '—'), String(record.details.projectType || '—'),
    [address?.cityName, address?.provinceName].filter(Boolean).join(', ') || '—'];
}

/** Applicant identity and program fields shared by both application tables. */
export function applicationCells(record: IntakeRecord): string[] {
  const details = record.details;
  const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
  const program = text(details.formType || details.variant);
  const role = text(details.role || details.structure || details.specialty || details.category) || record.tertiary || '';
  const displayedRole = record.kind === 'application' ? unbracketRole(role) : role;
  const programs: Record<string, string> = {
    studioRegulars: 'Regular Programs', internship: 'Internship', apprenticeship: 'Apprenticeship',
    supplier: 'Supplier', builder: 'Builder', consultant: 'Consultant',
  };
  const addresses = Array.isArray(details.addresses) ? details.addresses : [];
  const address = (details.applicantAddress || addresses[0]) as Record<string, unknown> | undefined;
  return [
    [text(details.lastName), text(details.firstName)].filter(Boolean).join(', ') || record.title || '—',
    programs[program] || program || '—',
    ...(record.kind === 'application' ? [capitalizeIntakeText(text(details.department) || record.secondary || '—')] : []),
    displayedRole || '—',
    [text(address?.cityName), text(address?.provinceName)].filter(Boolean).join(', ') || '—',
  ];
}
