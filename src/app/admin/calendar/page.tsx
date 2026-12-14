import { AdminCalendarClient } from '@/components/admin/calendar/AdminCalendarClient';
import { getSchedulerAdmin } from '@/lib/calendar/admin-auth';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Calendar | ATBPC Admin' };

export default async function AdminCalendarPage() {
  const auth = await getSchedulerAdmin();
  if ('error' in auth) redirect(auth.status === 401 ? '/admin/login' : '/admin/dashboard');
  return <AdminCalendarClient />;
}
