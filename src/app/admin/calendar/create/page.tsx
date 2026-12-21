import { redirect } from 'next/navigation';
import { z } from 'zod';
import { AdminCreateSessionClient } from '@/components/admin/calendar/AdminCreateSessionClient';
import { getSchedulerAdmin } from '@/lib/calendar/admin-auth';
import { isCalendarPreview } from '@/lib/calendar/preview';

export const metadata = { title: 'Create a Session | ATBPC Admin' };
export const dynamic = 'force-dynamic';

export default async function AdminCreateSessionPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const params = await searchParams;
  const date = z.iso.date().safeParse(params.date);
  const initialDate = date.success ? date.data : undefined;
  if (!isCalendarPreview) {
    const auth = await getSchedulerAdmin();
    if ('error' in auth) {
      if (auth.status === 401 || auth.reason === 'mfa') redirect('/admin/login?next=/admin/calendar/create&mfa=required');
      return <div className="p-8 text-caption" role="alert">Calendar access is available to administrators and super administrators.</div>;
    }
  }
  return <AdminCreateSessionClient initialDate={initialDate} />;
}
