import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { resetWebsiteStorage, storageResetOptions } from './reset-website-storage.mjs';

const SQL_FILES = {
  reset: new URL('../supabase/reset_data_keep_roles.sql', import.meta.url),
  seed: new URL('../supabase/seed_job_roles_only.sql', import.meta.url),
};

export function freshStartOptions(args, env) {
  const [action, ...flags] = args;
  if (!['reset', 'seed'].includes(action)) throw new Error('Expected reset or seed.');
  const seen = new Set();
  for (let index = 0; index < flags.length; index++) {
    const flag = flags[index];
    if (!['--apply', '--project-ref'].includes(flag) || seen.has(flag)) {
      throw new Error('Use --apply --project-ref <project-ref>, or omit flags to preview.');
    }
    seen.add(flag);
    if (flag === '--project-ref' && (!flags[++index] || flags[index].startsWith('--'))) {
      throw new Error('--project-ref requires a project reference.');
    }
  }
  const options = storageResetOptions(flags, env.NEXT_PUBLIC_SUPABASE_URL);
  if (options.apply) {
    if (!env.SUPABASE_ACCESS_TOKEN) throw new Error('SUPABASE_ACCESS_TOKEN is required for SQL execution. See docs/supabase-fresh-start.md.');
    if (action === 'reset' && !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for Storage cleanup.');
  }
  return { action, ...options };
}

export function combineResetAndSeed(reset, seed) {
  // The source files remain individually runnable in the SQL Editor. Here they
  // share one transaction, so a failed seed also rolls back the database reset.
  const unwrap = sql => {
    if ((sql.match(/^BEGIN;\s*$/gm) || []).length !== 1 || (sql.match(/^COMMIT;\s*$/gm) || []).length !== 1) {
      throw new Error('Each reset/seed SQL file must have exactly one outer BEGIN and COMMIT.');
    }
    return sql.replace(/^BEGIN;\s*$/m, '').replace(/^COMMIT;\s*$/m, '');
  };
  return `BEGIN;\n${unwrap(reset)}\n${unwrap(seed)}\nCOMMIT;\n`;
}

export async function runSql({ projectRef, token, query, readOnly = false, fetchImpl = fetch }) {
  const response = await fetchImpl(`https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, read_only: readOnly }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`Supabase SQL request failed (HTTP ${response.status}). Check the access token's project and database permissions. No automatic retry was made.`);
  return response.json();
}

export async function runFreshStart({ options, sql, executeSql, clearStorage, log = console.log }) {
  log(`Project: ${options.projectRef}. Action: ${options.action}.`);
  log(options.action === 'reset'
    ? 'Order: empty website Storage buckets; clear website data and Auth accounts; restore roles, project options, Marchie Borja with the default avatar, navigation cards, services, and processes. Current roles and schema are preserved.'
    : 'Seed missing roles, project options, Marchie Borja, navigation cards, services, processes, and their site pages. Existing content is preserved; Marchie\'s photo is set to the default avatar.');
  if (!options.apply) {
    log('Preview only. Nothing changed. Add --apply --project-ref <project-ref> to execute.');
    return;
  }
  // Check SQL credentials and required tables before irreversible file cleanup.
  await executeSql({ query: 'SELECT (SELECT count(*) FROM public.roles) AS roles, (SELECT count(*) FROM public.tracks) AS tracks, (SELECT count(*) FROM public.admin_users) AS admins;', readOnly: true });
  if (options.action === 'reset') await clearStorage();
  await executeSql({ query: sql, readOnly: false });
  log(options.action === 'reset'
    ? 'Reset complete. Visit /admin/login/turn-over to create the first superadmin, verify email, and set up two-factor authentication.'
    : 'Baseline seed complete: roles, project options, Marchie Borja with the default avatar, navigation cards, services, and processes.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const options = freshStartOptions(process.argv.slice(2), process.env);
    // Validate local SQL before contacting Storage or deleting files.
    const seed = await readFile(SQL_FILES.seed, 'utf8');
    const sql = options.action === 'reset' ? combineResetAndSeed(await readFile(SQL_FILES.reset, 'utf8'), seed) : seed;
    await runFreshStart({
      options, sql,
      executeSql: request => runSql({ projectRef: options.projectRef, token: process.env.SUPABASE_ACCESS_TOKEN, ...request }),
      clearStorage: async () => {
        const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY,
          { auth: { persistSession: false, autoRefreshToken: false } });
        await resetWebsiteStorage({ client, projectRef: options.projectRef, apply: true });
      },
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Fresh start failed.');
    process.exitCode = 1;
  }
}
