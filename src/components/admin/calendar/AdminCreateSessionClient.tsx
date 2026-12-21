'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { InfoModal } from '@/components/modals/InfoModal';
import { DiscoveryIntakePanel } from '@/components/forms/DiscoverySession/DiscoveryIntakePanel';
import { ClientDetailsModal } from '@/components/forms/DiscoverySession/ClientDetailsModal';
import { ProjectDetailsModal } from '@/components/forms/DiscoverySession/ProjectDetailsModal';
import { MeetupVenueModal } from '@/components/forms/DiscoverySession/MeetupVenueModal';
import { AdminSessionPicker } from './AdminSessionPicker';
import { useTheme } from '@/context/ThemeContext';
import { useAdminAuth } from '@/hooks/admin/useAdminAuth';
import { useCalendarData } from '@/hooks/admin/useCalendarData';
import { DiscoverySessionFormData, INITIAL_DISCOVERY_DATA } from '@/lib/forms/discovery.schema';
import { DEMO_EVENT_TYPES, DemoRequest, formatDemoDate, formatDemoTime, timeFromMinutes, todayInManila } from '@/lib/calendar/calendar-demo';
import { adminSessionSchema, adminSelectionConflict } from '@/lib/calendar/admin-session';
import { createPreviewSession, isCalendarPreview } from '@/lib/calendar/preview';
import { toCalendarState } from '@/lib/calendar/supabase-scheduler';

