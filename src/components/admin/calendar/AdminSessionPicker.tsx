'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DiscoverySessionFormData } from '@/lib/forms/discovery.schema';
import { CalendarDemoState, DEMO_EVENT_TYPES, WEEKDAY_LABELS, addDemoMonths, demoWeekday, formatDemoDate, formatDemoTime, isSessionConflict, minutesFromTime, sessionsOnDate, timeFromMinutes, todayInManila } from '@/lib/calendar/calendar-demo';
import { adminSelectionConflict } from '@/lib/calendar/admin-session';
import { sessionTime, StatusBadge } from './SessionDetails';

const inputClass = 'mt-1 w-full rounded-lg border border-black/20 bg-transparent px-3 py-2.5 text-caption dark:border-white/20';
type Props = { state: CalendarDemoState; data: DiscoverySessionFormData; onChange: (patch: Partial<DiscoverySessionFormData>) => void };

export function AdminSessionPicker({ state, data, onChange }: Props) {
  const today = todayInManila();
  const [month, setMonth] = useState((data.date || today).slice(0, 7));
  const [rangeEnd, setRangeEnd] = useState(false);
  useEffect(() => { setRangeEnd(false); }, [data.bookingMode]);
  const date = data.date || today;
  const multiple = data.bookingMode === 'all-day';
  const allDay = multiple || data.startTime === 'all-day';
  const duration = !allDay && data.startTime && data.endTime && minutesFromTime(data.endTime) > minutesFromTime(data.startTime)
    ? minutesFromTime(data.endTime) - minutesFromTime(data.startTime) : DEMO_EVENT_TYPES[data.meetingType || 'online'].duration;
  const start = `${month}-01`;
  const count = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const cells = Array.from({ length: demoWeekday(start) + count }, (_, index) => index < demoWeekday(start) ? null : `${month}-${String(index - demoWeekday(start) + 1).padStart(2, '0')}`);
  const sessions = sessionsOnDate(state, rangeEnd && multiple ? data.endDate || date : date).filter(item => ['pending', 'approved'].includes(item.status));
  const conflict = adminSelectionConflict(state, data);

  function selectDate(next: string) {
    if (multiple) {
      if (rangeEnd && next >= date) { onChange({ endDate: next }); setRangeEnd(false); }
      else { onChange({ date: next, endDate: next }); setRangeEnd(true); }
    } else onChange({ date: next });
  }
  function selectTime(time: string) { onChange({ startTime: time, endTime: time ? timeFromMinutes(minutesFromTime(time) + duration) : '' }); }
  function mode(value: 'timed' | 'all-day' | 'multiple') {
    setRangeEnd(false);
    onChange({ bookingMode: value === 'multiple' ? 'all-day' : 'timed', endDate: value === 'multiple' ? date : '',
      startTime: value === 'all-day' ? 'all-day' : value === 'multiple' ? '' : '10:00',
      endTime: value === 'timed' ? timeFromMinutes(600 + DEMO_EVENT_TYPES[data.meetingType || 'online'].duration) : '' });
  }
  return <div className="space-y-5">
    <p className="text-caption opacity-65">Asia/Manila (GMT+8). Choose a date to see sessions and reserved times. Admins can choose any future date and custom time.</p>
    {data.meetingType === 'meet-up' && !multiple && <button type="button" aria-pressed={allDay} onClick={() => mode(allDay ? 'timed' : 'all-day')} className={`rounded-lg border px-3 py-2 text-caption ${allDay ? 'bg-space-sparkle text-white' : 'border-space-sparkle/30'} cursor-pointer`}>All Day</button>}
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-5">
      <section aria-label="Choose session date" className="min-w-0 shrink-0 rounded-xl border border-black/10 p-4 dark:border-white/10">
        <div className="mb-4 flex items-center justify-between gap-2"><h3 className="text-caption font-semibold">{formatDemoDate(start, { month: 'long', year: 'numeric' })}</h3><div className="flex gap-1"><button type="button" aria-label="Previous month" disabled={month <= today.slice(0, 7)} onClick={() => setMonth(addDemoMonths(month, -1))} className="p-2 disabled:opacity-30 cursor-pointer"><ChevronLeft size={18} /></button><button type="button" aria-label="Next month" onClick={() => setMonth(addDemoMonths(month, 1))} className="p-2 cursor-pointer"><ChevronRight size={18} /></button></div></div>
        {multiple && <p className="mb-3 text-mini font-semibold" role="status">{rangeEnd ? 'Choose the last day' : 'Choose the first day'}</p>}
        <div className="grid grid-cols-7 gap-1 text-center">{WEEKDAY_LABELS.map(day => <span key={day} className="py-1 text-micro opacity-60">{day}</span>)}{cells.map((day, index) => {
          if (!day) return <span key={index} />;
          const reserved = isSessionConflict(state, day, '00:00', 1440);
          const active = day === date || multiple && day >= date && day <= (data.endDate || date);
          return <button type="button" key={day} data-calendar-date={day} disabled={day < today} aria-label={`${formatDemoDate(day, { month: 'long', day: 'numeric', year: 'numeric' })}${reserved ? ', has reserved time' : ', no reserved time'}`} aria-pressed={active} onClick={() => selectDate(day)} className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border text-caption disabled:opacity-25 ${active ? 'border-space-sparkle bg-space-sparkle text-white' : reserved ? 'border-amber-500/40 bg-amber-500/10' : 'border-transparent hover:border-space-sparkle/40'} cursor-pointer`}><span>{Number(day.slice(-2))}</span>{reserved && <span aria-hidden="true" className="h-1 w-1 rounded-full bg-amber-500" />}</button>;
        })}</div>
        <p className="mt-3 text-mini opacity-65"><span className="text-amber-600">●</span> Session, block, or buffer on this date. Choose it to inspect available times.</p>
      </section>
      <section aria-label="Sessions on selected day" className="min-h-32 flex-1 rounded-xl border border-black/10 p-4 dark:border-white/10"><h3 className="text-caption font-semibold">Sessions on {formatDemoDate(rangeEnd && multiple ? data.endDate || date : date)}</h3><div className="mt-3 space-y-3">{sessions.length ? sessions.map(session => <div key={session.id} className="text-mini"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{sessionTime(session)}</span><StatusBadge status={session.status} /></div><p className="mt-1 opacity-65">{session.name}</p></div>) : <p className="text-mini opacity-60">No active sessions on this day.</p>}</div>{state.blocks.filter(block => block.date === date).map((block, index) => <p className="mt-2 text-mini text-rose-700 dark:text-rose-300" key={index}>Blocked: {formatDemoTime(block.time)}</p>)}</section>
      </div>
      <section aria-label="Choose session time" className="min-w-0 space-y-4">
        {!allDay && <><div className="grid grid-cols-2 gap-3"><label className="text-caption">Start time<input required type="time" step={60} value={data.startTime || ''} onChange={e => selectTime(e.target.value)} className={inputClass} /></label><label className="text-caption">End time<input required type="time" step={60} value={data.endTime || ''} onChange={e => onChange({ endTime: e.target.value })} className={inputClass} /></label></div>
          <div><p className="mb-2 text-caption font-semibold">Available times <span className="text-mini font-normal opacity-60">· {duration} minutes</span></p><div className="grid grid-cols-3 gap-2 rounded-xl border border-black/10 p-2 dark:border-white/10">{Array.from({ length: 48 }, (_, index) => index * 30).filter(minutes => minutes + duration < 1440).map(minutes => {
            const time = timeFromMinutes(minutes);
            const taken = isSessionConflict(state, date, time, duration);
            const past = new Date(`${date}T${time}:00+08:00`).getTime() <= Date.now();
            return <button key={time} type="button" data-slot-minute={minutes} disabled={taken || past} aria-label={`${formatDemoTime(time)}, ${taken ? 'reserved' : past ? 'past' : 'available'}`} aria-pressed={data.startTime === time} onClick={() => selectTime(time)} className={`rounded-lg border px-1 py-2 text-mini ${taken ? 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300' : data.startTime === time ? 'border-space-sparkle bg-space-sparkle text-white' : 'border-black/10 dark:border-white/10'} disabled:cursor-not-allowed ${past ? 'opacity-40' : ''} cursor-pointer`}>{formatDemoTime(time)}{taken && <span className="block text-micro">Reserved</span>}</button>;
          })}</div><p className="mt-2 text-mini opacity-60">Red times are taken or reserved by session buffers. Enter a custom time above if needed.</p></div></>}
        {allDay && <p className="rounded-xl bg-space-sparkle/5 p-4 text-caption">{multiple ? 'All dates in the span and three following working days must be free.' : 'This session reserves the full day.'}</p>}

      </section>
    </div>
    {conflict && <p role="alert" className="rounded-xl bg-rose-500/10 p-3 text-caption text-rose-700 dark:text-rose-300">This selection conflicts with an existing session, block, or session buffer. Choose another date or time.</p>}
  </div>;
}
