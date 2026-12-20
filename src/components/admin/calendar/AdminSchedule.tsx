'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CalendarDemoState, DemoRequest, DemoRequestStatus, WEEKDAY_LABELS, addDemoMonths, demoWeekday, formatDemoDate, sessionsOnDate, todayInManila } from '@/lib/calendar/calendar-demo';
import { CalendarDialog } from './CalendarDialog';
import { SessionDetails, StatusBadge, sessionTime } from './SessionDetails';

export function AdminSchedule({ state, busy, error, onStatus, selectedDate, onDateChange, initialSessionId }: {
  state: CalendarDemoState; busy: boolean; error: string; onStatus: (id: string, status: DemoRequestStatus) => Promise<boolean>; selectedDate: string; onDateChange: (date: string) => void; initialSessionId?: string;
}) {
  const today = todayInManila();
  const date = selectedDate;
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  const [opened, setOpened] = useState<DemoRequest | null>(() => state.requests.find(request => request.id === initialSessionId) ?? null);
  const session = state.requests.find(request => request.id === opened?.id) ?? opened;
  const sessions = sessionsOnDate(state, date);
  const start = `${month}-01`;
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const cells = Array.from({ length: Math.ceil((demoWeekday(start) + days) / 7) * 7 }, (_, index) => {
    const day = index - demoWeekday(start) + 1;
    return day > 0 && day <= days ? `${month}-${String(day).padStart(2, '0')}` : null;
  });
  function move(offset: number) { const next = addDemoMonths(month, offset); setMonth(next); onDateChange(`${next}-01`); }
  return <>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,1fr)]">
      <section aria-label="Session calendar" className="rounded-2xl border border-black/10 bg-white p-4 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><h3 className="text-body font-semibold">{formatDemoDate(start, { month: 'long', year: 'numeric' })}</h3><div className="flex items-center gap-1"><button type="button" onClick={() => move(-1)} aria-label="Previous month" className="rounded-lg p-2 hover:bg-space-sparkle/10 cursor-pointer"><ChevronLeft size={18} /></button><button type="button" onClick={() => { onDateChange(today); setMonth(today.slice(0, 7)); }} className="rounded-lg px-3 py-2 text-mini hover:bg-space-sparkle/10 cursor-pointer">Today</button><button type="button" onClick={() => move(1)} aria-label="Next month" className="rounded-lg p-2 hover:bg-space-sparkle/10 cursor-pointer"><ChevronRight size={18} /></button></div></div>
        <div className="grid grid-cols-7 gap-1 sm:gap-2">{WEEKDAY_LABELS.map(day => <span key={day} className="py-2 text-center text-micro font-mono uppercase opacity-55">{day}</span>)}
          {cells.map((day, index) => {
            if (!day) return <div key={`empty-${index}`} />;
            const entries = sessionsOnDate(state, day).filter(item => item.status !== 'rejected');
            const active = entries.filter(item => ['pending', 'approved'].includes(item.status));
            return <button key={day} type="button" data-calendar-date={day} aria-label={`${formatDemoDate(day, { month: 'long', day: 'numeric', year: 'numeric' })}, ${entries.length} sessions`} aria-pressed={date === day} onClick={() => onDateChange(day)}
              className={`flex min-h-16 flex-col items-center justify-between rounded-xl border p-2 text-caption transition-colors sm:min-h-24 ${date === day ? 'border-space-sparkle bg-space-sparkle text-white' : 'border-black/5 hover:border-space-sparkle/50 dark:border-white/10'} cursor-pointer`}>
              <span className={day === today ? 'font-bold underline underline-offset-4' : ''}>{Number(day.slice(-2))}</span>
              {entries.length > 0 && <><span className="hidden text-micro sm:block">{entries.length} {entries.length === 1 ? 'session' : 'sessions'}</span><span className="flex gap-1" aria-hidden="true">{active.some(item => item.status === 'pending') && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}{active.some(item => item.status === 'approved') && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}{!active.length && <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />}</span></>}
            </button>;
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-mini opacity-70"><span><span aria-hidden="true" className="text-amber-500">●</span> Pending</span><span><span aria-hidden="true" className="text-emerald-500">●</span> Approved</span><span><span aria-hidden="true" className="text-rose-500">●</span> Rejected / cancelled</span></div>
      </section>
      <section aria-label="Sessions for selected day" className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6">
        <p className="text-micro font-mono uppercase tracking-widest text-space-sparkle">Daily sessions</p><h3 className="mt-2 text-body font-semibold">{formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</h3>
        <div className="mt-5 space-y-3">{sessions.length ? sessions.map(item => <button type="button" key={item.id} onClick={() => setOpened(item)} className="w-full rounded-xl border border-black/10 p-4 text-left transition-colors hover:bg-space-sparkle/5 hover:border-space-sparkle/50 dark:border-white/10 cursor-pointer"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-mini font-semibold">{sessionTime(item)}</span><StatusBadge status={item.status} /></div><p className="mt-3 text-caption font-semibold">{item.name}</p><p className="mt-1 text-mini opacity-60">{item.project}</p><span className="mt-3 inline-flex rounded-lg border border-space-sparkle/30 px-3 py-1 text-mini font-semibold text-space-sparkle">View</span>{item.source === 'admin' && <p className="mt-2 text-micro opacity-55">Created by admin</p>}</button>) : <div className="rounded-xl border border-dashed border-black/15 px-4 py-12 text-center dark:border-white/15"><p className="text-caption font-semibold">No sessions on this day</p><p className="mt-2 text-mini opacity-60">Choose another date or create a session.</p></div>}</div>
      </section>
    </div>
    {session && <CalendarDialog title="Session details" busy={busy} onClose={() => setOpened(null)}><SessionDetails session={session} busy={busy} onStatus={async (id, status) => { const updated = await onStatus(id, status); if (updated && status === 'approved') { setOpened(null); toast.success('Session approved successfully.'); } return updated; }} />{error && <p role="alert" className="mt-4 text-caption text-rose-700 dark:text-rose-300">{error}</p>}</CalendarDialog>}
  </>;
}
