'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, CloudOff, RotateCcw, X } from 'lucide-react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { DemoScheduler } from '@/components/calendar/DemoScheduler';
import { useCalendarDemo } from '@/hooks/admin/useCalendarDemo';
import { useAdminAuth } from '@/hooks/admin/useAdminAuth';
import { DEMO_EVENT_TYPES, DemoMeetingType, DemoRequestStatus, WEEKDAY_LABELS, formatDemoDate, formatDemoTime, minutesFromTime, timeFromMinutes } from '@/lib/calendar/calendar-demo';

const PREVIEW_URL = '/contact/case-study-house/discovery-session';
const FILTERS = ['all', 'pending', 'approved', 'rejected'] as const;

export function AdminCalendarClient() {
  const { state, update, reset } = useCalendarDemo();
  const { user } = useAdminAuth();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [selectedId, setSelectedId] = useState<string>('demo-1');
  const [tab, setTab] = useState<'requests' | 'schedule' | 'settings'>('requests');

  if (user?.role === 'editor') return <div className="p-8 text-caption">Calendar access is available to admins.</div>;
  if (!state) return <div className="p-8 text-caption opacity-60">Loading calendar preview…</div>;

  const filtered = state.requests.filter((request) => filter === 'all' ? request.status !== 'rejected' : request.status === filter)
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  const selected = filtered.find((request) => request.id === selectedId) ?? filtered[0];

  function setStatus(id: string, status: DemoRequestStatus) {
    update((current) => ({ ...current, requests: current.requests.map((request) => request.id === id ? { ...request, status } : request) }));
  }

  function toggleBlock(date: string, time: string) {
    update((current) => {
      const exists = current.blocks.some((block) => block.date === date && block.time === time);
      return { ...current, blocks: exists
        ? current.blocks.filter((block) => !(block.date === date && block.time === time))
        : [...current.blocks, { date, time, duration: 30 }] };
    });
  }

  return (
    <div className="min-h-screen flex-1">
      <AdminHeader title="calendar" breadcrumbs={[{ label: 'Admin' }, { label: 'Calendar' }]} />
      <div className="mx-auto max-w-7xl space-y-6 p-4 pb-12 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-micro font-mono uppercase tracking-[0.2em] text-space-sparkle">Studio scheduling</p>
            <h1 className="mt-1 text-h1 font-major font-bold lowercase">discovery session scheduler</h1>
            <p className="mt-2 max-w-2xl text-caption opacity-70">Review discovery requests, shape your weekly availability, and preview the booking experience.</p>
          </div>
          <Link href={PREVIEW_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-space-sparkle px-4 py-2.5 text-caption font-semibold text-white hover:opacity-90">
            View public scheduler <ArrowUpRight size={16} />
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-3 dark:border-white/10">
          <div className="flex gap-1" role="tablist" aria-label="Calendar sections">
            {(['requests', 'schedule', 'settings'] as const).map((item) => (
              <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)}
                className={`rounded-lg px-4 py-2 text-caption font-semibold capitalize cursor-pointer ${tab === item ? 'bg-space-sparkle text-white' : 'opacity-65 hover:bg-space-sparkle/10'}`}>{item}</button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-black/10 px-3 py-1.5 text-mini opacity-65 dark:border-white/10"><CloudOff size={14} /> Microsoft 365 not connected</span>
        </div>

        {tab === 'requests' && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
            <section className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-h2 font-major font-bold lowercase">booking requests</h2><p className="text-mini opacity-60">Sample visitors and local preview submissions</p></div>
                <div className="flex flex-wrap gap-1.5">{FILTERS.map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-mini capitalize cursor-pointer ${filter === item ? 'bg-space-sparkle text-white' : 'bg-black/5 dark:bg-white/5'}`}>{item}</button>)}</div>
              </div>
              <div className="mt-5 space-y-2">
                {filtered.length === 0 && <p className="rounded-xl border border-dashed border-black/15 p-8 text-center text-caption opacity-60 dark:border-white/15">No requests in this view.</p>}
                {filtered.map((request) => (
                  <button key={request.id} type="button" onClick={() => setSelectedId(request.id)} className={`flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${selected?.id === request.id ? 'border-space-sparkle bg-space-sparkle/5' : 'border-black/10 hover:border-space-sparkle/40 dark:border-white/10'}`}>
                    <span className="min-w-0"><span className="block truncate text-caption font-semibold">{request.name}</span><span className="mt-1 block text-mini opacity-60">{DEMO_EVENT_TYPES[request.meetingType].label} · {formatDemoDate(request.date)} · {formatDemoTime(request.time)}</span></span>
                    <StatusBadge status={request.status} />
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6">
              {selected ? <>
                <div className="flex items-center justify-between gap-3"><p className="text-micro font-mono uppercase tracking-widest text-space-sparkle">Request details</p><StatusBadge status={selected.status} /></div>
                <h2 className="mt-5 text-h2 font-major font-bold">{selected.name}</h2>
                <p className="mt-1 text-caption opacity-65">{selected.email}</p>
                <dl className="mt-6 divide-y divide-black/10 border-y border-black/10 text-caption dark:divide-white/10 dark:border-white/10">
                  <Detail label="Project" value={selected.project} />
                  <Detail label="Session" value={DEMO_EVENT_TYPES[selected.meetingType].label} />
                  <Detail label="Date" value={formatDemoDate(selected.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} />
                  <Detail label="Time" value={`${formatDemoTime(selected.time)}–${formatDemoTime(timeFromMinutes(minutesFromTime(selected.time) + (selected.duration ?? DEMO_EVENT_TYPES[selected.meetingType].duration)))} · Manila time`} />
                  <Detail label="Duration" value={`${selected.duration ?? DEMO_EVENT_TYPES[selected.meetingType].duration} minutes`} />
                </dl>
                <div className="mt-6 flex flex-wrap gap-2">
                  {selected.status !== 'approved' && <button type="button" onClick={() => setStatus(selected.id, 'approved')} className="inline-flex items-center gap-1.5 rounded-xl bg-space-sparkle px-4 py-2.5 text-caption font-semibold text-white cursor-pointer"><Check size={16} /> Approve demo</button>}
                  {selected.status !== 'rejected' && <button type="button" onClick={() => setStatus(selected.id, 'rejected')} className="inline-flex items-center gap-1.5 rounded-xl border border-black/15 px-4 py-2.5 text-caption font-semibold hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/5 cursor-pointer"><X size={16} /> Reject demo</button>}
                </div>
                <p className="mt-4 text-mini opacity-55">These actions update local sample data only. No visitor will be notified.</p>
              </> : <p className="text-caption opacity-60">Select a request to view its details.</p>}
            </section>
          </div>
        )}

        {tab === 'schedule' && <DemoScheduler state={state} meetingType="online" mode="admin" onSlotClick={toggleBlock} />}

        {tab === 'settings' && <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6">
            <h2 className="text-h2 font-major font-bold lowercase">weekly availability</h2><p className="mt-1 text-caption opacity-60">Demo hours in Asia/Manila. Changes appear in the public preview.</p>
            <div className="mt-6 flex flex-wrap gap-2">{WEEKDAY_LABELS.map((day, index) => <button key={day} type="button" onClick={() => update((current) => ({ ...current, weekdays: current.weekdays.includes(index) ? current.weekdays.filter((value) => value !== index) : [...current.weekdays, index].sort() }))} aria-pressed={state.weekdays.includes(index)} className={`rounded-xl border px-3.5 py-2 text-caption font-semibold cursor-pointer ${state.weekdays.includes(index) ? 'border-space-sparkle bg-space-sparkle text-white' : 'border-black/10 opacity-55 dark:border-white/10'}`}>{day}</button>)}</div>
            <div className="mt-6 grid grid-cols-2 gap-4">{([{ label: 'Start', value: state.startHour, key: 'startHour' }, { label: 'End', value: state.endHour, key: 'endHour' }] as const).map((field) => <label key={field.key} className="text-caption font-semibold">{field.label}<select value={field.value} onChange={(event) => update((current) => ({ ...current, [field.key]: Number(event.target.value) }))} className="mt-2 w-full rounded-xl border border-black/15 bg-transparent px-3 py-2.5 dark:border-white/15">{Array.from({ length: 13 }, (_, offset) => offset + 7).filter((hour) => field.key === 'startHour' ? hour < state.endHour : hour > state.startHour).map((hour) => <option key={hour} value={hour}>{formatDemoTime(`${String(hour).padStart(2, '0')}:00`)}</option>)}</select></label>)}</div>
          </section>
          <section className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6"><h2 className="text-h2 font-major font-bold lowercase">event types</h2><p className="mt-1 text-caption opacity-60">The two session types share one schedule.</p><div className="mt-5 space-y-3">{(Object.keys(DEMO_EVENT_TYPES) as DemoMeetingType[]).map((type) => <div key={type} className="rounded-xl border border-black/10 p-4 dark:border-white/10"><p className="text-caption font-semibold">{DEMO_EVENT_TYPES[type].label}</p><p className="mt-1 text-mini opacity-60">{DEMO_EVENT_TYPES[type].duration} minutes · {DEMO_EVENT_TYPES[type].location}</p></div>)}</div><p className="mt-5 text-mini opacity-55">Meet-up duration is illustrative until the Cal.com account settings can be reviewed.</p><button type="button" onClick={reset} className="mt-5 inline-flex items-center gap-1.5 text-caption font-semibold text-space-sparkle hover:underline cursor-pointer"><RotateCcw size={14} /> Reset sample data</button></section>
        </div>}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: DemoRequestStatus }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-micro font-semibold capitalize ${status === 'pending' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : status === 'approved' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}`}>{status}</span>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-5 py-3"><dt className="opacity-55">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>;
}