export function AdminCreateSessionClient({ initialDate }: { initialDate?: string }) {
  const router = useRouter();
  const { isDarkMode } = useTheme();
  const { user, isLoading } = useAdminAuth();
  const allowed = !isLoading && (user?.role === 'admin' || user?.role === 'superadmin');
  const { state, error: calendarError, refresh } = useCalendarData('admin', allowed);
  const [formData, setFormData] = useState<DiscoverySessionFormData>(() => ({ ...structuredClone(INITIAL_DISCOVERY_DATA), date: initialDate && initialDate >= todayInManila() ? initialDate : todayInManila(), startTime: '10:00', endTime: '10:30' }));
  const [detailModal, setDetailModal] = useState<'client' | 'project' | 'venue' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const validation = adminSessionSchema.safeParse(formData);
  const conflict = Boolean(state && adminSelectionConflict(state, formData));
  const canSubmit = Boolean(state && !calendarError && validation.success && !conflict && !busy);

  function patch(next: Partial<DiscoverySessionFormData>) { setFormData(current => ({ ...current, ...next })); setError(''); }
  function handleChange(name: string, value: any) {
    if (name === 'meetingType') {
      if (value !== 'online' && value !== 'meet-up') { patch({ meetingType: '' }); return; }
      patch({ meetingType: value, bookingMode: 'timed', endDate: '', startTime: '10:00', endTime: timeFromMinutes(600 + DEMO_EVENT_TYPES[value as 'online' | 'meet-up'].duration) });
    } else if (name === 'bookingMode') {
      if (value === formData.bookingMode) return;
      patch({ bookingMode: value, endDate: value === 'all-day' ? formData.date : '', startTime: value === 'all-day' ? '' : '10:00', endTime: value === 'all-day' ? '' : timeFromMinutes(600 + DEMO_EVENT_TYPES[formData.meetingType || 'meet-up'].duration) });
    } else patch({ [name]: value });
  }

  async function createSession() {
    if (submitting.current) return;
    const parsed = adminSessionSchema.safeParse(formData);
    if (!parsed.success || !state || calendarError || adminSelectionConflict(state, formData)) {
      setError(!parsed.success ? parsed.error.issues[0].message : 'Choose an available date and time.');
      setConfirming(false); return;
    }
    submitting.current = true; setBusy(true); setError('');
    let saved = false;
    try {
      let session: DemoRequest;
      if (isCalendarPreview) session = createPreviewSession(parsed.data);
      else {
        const response = await fetch('/api/admin/calendar/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(parsed.data) });
        const body = await response.json();
        if (!response.ok) { if (response.status === 409) await refresh(); throw new Error(body.error || 'Unable to create session'); }
        session = toCalendarState([body.request], []).requests[0];
      }
      setConfirming(false);
      router.push(`/admin/calendar?date=${session.date}&session=${session.id}`);
      saved = true;
    } catch (cause) {
      setConfirming(false); setError(cause instanceof Error ? cause.message : 'Unable to create session');
    } finally { if (!saved) { submitting.current = false; setBusy(false); } }
  }

  if (isLoading) return <div className="p-8 text-caption opacity-60">Loading calendar…</div>;
  if (!allowed) return <div className="p-8 text-caption">Calendar access is available to admins.</div>;
  const allDay = formData.bookingMode === 'all-day' || formData.startTime === 'all-day';
  return <div className="flex h-dvh max-h-dvh min-h-0 shrink-0 flex-col overflow-hidden">
    <AdminHeader title="create a session" breadcrumbs={[{ label: 'Admin' }, { label: 'Calendar', href: `/admin/calendar?date=${formData.date || todayInManila()}` }, { label: 'Create' }]}
      actions={<button type="button" disabled={!canSubmit} onClick={() => setConfirming(true)} className="shrink-0 whitespace-nowrap rounded-xl bg-space-sparkle px-3 py-2 text-mini font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 sm:px-5 sm:py-2.5 sm:text-caption cursor-pointer">{busy ? 'Creating…' : 'Create session'}</button>} />
    <div role="region" aria-label="Session creation form" tabIndex={0} className="min-h-0 w-full flex-1 overflow-y-auto p-4 sm:p-8">
      <div inert={busy}>
        <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="grid w-full grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8">
          <section aria-label="Session intake details" className="flex min-w-0 flex-col justify-start gap-5">
            <DiscoveryIntakePanel formData={formData} isDarkMode={isDarkMode} handleChange={handleChange} onClientDetails={() => setDetailModal('client')} onProjectDetails={() => setDetailModal('project')} onVenueDetails={() => setDetailModal('venue')} />
          </section>
          <section aria-label="Session scheduling" className="flex min-w-0 flex-col border-t border-space-sparkle/10 pt-6 lg:border-t-0 lg:pt-0">
            <div className="rounded-2xl border border-black/10 bg-white shadow-sm dark:border-white/10 dark:bg-vintage-charcoal">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 p-5 dark:border-white/10 sm:p-6"><h2 className="text-h2 font-major font-bold lowercase">set your preferred schedule</h2><span className="rounded-full bg-space-sparkle/10 px-3 py-1.5 text-micro font-semibold text-space-sparkle">Asia/Manila · GMT+8</span></div>
              <div className="p-5 sm:p-6">
                {state ? <>{!formData.meetingType && <p className="mb-4 text-caption opacity-65">Choose a meeting type in the form to see available times.</p>}<fieldset disabled={!formData.meetingType || busy} className="min-w-0"><AdminSessionPicker state={state} data={formData} onChange={patch} /></fieldset></> : <p className="text-caption" role={calendarError ? 'alert' : undefined}>{calendarError || 'Loading calendar…'}</p>}
                {calendarError && <div className="mt-4 text-caption"><p role={state ? 'alert' : undefined}>{state ? `${calendarError}. Refresh availability before creating a session.` : ''}</p><button type="button" onClick={() => void refresh()} className="text-space-sparkle underline cursor-pointer">Retry</button></div>}
              </div>
            </div>
            {error && <p role="alert" className="mt-4 text-caption text-rose-700 dark:text-rose-300">{error}</p>}
            {!error && !validation.success && formData.firstName && formData.projectType && <p role="status" className="mt-4 text-mini opacity-65">{validation.error.issues[0].message}</p>}
          </section>
        </motion.div>
      </div>
    </div>
    <ClientDetailsModal isOpen={detailModal === 'client'} onClose={() => setDetailModal(null)} isDarkMode={isDarkMode} formData={formData} handleChange={handleChange} />
    <ProjectDetailsModal isOpen={detailModal === 'project'} onClose={() => setDetailModal(null)} isDarkMode={isDarkMode} formData={formData} handleChange={handleChange} />
    <MeetupVenueModal isOpen={detailModal === 'venue'} onClose={() => setDetailModal(null)} isDarkMode={isDarkMode} formData={formData} handleChange={handleChange} />
    <InfoModal isOpen={confirming} onClose={() => { if (!busy) setConfirming(false); }} isDarkMode={isDarkMode} title="Confirm discovery session" subtitle="Review your selected schedule" closeLabel={busy ? 'Creating…' : 'Create session'} isCloseDisabled={!canSubmit} onConfirm={() => void createSession()}>
      <dl className="divide-y divide-space-sparkle/10 border-y border-space-sparkle/10 text-caption"><div className="flex justify-between gap-5 py-3"><dt>Date</dt><dd className="text-right font-semibold">{formData.date ? formatDemoDate(formData.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : '—'}{formData.endDate ? ` – ${formatDemoDate(formData.endDate)}` : ''}</dd></div><div className="flex justify-between gap-5 py-3"><dt>Schedule</dt><dd className="text-right font-semibold">{allDay ? formData.bookingMode === 'all-day' ? 'Multiple Days' : 'All Day' : formData.startTime && formData.endTime ? `${formatDemoTime(formData.startTime)}–${formatDemoTime(formData.endTime)} · Manila time` : '—'}</dd></div><div className="flex justify-between gap-5 py-3"><dt>Mode</dt><dd className="font-semibold">{formData.meetingType === 'meet-up' ? 'Meet-up' : 'Online'}</dd></div></dl>
      <p className="text-mini opacity-65">This session will be approved immediately and reserve public availability.</p>
    </InfoModal>
  </div>;
}
