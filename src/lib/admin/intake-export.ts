import { capitalizeIntakeText, unbracketRole } from './intake-display';
import type { IntakeRecord } from './intake';

export function intakeCsv(record: IntakeRecord): string {
  const fields = Object.entries(simplifiedIntakeRecord(record));
  const escape = (value: unknown) => {
    const text = String(value);
    // Keep spreadsheet programs from treating user input as formulas.
    return `"${(/^[\s]*[=+@-]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`;
  };
  return '\ufeff' + [fields.map(([key]) => escape(key)).join(','), fields.map(([, value]) => escape(value)).join(',')].join('\r\n');
}

/** Public-facing submission summary used by both JSON and CSV downloads. */
export function simplifiedIntakeRecord(record: IntakeRecord): Record<string, string> {
  const d = record.details;
  const text = (value: unknown): string => Array.isArray(value) ? value.map(text).filter(Boolean).join('; ') : typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
  const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const items = (value: unknown) => Array.isArray(value) ? value.map(object) : [];
  const address = (value: unknown) => { const a = object(value); return [text(a.cityName), text(a.provinceName)].filter(Boolean).join(', '); };
  const name = (person: Record<string, unknown>) => [text(person.lastName), text(person.firstName)].filter(Boolean).join(', ');
  const delivery = object(d.documentDelivery);
  const files = delivery.mode === 'link' ? text(delivery.sharedFolderUrl) : '';
  const datesubmitted = record.submittedAt || '';
  if (record.kind === 'proposal') {
    const makers = items(d.principalDecisionMakers);
    return { datesubmitted, 'entity type': text(d.businessEntity), 'client address': address(d.clientAddress),
      'decision maker': makers.map(name).filter(Boolean).join('; '), email: makers.map(person => text(person.email)).filter(Boolean).join('; '),
      'project category': text(d.category), 'project typology': text(d.typology), 'project type': text(d.projectType),
      services: text(d.services), scope: text(d.scope), 'project address': address(d.projectAddress),
      'construction budget': text(d.constructionBudget), files };
  }
  if (record.kind === 'application') return { datesubmitted, name: name(d),
    department: capitalizeIntakeText(text(d.department)), role: unbracketRole(text(d.role || d.structure || record.tertiary)),
    'applicant address': address(d.applicantAddress), 'contact number': text(d.contactNumber), email: text(d.email), files };
  return { datesubmitted, 'registered name': text(d.companyName), specialty: text(d.specialty || d.category || d.structure),
    'business address': address(items(d.addresses)[0]), contact: text(items(d.contacts)[0]?.number),
    email: text(items(d.emails)[0]?.email), files };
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
