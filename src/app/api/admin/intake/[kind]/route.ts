import { NextResponse } from 'next/server';
import { getIntakeAdmin } from '@/lib/admin/intake-auth';
import { INTAKE_CONFIG, isIntakeKind } from '@/lib/admin/intake';
import { intakeFromRow } from '@/lib/admin/intake-server';

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isIntakeKind(kind)) return NextResponse.json({ error: 'Unknown form.' }, { status: 404 });
  const auth = await getIntakeAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  // Page through PostgREST's row limit so old submissions do not disappear.
  const records = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await auth.supabase.from(INTAKE_CONFIG[kind].table)
      .select(kind === 'proposal' ? '*,category:project_categories(name),typology:project_typologies(name)' : '*')
      .order('created_at', { ascending: false }).order('id').range(offset, offset + 499);
    if (error) { console.error('[intake list]', error); return NextResponse.json({ error: 'Unable to load submissions.' }, { status: 503 }); }
    records.push(...data.map(row => intakeFromRow(kind, row)));
    if (data.length < 500) break;
  }
  return NextResponse.json({ records }, { headers: { 'Cache-Control': 'private, no-store' } });
}
