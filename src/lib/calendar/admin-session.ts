import { z } from 'zod';
import { discoveryIntakeSchema } from '@/lib/forms/discovery.schema';
import { CalendarDemoState, addDemoDays, followingWorkingDays, isSessionConflict, minutesFromTime } from './calendar-demo';

export const adminSessionSchema = discoveryIntakeSchema.safeExtend({
  date: z.iso.date(),
  endDate: z.union([z.iso.date(), z.literal('')]).optional(),
  meetingType: z.enum(['online', 'meet-up']),
  notes: z.string().trim().max(4000).default(''),
}).strict().superRefine((value, ctx) => {
  if (!z.iso.date().safeParse(value.date).success) return;
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message, path: ['date'] });
  const allDay = value.bookingMode === 'all-day' || value.startTime === 'all-day';
  if (allDay) {
    if (value.meetingType !== 'meet-up') issue('All-day sessions require a meet-up.');
    if (value.bookingMode === 'all-day' && (!value.endDate || value.endDate < value.date || value.endDate >= addDemoDays(value.date, 200))) issue('Choose an end date within 200 days of the start.');
    if ((value.bookingMode === 'all-day' && value.startTime !== '') || value.endTime !== '') issue('All-day sessions do not use start/end times.');
    if (value.bookingMode === 'timed' && value.endDate) issue('A single-day session cannot have an end date.');
  } else {
    const time = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!time.test(value.startTime) || !time.test(value.endTime) || minutesFromTime(value.endTime) <= minutesFromTime(value.startTime)) issue('End time must be after start time on the same day.');
    if (value.endDate) issue('A timed session cannot have an end date.');
  }
  const start = new Date(`${value.date}T${allDay ? '23:59' : value.startTime}:00+08:00`).getTime();
  if (!Number.isFinite(start) || start <= Date.now()) issue('Choose a future date and time in Manila.');
});

export type AdminSessionInput = z.infer<typeof adminSessionSchema>;
export type AdminSelection = { date?: string; endDate?: string; startTime?: string; endTime?: string; bookingMode: 'timed' | 'all-day' };

export function adminSelectionConflict(state: CalendarDemoState, data: AdminSelection): boolean {
  if (!data.date) return false;
  if (data.bookingMode !== 'all-day' && data.startTime !== 'all-day') {
    if (!data.startTime || !data.endTime) return false;
    return isSessionConflict(state, data.date, data.startTime, minutesFromTime(data.endTime) - minutesFromTime(data.startTime));
  }
  const end = data.bookingMode === 'all-day' ? data.endDate || data.date : data.date;
  if (end < data.date || end >= addDemoDays(data.date, 200)) return true;
  for (let date = data.date; date <= end; date = addDemoDays(date, 1)) {
    if (isSessionConflict(state, date, '00:00', 1440)) return true;
  }
  return data.bookingMode === 'all-day' && followingWorkingDays(end).some(date => isSessionConflict(state, date, '00:00', 1440));
}
