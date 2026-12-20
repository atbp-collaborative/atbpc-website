import { removeIntakeFiles, storeIntakeFiles } from './intake-files';

export type IntakeKind = 'proposal' | 'application' | 'partnership';

export interface IntakeRecord {
  id: string;
  kind: IntakeKind;
  submittedAt: string;
  folderName: string;
  title: string;
  secondary: string;
  tertiary?: string;
  details: Record<string, unknown>;
  files: { field: string; name: string; size: number; type: string }[];
}

const STORAGE_KEY = 'atbpc-intake-submissions-v1';

function safePart(value: string) {
  return value.normalize('NFKD').replace(/[^a-zA-Z0-9 -]/g, '').trim().replace(/\s+/g, '-').slice(0, 50) || 'Unknown';
}

function timestamp(date: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (name: string) => parts.find(part => part.type === name)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}-${get('hour')}${get('minute')}${get('second')}`;
}

function fileMetadata(value: unknown, field: string, output: IntakeRecord['files']) {
  if (typeof File !== 'undefined' && value instanceof File) {
    output.push({ field, name: value.name, size: value.size, type: value.type });
  } else if (Array.isArray(value)) {
    value.forEach(item => fileMetadata(item, field, output));
  } else if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;
    if (typeof item.name === 'string' && typeof item.size === 'number' && typeof item.type === 'string') {
      output.push({ field, name: item.name, size: item.size, type: item.type });
    } else {
      Object.entries(item).forEach(([key, nested]) => fileMetadata(nested, key, output));
    }
  }
}

export function readIntakeRecords(): IntakeRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export async function saveIntakeRecord(kind: IntakeKind, data: Record<string, unknown>): Promise<IntakeRecord> {
  const now = new Date();
  const id = crypto.randomUUID();
  const files: IntakeRecord['files'] = [];
  Object.entries(data).forEach(([field, value]) => fileMetadata(value, field, files));
  const text = (key: string) => String(data[key] || '').trim();
  const title = kind === 'proposal' ? (text('businessName') || text('businessEntity'))
    : kind === 'application' ? `${text('lastName')}, ${text('firstName')}`
    : text('companyName');
  const secondary = kind === 'proposal' ? text('constructionBudget')
    : kind === 'application' ? text('department')
    : (text('specialty') || text('category'));
  const folderName = kind === 'proposal' ? `Proposals-${timestamp(now)}`
    : kind === 'application' ? `Applications-${safePart(text('lastName'))}-${safePart(text('structure'))}-${timestamp(now)}`
    : `Partnership-${safePart(text('companyName'))}-${timestamp(now)}`;
  const details = JSON.parse(JSON.stringify(data, (_key, value) => {
    if (typeof File !== 'undefined' && value instanceof File) return { name: value.name, size: value.size, type: value.type };
    if (typeof value === 'string' && value.startsWith('data:') && value.includes(';base64,')) return '[file content omitted from localStorage]';
    return value;
  })) as Record<string, unknown>;
  const record: IntakeRecord = { id, kind, submittedAt: now.toISOString(), folderName: `${folderName}-${id.slice(0, 6)}`, title, secondary,
    tertiary: kind === 'application' ? text('structure') : undefined, details, files };
  if (kind === 'proposal' && (data.documentDelivery as { mode?: string } | undefined)?.mode !== 'link') {
    await storeIntakeFiles(id, data);
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([record, ...readIntakeRecords()]));
  } catch (error) {
    if (kind === 'proposal') await removeIntakeFiles(id).catch(() => {});
    throw error;
  }
  window.dispatchEvent(new Event('intake-records-changed'));
  return record;
}

export async function deleteIntakeRecord(id: string) {
  if (readIntakeRecords().some(record => record.id === id && record.kind === 'proposal' && record.files.length)) await removeIntakeFiles(id);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(readIntakeRecords().filter(record => record.id !== id)));
  window.dispatchEvent(new Event('intake-records-changed'));
}
