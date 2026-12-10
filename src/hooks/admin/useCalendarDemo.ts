'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDemoState, createCalendarDemoState } from '@/lib/calendar/calendar-demo';

const STORAGE_KEY = 'atbp_calendar_demo_v1';
const CHANGE_EVENT = 'atbp-calendar-demo-change';

function readDemoState(): CalendarDemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: CalendarDemoState = JSON.parse(raw);
      if (Array.isArray(parsed.requests) && Array.isArray(parsed.blocks)) {
        return { ...parsed, weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20 };
      }
    }
  } catch {
    // A fresh preview is safer than a broken calendar if browser storage was cleared.
  }
  return createCalendarDemoState();
}

export function useCalendarDemo() {
  const [state, setState] = useState<CalendarDemoState | null>(null);

  useEffect(() => {
    const refresh = () => setState(readDemoState());
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(CHANGE_EVENT, refresh);
    };
  }, []);

  const update = useCallback((change: (current: CalendarDemoState) => CalendarDemoState) => {
    const next = change(readDemoState());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const reset = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return { state, update, reset };
}
