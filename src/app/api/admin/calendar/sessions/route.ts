import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSchedulerAdmin } from '@/lib/calendar/admin-auth';
import { adminSessionSchema } from '@/lib/calendar/admin-session';

export async function POST(request: Request) {
  const auth = await getSchedulerAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const body = adminSessionSchema.parse(await request.json());
    const { data, error } = await auth.supabase.rpc('scheduler_admin_create_intake', { p_details: body });
    if (error) {
      if (error.code === '23P01') return NextResponse.json({ error: 'This time conflicts with an existing session or reserved time. Choose another time.' }, { status: 409 });
      if (error.code === '22023') return NextResponse.json({ error: error.message }, { status: 400 });
      throw error;
    }
    return NextResponse.json({ request: data }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Invalid session details' }, { status: 400 });
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    console.error('[admin/calendar/sessions]', error);
    return NextResponse.json({ error: 'Unable to create session. Please try again.' }, { status: 503 });
  }
}
