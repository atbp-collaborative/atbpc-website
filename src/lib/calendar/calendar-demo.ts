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

export function demoWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function nextWorkingDay(afterDays: number): string {
  const today = todayInManila();
  for (let offset = afterDays; offset < afterDays + 7; offset += 1) {
    const date = addDemoDays(today, offset);
    if (![0, 6].includes(demoWeekday(date))) return date;
  }
  return addDemoDays(today, afterDays);
}

export function createCalendarDemoState(): CalendarDemoState {
  const date1 = nextWorkingDay(1);
  const date2 = nextWorkingDay(2);
  const date3 = nextWorkingDay(3);
  return {
    weekdays: [1, 2, 3, 4, 5],
    startHour: 9,
    endHour: 17,
    blocks: [
      { date: date1, time: '11:00', duration: 60 },
      { date: date3, time: '14:00', duration: 30 },
    ],
    requests: [
      { id: 'demo-1', name: 'Jamie Cruz', email: 'jamie@example.com', project: 'Residential design', meetingType: 'online', date: date1, time: '10:00', status: 'pending', createdAt: new Date().toISOString() },
      { id: 'demo-2', name: 'Alex Santos', email: 'alex@example.com', project: 'Retail fit-out', meetingType: 'meet-up', date: date2, time: '13:00', status: 'approved', createdAt: new Date().toISOString() },
      { id: 'demo-3', name: 'Morgan Reyes', email: 'morgan@example.com', project: 'Site consultation', meetingType: 'online', date: date3, time: '09:30', status: 'rejected', createdAt: new Date().toISOString() },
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

export function demoSlots(state: CalendarDemoState, meetingType: DemoMeetingType): string[] {
  const duration = DEMO_EVENT_TYPES[meetingType].duration;
  const increment = meetingType === 'meet-up' ? 60 : 30;
  const slots: string[] = [];
  for (let minute = state.startHour * 60; minute + duration <= state.endHour * 60; minute += increment) {
    slots.push(timeFromMinutes(minute));
  }
  return slots;
}

export function isDemoSlotTaken(state: CalendarDemoState, date: string, time: string, meetingType: DemoMeetingType, duration = DEMO_EVENT_TYPES[meetingType].duration): boolean {
  const start = minutesFromTime(time);
  const end = start + duration;
  const overlaps = (otherTime: string, duration: number) => {
    const otherStart = minutesFromTime(otherTime);
    return start < otherStart + duration && otherStart < end;
  };
  return state.blocks.some((block) => block.date === date && overlaps(block.time, block.duration)) ||
    state.requests.some((request) => request.date === date && request.status !== 'rejected' &&
      overlaps(request.time, request.duration ?? DEMO_EVENT_TYPES[request.meetingType].duration));
}
