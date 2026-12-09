'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { DemoScheduler } from '@/components/calendar/DemoScheduler';
import { useCalendarDemo } from '@/hooks/admin/useCalendarDemo';
import { DiscoverySessionFormData, isDiscoveryFormComplete } from '@/lib/forms/discovery.schema';
import { DEMO_EVENT_TYPES, DemoMeetingType, formatDemoDate, formatDemoTime, isDemoSlotTaken } from '@/lib/calendar/calendar-demo';

interface Props {
  formData: DiscoverySessionFormData;
}

export function CalendarPreview({ formData }: Props) {
  const { state, update } = useCalendarDemo();
  const [selectedSlot, setSelectedSlot] = useState<{ date: string; time: string } | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const meetingType: DemoMeetingType | null = formData.meetingType || null;
  const complete = isDiscoveryFormComplete(formData);

  useEffect(() => {
    setSelectedSlot(null);
    setSubmitted(false);
  }, [formData.meetingType]);

  function submitDemoRequest() {
    if (!selectedSlot || !complete || !state || !meetingType || isDemoSlotTaken(state, selectedSlot.date, selectedSlot.time, meetingType)) return;
    update((current) => ({
      ...current,
      requests: [...current.requests, {
        id: `demo-${crypto.randomUUID()}`,
        name: `${formData.firstName} ${formData.lastName}`.trim(),
        email: formData.email,
        project: formData.projectType || formData.projectCategory,
        meetingType,
        date: selectedSlot.date,
        time: selectedSlot.time,
        status: 'pending',
        createdAt: new Date().toISOString(),
      }],
    }));
    setSubmitted(true);
    setSelectedSlot(null);
  }

  return (
    <div className="space-y-4 pb-6">
      {state ? <DemoScheduler state={state} meetingType={meetingType} mode="public" selectedSlot={selectedSlot} onSlotClick={(date, time) => { setSelectedSlot({ date, time }); setSubmitted(false); }} /> : <p className="p-8 text-center text-caption opacity-60">Loading calendar…</p>}
      <p className="text-mini opacity-55">Scheduling is not connected yet. Times are examples; no real meeting can be reserved.</p>

      {submitted && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-caption"><CheckCircle2 size={18} className="shrink-0 text-emerald-600" /><div><strong>Demo request added.</strong><p className="mt-1 opacity-70">Open the admin Calendar in this browser to review it. No real booking was sent.</p></div></div>}

      {selectedSlot && meetingType && <div className="rounded-xl border border-space-sparkle/30 bg-space-sparkle/5 p-4 sm:p-5">
        <p className="text-micro font-mono uppercase tracking-widest text-space-sparkle">Selected preview time</p>
        <p className="mt-2 text-body font-semibold">{formatDemoDate(selectedSlot.date, { weekday: 'long', month: 'long', day: 'numeric' })} · {formatDemoTime(selectedSlot.time)}</p>
        <p className="mt-1 text-caption opacity-65">{DEMO_EVENT_TYPES[meetingType].label} · Manila time</p>
        <button type="button" onClick={submitDemoRequest} disabled={!complete} className="mt-4 rounded-xl bg-space-sparkle px-5 py-2.5 text-caption font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer">Add demo request</button>
        {!complete && <p className="mt-2 text-mini opacity-60">Complete the client and project details{meetingType === 'meet-up' ? ', including venue' : ''} to try this preview action.</p>}
      </div>}
    </div>
  );
}
