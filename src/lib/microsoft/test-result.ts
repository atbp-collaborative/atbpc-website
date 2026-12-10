import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

const validStatus = /^(?:[1-5][0-9]{2}|network-error)$/;

export function signTestResult(drive: string, calendar: string, at: string, secret: string): string {
  return createHmac('sha256', secret).update(`${drive}:${calendar}:${at}`).digest('base64url');
}

export function verifyTestResult(
  drive: string | undefined,
  calendar: string | undefined,
  at: string | undefined,
  proof: string | undefined,
  secret: string
): boolean {
  if (!drive || !calendar || !at || !proof ||
      !validStatus.test(drive) || !validStatus.test(calendar)) return false;
  const age = Date.now() - Number(at);
  if (!Number.isFinite(age) || age < 0 || age > 5 * 60 * 1000) return false;
  const expected = Buffer.from(signTestResult(drive, calendar, at, secret));
  const received = Buffer.from(proof);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
