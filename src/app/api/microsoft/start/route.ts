import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { isMicrosoftTestAdmin } from '@/lib/microsoft/admin';
import { getMicrosoftConfig } from '@/lib/microsoft/config';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  if (!(await isMicrosoftTestAdmin())) {
    return NextResponse.json({ error: 'Superadmin session required' }, { status: 403 });
  }

  let config;
  try {
    config = getMicrosoftConfig();
  } catch {
    return NextResponse.redirect(new URL('/admin/microsoft?result=config', request.url));
  }

  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const authorize = new URL(`https://login.microsoftonline.com/${encodeURIComponent(config.tenantId)}/oauth2/v2.0/authorize`);
  authorize.searchParams.set('client_id', config.clientId);
  authorize.searchParams.set('response_type', 'code');
  authorize.searchParams.set('redirect_uri', config.redirectUri);
  authorize.searchParams.set('response_mode', 'query');
  authorize.searchParams.set('scope', 'https://graph.microsoft.com/Files.SelectedOperations.Selected https://graph.microsoft.com/Calendars.ReadWrite');
  authorize.searchParams.set('state', state);
  authorize.searchParams.set('code_challenge', challenge);
  authorize.searchParams.set('code_challenge_method', 'S256');
  authorize.searchParams.set('prompt', 'select_account');
  authorize.searchParams.set('login_hint', 'admin@atbpcollaborative.com');

  const response = NextResponse.redirect(authorize);
  const secure = new URL(config.redirectUri).protocol === 'https:';
  const options = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/api/microsoft', maxAge: 600 };
  response.cookies.set('microsoft_test_state', state, options);
  response.cookies.set('microsoft_test_verifier', verifier, options);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
