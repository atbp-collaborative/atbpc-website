import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSchedulerAdmin } from '@/lib/calendar/admin-auth';

const bodySchema = z.object({ date: z.iso.date(), time: z.enum(['10:00', '14:00', '19:00']) });

export async function POST(request: Request) {
  const auth = await getSchedulerAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const body = bodySchema.parse(await request.json());
    const { data, error } = await auth.supabase.rpc('scheduler_admin_toggle_block', { p_date: body.date, p_time: body.time });
    if (error) {
      if (error.code === '23P01') return NextResponse.json({ error: error.message }, { status: 409 });
      if (error.code === '22023') return NextResponse.json({ error: error.message }, { status: 400 });
      throw error;
    }
    return NextResponse.json({ blocked: data });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid block', details: error.issues }, { status: 400 });
    console.error('[admin/calendar/blocks]', error);
    return NextResponse.json({ error: 'Unable to update block' }, { status: 503 });
  }
}
