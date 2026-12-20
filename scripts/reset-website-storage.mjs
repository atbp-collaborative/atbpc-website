import { createClient } from '@supabase/supabase-js';
import { pathToFileURL } from 'node:url';

export const WEBSITE_BUCKETS = ['portfolio-media', 'career-documents', 'partner-documents', 'proposal-documents'];

export async function resetWebsiteStorage({ client, projectRef, apply = false, log = console.log }) {
  const { data: buckets, error } = await client.storage.listBuckets();
  if (error) throw new Error(`Could not inspect Storage: ${error.message}`);
  const present = WEBSITE_BUCKETS.filter(id => buckets.some(bucket => bucket.id === id));
  log(`Project: ${projectRef}. Website buckets: ${present.join(', ') || '(none)'}.`);
  if (!apply) {
    log('Preview only. No files deleted. Use --apply --project-ref <project-ref> to empty these buckets.');
    return;
  }
  for (const id of present) {
    const { error: emptyError } = await client.storage.emptyBucket(id);
    if (emptyError) throw new Error(`Could not empty ${id}: ${emptyError.message}. Stop here; do not run the database reset.`);
    log(`Emptied ${id}.`);
  }
  log('Storage cleanup complete. Buckets retained. You can now run supabase/reset_data_keep_roles.sql.');
}

export function storageResetOptions(args, url) {
  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL is required.');
  const target = new URL(url);
  const apply = args.includes('--apply');
  const index = args.indexOf('--project-ref');
  const projectRef = index >= 0 ? args[index + 1] : undefined;
  const actualRef = target.hostname.split('.')[0];
  if (apply && (!projectRef || target.hostname !== `${projectRef}.supabase.co` || target.protocol !== 'https:')) {
    throw new Error('--apply requires --project-ref matching the configured hosted Supabase URL.');
  }
  return { projectRef: actualRef, apply };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const options = storageResetOptions(process.argv.slice(2), url);
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required.');
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    await resetWebsiteStorage({ client, ...options });
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Storage cleanup failed.');
    process.exitCode = 1;
  }
}
