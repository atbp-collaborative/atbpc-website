import type { CalendarDemoState, DemoBlock, DemoRequest } from './calendar-demo';

export interface SchedulerRequestRow {
  id?: string;
  created_at?: string;
  status?: 'pending' | 'approved' | 'rejected' | 'cancelled';
  meeting_type: 'online' | 'meet-up';
  booking_mode: 'timed' | 'quick_all_day' | 'multiple_days';
  booking_date: string;
  end_date: string | null;
  start_time: string | null;
  name?: string;
  email?: string;
  project?: string;
  details?: Record<string, unknown>;
  version?: number;
  decided_at?: string | null;
  decision_reason?: string | null;
  notification_status?: string;
  duration_minutes?: number | null;
  source?: 'public' | 'admin';
}

export interface SchedulerBlockRow {
  id?: string;
  block_date: string;
  start_time: string;
  reason?: string | null;
}

export function toCalendarState(requests: SchedulerRequestRow[], blocks: SchedulerBlockRow[]): CalendarDemoState {
  const mappedRequests: DemoRequest[] = requests.map((row, index) => ({
    id: row.id ?? `occupied-${index}`,
    name: row.name ?? '',
    email: row.email ?? '',
    project: row.project ?? '',
    meetingType: row.meeting_type,
    date: row.booking_date,
    endDate: row.end_date ?? undefined,
    time: row.start_time?.slice(0, 5) ?? '',
    duration: row.duration_minutes ?? undefined,
    source: row.source,
    kind: row.booking_mode === 'quick_all_day' ? 'quick-all-day' : row.booking_mode === 'multiple_days' ? 'all-day' : 'timed',
    status: row.status ?? 'pending',
    createdAt: row.created_at ?? '',
    version: row.version,
    details: row.details,
    decidedAt: row.decided_at,
    decisionReason: row.decision_reason,
    notificationStatus: row.notification_status,
  }));
  const mappedBlocks: DemoBlock[] = blocks.map((row) => ({
    id: row.id,
    date: row.block_date,
    time: row.start_time.slice(0, 5),
    duration: 30,
  }));
  return { requests: mappedRequests, blocks: mappedBlocks, weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20 };
}
