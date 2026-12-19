'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock3, MapPin } from 'lucide-react';
import {
  CalendarDemoState, DemoMeetingType, FIXED_SLOTS, WEEKDAY_LABELS,
  addDemoDays, addDemoMonths, demoWeekday, formatDemoDate, formatDemoTime,
  isAllDayMeetUpAvailable, isDemoSlotTaken, isMonthBookable, isMultipleDaysDateAllowed, isPublicDateAllowed, isQuickAllDayAvailable,
  isPublicSlotUnavailable, meetUpDatesInRange, todayInManila,
} from '@/lib/calendar/calendar-demo';

interface Props {
  state: CalendarDemoState | null;
  availabilityError?: string;
  meetingType: DemoMeetingType | null;
  bookingMode?: 'timed' | 'all-day';
  mode: 'admin' | 'public';
  onSlotClick: (date: string, time: string) => void;
  selectedDate?: string | null;
  selectedEndDate?: string | null;
  selectedTime?: string | null;
  onDateClick?: (date: string | null) => void;
  onDateRange?: (start: string, end: string) => void;
}

export function DemoScheduler({ state, availabilityError, meetingType, bookingMode = 'timed', mode, onSlotClick, selectedDate, selectedEndDate, selectedTime, onDateClick, onDateRange }: Props) {
  const today = todayInManila();
  const firstBookableMonth = addDemoDays(today, 7).slice(0, 7);
  const [adminDate, setAdminDate] = useState(addDemoDays(today, 1));
  const [month, setMonth] = useState(mode === 'public' ? firstBookableMonth : today.slice(0, 7));
  const [showMonths, setShowMonths] = useState(false);
  const [pickerYear, setPickerYear] = useState(Number(month.slice(0, 4)));
  const drag = useRef<{ start: string; end: string; pointerId: number } | null>(null);
  const [dragEnd, setDragEnd] = useState<string | null>(null);
  const activeDate = mode === 'public' ? selectedDate ?? null : adminDate;
  const activeType = meetingType ?? 'online';
  const monthStart = `${month}-01`;
  const firstWeekday = demoWeekday(monthStart);
  const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  const cells = useMemo(() => {
    const entries: (string | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= lastDay; day += 1) entries.push(`${month}-${String(day).padStart(2, '0')}`);
    return entries;
  }, [firstWeekday, lastDay, month]);
  const selectedAllDayDates = mode === 'public' && bookingMode === 'all-day' && selectedDate
    ? meetUpDatesInRange(selectedDate, selectedEndDate ?? selectedDate) : [];
  const draggedDates = drag.current && dragEnd ? meetUpDatesInRange(drag.current.start < dragEnd ? drag.current.start : dragEnd, drag.current.start > dragEnd ? drag.current.start : dragEnd) : [];
  const slots = activeDate && (mode === 'admin' || (meetingType && bookingMode === 'timed')) ? FIXED_SLOTS : [];

  useEffect(() => {
    if (mode === 'public' && month < firstBookableMonth) {
      setMonth(firstBookableMonth);
      setPickerYear(Number(firstBookableMonth.slice(0, 4)));
    }
  }, [firstBookableMonth, mode, month]);

  useEffect(() => {
    function finish(event: PointerEvent) {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) return;
      drag.current = null;
      setDragEnd(null);
      if (current.start === current.end) onDateClick?.(current.start);
      else onDateRange?.(current.start, current.end);
    }
    function cancel() { drag.current = null; setDragEnd(null); }
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', cancel);
    return () => { window.removeEventListener('pointerup', finish); window.removeEventListener('pointercancel', cancel); };
  }, [onDateClick, onDateRange]);

  function moveDrag(event: React.PointerEvent) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return;
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const button = element?.closest<HTMLButtonElement>('button[data-calendar-date]');
    if (button?.dataset.calendarDate && !button.disabled) {
      drag.current.end = button.dataset.calendarDate;
      setDragEnd(button.dataset.calendarDate);
    }
  }

  function monthAllowed(nextMonth: string) {
    return mode === 'public'
      ? nextMonth >= firstBookableMonth && isMonthBookable(nextMonth, today)
      : nextMonth >= today.slice(0, 7);
  }

  function yearAllowed(year: number) {
    return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, '0')}`).some(monthAllowed);
  }

  function changeMonth(offset: number) {
    const nextMonth = addDemoMonths(month, offset);
    if (!monthAllowed(nextMonth)) return;
    setMonth(nextMonth);
    setPickerYear(Number(nextMonth.slice(0, 4)));
    if (mode === 'admin') setAdminDate(`${nextMonth}-01`);
  }

  function dayAvailable(date: string) {
    if (!state) return false;
    if (mode === 'admin') return date >= today && [2, 3, 4, 5].includes(demoWeekday(date));
    return bookingMode === 'all-day'
      ? meetingType === 'meet-up' && isMultipleDaysDateAllowed(date, today) && isAllDayMeetUpAvailable(state, date, date, today)
      : Boolean(meetingType && isPublicDateAllowed(date, meetingType, today) && FIXED_SLOTS.some((time) => !isPublicSlotUnavailable(state, date, time, meetingType, today)));
  }

  return (
    <div className="rounded-2xl border border-black/10 bg-white text-vintage-charcoal shadow-sm dark:border-white/10 dark:bg-vintage-charcoal dark:text-bright-gray">
      <div className="border-b border-black/10 px-5 py-5 dark:border-white/10 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            {mode === 'admin' && <p className="text-micro font-mono uppercase tracking-[0.2em] text-space-sparkle">Online and meet-up sessions</p>}
            <h2 className="mt-1 text-h2 font-major font-bold lowercase">{mode === 'public' ? 'set your preferred schedule' : 'choose a time'}</h2>
          </div>
          <span className="rounded-full bg-space-sparkle/10 px-3 py-1.5 text-micro font-semibold text-space-sparkle">Asia/Manila · GMT+8</span>
        </div>
        {(mode === 'admin' || !meetingType) && <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-mini opacity-65">
          {mode === 'admin' ? <>
            <span className="inline-flex items-center gap-1.5"><Clock3 size={14} /> One shared schedule · three fixed starts</span>
            <span className="inline-flex items-center gap-1.5"><MapPin size={14} /> Online and meet-up requests shown together</span>
          </> : <span>Choose a meeting type in the form to see available times.</span>}
        </div>}
      </div>

      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(210px,0.72fr)]">
        <div className="p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <button type="button" onClick={() => { setPickerYear(Number(month.slice(0, 4))); setShowMonths(!showMonths); }} aria-expanded={showMonths} aria-label={`Choose month, ${formatDemoDate(monthStart, { month: 'long', year: 'numeric' })}`} className="text-body font-semibold hover:text-space-sparkle cursor-pointer">
              {formatDemoDate(monthStart, { month: 'long', year: 'numeric' })}
            </button>
            {!showMonths && <div className="flex gap-1">
              <button type="button" onClick={() => changeMonth(-1)} disabled={!monthAllowed(addDemoMonths(month, -1))} aria-label="Previous month" className="rounded-lg p-2 hover:bg-space-sparkle/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"><ChevronLeft size={18} /></button>
              <button type="button" onClick={() => changeMonth(1)} disabled={!monthAllowed(addDemoMonths(month, 1))} aria-label="Next month" className="rounded-lg p-2 hover:bg-space-sparkle/10 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"><ChevronRight size={18} /></button>
            </div>}
          </div>

          {showMonths ? <div role="group" aria-label="Choose a month">
            <div className="mb-4 flex items-center justify-between">
              <button type="button" aria-label="Previous year" disabled={!yearAllowed(pickerYear - 1)} onClick={() => setPickerYear(pickerYear - 1)} className="rounded-lg p-2 disabled:opacity-30"><ChevronLeft size={18} /></button>
              <strong className="text-caption">{pickerYear}</strong>
              <button type="button" aria-label="Next year" disabled={!yearAllowed(pickerYear + 1)} onClick={() => setPickerYear(pickerYear + 1)} className="rounded-lg p-2 disabled:opacity-30"><ChevronRight size={18} /></button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: 12 }, (_, index) => {
                const candidate = `${pickerYear}-${String(index + 1).padStart(2, '0')}`;
                return <button key={candidate} type="button" disabled={!monthAllowed(candidate)} aria-pressed={candidate === month} onClick={() => { setMonth(candidate); setShowMonths(false); if (mode === 'admin') setAdminDate(`${candidate}-01`); }} className={`rounded-xl px-3 py-5 text-caption font-semibold disabled:opacity-30 disabled:cursor-not-allowed ${candidate === month ? 'bg-space-sparkle text-white' : 'hover:bg-space-sparkle/10'}`}>
                  {formatDemoDate(`${candidate}-01`, { month: 'short' })}
                </button>;
              })}
            </div>
          </div> : <div className="grid grid-cols-7 gap-1 text-center" onPointerMove={moveDrag}>
            {WEEKDAY_LABELS.map((day) => <span key={day} className="py-1 text-micro font-mono uppercase opacity-50">{day}</span>)}
            {cells.map((date, index) => {
              if (!date) return <span key={`empty-${index}`} />;
              const enabled = dayAvailable(date);
              const hasBusy = state && FIXED_SLOTS.some((time) => isDemoSlotTaken(state, date, time, activeType));
              const selected = draggedDates.length ? draggedDates.includes(date) : selectedAllDayDates.includes(date) || activeDate === date;
              return <button key={date} type="button" data-calendar-date={date} disabled={!enabled}
                onPointerDown={(event) => { if (mode === 'public' && bookingMode === 'all-day' && enabled) { drag.current = { start: date, end: date, pointerId: event.pointerId }; setDragEnd(date); } }}
                onClick={(event) => { if (mode === 'admin') setAdminDate(date); else if (bookingMode !== 'all-day' || event.detail === 0) onDateClick?.(date); }}
                aria-label={formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} aria-pressed={selected}
                className={`relative mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-xl text-caption transition-colors ${bookingMode === 'all-day' ? 'touch-none ' : ''}${selected ? 'bg-space-sparkle text-white font-bold' : enabled ? 'hover:bg-space-sparkle/10 cursor-pointer' : 'opacity-30 cursor-not-allowed'}`}>
                {Number(date.slice(-2))}
                {hasBusy && enabled && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${selected ? 'bg-white' : 'bg-space-sparkle'}`} />}
              </button>;
            })}
          </div>}
          {mode === 'admin' && <p className="mt-5 text-micro opacity-55">Dates with a dot have reserved time.</p>}
        </div>

        <div className="border-t border-black/10 p-5 dark:border-white/10 lg:border-l lg:border-t-0 sm:p-6">
          <h3 className="text-body font-semibold">{activeDate ? formatDemoDate(activeDate, { weekday: 'long', month: 'long', day: 'numeric' }) : mode === 'public' ? 'Select a Schedule' : 'Select a date'}</h3>
          <p className="mt-1 text-mini opacity-60">{mode === 'admin' ? 'Select a slot to block it for both meeting types.' : bookingMode === 'all-day' && meetingType === 'meet-up' ? 'Click or drag to choose dates. Click another date to adjust the range, or click the start date to clear it.' : 'Choose one preferred timeslot for your request. See reminders on charges.'}</p>
          {!state ? (
            <p role="status" className="mt-5 rounded-xl border border-space-sparkle/20 p-4 text-caption">{availabilityError || 'Loading calendar availability...'}</p>
          ) : mode === 'public' && bookingMode === 'all-day' && meetingType === 'meet-up' ? <div className="mt-5 rounded-xl border border-space-sparkle/20 p-4 text-caption">
            {selectedDate && selectedEndDate ? <p><strong>Multiple Days:</strong> {formatDemoDate(selectedDate)}{selectedEndDate !== selectedDate ? ` – ${formatDemoDate(selectedEndDate)}` : ''} · {selectedAllDayDates.length} day(s)</p> : <p>Choose any available day of the week.</p>}
            <p className="mt-2 text-mini opacity-65">The selected meet-up days and the next three working days after the last day are reserved.</p>
            {selectedDate && <button type="button" onClick={() => onDateClick?.(null)} className="mt-3 rounded-xl border border-space-sparkle/30 px-3 py-2 font-semibold text-space-sparkle transition-colors hover:bg-space-sparkle/10 cursor-pointer">Clear Dates</button>}
          </div> : slots.length === 0 ? <p className="mt-7 rounded-xl border border-dashed border-black/15 p-5 text-center text-caption opacity-60 dark:border-white/15">{mode === 'public' && !meetingType ? 'Choose a meeting type above to see times.' : !activeDate ? mode === 'public' ? 'Choose a date to see available timeslots.' : 'Choose a date to see times.' : 'No times available on this date.'}</p> : <div className="mt-5 grid max-h-[350px] grid-cols-2 gap-2 overflow-y-auto pr-1 lg:grid-cols-1 xl:grid-cols-2">
            {[...slots, ...(mode === 'public' && activeType === 'meet-up' ? ['all-day'] : [])].map((time) => {
              const allDaySlot = time === 'all-day';
              const taken = allDaySlot ? !isQuickAllDayAvailable(state, activeDate!, today) : mode === 'public' ? isPublicSlotUnavailable(state, activeDate!, time, activeType, today) : isDemoSlotTaken(state, activeDate!, time, activeType);
              const ownBlock = !allDaySlot && state.blocks.some((block) => block.date === activeDate && block.time === time);
              const selectable = !taken || (mode === 'admin' && ownBlock);
              const selected = mode === 'public' && selectedTime === time;
              const dimmedByAllDay = mode === 'public' && selectedTime === 'all-day' && !allDaySlot && !taken;
              const statusLabel = mode === 'public' ? 'Unavailable' : ownBlock ? 'Blocked' : 'Taken';
              return <button key={time} type="button" disabled={!selectable} onClick={() => onSlotClick(activeDate!, time)} aria-pressed={selected}
                aria-label={`${allDaySlot ? 'All Day' : formatDemoTime(time)}${taken ? ownBlock && mode === 'admin' ? ', blocked, click to unblock' : ', unavailable' : ', available'}`}
                className={`rounded-xl border px-3 py-3 text-caption font-semibold transition-colors ${selected ? 'border-space-sparkle bg-space-sparkle text-white' : taken ? ownBlock && mode === 'admin' ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 cursor-pointer' : 'border-black/5 bg-black/5 opacity-35 cursor-not-allowed dark:border-white/5 dark:bg-white/5' : dimmedByAllDay ? 'border-black/10 bg-black/5 text-vintage-charcoal/45 hover:bg-space-sparkle/10 cursor-pointer dark:border-white/10 dark:bg-white/5 dark:text-bright-gray/45' : 'border-space-sparkle/30 text-space-sparkle hover:bg-space-sparkle/10 cursor-pointer'}`}>
                {allDaySlot ? 'All Day' : formatDemoTime(time)}{taken && <span className="block text-micro font-normal">{statusLabel}</span>}
              </button>;
            })}
          </div>}
        </div>
      </div>
    </div>
  );
}
