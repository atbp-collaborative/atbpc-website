import { CalendarDemoState, DemoRequest, DemoRequestStatus, minutesFromTime, timeFromMinutes } from './calendar-demo';
import { adminSessionSchema, adminSelectionConflict, type AdminSessionInput } from './admin-session';

export const isCalendarPreview = process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_GATE_PASS === 'true';

// Local preview state is intentionally isolated from live scheduler data.
let state: CalendarDemoState = { requests: [], blocks: [], weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20 };
export function readCalendarPreview() { return state; }

export function createPreviewSession(input: AdminSessionInput): DemoRequest {
  if (!isCalendarPreview) throw new Error('Calendar preview is unavailable');
  const body = adminSessionSchema.parse(input);
  const multiple = body.bookingMode === 'all-day';
  const allDay = multiple || body.startTime === 'all-day';
  const duration = allDay ? undefined : minutesFromTime(body.endTime) - minutesFromTime(body.startTime);
  if (adminSelectionConflict(state, body)) throw new Error('Schedule no longer available');
  const session: DemoRequest = { id: crypto.randomUUID(), name: [body.firstName, body.middleName, body.lastName].filter(Boolean).join(' '), email: body.email,
    project: body.projectType, meetingType: body.meetingType, date: body.date, time: allDay ? '' : body.startTime,
    endDate: multiple ? body.endDate : undefined, duration, kind: multiple ? 'all-day' : allDay ? 'quick-all-day' : 'timed',
    status: 'approved', source: 'admin', createdAt: new Date().toISOString(), details: body, version: 1 };
  state = { ...state, requests: [...state.requests, session] };
  window.dispatchEvent(new Event('calendar-preview-changed'));
  return session;
}

export function updateCalendarPreview(action: { id: string; status: DemoRequestStatus } | { date: string; time: string }) {
  if (!isCalendarPreview) throw new Error('Calendar preview is unavailable');
  if ('id' in action) {
    const current = state.requests.find(request => request.id === action.id);
    if (current && action.status === 'approved' && !['pending', 'approved'].includes(current.status) &&
      adminSelectionConflict({ ...state, requests: state.requests.filter(request => request.id !== action.id) }, { date: current.date, endDate: current.endDate, bookingMode: current.kind === 'all-day' ? 'all-day' : 'timed', startTime: current.kind === 'quick-all-day' ? 'all-day' : current.time, endTime: current.time ? timeFromMinutes(minutesFromTime(current.time) + (current.duration ?? 30)) : '' })) {
      throw new Error('Schedule no longer available');
    }
    state = { ...state, requests: state.requests.map(request => request.id === action.id ? { ...request, status: action.status } : request) };
  } else {
    const exists = state.blocks.some(block => block.date === action.date && block.time === action.time);
    state = { ...state, blocks: exists ? state.blocks.filter(block => block.date !== action.date || block.time !== action.time)
      : [...state.blocks, { date: action.date, time: action.time, duration: 30 }] };
  }
  window.dispatchEvent(new Event('calendar-preview-changed'));
}
