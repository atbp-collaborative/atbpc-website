'use client';

import { CheckCircle2 } from 'lucide-react';
import { DemoScheduler } from '@/components/calendar/DemoScheduler';
import { CalendarDemoState, DemoMeetingType } from '@/lib/calendar/calendar-demo';

interface Props {
  state: CalendarDemoState | null;
  error: string;
  meetingType: DemoMeetingType | null;
  bookingMode: 'timed' | 'all-day';
  selectedDate: string | null;
  selectedEndDate: string | null;
  selectedTime: string | null;
  onDateClick: (date: string | null) => void;
  onDateRange: (start: string, end: string) => void;
  onSlotClick: (date: string, time: string) => void;
  selectionError: string;
  submitted: boolean;
}

export function CalendarPreview({ state, error, meetingType, bookingMode, selectedDate, selectedEndDate, selectedTime, onDateClick, onDateRange, onSlotClick, selectionError, submitted }: Props) {
  return (
    <div className="space-y-4 pb-6">
      {state ? (
        <DemoScheduler
          state={state}
          meetingType={meetingType}
          bookingMode={bookingMode}
          mode="public"
          selectedDate={selectedDate}
          selectedEndDate={selectedEndDate}
          selectedTime={selectedTime}
          onDateClick={onDateClick}
          onDateRange={onDateRange}
          onSlotClick={onSlotClick}
        />
      ) : <p className="p-8 text-center text-caption opacity-60">{error || 'Loading calendar…'}</p>}
      {selectionError && <p role="alert" className="text-caption text-rose-600">{selectionError}</p>}
      {submitted && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-caption"><CheckCircle2 size={18} className="shrink-0 text-emerald-600" /><div><strong>Request submitted for approval.</strong><p className="mt-1 opacity-70">The studio can review your request. A calendar invitation has not been sent yet.</p></div></div>}
    </div>
  );
}
