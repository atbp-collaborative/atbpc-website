import 'server-only';

export type MicrosoftConfig = {
  tenantId: string;
  clientId: string;
  clientSecret: string;
  driveId: string;
  folderId: string;
  redirectUri: string;
};

const requiredKeys = [
  'MICROSOFT_TENANT_ID',
  'MICROSOFT_CLIENT_ID',
  'MICROSOFT_CLIENT_SECRET',
  'MICROSOFT_DRIVE_ID',
  'MICROSOFT_FOLDER_ID',
  'MICROSOFT_REDIRECT_URI',
] as const;

export function missingMicrosoftConfig(): string[] {
  return requiredKeys.filter((key) => !process.env[key]?.trim());
}

export function getMicrosoftConfig(): MicrosoftConfig {
  const missing = missingMicrosoftConfig();
  if (missing.length) throw new Error(`Missing Microsoft configuration: ${missing.join(', ')}`);

  const redirectUri = process.env.MICROSOFT_REDIRECT_URI!.trim();
  const redirectUrl = new URL(redirectUri);
  if (redirectUrl.pathname !== '/api/microsoft/callback' ||
      (redirectUrl.protocol !== 'https:' && redirectUrl.hostname !== 'localhost')) {
    throw new Error('MICROSOFT_REDIRECT_URI must be the registered HTTPS callback or localhost callback');
  }

  return {
    tenantId: process.env.MICROSOFT_TENANT_ID!.trim(),
    clientId: process.env.MICROSOFT_CLIENT_ID!.trim(),
    clientSecret: process.env.MICROSOFT_CLIENT_SECRET!.trim(),
    driveId: process.env.MICROSOFT_DRIVE_ID!.trim(),
    folderId: process.env.MICROSOFT_FOLDER_ID!.trim(),
    redirectUri,
  };
}
