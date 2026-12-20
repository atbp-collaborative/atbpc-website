import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resetWebsiteStorage, storageResetOptions, WEBSITE_BUCKETS } from '../../scripts/reset-website-storage.mjs';

const url = 'https://expected-project.supabase.co';

test('deletion requires explicit apply and a matching project reference', () => {
  assert.deepEqual(storageResetOptions([], url), { projectRef: 'expected-project', apply: false });
  assert.throws(() => storageResetOptions(['--apply'], url), /matching/);
  assert.throws(() => storageResetOptions(['--apply', '--project-ref', 'wrong-project'], url), /matching/);
  assert.throws(() => storageResetOptions(['--apply', '--project-ref', 'expected-project'], 'http://expected-project.supabase.co'), /matching/);
  assert.deepEqual(storageResetOptions(['--apply', '--project-ref', 'expected-project'], url), { projectRef: 'expected-project', apply: true });
});

function mockStorage(failure) {
  const calls = [];
  return { calls, client: { storage: {
    listBuckets: async () => ({ data: [...WEBSITE_BUCKETS, 'unrelated-bucket'].map(id => ({ id })), error: null }),
    emptyBucket: async id => { calls.push(id); return { error: id === failure ? { message: 'cleanup failed' } : null }; },
  } } };
}

test('preview never deletes files', async () => {
  const { client, calls } = mockStorage();
  await resetWebsiteStorage({ client, projectRef: 'expected-project', log: () => {} });
  assert.deepEqual(calls, []);
});

test('cleanup empties only the four website buckets and keeps other buckets', async () => {
  const { client, calls } = mockStorage();
  await resetWebsiteStorage({ client, projectRef: 'expected-project', apply: true, log: () => {} });
  assert.deepEqual(calls, WEBSITE_BUCKETS);
});

test('cleanup stops immediately on a failed bucket', async () => {
  const { client, calls } = mockStorage('career-documents');
  await assert.rejects(resetWebsiteStorage({ client, projectRef: 'expected-project', apply: true, log: () => {} }), /Stop here/);
  assert.deepEqual(calls, ['portfolio-media', 'career-documents']);
});

test('failed inspection prevents deletion', async () => {
  const { client, calls } = mockStorage();
  client.storage.listBuckets = async () => ({ data: null, error: { message: 'not authorized' } });
  await assert.rejects(resetWebsiteStorage({ client, projectRef: 'expected-project', apply: true, log: () => {} }), /not authorized/);
  assert.deepEqual(calls, []);
});

test('baseline seed retains canonical tracks and job roles while adding required project options and founder', async () => {
  const seed = await readFile(new URL('../../supabase/seed_job_roles_only.sql', import.meta.url), 'utf8');
  const canonical = await readFile(new URL('../../supabase/seed_new.sql', import.meta.url), 'utf8');
  const inserts = [...canonical.matchAll(/^INSERT INTO public\.(?:tracks|roles)\b[\s\S]*?^ON CONFLICT[^\r\n]*;/gm)];
  assert.equal(inserts.length, 2);
  assert.deepEqual([...seed.matchAll(/INSERT INTO public\.(\w+)/g)].map(match => match[1]), [
    'tracks', 'roles', 'project_categories', 'project_typologies', 'contract_types',
    'licenses', 'people', 'person_credentials',
    'site_pages', 'navigation_cards', 'service_offerings', 'service_accordions',
    'process_philosophies', 'stage_groups', 'process_stages',
  ]);
  for (const [statement] of inserts) {
    assert.ok(seed.includes(statement.replace(/^ON CONFLICT[^\r\n]*;/m, 'ON CONFLICT DO NOTHING;')));
  }
  assert.equal((seed.match(/^\('role-/gm) || []).length, 47);
  assert.equal((seed.match(/^\('(?:PROF|INTERN_CHED_240|INTERN_VOC|APPRENTICE_ALE_3840)'/gm) || []).length, 4);
});
