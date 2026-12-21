export type DemoMeetingType = 'online' | 'meet-up';
export type DemoRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface DemoRequest {
  id: string;
  name: string;
  email: string;
  project: string;
  meetingType: DemoMeetingType;
  date: string;
  time: string;
  duration?: number;
  source?: 'public' | 'admin';
  kind?: 'timed' | 'all-day' | 'quick-all-day';
  endDate?: string;
  status: DemoRequestStatus;
  createdAt: string;
  version?: number;
  details?: Record<string, unknown>;
  decidedAt?: string | null;
  decisionReason?: string | null;
  notificationStatus?: string;
}

export interface DemoBlock {
  id?: string;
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
  online: { label: 'Online discovery', duration: 30, location: 'Online · details arranged after approval' },
  'meet-up': { label: 'Meet-up consultation', duration: 60, location: 'In person · duration to confirm' },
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
  // A shared public slot can last up to an hour. Map both intervals to
  // those slots before applying the existing neighboring/overnight policy.
  const starts = FIXED_SLOTS.filter(slot => legacyOverlap(date, slot, 60, date, time, duration));
  const heldStarts = FIXED_SLOTS.filter(slot => legacyOverlap(heldDate, slot, 60, heldDate, heldTime, heldDuration));
  return starts.some(start => heldStarts.some(held => slotsConflict(date, start, heldDate, held)));
}

export function isSessionConflict(state: CalendarDemoState, date: string, time: string, duration: number): boolean {
  if (state.blocks.some((block) => conflictsWithTimedHold(date, time, duration, block.date, block.time, block.duration))) return true;
  return state.requests.some((request) => {
    if (request.status === 'rejected' || request.status === 'cancelled') return false;
    if (request.kind === 'quick-all-day') {
      return conflictsWithTimedHold(date, time, duration, request.date, '00:00', 1440);
    }
    if (request.kind === 'all-day' && request.endDate) {
      const booked = meetUpDatesInRange(request.date, request.endDate);
      const trailing = followingWorkingDays(request.endDate);
      if (booked.some(day => conflictsWithTimedHold(date, time, duration, day, '00:00', 1440))) return true;
      return trailing.includes(date);
    }
    return conflictsWithTimedHold(date, time, duration, request.date, request.time, request.duration ?? DEMO_EVENT_TYPES[request.meetingType].duration);
  });
}

export function isDemoSlotTaken(state: CalendarDemoState, date: string, time: string, meetingType: DemoMeetingType): boolean {
  return isSessionConflict(state, date, time, DEMO_EVENT_TYPES[meetingType].duration);
}

export function sessionsOnDate(state: CalendarDemoState, date: string): DemoRequest[] {
  return state.requests.filter(request => request.date <= date && (request.endDate ?? request.date) >= date)
    .sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
}

export function isPublicSlotUnavailable(state: CalendarDemoState, date: string, time: string, meetingType: DemoMeetingType, today = todayInManila()): boolean {
  return !isPublicDateAllowed(date, meetingType, today) ||
    !FIXED_SLOTS.includes(time as typeof FIXED_SLOTS[number]) ||
    isDemoSlotTaken(state, date, time, meetingType);
}

export function isAllDayMeetUpAvailable(state: CalendarDemoState, start: string, end: string, today = todayInManila()): boolean {
  if (!isMultipleDaysDateAllowed(start, today) || !isMultipleDaysDateAllowed(end, today) || end < start) return false;
  const days = meetUpDatesInRange(start, end);
  if (!days.length || days.some(date => isSessionConflict(state, date, '00:00', 1440))) return false;
  const trailing = followingWorkingDays(end);
  return !trailing.some(date => isSessionConflict(state, date, '00:00', 1440));
}

export function isQuickAllDayAvailable(state: CalendarDemoState, date: string, today = todayInManila()): boolean {
  return isPublicDateAllowed(date, 'meet-up', today) && !isSessionConflict(state, date, '00:00', 1440);
}
