import type { IntakeKind, IntakeRecord } from './intake';
import { DOCUMENT_TOTAL_MAX_BYTES } from '@/lib/forms/documents';

/** Send real file bytes as multipart data; no browser persistence or base64 JSON. */
export async function intakeFormData(data: Record<string, unknown>): Promise<FormData> {
  const body = new FormData();
  let total = 0;
  let index = 0;
  async function encode(value: unknown): Promise<unknown> {
    let file: File | undefined;
    if (value instanceof File) file = value;
    else if (value && typeof value === 'object' && 'content' in value &&
      typeof value.content === 'string' && value.content.startsWith('data:')) {
      const item = value as { name: string; type: string; content: string };
      const blob = await (await fetch(item.content)).blob();
      file = new File([blob], item.name, { type: item.type });
    }
    if (file) {
      total += file.size;
      if (total > DOCUMENT_TOTAL_MAX_BYTES) throw new Error('Uploaded documents must total 4 MB or less.');
      const key = `file-${index++}`;
      body.append(key, file);
      return { __intakeFile: key };
    }
    if (Array.isArray(value)) return Promise.all(value.map(encode));
    if (value && typeof value === 'object') {
      const entries = await Promise.all(Object.entries(value).map(async ([key, nested]) => [key, await encode(nested)]));
      return Object.fromEntries(entries);
    }
    return value;
  }
  body.set('data', JSON.stringify(await encode(data)));
  return body;
}

async function responseJSON(response: Response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Unable to complete the request. Please try again.');
  return body;
}

export async function saveIntakeRecord(kind: IntakeKind, data: Record<string, unknown>): Promise<void> {
  await responseJSON(await fetch(`/api/intake/${kind}`, { method: 'POST', body: await intakeFormData(data) }));
}

export async function readIntakeRecords(kind: IntakeKind): Promise<IntakeRecord[]> {
  const body = await responseJSON(await fetch(`/api/admin/intake/${kind}`, { cache: 'no-store' }));
  if (!Array.isArray(body.records)) throw new Error('Unable to load submissions.');
  return body.records;
}

export async function readIntakeCounts(): Promise<Record<IntakeKind, number>> {
  const body = await responseJSON(await fetch('/api/admin/intake/counts', { cache: 'no-store' }));
  return body.counts;
}

export async function downloadIntakeZip(record: IntakeRecord): Promise<Blob> {
  const response = await fetch(`/api/admin/intake/${record.kind}/${record.id}/zip`, { method: 'POST' });
  if (!response.ok) await responseJSON(response);
  return response.blob();
}

export async function purgeIntakeFiles(record: IntakeRecord): Promise<void> {
  await responseJSON(await fetch(`/api/admin/intake/${record.kind}/${record.id}/purge`, { method: 'POST' }));
  window.dispatchEvent(new Event('intake-records-changed'));
}

export async function deleteIntakeRecord(kind: IntakeKind, id: string): Promise<string | undefined> {
  const result = await responseJSON(await fetch(`/api/admin/intake/${kind}/${id}`, { method: 'DELETE' }));
  window.dispatchEvent(new Event('intake-records-changed'));
  return result.cleanupWarning;
}

export async function readIntakeFiles(kind: IntakeKind, record: IntakeRecord) {
  const { files } = await responseJSON(await fetch(`/api/admin/intake/${kind}/${record.id}/files`, { cache: 'no-store' }));
  return Promise.all(files.map(async (file: { field: string; name: string; url: string }) => {
    const response = await fetch(file.url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Unable to download ${file.name}. Please try again.`);
    return { field: file.field, name: file.name, blob: await response.blob() };
  }));
}
