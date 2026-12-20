import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getIntakeAdmin } from '@/lib/admin/intake-auth';
import { INTAKE_CONFIG, isIntakeKind, type IntakeAttachment } from '@/lib/admin/intake';
import { getAdminClient } from '@/lib/supabase/admin';

export async function POST(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isIntakeKind(kind) || !z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid submission.' }, { status: 400 });
  const auth = await getIntakeAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const client = getAdminClient();
  const config = INTAKE_CONFIG[kind];
  const { data: row, error } = await client.from(config.table).select('*').eq('id', id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Unable to load submission.' }, { status: 503 });
  if (!row) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  if (row.files_purged_at) return NextResponse.json({ success: true });
  if (!row.files_downloaded_at) return NextResponse.json({ error: 'Download the ZIP and verify your saved copy before purging.' }, { status: 409 });
  const files = (row.intake_files || []) as IntakeAttachment[];
  if (!files.length || files.some(file => !file.path?.startsWith(`${id}/`) || file.path.includes('..'))) {
    return NextResponse.json({ error: 'Invalid document references.' }, { status: 409 });
  }
  // Keep this marker on failure: a retry safely finishes partial storage deletion,
  // while downloads cannot incorrectly claim to contain all original documents.
  const claimed = await client.from(config.table).update({ files_purge_started_at: row.files_purge_started_at || new Date().toISOString() })
    .eq('id', id).is('files_purged_at', null).select('id').maybeSingle();
  if (claimed.error || !claimed.data) return NextResponse.json({ error: 'Unable to start purge. Refresh and retry.' }, { status: 503 });
  const removed = await client.storage.from(config.bucket).remove(files.map(file => file.path));
  if (removed.error) return NextResponse.json({ error: 'File cleanup failed. Retry purge to finish deleting the files.' }, { status: 503 });
  const saved = await client.from(config.table).update({ files_purged_at: new Date().toISOString(), files_purged_by: auth.user.id }).eq('id', id);
  if (saved.error) return NextResponse.json({ error: 'Files were removed, but the status could not be saved. Retry purge.' }, { status: 503 });
  return NextResponse.json({ success: true });
}
