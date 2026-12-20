import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getIntakeAdmin } from '@/lib/admin/intake-auth';
import { INTAKE_CONFIG, isIntakeKind, type IntakeAttachment } from '@/lib/admin/intake';
import { intakeFromRow } from '@/lib/admin/intake-server';
import { createIntakeZip, intakeZipNames } from '@/lib/admin/intake-zip';
import { getAdminClient } from '@/lib/supabase/admin';

export async function POST(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isIntakeKind(kind) || !z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid submission.' }, { status: 400 });
  const auth = await getIntakeAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const config = INTAKE_CONFIG[kind];
  const client = getAdminClient();
  const { data: row, error } = await client.from(config.table).select('*').eq('id', id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Unable to load submission.' }, { status: 503 });
  if (!row) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  if (row.files_purged_at || row.files_purge_started_at) return NextResponse.json({ error: 'These files have been purged or are being purged.' }, { status: 409 });
  const attachments = (row.intake_files || []) as IntakeAttachment[];
  if (!attachments.length || attachments.some(file => !file.path?.startsWith(`${id}/`) || file.path.includes('..'))) {
    return NextResponse.json({ error: 'No available uploaded documents.' }, { status: 409 });
  }
  try {
    const files = await Promise.all(attachments.map(async file => {
      const { data, error } = await client.storage.from(config.bucket).download(file.path);
      if (error || !data) throw new Error('Unable to download all documents.');
      return { field: file.field, name: file.name, blob: data };
    }));
    const record = intakeFromRow(kind, row);
    const zip = await createIntakeZip(record, files);
    const logged = await client.rpc('log_intake_zip_download', { target_table: config.table, submission_id: id, admin_id: auth.user.id });
    if (logged.error) {
      console.error('[intake ZIP logging]', logged.error);
      if (['PGRST202', '42703', '42883'].includes(logged.error.code)) {
        return NextResponse.json({ error: 'ZIP download tracking is not installed. Apply the Supabase migration 20261220_intake_storage_cleanup.sql, then retry.' }, { status: 503 });
      }
      return NextResponse.json({ error: 'The ZIP was prepared, but its download could not be logged. Please try again.' }, { status: 503 });
    }
    if (!logged.data) return NextResponse.json({ error: 'The files are being purged. Refresh the page.' }, { status: 409 });
    return new Response(zip, { headers: {
      'Content-Type': 'application/zip', 'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(intakeZipNames(record).filename)}`,
    } });
  } catch (error) {
    console.error('[intake ZIP]', error);
    return NextResponse.json({ error: 'Unable to prepare the ZIP. One or more uploaded documents could not be retrieved. Please try again.' }, { status: 503 });
  }
}
