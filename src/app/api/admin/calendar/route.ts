import { NextResponse } from 'next/server';
import { getSchedulerAdmin } from '@/lib/calendar/admin-auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await getSchedulerAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const requests: Record<string, unknown>[] = [];
    const blocks: Record<string, unknown>[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await auth.supabase.from('scheduler_requests').select('*')
        .order('booking_date').order('id').range(offset, offset + 499);
      if (error) throw error;
      requests.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await auth.supabase.from('scheduler_blocks').select('*').is('removed_at', null)
        .order('block_date').order('id').range(offset, offset + 499);
      if (error) throw error;
      blocks.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }
    return NextResponse.json({ requests, blocks }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[admin/calendar]', error);
    return NextResponse.json({ error: 'Unable to load the calendar' }, { status: 503 });
  }
}
