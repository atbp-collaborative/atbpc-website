import { DOCUMENT_TOTAL_MAX_BYTES } from '@/lib/forms/documents';
import { validateUpload } from '@/lib/forms/fileValidation';

export class IntakeValidationError extends Error {}
const MAX_REQUEST_BYTES = DOCUMENT_TOTAL_MAX_BYTES + 512 * 1024;

export async function parseIntakeSubmission(request: Request): Promise<Record<string, unknown>> {
  if (!request.body || Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES) {
    throw new IntakeValidationError('The submission is too large. Uploaded documents must total 4 MB or less.');
  }
  // Bound the stream too: Content-Length is optional and cannot be trusted.
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_REQUEST_BYTES) {
      await reader.cancel();
      throw new IntakeValidationError('The submission is too large. Uploaded documents must total 4 MB or less.');
    }
    chunks.push(value);
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  const form = await new Response(body, { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData();
  const serialized = form.get('data');
  if (typeof serialized !== 'string' || serialized.length > 256 * 1024) throw new IntakeValidationError('Invalid form data.');
  let data: unknown;
  try { data = JSON.parse(serialized); } catch { throw new IntakeValidationError('Invalid form data.'); }
  const used = new Set<string>();
  let total = 0;
  async function decode(value: unknown, depth: number): Promise<unknown> {
    if (depth > 15) throw new IntakeValidationError('Invalid nested form data.');
    if (value && typeof value === 'object') {
      if ('__intakeFile' in value) {
        const key = value.__intakeFile;
        if (typeof key !== 'string' || !/^file-\d+$/.test(key) || used.has(key)) throw new IntakeValidationError('Invalid upload reference.');
        const file = form.get(key);
        if (!(file instanceof File) || !file.size) throw new IntakeValidationError('An uploaded document is missing or empty.');
        used.add(key);
        total += file.size;
        if (used.size > 20 || total > DOCUMENT_TOTAL_MAX_BYTES) throw new IntakeValidationError('Uploaded documents must total 4 MB or less.');
        const error = await validateUpload(file, '.pdf');
        if (error) throw new IntakeValidationError(error);
        return file;
      }
      // File metadata and data URLs are never accepted in place of uploaded bytes.
      if ('content' in value || ('name' in value && 'size' in value && 'type' in value)) throw new IntakeValidationError('Upload the actual document file.');
      if (Array.isArray(value)) return Promise.all(value.map(item => decode(item, depth + 1)));
      const entries = await Promise.all(Object.entries(value).map(async ([key, nested]) => {
        if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new IntakeValidationError('Invalid form field.');
        return [key, await decode(nested, depth + 1)];
      }));
      return Object.fromEntries(entries);
    }
    return value;
  }
  const decoded = await decode(data, 0);
  if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) throw new IntakeValidationError('Invalid form data.');
  for (const [key] of form.entries()) {
    if (key !== 'data' && !used.has(key)) throw new IntakeValidationError('Unexpected uploaded document.');
  }
  return decoded as Record<string, unknown>;
}
