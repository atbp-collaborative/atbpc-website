export const STANDARD_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const CATALOG_MAX_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_PROPOSAL_ATTACHMENTS = 3;

export async function validateUpload(file: File, accept: string, maxBytes = STANDARD_MAX_FILE_BYTES): Promise<string | null> {
  if (file.size > maxBytes) return `File must be ${maxBytes / (1024 * 1024)} MB or smaller.`;
  const allowed = accept.split(',').map(part => part.trim().toLowerCase());
  const extension = `.${file.name.split('.').pop()?.toLowerCase() || ''}`;
  if (!allowed.includes(extension)) return `Please upload a ${accept} file.`;
  if (extension === '.pdf') {
    try {
      const { PDFDocument } = await import('pdf-lib');
      await PDFDocument.load(await file.arrayBuffer());
    } catch {
      return 'Upload a valid PDF that is not password protected.';
    }
  }
  return null;
}
