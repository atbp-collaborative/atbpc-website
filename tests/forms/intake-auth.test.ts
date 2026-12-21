import { beforeEach, expect, test, vi } from 'vitest';
import { getIntakeAdmin } from '@/lib/admin/intake-auth';
import { DELETE } from '@/app/api/admin/intake/[kind]/[id]/route';
import { GET as downloadFiles } from '@/app/api/admin/intake/[kind]/[id]/files/route';

const mocks = vi.hoisted(() => ({ user: vi.fn(), profile: vi.fn(), assurance: vi.fn(), signed: vi.fn(), row: vi.fn(), remove: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({
  auth: { getUser: mocks.user, mfa: { getAuthenticatorAssuranceLevel: mocks.assurance } },
  from: (table: string) => table === 'admin_users'
    ? { select: () => ({ eq: () => ({ single: mocks.profile }) }) }
    : { select: () => ({ eq: () => ({ maybeSingle: mocks.row }) }) },
  storage: { from: () => ({ createSignedUrl: mocks.signed }) },
}) }));
vi.mock('@/lib/supabase/admin', () => ({ getAdminClient: () => ({ storage: { from: () => ({ remove: mocks.remove }) } }) }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({ data: { user: { id: 'admin' } }, error: null });
  mocks.profile.mockResolvedValue({ data: { role: 'admin' }, error: null });
  mocks.assurance.mockResolvedValue({ data: { currentLevel: 'aal2' }, error: null });
  mocks.signed.mockResolvedValue({ data: { signedUrl: 'https://storage.example/signed' }, error: null });
});
const id = '7f8c5d81-c0be-4d7b-a258-87a10d4c3479';
const params = { params: Promise.resolve({ kind: 'proposal', id }) };

test('private submissions reject unauthenticated requests', async () => {
  mocks.user.mockResolvedValue({ data: { user: null }, error: null });
  expect(await getIntakeAdmin()).toMatchObject({ status: 401 });
  expect(mocks.profile).not.toHaveBeenCalled();
});
test('editors cannot access private submissions', async () => {
  mocks.profile.mockResolvedValue({ data: { role: 'editor' }, error: null });
  expect(await getIntakeAdmin()).toMatchObject({ status: 403 });
});
test('admins must complete MFA before accessing private submissions', async () => {
  mocks.assurance.mockResolvedValue({ data: { currentLevel: 'aal1' }, error: null });
  expect(await getIntakeAdmin()).toMatchObject({ status: 403, error: expect.stringContaining('two-factor') });
});
test('admins can review but cannot delete submissions', async () => {
  const response = await DELETE(new Request('http://localhost', { method: 'DELETE' }), params);
  expect(response.status).toBe(403);
  expect(mocks.remove).not.toHaveBeenCalled();
});
test('signed document URLs require authentication', async () => {
  mocks.user.mockResolvedValue({ data: { user: null }, error: null });
  expect((await downloadFiles(new Request('http://localhost'), params)).status).toBe(401);
  expect(mocks.signed).not.toHaveBeenCalled();
});
test('file downloads cannot point into another submission folder', async () => {
  mocks.row.mockResolvedValue({ data: { intake_files: [{ path: 'another-submission/title.pdf' }] }, error: null });
  expect((await downloadFiles(new Request('http://localhost'), params)).status).toBe(409);
  expect(mocks.signed).not.toHaveBeenCalled();
});
test('authorized downloads use short-lived URLs and disable response caching', async () => {
  mocks.row.mockResolvedValue({ data: { intake_files: [{ path: `${id}/title.pdf`, field: 'tctDocument', name: 'Title.pdf' }] }, error: null });
  const response = await downloadFiles(new Request('http://localhost'), params);
  expect(response.status).toBe(200);
  expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  expect(mocks.signed).toHaveBeenCalledWith(`${id}/title.pdf`, 60);
  expect((await response.json()).files[0]).toMatchObject({ name: 'Title.pdf', url: 'https://storage.example/signed' });
});
