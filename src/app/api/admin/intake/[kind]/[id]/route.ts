import { NextResponse } from 'next/server';
import { getIntakeAdmin } from '@/lib/admin/intake-auth';
import { INTAKE_CONFIG, isIntakeKind, type IntakeAttachment } from '@/lib/admin/intake';
import { getAdminClient } from '@/lib/supabase/admin';
import { z } from 'zod';

export async function DELETE(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (!isIntakeKind(kind) || !z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid submission.' }, { status: 400 });
  const auth = await getIntakeAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (auth.role !== 'superadmin') return NextResponse.json({ error: 'Only superadmins can delete submissions.' }, { status: 403 });
  const config = INTAKE_CONFIG[kind];
  const { data, error } = await auth.supabase.from(config.table).delete().eq('id', id).select('intake_files').maybeSingle();
  if (error) return NextResponse.json({ error: 'Unable to delete the submission.' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'Submission not found.' }, { status: 404 });
  const paths = (data.intake_files as IntakeAttachment[]).map(file => file.path).filter(path => path.startsWith(`${id}/`));
  if (paths.length) {
    const cleanup = await getAdminClient().storage.from(config.bucket).remove(paths);
    if (cleanup.error) {
      console.error('[intake delete cleanup]', { kind, id, paths, error: cleanup.error });
      return NextResponse.json({ success: true, cleanupWarning: 'Submission deleted, but document cleanup failed. Contact the site administrator.' });
    }
  }
  return NextResponse.json({ success: true });
}
