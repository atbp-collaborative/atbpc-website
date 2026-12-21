import { z } from 'zod';
import { AdminCalendarClient } from '@/components/admin/calendar/AdminCalendarClient';
import { getSchedulerAdmin } from '@/lib/calendar/admin-auth';
import { redirect } from 'next/navigation';
import { isCalendarPreview } from '@/lib/calendar/preview';

export const metadata = { title: 'Calendar | ATBPC Admin' };
export const dynamic = 'force-dynamic';

export default async function AdminCalendarPage({ searchParams }: { searchParams: Promise<{ date?: string; session?: string }> }) {
  const params = await searchParams;
  const date = z.iso.date().safeParse(params.date);
  const session = z.uuid().safeParse(params.session);
  const initialDate = date.success ? date.data : undefined;
  const initialSessionId = session.success ? session.data : undefined;
  if (isCalendarPreview) return <AdminCalendarClient initialDate={initialDate} initialSessionId={initialSessionId} />;
  const auth = await getSchedulerAdmin();
  if ('error' in auth) {
    if (auth.status === 401 || auth.reason === 'mfa') redirect('/admin/login?next=/admin/calendar&mfa=required');
    return <div className="p-8 text-caption" role="alert">Calendar access is available to administrators and super administrators.</div>;
  }
  return <AdminCalendarClient initialDate={initialDate} initialSessionId={initialSessionId} />;
}
