import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/lib/supabase/public', () => ({ supabasePublic: {} }));
vi.mock('@/app/actions/admin-mutations', () => ({ fetchAdminSitePagesAction: vi.fn() }));
vi.mock('@/services/supabase/people.service', () => ({
  getPeopleFromSupabase: vi.fn(), getPersonByIdFromSupabase: vi.fn(),
}));
vi.mock('@/services/supabase/projects.service', () => ({
  getProjectsFromSupabase: vi.fn(), getProjectByIdFromSupabase: vi.fn(),
}));

import { isDummyFallbackAllowed } from '@/lib/config/fallback-config';
import { getMembers, getMemberById, getProjects, getProjectById } from '@/services/dummy-data.service';
import { getPeopleFromSupabase, getPersonByIdFromSupabase } from '@/services/supabase/people.service';
import { getProjectsFromSupabase, getProjectByIdFromSupabase } from '@/services/supabase/projects.service';
import { MEMBERS_DATA } from '@/lib/dummy-data/works/members';
import { PROJECTS_DATA } from '@/lib/dummy-data/works/projects';

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_DATA_SOURCE', 'supabase');
  vi.stubEnv('NEXT_PUBLIC_ALLOW_DUMMY_FALLBACK', undefined);
  vi.mocked(getPeopleFromSupabase).mockResolvedValue([]);
  vi.mocked(getProjectsFromSupabase).mockResolvedValue([]);
  vi.mocked(getPersonByIdFromSupabase).mockResolvedValue(null);
  vi.mocked(getProjectByIdFromSupabase).mockResolvedValue(null);
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

test('empty database returns no people or projects without a fallback setting', async () => {
  expect(isDummyFallbackAllowed()).toBe(false);
  expect(await getMembers(true)).toEqual([]);
  expect(await getProjects(true)).toEqual([]);
});

test('deleted demo IDs cannot resolve through detail-page fallback', async () => {
  expect(await getMemberById(MEMBERS_DATA[0].id, true)).toBeUndefined();
  expect(await getProjectById(PROJECTS_DATA[0].id)).toBeUndefined();
});

test('explicit false also disables demo substitution', async () => {
  vi.stubEnv('NEXT_PUBLIC_ALLOW_DUMMY_FALLBACK', 'false');
  expect(await getMembers(true)).toEqual([]);
  expect(await getProjects(true)).toEqual([]);
});

test('demo mode requires an explicit opt-in', async () => {
  vi.stubEnv('NEXT_PUBLIC_ALLOW_DUMMY_FALLBACK', 'true');
  expect(isDummyFallbackAllowed()).toBe(true);
  expect(await getMembers(true)).toEqual(MEMBERS_DATA);
  expect(await getProjects(true)).toHaveLength(PROJECTS_DATA.length);
});
