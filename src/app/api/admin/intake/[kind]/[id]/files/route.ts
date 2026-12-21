import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getIntakeAdmin } from '@/lib/admin/intake-auth';
import { INTAKE_CONFIG, isIntakeKind, type IntakeAttachment } from '@/lib/admin/intake';

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isIntakeKind(kind) || !z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid submission.' }, { status: 400 });
  const auth = await getIntakeAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const config = INTAKE_CONFIG[kind];
  const { data, error } = await auth.supabase.from(config.table).select('intake_files,files_purged_at,files_purge_started_at').eq('id', id).maybeSingle();
  if (error) return NextResponse.json({ error: 'Unable to load documents.' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  if (data.files_purged_at || data.files_purge_started_at) return NextResponse.json({ error: 'Files have been purged or are being purged.' }, { status: 409 });
  const files = data.intake_files as IntakeAttachment[];
  if (files.some(file => !file.path?.startsWith(`${id}/`))) return NextResponse.json({ error: 'Invalid document reference.' }, { status: 409 });
  const signed = await Promise.all(files.map(async file => {
    const result = await auth.supabase.storage.from(config.bucket).createSignedUrl(file.path, 60);
    if (result.error || !result.data) throw result.error || new Error('Unable to sign document URL.');
    return { field: file.field, name: file.name, url: result.data.signedUrl };
  })).catch(error => { console.error('[intake file download]', error); return null; });
  if (!signed) return NextResponse.json({ error: 'Unable to download documents.' }, { status: 503 });
  return NextResponse.json({ files: signed }, { headers: { 'Cache-Control': 'private, no-store' } });
}
