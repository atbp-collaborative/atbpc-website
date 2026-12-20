'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDemoState } from '@/lib/calendar/calendar-demo';
import { SchedulerBlockRow, SchedulerRequestRow, toCalendarState } from '@/lib/calendar/supabase-scheduler';
import { isCalendarPreview, readCalendarPreview } from '@/lib/calendar/preview';

export function useCalendarData(mode: 'public' | 'admin', enabled = true) {
  const [state, setState] = useState<CalendarDemoState | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    if (mode === 'admin' && isCalendarPreview) {
      setState(readCalendarPreview());
      setError('');
      setLoading(false);
      return;
    }
    try {
      const path = mode === 'admin' ? '/api/admin/calendar' : '/api/calendar/availability';
      const response = await fetch(path, { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Unable to load the calendar');
      setState(toCalendarState(body.requests as SchedulerRequestRow[], body.blocks as SchedulerBlockRow[]));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load the calendar');
      if (mode === 'public') setState(null);
    } finally {
      setLoading(false);
    }
  }, [mode, enabled]);

  useEffect(() => {
    if (!enabled) { setState(null); return; }
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener('focus', onFocus);
    window.addEventListener('calendar-preview-changed', onFocus);
    const timer = window.setInterval(() => { void refresh(); }, 30_000);
    return () => { window.removeEventListener('focus', onFocus); window.removeEventListener('calendar-preview-changed', onFocus); window.clearInterval(timer); };
  }, [refresh, enabled]);

  return { state, error, loading, refresh };
}
