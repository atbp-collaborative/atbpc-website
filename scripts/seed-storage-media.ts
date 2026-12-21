import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BUCKET = 'portfolio-media';
const CATEGORY_IMAGES: Record<string, string> = {
  shelter: 'shelter.jpg', livelihood: 'livelihood.jpg', community: 'community.jpg',
};
const IMAGE_TABLES = [
  ['project_categories', 'hero_image_url'], ['site_pages', 'hero_image_url'],
  ['navigation_cards', 'image_url'], ['service_offerings', 'image_url'],
  ['process_philosophies', 'image_url'], ['home_slides', 'image_url'],
  ['project_media', 'url'],
] as const;

type MediaRow = { table: string; column: string; id: string; value: string | null };
type MediaLink = MediaRow & { storagePath: string; localPath: string };
type AssetResolver = (folder: string, filename: string) => string | null;

export function resolveSeedAsset(folder: string, filename: string): string | null {
  const candidates = [join(ROOT, 'supabase', 'seed-images', folder, filename)];
  if (folder === 'cms') candidates.push(join(ROOT, 'public', 'images', filename));
  return candidates.find(candidate => existsSync(candidate)) || null;
}

function imageReference(value: string | null): { folder: string; filename: string; storagePath: string } | null {
  if (!value) return null;
  let imagePath: string;
  try { imagePath = decodeURIComponent(new URL(value, 'https://seed.invalid').pathname); }
  catch { return null; }
  const local = value.startsWith('/images/') && imagePath.match(/^\/images\/([^/]+)$/);
  const stored = /^https?:\/\//.test(value)
    && imagePath.match(/^\/storage\/v1\/object\/public\/portfolio-media\/(cms|categories|projects)\/(.+)$/);
  const folder = local ? 'cms' : stored ? stored[1] : null;
  const relative = local ? local[1] : stored ? stored[2] : null;
  if (!folder || !relative || relative.split('/').some(part => !part || part === '.' || part === '..' || part.includes('\\'))) return null;
  if (!/\.(?:jpg|jpeg|png|webp|gif|svg)$/i.test(relative)) return null;
  return { folder, filename: relative.split('/').at(-1)!, storagePath: `${folder}/${relative}` };
}

export async function readSeedMediaRows(client: SupabaseClient): Promise<MediaRow[]> {
  const rows: MediaRow[] = [];
  for (const [table, column] of IMAGE_TABLES) {
    for (let offset = 0; ; offset += 1000) {
      let query = client.from(table).select(`id, ${column}`).order('id');
      if (table === 'project_media') query = query.eq('media_type', 'image');
      const { data, error } = await query.range(offset, offset + 999);
      if (error) throw new Error(`Could not read ${table}.${column}: ${error.message}`);
      for (const row of data || []) {
        const record = row as unknown as Record<string, string | null>;
        rows.push({ table, column, id: record.id!, value: record[column] ?? null });
      }
      if (!data || data.length < 1000) break;
    }
  }
  return rows;
}

export function buildSeedMediaPlan(rows: MediaRow[], resolveAsset: AssetResolver = resolveSeedAsset): MediaLink[] {
  const plan: MediaLink[] = [];
  for (const row of rows) {
    let reference = imageReference(row.value);
    // The baseline category rows intentionally have no image URL after reset.
    if (!row.value && row.table === 'project_categories') {
      const filename = CATEGORY_IMAGES[row.id.toLowerCase()];
      if (filename) reference = { folder: 'categories', filename, storagePath: `categories/${filename}` };
    }
    if (!reference) continue;
    // Only relink bundled files; leave custom uploads and external images alone.
    const localPath = resolveAsset(reference.folder, reference.filename);
    if (!localPath) {
      if (row.value?.startsWith('/images/') || !row.value) throw new Error(`Missing seed image ${reference.filename}. Copy public/images and supabase/seed-images to this PC.`);
      continue;
    }
    plan.push({ ...row, localPath, storagePath: reference.storagePath });
  }
  return plan;
}

