import { NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = getAdminClient();
    const requests: Record<string, unknown>[] = [];
    const blocks: Record<string, unknown>[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from('scheduler_requests')
        .select('meeting_type,booking_mode,booking_date,end_date,start_time,duration_minutes')
        .in('status', ['pending', 'approved']).order('booking_date').order('id').range(offset, offset + 499);
      if (error) throw error;
      requests.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from('scheduler_blocks')
        .select('block_date,start_time').is('removed_at', null)
        .order('block_date').order('id').range(offset, offset + 499);
      if (error) throw error;
      blocks.push(...(data ?? []));
      if (!data || data.length < 500) break;
    }
    return NextResponse.json({ requests, blocks }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[calendar/availability]', error);
    return NextResponse.json({ error: 'Calendar availability is temporarily unavailable' }, { status: 503 });
  }
}
