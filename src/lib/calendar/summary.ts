import type { DemoRequest } from './calendar-demo';

export function summarizeCalendar(requests: DemoRequest[], now = new Date()) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => date.find(item => item.type === type)?.value ?? '';
  const today = `${part('year')}-${part('month')}-${part('day')}`;
  const next = requests.filter(request => {
    if (request.status !== 'approved') return false;
    if (request.kind === 'all-day' || request.kind === 'quick-all-day') return (request.endDate ?? request.date) >= today;
    return new Date(`${request.date}T${request.time}:00+08:00`).getTime() >= now.getTime();
  }).sort((a, b) => `${a.date}T${a.time || '00:00'}`.localeCompare(`${b.date}T${b.time || '00:00'}`))[0] ?? null;
  return { pending: requests.filter(request => request.status === 'pending').length, next };
}
