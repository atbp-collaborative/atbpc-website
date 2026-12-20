import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DemoRequest } from '@/lib/calendar/calendar-demo';
import { summarizeCalendar } from '@/lib/calendar/summary';
import { adminLoginDestination } from '@/lib/admin/login-destination';

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient }));

function request(overrides: Partial<DemoRequest> = {}): DemoRequest {
  return { id: 'booking', name: 'Visitor', email: 'visitor@example.com', project: 'Consultation', meetingType: 'online',
    date: '2026-12-19', time: '14:00', status: 'approved', createdAt: '2026-12-10T00:00:00Z', ...overrides };
}

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); vi.clearAllMocks(); });

describe('calendar dashboard summary', () => {
  const now = new Date('2026-12-19T05:00:00Z'); // 1 PM in Manila
  it('counts pending separately and selects the next approved session using Manila time', () => {
    const upcoming = request();
    const summary = summarizeCalendar([request({ time: '10:00' }), request({ time: '13:30', status: 'pending' }),
      request({ time: '13:10', status: 'cancelled' }), request({ time: '13:20', status: 'rejected' }),
      request({ date: '2026-12-20' }), upcoming], now);
    expect(summary).toEqual({ pending: 1, next: upcoming });
  });
  it('includes today’s all-day session and an ongoing multiple-day session', () => {
    const allDay = request({ kind: 'quick-all-day', time: '' });
    expect(summarizeCalendar([allDay], now).next).toEqual(allDay);
    const range = request({ kind: 'all-day', time: '', date: '2026-12-18', endDate: '2026-12-20' });
    expect(summarizeCalendar([range], now).next).toEqual(range);
    expect(summarizeCalendar([request({ ...range, endDate: '2026-12-18' })], now).next).toBeNull();
  });
  it('handles the Manila date boundary and an empty approved queue', () => {
    expect(summarizeCalendar([request({ kind: 'quick-all-day', time: '' })], new Date('2026-12-19T16:01:00Z')).next).toBeNull();
    expect(summarizeCalendar([request({ status: 'pending' })], now)).toEqual({ pending: 1, next: null });
    expect(summarizeCalendar([], now)).toEqual({ pending: 0, next: null });
  });
});

describe('scheduler authorization', () => {
  function client(role = 'admin', level = 'aal2', signedIn = true) {
    const supabase = {
      auth: { getUser: vi.fn().mockResolvedValue({ data: { user: signedIn ? { id: 'admin-id' } : null }, error: null }),
        mfa: { getAuthenticatorAssuranceLevel: vi.fn().mockResolvedValue({ data: { currentLevel: level }, error: null }) } },
      from: vi.fn().mockReturnValue({ select: () => ({ eq: () => ({ single: async () => ({ data: { role }, error: null }) }) }) }),
    };
    createClient.mockResolvedValue(supabase);
    return supabase;
  }
  it.each(['admin', 'superadmin'])('allows a real %s session with completed MFA', async role => {
    const supabase = client(role);
    const { getSchedulerAdmin } = await import('@/lib/calendar/admin-auth');
    expect(await getSchedulerAdmin()).toEqual({ supabase, user: { id: 'admin-id' } });
  });
  it('rejects editors and missing sessions', async () => {
    const { getSchedulerAdmin } = await import('@/lib/calendar/admin-auth');
    client('editor'); expect(await getSchedulerAdmin()).toMatchObject({ status: 403 });
    client('admin', 'aal2', false); expect(await getSchedulerAdmin()).toMatchObject({ status: 401 });
  });
  it('identifies incomplete MFA so the page can resume authentication', async () => {
    client('admin', 'aal1');
    const { getSchedulerAdmin } = await import('@/lib/calendar/admin-auth');
    expect(await getSchedulerAdmin()).toMatchObject({ status: 403, reason: 'mfa' });
  });
  it('does not authorize real API access using Gate Pass', async () => {
    vi.stubEnv('NEXT_PUBLIC_GATE_PASS', 'true'); client('admin', 'aal2', false);
    const { getSchedulerAdmin } = await import('@/lib/calendar/admin-auth');
    expect(await getSchedulerAdmin()).toMatchObject({ status: 401 });
  });
  it.each([['development', 'true', true], ['production', 'true', false], ['development', 'false', false]])(
    'limits the isolated preview to development Gate Pass: %s/%s', async (environment, gatePass, expected) => {
      vi.stubEnv('NODE_ENV', environment); vi.stubEnv('NEXT_PUBLIC_GATE_PASS', gatePass);
      const { isCalendarPreview } = await import('@/lib/calendar/preview');
      expect(isCalendarPreview).toBe(expected);
    });
});

it('returns to Calendar after login and rejects external destinations and login loops', () => {
  expect(adminLoginDestination('/admin/calendar')).toBe('/admin/calendar');
  for (const value of ['https://example.com', '//example.com', '/admin/login?next=/admin/calendar', '/admin/\\example.com']) {
    expect(adminLoginDestination(value)).toBe('/admin/dashboard');
  }
});
