export type DemoMeetingType = 'online' | 'meet-up';
export type DemoRequestStatus = 'pending' | 'approved' | 'rejected';

export interface DemoRequest {
  id: string;
  name: string;
  email: string;
  project: string;
  meetingType: DemoMeetingType;
  date: string;
  time: string;
  duration?: number;
  kind?: 'timed' | 'all-day' | 'quick-all-day';
  endDate?: string;
  status: DemoRequestStatus;
  createdAt: string;
}

export interface DemoBlock {
  date: string;
  time: string;
  duration: number;
}

export interface CalendarDemoState {
  requests: DemoRequest[];
  blocks: DemoBlock[];
  weekdays: number[];
  startHour: number;
  endHour: number;
}

export const DEMO_EVENT_TYPES: Record<DemoMeetingType, { label: string; duration: number; location: string }> = {
  online: { label: 'Online discovery', duration: 30, location: 'Microsoft Teams · planned' },
  'meet-up': { label: 'Meet-up consultation', duration: 60, location: 'In person · duration for preview' },
};

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const FIXED_SLOTS = ['10:00', '14:00', '19:00'] as const;
export const BOOKABLE_WEEKDAYS: Record<DemoMeetingType, number[]> = {
  online: [2, 3, 4],
  'meet-up': [3, 4, 5],
};

export function todayInManila(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function addDemoDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function addDemoMonths(month: string, count: number): string {
  const next = new Date(`${month}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + count);
  return next.toISOString().slice(0, 7);
}

export function isMonthBookable(month: string, today = todayInManila()): boolean {
  return month >= today.slice(0, 7) && month < addDemoMonths(today.slice(0, 7), 6);
}

export function isPublicDateAllowed(date: string, meetingType: DemoMeetingType, today = todayInManila()): boolean {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : new Date(NaN);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date &&
    date >= addDemoDays(today, 7) &&
    isMonthBookable(date.slice(0, 7), today) &&
    BOOKABLE_WEEKDAYS[meetingType].includes(demoWeekday(date));
}

export function isMultipleDaysDateAllowed(date: string, today = todayInManila()): boolean {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : new Date(NaN);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date &&
    date >= addDemoDays(today, 7) && isMonthBookable(date.slice(0, 7), today);
}

export function meetUpDatesInRange(start: string, end: string): string[] {
  if (!start || !end || end < start) return [];
  const dates: string[] = [];
  for (let date = start; date <= end && dates.length < 200; date = addDemoDays(date, 1)) {
    dates.push(date);
  }
  return dates;
}

export function followingWorkingDays(date: string, count = 3): string[] {
  const days: string[] = [];
  for (let offset = 1; days.length < count; offset += 1) {
    const next = addDemoDays(date, offset);
    if (![0, 6].includes(demoWeekday(next))) days.push(next);
  }
  return days;
}

export function demoWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function createCalendarDemoState(): CalendarDemoState {
  const first = addDemoDays(todayInManila(), 8);
  const nextFor = (type: DemoMeetingType, after: string) => {
    for (let date = after; ; date = addDemoDays(date, 1)) {
      if (BOOKABLE_WEEKDAYS[type].includes(demoWeekday(date))) return date;
    }
  };
  const date1 = nextFor('online', first);
  const date2 = nextFor('meet-up', addDemoDays(date1, 2));
  const date3 = nextFor('online', addDemoDays(date2, 5));
  return {
    weekdays: [2, 3, 4, 5],
    startHour: 10,
    endHour: 20,
    blocks: [{ date: date3, time: '14:00', duration: 30 }],
    requests: [
      { id: 'demo-1', name: 'Jamie Cruz', email: 'jamie@example.com', project: 'Residential design', meetingType: 'online', date: date1, time: '10:00', status: 'pending', createdAt: new Date().toISOString() },
      { id: 'demo-2', name: 'Alex Santos', email: 'alex@example.com', project: 'Retail fit-out', meetingType: 'meet-up', date: date2, time: '19:00', status: 'approved', createdAt: new Date().toISOString() },
      { id: 'demo-3', name: 'Morgan Reyes', email: 'morgan@example.com', project: 'Site consultation', meetingType: 'online', date: date3, time: '10:00', status: 'rejected', createdAt: new Date().toISOString() },
    ],
  };
}

export function minutesFromTime(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

export function timeFromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function formatDemoTime(time: string): string {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3)} ${hour < 12 ? 'AM' : 'PM'}`;
}

export function formatDemoDate(date: string, options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...(options ?? { weekday: 'short', month: 'short', day: 'numeric' }) })
    .format(new Date(`${date}T00:00:00Z`));
}

