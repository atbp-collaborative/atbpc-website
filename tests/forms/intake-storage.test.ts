import { afterEach, expect, test, vi } from 'vitest';
import { deleteIntakeRecord, saveIntakeRecord } from '../../src/lib/admin/intake-local';
import { removeIntakeFiles, storeIntakeFiles } from '../../src/lib/admin/intake-files';

vi.mock('../../src/lib/admin/intake-files', () => ({
  storeIntakeFiles: vi.fn().mockResolvedValue(undefined),
  removeIntakeFiles: vi.fn().mockResolvedValue(undefined),
}));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });

for (const kind of ['application', 'partnership'] as const) {
  test(`${kind} saves uploaded contents and removes them with the record`, async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) },
      dispatchEvent: vi.fn(),
    });
    const data = { lastName: 'Cruz', firstName: 'Ana', companyName: 'Studio', resume: new File(['resume bytes'], 'resume.pdf'), documentDelivery: { mode: 'upload' } };
    const record = await saveIntakeRecord(kind, data);
    expect(storeIntakeFiles).toHaveBeenCalledWith(record.id, data);
    expect(record.files).toEqual([{ field: 'resume', name: 'resume.pdf', size: 12, type: '' }]);
    await deleteIntakeRecord(record.id);
    expect(removeIntakeFiles).toHaveBeenCalledWith(record.id);
    expect(JSON.parse(storage.get('atbpc-intake-submissions-v1')!)).toEqual([]);
  });
}
