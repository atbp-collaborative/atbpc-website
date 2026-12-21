import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildSeedMediaPlan, resolveSeedAsset, seedStorageMedia } from '../../scripts/seed-storage-media.ts';

const image = 'studio_services_img_1785469964556.jpg';
const oldOrigin = 'https://old-project.supabase.co';
const origin = 'https://client-project.supabase.co';
const url = path => `${origin}/storage/v1/object/public/portfolio-media/${encodeURI(path)}`;
const fixture = () => ({
  project_categories: [{ id: 'Shelter', hero_image_url: null }],
  site_pages: [{ id: 'services-hub', hero_image_url: `/images/${image}` }],
  navigation_cards: [{ id: 'card-id', image_url: `${oldOrigin}/storage/v1/object/public/portfolio-media/cms/${image}` }],
  service_offerings: [{ id: 'comprehensive-services', image_url: `/images/${image}` }],
  process_philosophies: [{ id: 'designing-with-values', image_url: `/images/${image}` }],
  home_slides: [{ id: 'slide', image_url: `/images/${image}` }],
  project_media: [{ id: 'project-image', url: `${oldOrigin}/storage/v1/object/public/portfolio-media/projects/vacation/Vacation%20Homes-6-2.jpg` }],
  people: [{ id: 'marchie-borja', profile_photo_url: '/images/avatars/avatar-portrait-fallback.svg' }],
});

function mockClient(rows = fixture(), fail = {}) {
  const calls = [];
  const client = {
    storage: {
      listBuckets: async () => { calls.push('bucket-read'); return { data: fail.missingBucket ? [] : [{ id: 'portfolio-media', public: !fail.privateBucket }], error: null }; },
      createBucket: async (...args) => { calls.push(['create-bucket', ...args]); return { error: null }; },
      from: bucket => {
        assert.equal(bucket, 'portfolio-media');
        return {
          upload: async (path, _buffer, options) => { calls.push(['upload', path, options]); return { error: fail.upload === path ? { message: 'upload denied' } : null }; },
          getPublicUrl: path => ({ data: { publicUrl: url(path) } }),
        };
      },
    },
    from: table => {
      calls.push(['table', table]);
      return {
        select: () => {
          const query = {
            order: () => query,
            eq: (column, value) => { assert.deepEqual([column, value], ['media_type', 'image']); return query; },
            range: async (start, end) => ({ data: (rows[table] || []).slice(start, end + 1), error: fail.read === table ? { message: 'read denied' } : null }),
          };
          return query;
        },
        update: payload => {
          const filters = {};
          const query = {
            eq: (key, value) => { filters[key] = value; return query; },
            is: (key, value) => { filters[key] = value; return query; },
            select: async () => {
              calls.push(['update', table, payload, { ...filters }]);
              if (fail.link === table) return { data: null, error: { message: 'link denied' } };
              if (fail.concurrent === table) return { data: [], error: null };
              const selected = (rows[table] || []).filter(row => Object.entries(filters).every(([key, value]) => row[key] === value));
              selected.forEach(row => Object.assign(row, payload));
              return { data: selected.map(row => ({ id: row.id })), error: null };
            },
          };
          return query;
        },
      };
    },
  };
  return { client, rows, calls };
}

const run = (mock, options = {}) => seedStorageMedia({ client: mock.client, log: () => {}, ...options });
const callsOf = (mock, name) => mock.calls.filter(call => Array.isArray(call) && call[0] === name);

test('uploads each referenced asset once and links local and old-host URLs to the client project', async () => {
  const mock = mockClient();
  assert.deepEqual(await run(mock), { uploaded: 3, linked: 7, planned: 7 });
  assert.equal(callsOf(mock, 'upload').length, 3);
  assert.equal(mock.rows.site_pages[0].hero_image_url, url(`cms/${image}`));
  assert.equal(mock.rows.navigation_cards[0].image_url, url(`cms/${image}`));
  assert.equal(mock.rows.project_categories[0].hero_image_url, url('categories/shelter.jpg'));
  assert.equal(mock.rows.project_media[0].url, url('projects/vacation/Vacation Homes-6-2.jpg'));
  assert.equal(mock.rows.people[0].profile_photo_url, '/images/avatars/avatar-portrait-fallback.svg');
  assert.ok(!callsOf(mock, 'table').some(call => call[1] === 'people'));
  const firstLink = mock.calls.findIndex(call => call[0] === 'update');
  const lastUpload = mock.calls.findLastIndex(call => call[0] === 'upload');
  assert.ok(firstLink > lastUpload);
  assert.equal((await run(mock)).linked, 0, 'reruns retain existing correct links');
});

