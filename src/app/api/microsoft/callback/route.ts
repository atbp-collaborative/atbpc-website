import { NextRequest, NextResponse } from 'next/server';
import { isMicrosoftTestAdmin } from '@/lib/microsoft/admin';
import { getMicrosoftConfig } from '@/lib/microsoft/config';
import { signTestResult } from '@/lib/microsoft/test-result';

export const runtime = 'nodejs';

type TokenResponse = { access_token?: string };

function resultRedirect(redirectUri: string, params: Record<string, string>) {
  const url = new URL('/admin/microsoft', redirectUri);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = NextResponse.redirect(url);
  response.cookies.set('microsoft_test_state', '', { path: '/api/microsoft', maxAge: 0 });
  response.cookies.set('microsoft_test_verifier', '', { path: '/api/microsoft', maxAge: 0 });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

async function graphStatus(url: string, accessToken: string): Promise<string> {
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    return String(response.status);
  } catch {
    return 'network-error';
  }
}

export async function GET(request: NextRequest) {
  let config;
  try {
    config = getMicrosoftConfig();
  } catch {
    return NextResponse.json({ error: 'Microsoft connection is not configured' }, { status: 500 });
  }

  const redirectUri = config.redirectUri;
  const state = request.nextUrl.searchParams.get('state');
  const savedState = request.cookies.get('microsoft_test_state')?.value;
  const verifier = request.cookies.get('microsoft_test_verifier')?.value;
  if (!state || !savedState || state !== savedState || !verifier) {
    return resultRedirect(redirectUri, { result: 'state' });
  }
  if (!(await isMicrosoftTestAdmin())) {
    return resultRedirect(redirectUri, { result: 'session' });
  }
  if (request.nextUrl.searchParams.has('error')) {
    return resultRedirect(redirectUri, { result: 'consent' });
  }
  const code = request.nextUrl.searchParams.get('code');
  if (!code) return resultRedirect(redirectUri, { result: 'code' });

  try {
    const tokenResponse = await fetch(
      `https://login.microsoftonline.com/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          grant_type: 'authorization_code',
          code,
          redirect_uri: redirectUri,
          code_verifier: verifier,
          scope: 'https://graph.microsoft.com/Files.SelectedOperations.Selected https://graph.microsoft.com/Calendars.ReadWrite',
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!tokenResponse.ok) return resultRedirect(redirectUri, { result: 'token' });
    const token = (await tokenResponse.json()) as TokenResponse;
    if (!token.access_token) return resultRedirect(redirectUri, { result: 'token' });

    const [drive, calendar] = await Promise.all([
      graphStatus(`https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(config.driveId)}/items/${encodeURIComponent(config.folderId)}`, token.access_token),
      graphStatus('https://graph.microsoft.com/v1.0/me/calendar', token.access_token),
    ]);
    const at = String(Date.now());
    const proof = signTestResult(drive, calendar, at, config.clientSecret);
    return resultRedirect(redirectUri, { result: 'tested', drive, calendar, at, proof });
  } catch {
    return resultRedirect(redirectUri, { result: 'network' });
  }
}
