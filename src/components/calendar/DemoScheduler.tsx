'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock3, MapPin } from 'lucide-react';
import {
  CalendarDemoState, DEMO_EVENT_TYPES, DemoMeetingType, WEEKDAY_LABELS,
  demoSlots, demoWeekday, formatDemoDate, formatDemoTime, minutesFromTime,
  isDemoSlotTaken, nextWorkingDay, todayInManila,
} from '@/lib/calendar/calendar-demo';

interface Props {
  state: CalendarDemoState;
  meetingType: DemoMeetingType | null;
  mode: 'admin' | 'public';
  onSlotClick: (date: string, time: string) => void;
  selectedDate?: string | null;
  onDateClick?: (date: string | null) => void;
  selectedSlots?: { date: string; times: string[] } | null;
}

export function DemoScheduler({ state, meetingType, mode, onSlotClick, selectedDate, onDateClick, selectedSlots }: Props) {
  const [adminDate, setAdminDate] = useState(nextWorkingDay(1));
  const [month, setMonth] = useState(adminDate.slice(0, 7));
  const activeDate = mode === 'public' ? selectedDate ?? null : adminDate;
  const today = todayInManila();
  const activeType = meetingType ?? 'online';
  const monthStart = `${month}-01`;
  const firstWeekday = demoWeekday(monthStart);
  const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const cells = useMemo(() => {
    const entries: (string | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= lastDay; day += 1) entries.push(`${month}-${String(day).padStart(2, '0')}`);
    return entries;
  }, [firstWeekday, lastDay, month]);
  const selectedDayAvailable = Boolean(activeDate && activeDate >= today && state.weekdays.includes(demoWeekday(activeDate)));
  const slots = selectedDayAvailable && (mode === 'admin' || meetingType) ? demoSlots(state, activeType) : [];

  function changeMonth(offset: number) {
    const next = new Date(`${monthStart}T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + offset);
    const nextMonth = next.toISOString().slice(0, 7);
    setMonth(nextMonth);
    if (mode === 'public') onDateClick?.(null);
    else setAdminDate(`${nextMonth}-01`);
  }

  return (
    <div className="rounded-2xl border border-black/10 bg-white text-vintage-charcoal shadow-sm dark:border-white/10 dark:bg-vintage-charcoal dark:text-bright-gray">
      <div className="border-b border-black/10 px-5 py-5 dark:border-white/10 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {mode === 'admin' && <p className="text-micro font-mono uppercase tracking-[0.2em] text-space-sparkle">Online and meet-up sessions</p>}
            <h2 className="mt-1 text-h2 font-major font-bold lowercase">{mode === 'public' ? 'discovery sessions' : 'choose a time'}</h2>
          </div>
          <span className="rounded-full bg-space-sparkle/10 px-3 py-1.5 text-micro font-semibold text-space-sparkle">Asia/Manila · GMT+8</span>
        </div>
        {(mode === 'admin' || !meetingType) && <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-mini opacity-65">
          {mode === 'admin' ? <>
            <span className="inline-flex items-center gap-1.5"><Clock3 size={14} /> One shared schedule · 30-minute grid</span>
            <span className="inline-flex items-center gap-1.5"><MapPin size={14} /> Online and meet-up requests shown together</span>
          </> : <span>Choose a meeting type in the form to see available times.</span>}
        </div>}
      </div>

      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(210px,0.72fr)]">
        <div className="p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h3 className="text-body font-semibold">{formatDemoDate(monthStart, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h3>
            <div className="flex gap-1">
              <button type="button" onClick={() => changeMonth(-1)} disabled={month <= today.slice(0, 7)} aria-label="Previous month" className="rounded-lg p-2 hover:bg-space-sparkle/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"><ChevronLeft size={18} /></button>
              <button type="button" onClick={() => changeMonth(1)} aria-label="Next month" className="rounded-lg p-2 hover:bg-space-sparkle/10 cursor-pointer"><ChevronRight size={18} /></button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_LABELS.map((day) => <span key={day} className="py-1 text-micro font-mono uppercase opacity-50">{day}</span>)}
            {cells.map((date, index) => {
              if (!date) return <span key={`empty-${index}`} />;
              const enabled = date >= today && state.weekdays.includes(demoWeekday(date));
              const hasBusy = state.blocks.some((block) => block.date === date) || state.requests.some((request) => request.date === date && request.status !== 'rejected');
              const isSelected = activeDate === date;
              return (
                <button key={date} type="button" disabled={!enabled} onClick={() => mode === 'public' ? onDateClick?.(date) : setAdminDate(date)}
                  aria-label={formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}
                  aria-pressed={isSelected}
                  className={`relative mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-xl text-caption transition-colors ${isSelected ? 'bg-space-sparkle text-white font-bold' : enabled ? 'hover:bg-space-sparkle/10 cursor-pointer' : 'opacity-30 cursor-not-allowed'}`}>
                  {Number(date.slice(-2))}
                  {hasBusy && enabled && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${isSelected ? 'bg-white' : 'bg-space-sparkle'}`} />}
                </button>
              );
            })}
          </div>
          <p className="mt-5 text-micro opacity-55">Available dates follow the demo schedule. Dates with a dot have reserved time.</p>
        </div>

        <div className="border-t border-black/10 p-5 dark:border-white/10 lg:border-l lg:border-t-0 sm:p-6">
          <h3 className="text-body font-semibold">{activeDate ? formatDemoDate(activeDate, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }) : 'Select a date'}</h3>
          <p className="mt-1 text-mini opacity-60">{mode === 'admin' ? 'Select a free time to block it for both meeting types.' : 'Select consecutive timeslots for your request.'}</p>
          {slots.length === 0 ? (
            <p className="mt-7 rounded-xl border border-dashed border-black/15 p-5 text-center text-caption opacity-60 dark:border-white/15">{mode === 'public' && !meetingType ? 'Choose a meeting type above to see times.' : !activeDate ? 'Choose a date to see times.' : 'No times available on this date.'}</p>
          ) : (
            <div className="mt-5 grid max-h-[350px] grid-cols-2 gap-2 overflow-y-auto pr-1 lg:grid-cols-1 xl:grid-cols-2">
              {slots.map((time) => {
                const taken = isDemoSlotTaken(state, activeDate!, time, activeType);
                const ownBlock = state.blocks.some((block) => block.date === activeDate && block.time === time);
                const selectable = !taken || (mode === 'admin' && ownBlock);
                const selected = selectedSlots?.date === activeDate && selectedSlots.times.includes(time);
                const slotStart = minutesFromTime(time);
                const matchingRequest = mode === 'admin' ? state.requests.find((request) => {
                  const requestStart = minutesFromTime(request.time);
                  return request.date === activeDate && request.status !== 'rejected' && slotStart < requestStart + (request.duration ?? DEMO_EVENT_TYPES[request.meetingType].duration) && requestStart < slotStart + 30;
                }) : null;
                const statusLabel = mode === 'public' ? 'Unavailable' : ownBlock ? 'Blocked' : matchingRequest ? DEMO_EVENT_TYPES[matchingRequest.meetingType].label : 'Taken';
                return (
                  <button key={time} type="button" disabled={!selectable} onClick={() => onSlotClick(activeDate!, time)} aria-pressed={selected}
                    aria-label={`${formatDemoTime(time)}${taken ? ownBlock && mode === 'admin' ? ', blocked, click to unblock' : ', unavailable' : ', available'}`}
                    className={`rounded-xl border px-3 py-3 text-caption font-semibold transition-colors ${selected ? 'border-space-sparkle bg-space-sparkle text-white' : taken ? ownBlock && mode === 'admin' ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 cursor-pointer' : 'border-black/5 bg-black/5 opacity-35 cursor-not-allowed dark:border-white/5 dark:bg-white/5' : 'border-space-sparkle/30 text-space-sparkle hover:bg-space-sparkle/10 cursor-pointer'}`}>
                    {formatDemoTime(time)}{taken && <span className="block text-micro font-normal">{statusLabel}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
