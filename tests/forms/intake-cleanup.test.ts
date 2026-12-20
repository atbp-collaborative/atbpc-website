import { beforeEach, expect, test, vi } from 'vitest';
import { POST as zip } from '@/app/api/admin/intake/[kind]/[id]/zip/route';
import { POST as purge } from '@/app/api/admin/intake/[kind]/[id]/purge/route';

const mocks = vi.hoisted(() => ({ auth: vi.fn(), row: vi.fn(), claim: vi.fn(), update: vi.fn(),
  finish: vi.fn(), download: vi.fn(), remove: vi.fn(), rpc: vi.fn() }));
vi.mock('@/lib/admin/intake-auth', () => ({ getIntakeAdmin: mocks.auth }));
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => ({
  from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: mocks.row }) }),
    update: mocks.update,
  }),
  storage: { from: () => ({ download: mocks.download, remove: mocks.remove }) },
  rpc: mocks.rpc,
}) }));
const id = '7f8c5d81-c0be-4d7b-a258-87a10d4c3479';
const context = { params: Promise.resolve({ kind: 'application', id }) };
const request = () => new Request('http://localhost', { method: 'POST' });
const row = () => ({ id, created_at: '2026-12-20T00:00:00Z', intake_details: { lastName: 'Cruz', firstName: 'Ana' },
  intake_files: [{ path: `${id}/resume.pdf`, name: 'Resume.pdf', field: 'resumeFile', size: 3, type: 'application/pdf' }],
  files_downloaded_at: '2026-12-20T01:00:00Z' });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ user: { id: 'admin-id' }, role: 'admin' });
  mocks.row.mockResolvedValue({ data: row(), error: null });
  mocks.download.mockResolvedValue({ data: new Blob(['pdf']), error: null });
  mocks.rpc.mockResolvedValue({ data: '2026-12-20T02:00:00Z', error: null });
  mocks.remove.mockResolvedValue({ error: null });
  mocks.claim.mockResolvedValue({ data: { id }, error: null });
  mocks.finish.mockResolvedValue({ error: null });
  mocks.update.mockImplementation(() => ({ eq: () => ({ then: (resolve: (value: unknown) => unknown) => mocks.finish().then(resolve),
    is: () => ({ select: () => ({ maybeSingle: mocks.claim }) }) }) }));
});

test.each([zip, purge])('requires authenticated admin with MFA', async handler => {
  mocks.auth.mockResolvedValue({ error: 'Admin access required', status: 403 });
  expect((await handler(request(), context)).status).toBe(403);
  expect(mocks.row).not.toHaveBeenCalled();
});

test('repeated downloads return identical ZIP bytes and log each admin download', async () => {
  const first = await zip(request(), context);
  const second = await zip(request(), context);
  expect(first.status).toBe(200);
  expect(first.headers.get('Content-Type')).toBe('application/zip');
  expect(first.headers.get('Cache-Control')).toBe('private, no-store');
  expect(await first.arrayBuffer()).toEqual(await second.arrayBuffer());
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
  expect(mocks.rpc).toHaveBeenCalledWith('log_intake_zip_download', {
    target_table: 'career_applications', submission_id: id, admin_id: 'admin-id',
  });
});

test('failed document fetch does not mark a submission downloaded', async () => {
  mocks.download.mockResolvedValue({ data: null, error: new Error('Unavailable') });
  expect((await zip(request(), context)).status).toBe(503);
  expect(mocks.rpc).not.toHaveBeenCalled();
});

test('does not deliver an unlogged ZIP or one racing a purge', async () => {
  mocks.rpc.mockResolvedValueOnce({ error: new Error('Database unavailable') });
  expect((await zip(request(), context)).status).toBe(503);
  mocks.rpc.mockResolvedValueOnce({ data: null, error: null });
  expect((await zip(request(), context)).status).toBe(409);
});

test.each(['PGRST202', '42703', '42883'])('identifies missing download tracking setup (%s)', async code => {
  mocks.rpc.mockResolvedValueOnce({ error: { code, message: 'Missing function or column' } });
  const response = await zip(request(), context);
  expect(response.status).toBe(503);
  expect((await response.json()).error).toContain('Apply the Supabase migration 20261220_intake_storage_cleanup.sql');
  expect(mocks.remove).not.toHaveBeenCalled();
});

test('purge requires a previous logged download', async () => {
  mocks.row.mockResolvedValue({ data: { ...row(), files_downloaded_at: null }, error: null });
  expect((await purge(request(), context)).status).toBe(409);
  expect(mocks.remove).not.toHaveBeenCalled();
});

test.each([zip, purge])('rejects object paths from another submission', async handler => {
  mocks.row.mockResolvedValue({ data: { ...row(), intake_files: [{ path: 'another-id/file.pdf' }] }, error: null });
  expect((await handler(request(), context)).status).toBe(409);
  expect(mocks.remove).not.toHaveBeenCalled();
  expect(mocks.download).not.toHaveBeenCalled();
});

test('admin purge removes only files and preserves submission metadata', async () => {
  expect((await purge(request(), context)).status).toBe(200);
  expect(mocks.remove).toHaveBeenCalledWith([`${id}/resume.pdf`]);
  expect(mocks.update).toHaveBeenLastCalledWith({ files_purged_at: expect.any(String), files_purged_by: 'admin-id' });
  expect(mocks.update.mock.calls.every(([value]) => !('intake_files' in value) && !('intake_details' in value))).toBe(true);
});

test('storage failure leaves purge incomplete and retryable', async () => {
  mocks.remove.mockResolvedValueOnce({ error: new Error('Storage unavailable') });
  expect((await purge(request(), context)).status).toBe(503);
  expect(mocks.update).toHaveBeenCalledTimes(1);
  mocks.row.mockResolvedValue({ data: { ...row(), files_purge_started_at: '2026-12-20T02:00:00Z' }, error: null });
  expect((await zip(request(), context)).status).toBe(409);
  expect((await purge(request(), context)).status).toBe(200);
});

test('status write failure can be retried after files were removed', async () => {
  mocks.finish.mockResolvedValueOnce({ error: new Error('Database unavailable') });
  expect((await purge(request(), context)).status).toBe(503);
  expect((await purge(request(), context)).status).toBe(200);
});

test('completed purge is idempotent and blocks ZIP downloads', async () => {
  mocks.row.mockResolvedValue({ data: { ...row(), files_purged_at: '2026-12-20T02:00:00Z' }, error: null });
  expect((await purge(request(), context)).status).toBe(200);
  expect(mocks.remove).not.toHaveBeenCalled();
  expect((await zip(request(), context)).status).toBe(409);
});
