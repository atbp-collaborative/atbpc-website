import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSchedulerAdmin } from '@/lib/calendar/admin-auth';

const bodySchema = z.object({
  status: z.enum(['approved', 'rejected', 'cancelled']),
  version: z.number().int().positive(),
  reason: z.string().max(1000).optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getSchedulerAdmin();
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const { id } = await params;
    if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Invalid request ID' }, { status: 400 });
    const body = bodySchema.parse(await request.json());
    const { data, error } = await auth.supabase.rpc('scheduler_admin_decide', {
      p_id: id, p_status: body.status, p_expected_version: body.version, p_reason: body.reason ?? null,
    });
    if (error) {
      if (['23P01', '40001'].includes(error.code)) return NextResponse.json({ error: error.message }, { status: 409 });
      if (error.code === 'P0002') return NextResponse.json({ error: 'Request not found' }, { status: 404 });
      throw error;
    }
    return NextResponse.json({ request: data });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Invalid decision', details: error.issues }, { status: 400 });
    console.error('[admin/calendar/requests]', error);
    return NextResponse.json({ error: 'Unable to update request' }, { status: 503 });
  }
}
