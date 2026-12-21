import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { freshStartOptions, combineResetAndSeed, runFreshStart, runSql } from '../../scripts/supabase-fresh-start.mjs';

const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://test-project.supabase.co', SUPABASE_ACCESS_TOKEN: 'test-token', SUPABASE_SERVICE_ROLE_KEY: 'test-key' };
const flags = ['--apply', '--project-ref', 'test-project'];

test('reset preview requires no secrets; execution checks credentials and target', () => {
  assert.deepEqual(freshStartOptions(['reset'], { NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL }), { action: 'reset', projectRef: 'test-project', apply: false });
  assert.throws(() => freshStartOptions(['reset', ...flags], { ...env, SUPABASE_ACCESS_TOKEN: '' }), /SUPABASE_ACCESS_TOKEN/);
  assert.throws(() => freshStartOptions(['reset', ...flags], { ...env, SUPABASE_SERVICE_ROLE_KEY: '' }), /SUPABASE_SERVICE_ROLE_KEY/);
  assert.throws(() => freshStartOptions(['reset', '--apply', '--project-ref', 'wrong-project'], env), /matching/);
  assert.throws(() => freshStartOptions(['reset', '--aply'], env), /Use --apply/);
  assert.throws(() => freshStartOptions(['reset', '--project-ref'], env), /requires a project reference/);
  assert.equal(freshStartOptions(['seed', ...flags], { ...env, SUPABASE_SERVICE_ROLE_KEY: '' }).apply, true);
});

function workflow(action = 'reset', apply = true, failAt) {
  const calls = [];
  return { calls, input: {
    options: { action, projectRef: 'test-project', apply }, sql: 'RESET AND SEED SQL', log: () => {},
    executeSql: async request => { calls.push(request); if (failAt === (request.readOnly ? 'preflight' : 'sql')) throw new Error(failAt); },
    clearStorage: async () => { calls.push('storage'); if (failAt === 'storage') throw new Error(failAt); },
  } };
}

test('preview makes no SQL or Storage calls', async () => {
  const { calls, input } = workflow('reset', false);
  await runFreshStart(input);
  assert.deepEqual(calls, []);
});

test('reset runs preflight, Storage cleanup, then the combined SQL', async () => {
  const { calls, input } = workflow();
  await runFreshStart(input);
  assert.equal(calls[0].readOnly, true);
  assert.equal(calls[1], 'storage');
  assert.deepEqual(calls[2], { query: 'RESET AND SEED SQL', readOnly: false });
});

test('preflight failures prevent deletion; Storage failures prevent database reset', async () => {
  for (const failAt of ['preflight', 'storage']) {
    const { calls, input } = workflow('reset', true, failAt);
    await assert.rejects(runFreshStart(input), new RegExp(failAt));
    assert.equal(calls.length, failAt === 'preflight' ? 1 : 2);
  }
});

test('seed never touches Storage', async () => {
  const { calls, input } = workflow('seed');
  await runFreshStart(input);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => typeof call === 'object'));
});

test('actual reset and seed files combine in a single outer transaction', async () => {
  const reset = await readFile(new URL('../../supabase/reset_data_keep_roles.sql', import.meta.url), 'utf8');
  const seed = await readFile(new URL('../../supabase/seed_job_roles_only.sql', import.meta.url), 'utf8');
  const sql = combineResetAndSeed(reset, seed);
  assert.equal((sql.match(/^BEGIN;\s*$/gm) || []).length, 1);
  assert.equal((sql.match(/^COMMIT;\s*$/gm) || []).length, 1);
  assert.ok(sql.indexOf('DELETE FROM auth.users;') < sql.indexOf('INSERT INTO public.roles'));
  assert.ok(sql.trimEnd().endsWith('COMMIT;'));
  assert.throws(() => combineResetAndSeed('SELECT 1;', seed), /outer BEGIN/);
});

test('standalone reset and seed contain the same complete baseline in dependency order', async () => {
  const reset = await readFile(new URL('../../supabase/reset_data_keep_roles.sql', import.meta.url), 'utf8');
  const seed = await readFile(new URL('../../supabase/seed_job_roles_only.sql', import.meta.url), 'utf8');
  const baseline = sql => sql.match(/-- BEGIN BASELINE SEED\r?\n([\s\S]*?)-- END BASELINE SEED/)[1];
  assert.equal(baseline(reset), baseline(seed));
  assert.ok(reset.indexOf('DELETE FROM auth.users;') < reset.indexOf('-- BEGIN BASELINE SEED'));
  assert.ok(reset.indexOf('-- END BASELINE SEED') < reset.indexOf('COMMIT;'));
  assert.match(reset, /people \(expected 1\)/);
  assert.match(reset, /Baseline restoration incomplete; rolling back/);
  assert.ok(seed.indexOf('INSERT INTO public.tracks') < seed.indexOf('INSERT INTO public.roles'));
  assert.ok(seed.indexOf('INSERT INTO public.roles') < seed.indexOf('INSERT INTO public.people'));
  assert.ok(seed.indexOf('INSERT INTO public.project_categories') < seed.indexOf('INSERT INTO public.project_typologies'));
  assert.ok(seed.indexOf('INSERT INTO public.people') < seed.indexOf('INSERT INTO public.person_credentials'));
});

