export type IntakeFile = { field: string; name: string; blob: Blob };

async function fileStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('atbpc-intake-files-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('files', mode);
      const request = action(transaction.objectStore('files'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || new Error('File storage failed.'));
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export const readIntakeFiles = (id: string) => fileStore<IntakeFile[] | undefined>('readonly', store => store.get(id));
export const removeIntakeFiles = (id: string) => fileStore('readwrite', store => store.delete(id));

export async function storeIntakeFiles(id: string, data: Record<string, unknown>) {
  const files: IntakeFile[] = [];
  function collect(value: unknown, field: string) {
    if (value instanceof File) files.push({ field, name: value.name, blob: value });
    else if (Array.isArray(value)) value.forEach(item => collect(item, field));
    else if (value && typeof value === 'object') {
      const item = value as Record<string, unknown>;
      if (typeof item.name === 'string' && typeof item.content === 'string' && item.content.startsWith('data:')) {
        const encoded = item.content.split(',')[1];
        const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
        files.push({ field, name: item.name, blob: new Blob([bytes], { type: String(item.type || '') }) });
      } else Object.entries(item).forEach(([key, nested]) => collect(nested, key));
    }
  }
  Object.entries(data).forEach(([field, value]) => collect(value, field));
  if (files.length) await fileStore('readwrite', store => store.put(files, id));
}

// ZIP store method: preserves original bytes without recompressing uploaded PDFs.
export async function createIntakeZip(files: IntakeFile[]): Promise<Blob> {
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const [index, file] of files.entries()) {
    const safe = (value: string) => value.replace(/[\\/\x00-\x1f:*?"<>|]/g, '_').replace(/^\.+$/, '_');
    const name = new TextEncoder().encode(`${safe(file.field)}/${index + 1}-${safe(file.name)}`);
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    let crc = 0xffffffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = new Uint8Array(30 + name.length);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0x0800, true);
    view.setUint16(12, 33, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, bytes.length, true);
    view.setUint32(22, bytes.length, true);
    view.setUint16(26, name.length, true);
    header.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const entry = new DataView(central.buffer);
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    central.set(header.subarray(4, 30), 6);
    entry.setUint32(42, offset, true);
    central.set(name, 46);
    parts.push(header, bytes);
    directory.push(central);
    offset += header.length + bytes.length;
    directorySize += central.length;
  }
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054b50, true);
  view.setUint16(8, files.length, true);
  view.setUint16(10, files.length, true);
  view.setUint32(12, directorySize, true);
  view.setUint32(16, offset, true);
  return new Blob([...parts, ...directory, end], { type: 'application/zip' });
}
