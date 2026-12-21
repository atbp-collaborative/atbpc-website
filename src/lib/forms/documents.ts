export const DOCUMENT_TOTAL_MAX_BYTES = 4 * 1024 * 1024;

export type StoredDocument = { name: string; type: string; size: number; content?: string };
export type DocumentFile = File | StoredDocument;
export type DocumentFiles = Record<string, DocumentFile | DocumentFile[] | null | undefined>;
export type DocumentDelivery = {
  mode: 'upload' | 'link';
  sharedFolderUrl: string;
  folderNames: Record<string, string>;
};
export type DocumentField = {
  name: string;
  label: string;
  required?: boolean;
  accept?: string;
  multiple?: boolean;
};

export const EMPTY_DOCUMENT_DELIVERY: DocumentDelivery = {
  mode: 'upload', sharedFolderUrl: '', folderNames: {},
};

export function isSharedFolderUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || !url.pathname || url.pathname === '/' || url.username || url.password) return false;
    return host === 'drive.google.com' || host === '1drv.ms' || host === 'onedrive.live.com' ||
      host === 'icloud.com' || host === 'www.icloud.com' || host.endsWith('.sharepoint.com');
  } catch { return false; }
}

export function isFolderName(value: string | undefined): boolean {
  const name = value?.trim() || '';
  return Boolean(name && name !== '.' && name !== '..' && !/[\\/]/.test(name));
}

export function hasDocumentFile(value: DocumentFiles[string]): boolean {
  if (Array.isArray(value)) return value.some(hasDocumentFile);
  return Boolean(value && typeof value.name === 'string' && value.name.trim() && Number.isFinite(value.size));
}

export function getDocumentTotalBytes(files: DocumentFiles): number {
  return Object.values(files).reduce<number>((total, value) => {
    if (Array.isArray(value)) return total + value.reduce((sum, file) => sum + (file?.size || 0), 0);
    return total + (value?.size || 0);
  }, 0);
}

export function isDocumentSetValid(
  fields: DocumentField[], delivery: DocumentDelivery | undefined,
  files: DocumentFiles, requireAnyOf: string[] = [], minimumDocuments = 1,
): boolean {
  const active = delivery || EMPTY_DOCUMENT_DELIVERY;
  if (active.mode === 'link') {
    if (!isSharedFolderUrl(active.sharedFolderUrl)) return false;
    if (fields.some(field => active.folderNames[field.name]?.trim() && !isFolderName(active.folderNames[field.name]))) return false;
    if (fields.some(field => field.required && !isFolderName(active.folderNames[field.name]))) return false;
    if (requireAnyOf.length && !requireAnyOf.some(name => isFolderName(active.folderNames[name]))) return false;
    return fields.filter(field => isFolderName(active.folderNames[field.name])).length >= minimumDocuments;
  }
  if (getDocumentTotalBytes(files) > DOCUMENT_TOTAL_MAX_BYTES) return false;
  if (fields.some(field => field.required && !hasDocumentFile(files[field.name]))) return false;
  if (requireAnyOf.length && !requireAnyOf.some(name => hasDocumentFile(files[name]))) return false;
  return fields.filter(field => hasDocumentFile(files[field.name])).length >= minimumDocuments;
}

export function documentDraftDirty(
  saved: { delivery: DocumentDelivery; files: DocumentFiles },
  draft: { delivery: DocumentDelivery; files: DocumentFiles },
): boolean {
  if (saved.delivery.mode !== draft.delivery.mode ||
      saved.delivery.sharedFolderUrl !== draft.delivery.sharedFolderUrl) return true;
  const names = new Set([...Object.keys(saved.delivery.folderNames), ...Object.keys(draft.delivery.folderNames)]);
  if ([...names].some(name => (saved.delivery.folderNames[name] || '') !== (draft.delivery.folderNames[name] || ''))) return true;
  const fileNames = new Set([...Object.keys(saved.files), ...Object.keys(draft.files)]);
  return [...fileNames].some(name => {
    const before = saved.files[name];
    const after = draft.files[name];
    if (Array.isArray(before) || Array.isArray(after)) {
      return !Array.isArray(before) || !Array.isArray(after) || before.length !== after.length || before.some((file, i) => file !== after[i]);
    }
    return before !== after;
  });
}