test('both SQL files include the complete project reference repair', async () => {
  const repair = await readFile(new URL('../../supabase/seed_project_reference_data.sql', import.meta.url), 'utf8');
  const statements = [...repair.matchAll(/^INSERT INTO public\.(?:project_categories|project_typologies|contract_types)\b[\s\S]*?^ON CONFLICT[^\r\n]*;/gm)];
  assert.equal(statements.length, 3);
  for (const filename of ['reset_data_keep_roles.sql', 'seed_job_roles_only.sql']) {
    const sql = await readFile(new URL(`../../supabase/${filename}`, import.meta.url), 'utf8');
    for (const [statement] of statements) assert.ok(sql.includes(statement));
    assert.doesNotMatch(sql, /INSERT INTO public\.(?:projects|project_media|project_contributors|admin_users)\b/);
    assert.doesNotMatch(sql, /unsplash|portfolio-media\/people|portfolio-media\/categories/i);
  }
});

test('founder is the only seeded person, uses the actual default avatar, and affiliations are repeatable', async () => {
  const seed = await readFile(new URL('../../supabase/seed_job_roles_only.sql', import.meta.url), 'utf8');
  const avatars = await readFile(new URL('../../src/lib/constants/avatars.ts', import.meta.url), 'utf8');
  const avatar = avatars.match(/FALLBACK_AVATAR_PORTRAIT = '([^']+)'/)[1];
  await readFile(new URL(`../../public${avatar}`, import.meta.url));
  const peopleInsert = seed.match(/INSERT INTO public\.people\b[\s\S]*?;/)[0];
  assert.equal((peopleInsert.match(/^\('/gm) || []).length, 1);
  assert.match(peopleInsert, /'marchie-borja', 'Marchie', 'Teodoro', 'Borja'/);
  assert.match(peopleInsert, /'role-stu-01', 'PROF'/);
  assert.ok(peopleInsert.includes(`'${avatar}'`));
  assert.match(peopleInsert, /ON CONFLICT \(id\) DO UPDATE SET profile_photo_url = EXCLUDED.profile_photo_url/);
  const credentials = seed.match(/INSERT INTO public\.person_credentials\b[\s\S]*?;/)[0];
  assert.equal((credentials.match(/^\('marchie-borja'/gm) || []).length, 3);
  assert.match(credentials, /WHERE NOT EXISTS/);
  assert.match(credentials, /existing.person_id = seed.person_id AND existing.title = seed.title/);
});

test('portable website seed includes every bundled navigation, service, process, and supporting page', async () => {
  const seed = await readFile(new URL('../../supabase/seed_job_roles_only.sql', import.meta.url), 'utf8');
  const canonical = await readFile(new URL('../../supabase/seed_new.sql', import.meta.url), 'utf8');
  const expectedCounts = {
    site_pages: 21, navigation_cards: 20, service_offerings: 3, service_accordions: 13,
    process_philosophies: 3, stage_groups: 9, process_stages: 21,
  };
  const statement = (sql, table) => sql.match(new RegExp(`^INSERT INTO public\\.${table}\\b[\\s\\S]*?^ON CONFLICT[^;]*;`, 'm'))[0];
  const rowIds = sql => [...sql.matchAll(/^\(\s*'([^']+)'/gm)].map(row => row[1]);
  for (const [table, expected] of Object.entries(expectedCounts)) {
    const inserted = statement(seed, table);
    const source = statement(canonical, table);
    assert.equal(rowIds(inserted).length, expected, table);
    assert.deepEqual(rowIds(inserted), rowIds(source), `${table} must include every bundled row`);
    assert.match(inserted, /ON CONFLICT \((?:id|card_key)\) DO NOTHING;/);
    assert.doesNotMatch(inserted, /TRUE\s*\)/, 'bundled content must be published');
  }
  const hubs = [...statement(seed, 'navigation_cards').matchAll(/^\('([^']+)'/gm)].map(row => row[1]);
  assert.deepEqual([...new Set(hubs)].sort(), ['case-study-house', 'contact', 'grow-with-us', 'partner-with-us', 'process', 'services', 'studio']);
  assert.ok(seed.indexOf('INSERT INTO public.service_offerings') < seed.indexOf('INSERT INTO public.service_accordions'));
  assert.ok(seed.indexOf('INSERT INTO public.process_philosophies') < seed.indexOf('INSERT INTO public.stage_groups'));
  assert.ok(seed.indexOf('INSERT INTO public.stage_groups') < seed.indexOf('INSERT INTO public.process_stages'));
});

test('seeded website images ship with the project and do not depend on the developer database', async () => {
  const seed = await readFile(new URL('../../supabase/seed_job_roles_only.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(seed, /supabase\.co|portfolio-media|unsplash|C:\\Users/i);
  const paths = [...new Set([...seed.matchAll(/'(\/images\/[^']+)'/g)].map(match => match[1]))];
  assert.ok(paths.length >= 10, 'navigation and content images must be included');
  for (const path of paths) await readFile(new URL(`../../public${path}`, import.meta.url));
});

test('SQL runner uses Management API authentication and read-only preflight', async () => {
  let captured;
  const result = await runSql({ projectRef: 'test-project', token: 'secret-token', query: 'SELECT 1', readOnly: true,
    fetchImpl: async (url, options) => { captured = { url, options }; return { ok: true, json: async () => [{ value: 1 }] }; },
  });
  assert.equal(captured.url, 'https://api.supabase.com/v1/projects/test-project/database/query');
  assert.equal(captured.options.headers.Authorization, 'Bearer secret-token');
  assert.deepEqual(JSON.parse(captured.options.body), { query: 'SELECT 1', read_only: true });
  assert.deepEqual(result, [{ value: 1 }]);
});

test('SQL failure is reported without echoing response credentials or retrying', async () => {
  let calls = 0;
  await assert.rejects(runSql({ projectRef: 'test-project', token: 'secret-token', query: 'SELECT 1',
    fetchImpl: async () => { calls++; return { ok: false, status: 403 }; },
  }), /HTTP 403/);
  assert.equal(calls, 1);
});
