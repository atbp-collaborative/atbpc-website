import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminSessionSchema, adminSelectionConflict } from '@/lib/calendar/admin-session';
import { CalendarDemoState, DemoRequest, isSessionConflict, isDemoSlotTaken, isAllDayMeetUpAvailable, isQuickAllDayAvailable, sessionsOnDate } from '@/lib/calendar/calendar-demo';
import { toCalendarState } from '@/lib/calendar/supabase-scheduler';

const { getSchedulerAdmin } = vi.hoisted(() => ({ getSchedulerAdmin: vi.fn() }));
vi.mock('@/lib/calendar/admin-auth', () => ({ getSchedulerAdmin }));
const empty: CalendarDemoState = { requests: [], blocks: [], weekdays: [], startHour: 0, endHour: 24 };
function session(overrides: Partial<DemoRequest> = {}): DemoRequest {
  return { id: 'custom', name: 'Client', email: 'client@example.com', project: 'House', meetingType: 'online',
    date: '2099-01-14', time: '08:15', duration: 45, status: 'approved', source: 'admin', createdAt: '', ...overrides };
}
const input = { firstName: 'Alex', middleName: '', lastName: 'Santos', title: '', contactNumber: '09171234567',
  email: 'client@example.com', address: { country: 'Albania', cityName: 'Tirana' }, clientAddress: { country: 'Albania', cityName: 'Tirana' },
  projectCategory: 'Shelter', projectTypology: 'Tiny Living', projectType: 'New Structure', meetingType: 'online',
  bookingMode: 'timed', venue: '', location: '', date: '2099-01-14', endDate: '', startTime: '08:15', endTime: '09:00', notes: '' };
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe('custom session conflict policy', () => {
  it('uses half-open intervals outside fixed starts and ignores inactive sessions', () => {
    const state = { ...empty, requests: [session()] };
    expect(isSessionConflict(state, '2099-01-14', '08:30', 30)).toBe(true);
    expect(isSessionConflict(state, '2099-01-14', '09:00', 30)).toBe(false);
    expect(isSessionConflict(state, '2099-01-14', '07:30', 45)).toBe(false);
    for (const status of ['rejected', 'cancelled'] as const) expect(isSessionConflict({ ...empty, requests: [session({ status })] }, '2099-01-14', '08:30', 30)).toBe(false);
  });
  it('maps custom times to shared public slots and applies buffers symmetrically', () => {
    const state = { ...empty, requests: [session({ time: '10:45', duration: 30 })] };
    expect(isDemoSlotTaken(state, '2099-01-14', '10:00', 'online')).toBe(true);
    expect(isDemoSlotTaken(state, '2099-01-14', '14:00', 'online')).toBe(true);
    expect(isDemoSlotTaken(state, '2099-01-14', '19:00', 'online')).toBe(false);
    const reverse = { ...empty, requests: [session({ time: '14:00', duration: 30, source: 'public', status: 'pending' })] };
    expect(isSessionConflict(reverse, '2099-01-14', '10:45', 30)).toBe(true);
    const evening = { ...empty, requests: [session({ time: '19:15', duration: 90 })] };
    expect(isSessionConflict(evening, '2099-01-15', '10:30', 15)).toBe(true);
  });
  it('includes blocks, all-day spans, and trailing working days', () => {
    expect(isSessionConflict({ ...empty, blocks: [{ date: '2099-01-14', time: '10:00', duration: 30 }] }, '2099-01-14', '14:15', 30)).toBe(true);
    const state = { ...empty, requests: [session({ kind: 'all-day', time: '', date: '2026-12-16', endDate: '2026-12-18' })] };
    expect(isSessionConflict(state, '2026-12-17', '07:00', 30)).toBe(true);
    expect(isSessionConflict(state, '2026-12-22', '07:00', 30)).toBe(true);
    expect(isSessionConflict(state, '2026-12-24', '07:00', 30)).toBe(false);
    const early = { ...empty, requests: [session({ date: '2026-12-17' })] };
    expect(isQuickAllDayAvailable(early, '2026-12-17', '2026-12-01')).toBe(false);
    expect(isAllDayMeetUpAvailable(early, '2026-12-17', '2026-12-18', '2026-12-01')).toBe(false);
  });
  it('shows multi-day sessions throughout their span, without listing buffer days as sessions', () => {
    const range = session({ kind: 'all-day', date: '2026-12-16', endDate: '2026-12-18', time: '' });
    expect(sessionsOnDate({ ...empty, requests: [range] }, '2026-12-17')).toEqual([range]);
    expect(sessionsOnDate({ ...empty, requests: [range] }, '2026-12-21')).toEqual([]);
  });
  it('maps custom durations without requiring private public-availability fields', () => {
    const state = toCalendarState([{ meeting_type: 'online', booking_mode: 'timed', booking_date: '2099-01-14', start_time: '08:15:00', end_date: null, duration_minutes: 45 }], []);
    expect(state.requests[0]).toMatchObject({ name: '', email: '', duration: 45, time: '08:15' });
    expect(isSessionConflict(state, '2099-01-14', '08:45', 30)).toBe(true);
  });
});

