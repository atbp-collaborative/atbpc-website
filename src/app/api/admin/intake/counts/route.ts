import { NextResponse } from 'next/server';
import { getIntakeAdmin } from '@/lib/admin/intake-auth';
import { INTAKE_CONFIG, type IntakeKind } from '@/lib/admin/intake';

export async function GET() {
  const auth = await getIntakeAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const entries = await Promise.all((Object.keys(INTAKE_CONFIG) as IntakeKind[]).map(async kind => {
    const { count, error } = await auth.supabase.from(INTAKE_CONFIG[kind].table).select('id', { count: 'exact', head: true });
    if (error) throw error;
    return [kind, count || 0];
  })).catch(error => { console.error('[intake counts]', error); return null; });
  if (!entries) return NextResponse.json({ error: 'Unable to load submission counts.' }, { status: 503 });
  return NextResponse.json({ counts: Object.fromEntries(entries) }, { headers: { 'Cache-Control': 'private, no-store' } });
}
