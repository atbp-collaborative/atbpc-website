export const INTAKE_CONFIG = {
  proposal: { table: 'project_proposals', bucket: 'proposal-documents' },
  application: { table: 'career_applications', bucket: 'career-documents' },
  partnership: { table: 'partner_applications', bucket: 'partner-documents' },
} as const;

export type IntakeKind = keyof typeof INTAKE_CONFIG;
export interface IntakeAttachment {
  field: string;
  name: string;
  size: number;
  type: string;
  path: string;
}
export interface IntakeRecord {
  id: string;
  kind: IntakeKind;
  submittedAt: string;
  folderName: string;
  title: string;
  secondary: string;
  tertiary?: string;
  details: Record<string, unknown>;
  files: IntakeAttachment[];
  downloadedAt?: string | null;
  purgedAt?: string | null;
  purgeStartedAt?: string | null;
}

export function isIntakeKind(value: string): value is IntakeKind {
  return Object.hasOwn(INTAKE_CONFIG, value);
}

export function intakeRecord(kind: IntakeKind, id: string, submittedAt: string,
  details: Record<string, unknown>, files: IntakeAttachment[]): IntakeRecord {
  const text = (key: string) => String(details[key] || '').trim();
  const title = kind === 'proposal' ? (text('businessName') || text('businessEntity'))
    : kind === 'application' ? `${text('lastName')}, ${text('firstName')}` : text('companyName');
  const prefix = { proposal: 'Proposals', application: 'Applications', partnership: 'Partnership' }[kind];
  return { id, kind, submittedAt, folderName: `${prefix}-${submittedAt.replace(/[:.]/g, '-')}-${id.slice(0, 6)}`,
    title, secondary: kind === 'proposal' ? text('constructionBudget')
      : kind === 'application' ? text('department') : (text('specialty') || text('category')),
    tertiary: kind === 'application' ? text('structure') : undefined, details, files };
}
