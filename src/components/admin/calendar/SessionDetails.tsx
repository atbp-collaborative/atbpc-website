'use client';

import { DemoRequest, DemoRequestStatus, DEMO_EVENT_TYPES, formatDemoDate, formatDemoTime, minutesFromTime, timeFromMinutes } from '@/lib/calendar/calendar-demo';

export function StatusBadge({ status }: { status: DemoRequestStatus }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-micro font-semibold capitalize ${status === 'pending' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : status === 'approved' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}`}>{status}</span>;
}

export function sessionTime(request: DemoRequest) {
  if (request.kind === 'all-day') return `Multiple days · through ${formatDemoDate(request.endDate ?? request.date)}`;
  if (request.kind === 'quick-all-day') return 'All day';
  return `${formatDemoTime(request.time)}–${formatDemoTime(timeFromMinutes(minutesFromTime(request.time) + (request.duration ?? DEMO_EVENT_TYPES[request.meetingType].duration)))}`;
}

export function SessionDetails({ session, busy, onStatus }: {
  session: DemoRequest; busy: boolean; onStatus: (id: string, status: DemoRequestStatus) => Promise<void>;
}) {
  const rows = [
    ['Project', session.project], ['Session', DEMO_EVENT_TYPES[session.meetingType].label],
    ['Date', `${formatDemoDate(session.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${session.endDate ? ` – ${formatDemoDate(session.endDate)}` : ''}`],
    ['Schedule', `${sessionTime(session)} · Manila time`],
    ['Created via', session.source === 'admin' ? 'Admin calendar' : 'Public discovery form'],
  ];
  if (typeof session.details?.contactNumber === 'string') rows.push(['Contact', session.details.contactNumber]);
  for (const [key, label] of [['projectCategory', 'Project category'], ['projectTypology', 'Project typology'], ['venue', 'Venue'], ['location', 'Location URL']]) {
    if (typeof session.details?.[key] === 'string' && session.details[key]) rows.push([label, String(session.details[key])]);
  }
  if (session.notificationStatus && session.source !== 'admin') rows.push(['Admin notification', session.notificationStatus]);
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-h2 font-major font-bold">{session.name}</h3><StatusBadge status={session.status} /></div>
    <p className="mt-1 break-words text-caption opacity-65">{session.email}</p>
    <dl className="mt-5 divide-y divide-black/10 border-y border-black/10 text-caption dark:divide-white/10 dark:border-white/10">
      {rows.map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-3 py-3"><dt className="opacity-55">{label}</dt><dd className="max-w-full break-words text-right font-semibold">{value}</dd></div>)}
    </dl>
    {session.details && <details className="mt-5 rounded-xl border border-black/10 p-4 text-caption dark:border-white/10"><summary className="cursor-pointer font-semibold">Full intake details</summary><pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words text-mini">{JSON.stringify(session.details, null, 2)}</pre></details>}
    <div className="mt-6 flex flex-wrap gap-2">
      {session.status !== 'approved' && <button disabled={busy} type="button" onClick={() => void onStatus(session.id, 'approved')} className="rounded-xl bg-space-sparkle px-4 py-2.5 text-caption font-semibold text-white disabled:opacity-40 cursor-pointer">Approve</button>}
      {session.status === 'pending' && <button disabled={busy} type="button" onClick={() => void onStatus(session.id, 'rejected')} className="rounded-xl border border-black/15 px-4 py-2.5 text-caption dark:border-white/15 disabled:opacity-40 cursor-pointer">Reject</button>}
      {session.status === 'approved' && <button disabled={busy} type="button" onClick={() => void onStatus(session.id, 'cancelled')} className="rounded-xl border border-black/15 px-4 py-2.5 text-caption dark:border-white/15 disabled:opacity-40 cursor-pointer">Cancel session</button>}
    </div>
    {session.source !== 'admin' && <p className="mt-4 text-mini opacity-55">Approval reserves the session. Arrange meeting details separately.</p>}
  </div>;
}