function slotsConflict(date: string, time: string, otherDate: string, otherTime: string): boolean {
  if (date === otherDate) {
    return time === otherTime ||
      (time === '10:00' && otherTime === '14:00') || (time === '14:00' && otherTime === '10:00') ||
      (time === '14:00' && otherTime === '19:00') || (time === '19:00' && otherTime === '14:00');
  }
  return (time === '19:00' && otherTime === '10:00' && addDemoDays(date, 1) === otherDate) ||
    (time === '10:00' && otherTime === '19:00' && addDemoDays(otherDate, 1) === date);
}

function legacyOverlap(date: string, time: string, duration: number, otherDate: string, otherTime: string, otherDuration: number): boolean {
  if (date !== otherDate) return false;
  const start = minutesFromTime(time);
  const otherStart = minutesFromTime(otherTime);
  return start < otherStart + otherDuration && otherStart < start + duration;
}

function conflictsWithTimedHold(date: string, time: string, duration: number, heldDate: string, heldTime: string, heldDuration: number): boolean {
  if (legacyOverlap(date, time, duration, heldDate, heldTime, heldDuration)) return true;
  const occupiedStarts = FIXED_SLOTS.filter((slot) => legacyOverlap(heldDate, slot, 1, heldDate, heldTime, heldDuration));
  return occupiedStarts.some((slot) => slotsConflict(date, time, heldDate, slot));
}

export function isDemoSlotTaken(state: CalendarDemoState, date: string, time: string, meetingType: DemoMeetingType): boolean {
  const duration = DEMO_EVENT_TYPES[meetingType].duration;
  if (state.blocks.some((block) => conflictsWithTimedHold(date, time, duration, block.date, block.time, block.duration))) return true;
  return state.requests.some((request) => {
    if (request.status === 'rejected') return false;
    if (request.kind === 'quick-all-day') {
      return FIXED_SLOTS.some((slot) => slotsConflict(date, time, request.date, slot));
    }
    if (request.kind === 'all-day' && request.endDate) {
      const booked = meetUpDatesInRange(request.date, request.endDate);
      const trailing = followingWorkingDays(request.endDate);
      if (booked.some((day) => FIXED_SLOTS.some((slot) => slotsConflict(date, time, day, slot)))) return true;
      return trailing.includes(date);
    }
    return conflictsWithTimedHold(date, time, duration, request.date, request.time, request.duration ?? DEMO_EVENT_TYPES[request.meetingType].duration);
  });
}

export function isPublicSlotUnavailable(state: CalendarDemoState, date: string, time: string, meetingType: DemoMeetingType, today = todayInManila()): boolean {
  return !isPublicDateAllowed(date, meetingType, today) ||
    !FIXED_SLOTS.includes(time as typeof FIXED_SLOTS[number]) ||
    isDemoSlotTaken(state, date, time, meetingType);
}

export function isAllDayMeetUpAvailable(state: CalendarDemoState, start: string, end: string, today = todayInManila()): boolean {
  if (!isMultipleDaysDateAllowed(start, today) || !isMultipleDaysDateAllowed(end, today) || end < start) return false;
  const days = meetUpDatesInRange(start, end);
  if (!days.length || days.some((date) => FIXED_SLOTS.some((time) => isDemoSlotTaken(state, date, time, 'meet-up')))) return false;
  const trailing = followingWorkingDays(end);
  return !trailing.some((date) => FIXED_SLOTS.some((time) => isDemoSlotTaken(state, date, time, 'meet-up')));
}

export function isQuickAllDayAvailable(state: CalendarDemoState, date: string, today = todayInManila()): boolean {
  return FIXED_SLOTS.every((time) => !isPublicSlotUnavailable(state, date, time, 'meet-up', today));
}
