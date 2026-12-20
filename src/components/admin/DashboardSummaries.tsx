'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarDays, ClipboardList } from 'lucide-react';
import { useCalendarData } from '@/hooks/admin/useCalendarData';
import { readIntakeCounts } from '@/lib/admin/intake-client';
import { summarizeCalendar } from '@/lib/calendar/summary';
import { formatDemoDate, formatDemoTime } from '@/lib/calendar/calendar-demo';
import { isCalendarPreview } from '@/lib/calendar/preview';

export function DashboardSummaries({ cardClass }: { cardClass: string }) {
  const { state, loading, error, refresh } = useCalendarData('admin');
  const [counts, setCounts] = useState<{ proposal: number; application: number; partnership: number } | null>(null);
  const [intakeError, setIntakeError] = useState('');
  useEffect(() => {
    let active = true;
    const update = async () => {
      try {
        const saved = await readIntakeCounts();
        if (active) { setCounts(saved); setIntakeError(''); }
      } catch { if (active) setIntakeError('Unable to load submission counts.'); }
    };
    update();
    window.addEventListener('focus', update);
    window.addEventListener('intake-records-changed', update);
    return () => { active = false; window.removeEventListener('focus', update); window.removeEventListener('intake-records-changed', update); };
  }, []);
  const summary = state ? summarizeCalendar(state.requests) : null;
  const next = summary?.next;
  const rowClass = 'flex items-center justify-between gap-4 text-caption';

  return <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
    <section className={cardClass} aria-label="Calendar summary">
      <div className="flex items-center justify-between gap-3 mb-5">
        <h3 className="font-major text-h2 font-semibold lowercase flex items-center gap-2"><CalendarDays size={20} className="text-space-sparkle" /> calendar</h3>
        <Link href="/admin/calendar" className="text-mini text-space-sparkle font-semibold flex items-center gap-1">View calendar <ArrowRight size={13} /></Link>
      </div>
      {loading ? <p className="text-caption opacity-60">Loading calendar…</p> : error ? <div className="space-y-2 text-caption">
        <p role="alert">Calendar unavailable: {error}</p>
        <button type="button" onClick={() => void refresh()} className="text-space-sparkle underline cursor-pointer">Retry</button>
      </div> : summary && <dl className="space-y-4">
        <div className={rowClass}><dt className="opacity-70">Pending sessions</dt><dd className="font-semibold">{summary.pending}</dd></div>
        <div className={rowClass}><dt className="opacity-70 shrink-0">Next session</dt><dd className="font-semibold text-right">
          {next ? <>{formatDemoDate(next.date, { month: 'short', day: 'numeric', year: 'numeric' })}
            {next.kind === 'all-day' && next.endDate && next.endDate !== next.date && ` – ${formatDemoDate(next.endDate, { month: 'short', day: 'numeric', year: 'numeric' })}`}
            <span className="block text-mini font-normal opacity-65 mt-1">{next.kind === 'all-day' || next.kind === 'quick-all-day' ? 'All day' : `${formatDemoTime(next.time)} · Asia/Manila`}</span>
          </> : 'No upcoming sessions'}
        </dd></div>
      </dl>}
      {isCalendarPreview && <p className="mt-4 text-micro opacity-60">Local preview · changes reset on reload</p>}
    </section>

    <section className={cardClass} aria-label="Requests summary">
      <h3 className="font-major text-h2 font-semibold lowercase flex items-center gap-2 mb-5"><ClipboardList size={20} className="text-space-sparkle" /> requests</h3>
      <div className="space-y-4">
        {([
          ['proposal', 'Proposal Requests', '/admin/proposal-requests'],
          ['application', 'Applications', '/admin/applications'],
          ['partnership', 'Partner Applications', '/admin/partner-applications'],
        ] as const).map(([kind, label, href]) => <Link key={kind} href={href} className={`${rowClass} hover:text-space-sparkle`}>
          <span>{label}</span><span className="font-semibold flex items-center gap-2">{counts ? counts[kind] : '…'}<ArrowRight size={13} /></span>
        </Link>)}
      </div>
      {intakeError && <p role="alert" className="mt-4 text-caption">{intakeError}</p>}
    </section>
  </div>;
}