test('dry run reads and validates assets without uploads, bucket changes, or row updates', async () => {
  const mock = mockClient();
  assert.deepEqual(await run(mock, { dryRun: true }), { uploaded: 0, linked: 0, planned: 7 });
  assert.equal(callsOf(mock, 'upload').length, 0);
  assert.equal(callsOf(mock, 'update').length, 0);
  assert.ok(!mock.calls.includes('bucket-read'));
});

test('read failures and missing local seed files stop before any Storage changes', async () => {
  for (const options of [{ read: 'service_offerings' }, {}]) {
    const mock = mockClient(fixture(), options);
    const injected = options.read ? {} : { resolveAsset: () => null };
    await assert.rejects(run(mock, injected), options.read ? /Could not read/ : /Missing seed image/);
    assert.ok(!mock.calls.includes('bucket-read'));
    assert.equal(callsOf(mock, 'update').length, 0);
  }
});

test('failed upload prevents every database link update', async () => {
  const mock = mockClient(fixture(), { upload: `cms/${image}` });
  await assert.rejects(run(mock), /Upload failed.*Database links have not been changed/);
  assert.equal(callsOf(mock, 'update').length, 0);
});

test('link failures and concurrent image changes are reported instead of claiming success', async () => {
  await assert.rejects(run(mockClient(fixture(), { link: 'site_pages' })), /Could not link site_pages/);
  await assert.rejects(run(mockClient(fixture(), { concurrent: 'site_pages' })), /changed during upload/);
});

test('a missing public bucket is created, while a private bucket is left unchanged', async () => {
  const mock = mockClient(fixture(), { missingBucket: true });
  await run(mock);
  assert.equal(callsOf(mock, 'create-bucket').length, 1);
  const privateMock = mockClient(fixture(), { privateBucket: true });
  await assert.rejects(run(privateMock), /must be a public bucket/);
  assert.equal(callsOf(privateMock, 'upload').length, 0);
});

test('all images referenced in the standalone SQL seed and blank categories resolve on disk', async () => {
  const sql = await readFile(new URL('../../supabase/seed_job_roles_only.sql', import.meta.url), 'utf8');
  const paths = [...new Set([...sql.matchAll(/'(\/images\/[^']+)'/g)].map(match => match[1]))].filter(path => !path.includes('/avatars/'));
  const rows = paths.map((value, index) => ({ table: 'site_pages', column: 'hero_image_url', id: String(index), value }));
  rows.push(...['Shelter', 'Livelihood', 'Community'].map(id => ({ table: 'project_categories', column: 'hero_image_url', id, value: null })));
  assert.equal(buildSeedMediaPlan(rows).length, paths.length + 3);
  assert.ok(resolveSeedAsset('cms', 'contact_careers_img_1785470020165.jpg'), 'falls back to public/images when seed-images lacks a CMS file');
});

test('unrelated external images and custom uploads are not relinked', () => {
  const rows = ['https://example.com/photo.jpg', `${origin}/storage/v1/object/public/portfolio-media/cms/custom-client-upload.jpg`]
    .map((value, index) => ({ table: 'site_pages', column: 'hero_image_url', id: String(index), value }));
  assert.equal(buildSeedMediaPlan(rows).length, 0);
});

test('an unseeded database returns actionable guidance without creating a bucket', async () => {
  const mock = mockClient({});
  await assert.rejects(run(mock), /Run the baseline SQL seed first/);
  assert.ok(!mock.calls.includes('bucket-read'));
});
