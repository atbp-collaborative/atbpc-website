import { describe, expect, it } from 'vitest';
import {
  CalendarDemoState, DemoRequest, addDemoMonths, followingWorkingDays,
  isAllDayMeetUpAvailable, isDemoSlotTaken, isMonthBookable, isMultipleDaysDateAllowed, isPublicDateAllowed, isQuickAllDayAvailable,
  isPublicSlotUnavailable, meetUpDatesInRange,
} from '@/lib/calendar/calendar-demo';

const today = '2026-12-10';
const emptyState: CalendarDemoState = {
  requests: [], blocks: [], weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20,
};

function request(overrides: Partial<DemoRequest> = {}): DemoRequest {
  return {
    id: 'booking', name: 'Alex', email: 'alex@example.com', project: 'Consultation',
    meetingType: 'meet-up', date: '2026-12-16', time: '14:00', status: 'pending',
    createdAt: '2026-12-01T00:00:00Z', ...overrides,
  };
}

describe('discovery scheduling policy', () => {
  it('uses three fixed starts, type-specific days, a seven-day lead, and a six-month cap', () => {
    expect(isPublicDateAllowed('2026-12-16', 'meet-up', today)).toBe(false);
    expect(isPublicDateAllowed('2026-12-17', 'meet-up', today)).toBe(true);
    expect(isPublicDateAllowed('2026-12-22', 'online', today)).toBe(true);
    expect(isPublicDateAllowed('2026-12-22', 'meet-up', today)).toBe(false);
    expect(isPublicDateAllowed('2026-12-18', 'online', today)).toBe(false);
    expect(isPublicDateAllowed('2026-12-19', 'meet-up', today)).toBe(false);
    expect(isPublicSlotUnavailable(emptyState, '2026-12-17', '10:00', 'online', today)).toBe(false);
    expect(isPublicSlotUnavailable(emptyState, '2026-12-17', '11:00', 'online', today)).toBe(true);
    expect(isMonthBookable('2027-05', today)).toBe(true);
    expect(isMonthBookable('2027-06', today)).toBe(false);
    expect(addDemoMonths('2026-12', 6)).toBe('2027-06');
  });

  it('reserves same-day neighboring starts across both meeting types while pending or approved', () => {
    for (const status of ['pending', 'approved'] as const) {
      const state = { ...emptyState, requests: [request({ status })] };
      expect(isDemoSlotTaken(state, '2026-12-16', '10:00', 'online')).toBe(true);
      expect(isDemoSlotTaken(state, '2026-12-16', '14:00', 'meet-up')).toBe(true);
      expect(isDemoSlotTaken(state, '2026-12-16', '19:00', 'online')).toBe(true);
    }
    const morning = { ...emptyState, requests: [request({ time: '10:00', meetingType: 'online' })] };
    expect(isDemoSlotTaken(morning, '2026-12-16', '14:00', 'meet-up')).toBe(true);
    expect(isDemoSlotTaken(morning, '2026-12-16', '19:00', 'meet-up')).toBe(false);
    const rejected = { ...emptyState, requests: [request({ status: 'rejected' })] };
    expect(isDemoSlotTaken(rejected, '2026-12-16', '10:00', 'online')).toBe(false);
  });

  it('reserves overnight 7 PM and next-day 10 AM in both directions', () => {
    const evening = { ...emptyState, requests: [request({ time: '19:00' })] };
    expect(isDemoSlotTaken(evening, '2026-12-17', '10:00', 'online')).toBe(true);
    const morning = { ...emptyState, requests: [request({ date: '2026-12-17', time: '10:00', meetingType: 'online' })] };
    expect(isDemoSlotTaken(morning, '2026-12-16', '19:00', 'meet-up')).toBe(true);
  });

  it('keeps the occupied portion of legacy multi-slot requests unavailable', () => {
    const legacy = { ...emptyState, requests: [request({ time: '14:00', duration: 360 })] };
    expect(isDemoSlotTaken(legacy, '2026-12-17', '10:00', 'online')).toBe(true);
  });

  it('holds all-day dates and three following Monday–Friday workdays for both types', () => {
    expect(meetUpDatesInRange('2026-12-16', '2026-12-18')).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
    expect(followingWorkingDays('2026-12-18')).toEqual(['2026-12-21', '2026-12-22', '2026-12-23']);
    const allDay = request({ kind: 'all-day', date: '2026-12-16', endDate: '2026-12-18', time: '' });
    const state = { ...emptyState, requests: [allDay] };
    expect(isDemoSlotTaken(state, '2026-12-17', '10:00', 'online')).toBe(true);
    expect(isDemoSlotTaken(state, '2026-12-18', '19:00', 'meet-up')).toBe(true);
    expect(isDemoSlotTaken(state, '2026-12-22', '14:00', 'online')).toBe(true);
    expect(isDemoSlotTaken(state, '2026-12-23', '14:00', 'meet-up')).toBe(true);
    expect(isDemoSlotTaken(state, '2026-12-24', '10:00', 'online')).toBe(false);
  });

  it('rejects an all-day span that conflicts on a booked or trailing day', () => {
    expect(isAllDayMeetUpAvailable(emptyState, '2026-12-16', '2026-12-18', '2026-12-08')).toBe(true);
    const booked = { ...emptyState, requests: [request({ date: '2026-12-17', time: '14:00' })] };
    expect(isAllDayMeetUpAvailable(booked, '2026-12-16', '2026-12-18', '2026-12-08')).toBe(false);
    const trailing = { ...emptyState, requests: [request({ date: '2026-12-22', time: '14:00', meetingType: 'online' })] };
    expect(isAllDayMeetUpAvailable(trailing, '2026-12-16', '2026-12-18', '2026-12-08')).toBe(false);
  });

  it('allows every weekday in Multiple Days while enforcing the lead time and booked dates', () => {
    expect(isMultipleDaysDateAllowed('2026-12-19', today)).toBe(true);
    expect(isMultipleDaysDateAllowed('2026-12-20', today)).toBe(true);
    expect(isMultipleDaysDateAllowed('2026-12-16', today)).toBe(false);
    expect(meetUpDatesInRange('2026-12-18', '2026-12-21')).toEqual(['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21']);
    expect(isAllDayMeetUpAvailable(emptyState, '2026-12-19', '2026-12-20', today)).toBe(true);
    const booked = { ...emptyState, requests: [request({ date: '2026-12-20', time: '10:00' })] };
    expect(isAllDayMeetUpAvailable(booked, '2026-12-19', '2026-12-21', today)).toBe(false);
  });

  it('reserves all three starts for a Quick Meet-up All Day request', () => {
    const date = '2026-12-17';
    expect(isQuickAllDayAvailable(emptyState, date, today)).toBe(true);
    for (const time of ['10:00', '14:00', '19:00']) {
      const state = { ...emptyState, requests: [request({ date, time })] };
      expect(isQuickAllDayAvailable(state, date, today)).toBe(false);
    }
    const state = { ...emptyState, requests: [request({ kind: 'quick-all-day', date, time: '' })] };
    for (const time of ['10:00', '14:00', '19:00']) {
      expect(isDemoSlotTaken(state, date, time, 'online')).toBe(true);
    }
  });
});