describe('admin session validation and API', () => {
  it('accepts custom dates/times and rejects invalid, past, or overnight sessions', () => {
    expect(adminSessionSchema.safeParse(input).success).toBe(true);
    for (const override of [{ endTime: '08:00' }, { date: '2020-01-01' }, { date: '2099-02-30' }, { startTime: '25:00' }, { firstName: ' ' }, { email: 'invalid' }, { source: 'public' }]) {
      expect(adminSessionSchema.safeParse({ ...input, ...override }).success).toBe(false);
    }
  });
  it('requires the same complete intake as the public form', () => {
    for (const override of [{ contactNumber: '' }, { clientAddress: { country: 'Albania' } }, { address: {} },
      { projectCategory: '' }, { projectTypology: '' }, { projectType: '' }, { meetingType: 'meet-up' }]) {
      expect(adminSessionSchema.safeParse({ ...input, ...override }).success).toBe(false);
    }
    const meetup = { ...input, meetingType: 'meet-up', venue: 'ATBP office', location: 'https://maps.example.com/place' };
    expect(adminSessionSchema.safeParse(meetup).success).toBe(true);
    expect(adminSessionSchema.safeParse({ ...meetup, startTime: 'all-day', endTime: '' }).success).toBe(true);
    expect(adminSessionSchema.safeParse({ ...meetup, bookingMode: 'all-day', startTime: '', endTime: '', endDate: '2099-01-16' }).success).toBe(true);
    expect(adminSessionSchema.safeParse({ ...input, startTime: 'all-day', endTime: '' }).success).toBe(false);
    expect(adminSessionSchema.safeParse({ ...meetup, bookingMode: 'all-day', date: 'invalid', endDate: '2099-01-16', startTime: '', endTime: '' }).success).toBe(false);
    expect(adminSelectionConflict({ ...empty, requests: [session()] }, { ...meetup, startTime: 'all-day', endTime: '', bookingMode: 'timed' })).toBe(true);
  });
  it.each([401, 403])('rejects unauthorized creation (%s)', async status => {
    getSchedulerAdmin.mockResolvedValue({ error: 'Access denied', status });
    const { POST } = await import('@/app/api/admin/calendar/sessions/route');
    expect((await POST(new Request('http://localhost', { method: 'POST', body: JSON.stringify(input) }))).status).toBe(status);
  });
  it('validates input before calling the database', async () => {
    const rpc = vi.fn(); getSchedulerAdmin.mockResolvedValue({ supabase: { rpc } });
    const { POST } = await import('@/app/api/admin/calendar/sessions/route');
    expect((await POST(new Request('http://localhost', { method: 'POST', body: JSON.stringify({ ...input, endTime: '01:00' }) }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it('creates through the atomic admin RPC and returns conflicts as 409', async () => {
    const rpc = vi.fn().mockResolvedValueOnce({ data: { id: 'new', status: 'approved' }, error: null })
      .mockResolvedValueOnce({ error: { code: '23P01' } });
    getSchedulerAdmin.mockResolvedValue({ supabase: { rpc } });
    const { POST } = await import('@/app/api/admin/calendar/sessions/route');
    const request = () => new Request('http://localhost', { method: 'POST', body: JSON.stringify(input) });
    expect((await POST(request())).status).toBe(201);
    expect(rpc).toHaveBeenCalledWith('scheduler_admin_create_intake', { p_details: expect.objectContaining({ firstName: 'Alex', startTime: '08:15', endTime: '09:00', clientAddress: input.clientAddress, address: input.address }) });
    expect((await POST(request())).status).toBe(409);
  });
});
