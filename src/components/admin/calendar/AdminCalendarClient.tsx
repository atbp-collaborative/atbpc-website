'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import Link from 'next/link';
import { ArrowUpRight, Loader2, Plus } from 'lucide-react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminSchedule } from './AdminSchedule';
import { SessionDetails, StatusBadge } from './SessionDetails';
import { useCalendarData } from '@/hooks/admin/useCalendarData';
import { useAdminAuth } from '@/hooks/admin/useAdminAuth';
import { DEMO_EVENT_TYPES, DemoRequestStatus, formatDemoDate, formatDemoTime, todayInManila } from '@/lib/calendar/calendar-demo';

import { isCalendarPreview, updateCalendarPreview } from '@/lib/calendar/preview';

const PREVIEW_URL = '/contact/case-study-house/discovery-session';
const FILTERS = ['all', 'pending', 'approved', 'rejected', 'cancelled'] as const;

export function AdminCalendarClient({ initialDate, initialSessionId }: { initialDate?: string; initialSessionId?: string }) {
  const { user, isLoading } = useAdminAuth();
  const allowed = !isLoading && (user?.role === 'admin' || user?.role === 'superadmin');
  const { state, error: loadError, refresh } = useCalendarData('admin', allowed);
  const [actionFailure, setActionFailure] = useState<{ id: string; message: string } | null>(null);
  const actionError = actionFailure && !(state?.requests.some(request => request.id === actionFailure.id && request.status === 'approved') && actionFailure.message.toLowerCase().includes('schedule no longer available')) ? actionFailure.message : '';
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [selectedId, setSelectedId] = useState<string>('');
  const [tab, setTab] = useState<'schedule' | 'requests'>('schedule');
  const [busy, setBusy] = useState(false);
  const [selectedDate, setSelectedDate] = useState(initialDate || todayInManila());

  if (isLoading || (allowed && !state && !loadError)) return (
    <div className="relative flex-1 min-h-screen" aria-busy="true">
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-white/20 backdrop-blur-sm dark:bg-black/20">
        <div role="status" className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="animate-spin text-space-sparkle" />
          <span className="text-caption">Loading calendar...</span>
        </div>
      </div>
    </div>
  );
  if (!allowed) return <div className="p-8 text-caption">Calendar access is available to admins.</div>;
  if (!state) return <div className="p-8 space-y-3 text-caption">
    <p role={loadError ? 'alert' : undefined}>{loadError || 'Loading calendar…'}</p>
    {loadError && <button type="button" onClick={() => void refresh()} className="text-space-sparkle underline cursor-pointer">Retry</button>}
  </div>;

  const filtered = state.requests.filter(request => request.source !== 'admin').filter((request) => filter === 'all' ? !['rejected', 'cancelled'].includes(request.status) : request.status === filter)
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  const selected = filtered.find((request) => request.id === selectedId) ?? filtered[0];

  async function setStatus(id: string, status: DemoRequestStatus) {
    if (busy) return false;
    setActionFailure(null);
    setBusy(true);
    try {
      if (isCalendarPreview) updateCalendarPreview({ id, status });
      else {
        const current = state?.requests.find(item => item.id === id);
        if (!current?.version) throw new Error('Refresh the calendar before updating this session.');
        const response = await fetch(`/api/admin/calendar/requests/${id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, version: current.version }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Unable to update request');
      }
      setActionFailure(null);
      if (status !== 'approved') toast.success(status === 'rejected' ? 'Session rejected.' : 'Session cancelled.');
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to update request';
      setActionFailure({ id, message });
      return false;
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex-1">
      <AdminHeader title="calendar" breadcrumbs={[{ label: 'Admin' }, { label: 'Calendar' }]}
        actions={<Link href={PREVIEW_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-space-sparkle px-3 py-2 text-mini font-semibold text-white hover:opacity-90 sm:px-4 sm:py-2.5 sm:text-caption"><span className="max-w-[7rem] leading-snug sm:max-w-none">View public scheduler</span><ArrowUpRight size={16} className="shrink-0" /></Link>} />
      <div className="mx-auto max-w-7xl space-y-6 p-4 pb-12 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-micro font-mono uppercase tracking-[0.2em] text-space-sparkle">Studio scheduling</p>
            <h1 className="mt-1 text-h1 font-major font-bold lowercase">discovery session scheduler</h1>
            <p className="mt-2 max-w-2xl text-caption opacity-70">Review discovery requests and create sessions on the shared studio schedule.</p>
          </div>
        </div>

        <div role="group" aria-label="Calendar toolbar" className="flex flex-wrap items-center justify-between gap-4 border-b border-black/10 pb-3 dark:border-white/10">
          <div className="flex gap-1" role="tablist" aria-label="Calendar sections">
            {(['schedule', 'requests'] as const).map((item) => (
              <button key={item} type="button" role="tab" id={`calendar-tab-${item}`} aria-controls={`calendar-panel-${item}`} aria-selected={tab === item} onClick={() => setTab(item)}
                className={`rounded-lg px-4 py-2 text-caption font-semibold capitalize cursor-pointer ${tab === item ? 'bg-space-sparkle text-white' : 'opacity-65 hover:bg-space-sparkle/10'}`}>{item}</button>
            ))}
          </div>
          <Link href={`/admin/calendar/create?date=${selectedDate}`} className="inline-flex items-center gap-2 rounded-xl bg-space-sparkle px-4 py-2.5 text-caption font-semibold text-white hover:opacity-90"><Plus size={16} />Create a session</Link>
        </div>
        {actionError && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-caption text-rose-700">{actionError}</p>}
        {loadError && <p role="alert" className="rounded-xl bg-amber-500/10 p-3 text-caption">{loadError}. Showing the last loaded schedule. <button type="button" onClick={() => void refresh()} className="underline cursor-pointer">Retry</button></p>}

        {tab === 'requests' && (
          <div role="tabpanel" id="calendar-panel-requests" aria-labelledby="calendar-tab-requests" className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]">
            <section className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-h2 font-major font-bold lowercase">booking requests</h2><p className="text-mini opacity-60">Requests submitted through the discovery form</p></div>
                <div className="flex flex-wrap gap-1.5">{FILTERS.map((item) => <button key={item} type="button" onClick={() => setFilter(item)} className={`rounded-full px-3 py-1.5 text-mini capitalize cursor-pointer ${filter === item ? 'bg-space-sparkle text-white' : 'bg-black/5 dark:bg-white/5'}`}>{item}</button>)}</div>
              </div>
              <div className="mt-5 space-y-2">
                {filtered.length === 0 && <p className="rounded-xl border border-dashed border-black/15 p-8 text-center text-caption opacity-60 dark:border-white/15">No requests in this view.</p>}
                {filtered.map((request) => (
                  <button key={request.id} type="button" onClick={() => setSelectedId(request.id)} className={`flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${selected?.id === request.id ? 'border-space-sparkle bg-space-sparkle/5' : 'border-black/10 hover:bg-space-sparkle/5 hover:border-space-sparkle/40 dark:border-white/10'}`}>
                    <span className="min-w-0"><span className="block truncate text-caption font-semibold">{request.name}</span><span className="mt-1 block text-mini opacity-60">{DEMO_EVENT_TYPES[request.meetingType].label} · {formatDemoDate(request.date)}{request.kind === 'all-day' && request.endDate ? `–${formatDemoDate(request.endDate)} · Multiple Days` : request.kind === 'quick-all-day' ? ' · All Day' : ` · ${formatDemoTime(request.time)}`}</span></span>
                    <StatusBadge status={request.status} />
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-black/10 bg-white p-5 dark:border-white/10 dark:bg-vintage-charcoal sm:p-6">
              {selected ? <SessionDetails session={selected} busy={busy} onStatus={async (id, status) => { const updated = await setStatus(id, status); if (updated && status === 'approved') toast.success('Session approved successfully.'); return updated; }} /> : <p className="text-caption opacity-60">Select a request to view its details.</p>}
            </section>
          </div>
        )}

        {tab === 'schedule' && <div role="tabpanel" id="calendar-panel-schedule" aria-labelledby="calendar-tab-schedule" className="space-y-5"><AdminSchedule state={state} busy={busy} error={actionError} onStatus={setStatus} selectedDate={selectedDate} onDateChange={setSelectedDate} initialSessionId={initialSessionId} /></div>}
      </div>
    </div>
  );
}