async function ensurePublicBucket(client: SupabaseClient) {
  const { data, error } = await client.storage.listBuckets();
  if (error) throw new Error(`Could not inspect Storage: ${error.message}`);
  const bucket = data?.find(item => item.id === BUCKET);
  if (bucket) {
    if (!bucket.public) throw new Error('portfolio-media must be a public bucket before linking public image URLs.');
    return;
  }
  const { error: createError } = await client.storage.createBucket(BUCKET, { public: true, fileSizeLimit: 10485760 });
  if (createError) throw new Error(`Could not create portfolio-media: ${createError.message}`);
}

export async function seedStorageMedia({
  client, dryRun = false, resolveAsset = resolveSeedAsset, readAsset = readFileSync, log = console.log,
}: {
  client: SupabaseClient; dryRun?: boolean; resolveAsset?: AssetResolver;
  readAsset?: (path: string) => Uint8Array; log?: (message: string) => void;
}) {
  const rows = await readSeedMediaRows(client);
  const plan = buildSeedMediaPlan(rows, resolveAsset);
  if (!plan.length) throw new Error('No matching seeded image records found. Run the baseline SQL seed first and copy the bundled image folders.');
  const assets = new Map(plan.map(link => [link.storagePath, link.localPath]));
  // Read every file before making any Storage or database changes.
  const buffers = new Map([...assets].map(([storagePath, localPath]) => [storagePath, readAsset(localPath)]));
  log(`${assets.size} bundled images to upload; ${plan.length} matching image records. Marchie's default avatar is retained.`);
  if (dryRun) {
    for (const link of plan) log(`${link.table}.${link.column} [${link.id}] -> ${link.storagePath}`);
    log('Preview only. No files uploaded or database rows changed.');
    return { uploaded: 0, linked: 0, planned: plan.length };
  }

  await ensurePublicBucket(client);
  const bucket = client.storage.from(BUCKET);
  const urls = new Map<string, string>();
  const mimeTypes: Record<string, string> = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
    '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  };
  // Complete every upload before changing any database links.
  for (const [storagePath, buffer] of buffers) {
    const { error } = await bucket.upload(storagePath, buffer, {
      upsert: true, contentType: mimeTypes[extname(storagePath).toLowerCase()], cacheControl: '3600',
    });
    if (error) throw new Error(`Upload failed for ${storagePath}: ${error.message}. Database links have not been changed.`);
    urls.set(storagePath, bucket.getPublicUrl(storagePath).data.publicUrl);
    log(`Uploaded ${storagePath}`);
  }

  let linked = 0;
  for (const link of plan) {
    const publicUrl = urls.get(link.storagePath)!;
    if (link.value === publicUrl) continue;
    let query = client.from(link.table).update({ [link.column]: publicUrl }).eq('id', link.id);
    // Preserve an editor's concurrent change while uploads were in progress.
    query = link.value === null ? query.is(link.column, null) : query.eq(link.column, link.value);
    const { data, error } = await query.select('id');
    if (error) throw new Error(`Could not link ${link.table} [${link.id}]: ${error.message}. ${linked} earlier links completed; rerun after resolving the error.`);
    if (data?.length !== 1) throw new Error(`Image record ${link.table} [${link.id}] changed during upload. ${linked} earlier links completed; rerun to read its current value.`);
    linked++;
    log(`Linked ${link.table} [${link.id}] -> ${link.storagePath}`);
  }
  log(`Done: ${assets.size} images uploaded, ${linked} database links updated. Marchie's default avatar is retained.`);
  return { uploaded: assets.size, linked, planned: plan.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== '--dry-run')) throw new Error('Supported option: --dry-run.');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || key.includes('supabase-demo')) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and the server-only SUPABASE_SERVICE_ROLE_KEY in .env.local.');
    console.log(`Seed image upload and linking target: ${new URL(url).origin}`);
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    await seedStorageMedia({ client, dryRun: args.includes('--dry-run') });
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Image seeding failed.');
    process.exitCode = 1;
  }
}
