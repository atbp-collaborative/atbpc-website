import { AdminHeader } from '@/components/admin/AdminHeader';
import { isMicrosoftTestAdmin } from '@/lib/microsoft/admin';
import { missingMicrosoftConfig } from '@/lib/microsoft/config';
import { verifyTestResult } from '@/lib/microsoft/test-result';

export const metadata = { title: 'Microsoft 365 Test | ATBPC Admin' };
export const dynamic = 'force-dynamic';

const explanations: Record<string, string> = {
  config: 'Add the Microsoft settings to .env.local and restart the development server.',
  state: 'The sign-in attempt expired or could not be verified. Please try again.',
  session: 'Your website superadmin session expired. Sign in to the website and try again.',
  consent: 'Microsoft sign-in was cancelled or consent was not granted.',
  code: 'Microsoft did not return an authorization code. Please try again.',
  token: 'The website could not exchange the Microsoft sign-in code. Check the tenant ID, client ID, client secret, and redirect URI.',
  network: 'The website could not reach Microsoft. Please try again.',
};

function statusText(status: string | undefined, resource: string) {
  if (status === '200') return `${resource}: connected (HTTP 200)`;
  if (!status) return `${resource}: not tested`;
  if (status === 'network-error') return `${resource}: network error`;
  return `${resource}: HTTP ${status}`;
}

export default async function MicrosoftTestPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string; drive?: string; calendar?: string; at?: string; proof?: string }>;
}) {
  const [authorized, params] = await Promise.all([isMicrosoftTestAdmin(), searchParams]);
  const missing = missingMicrosoftConfig();
  const verified = authorized && params.result === 'tested' &&
    verifyTestResult(params.drive, params.calendar, params.at, params.proof,
      process.env.MICROSOFT_CLIENT_SECRET || '');

  return (
    <div className="flex-1 flex flex-col min-h-screen">
      <AdminHeader
        title="Microsoft 365 connection"
        breadcrumbs={[{ label: 'Admin', href: '/admin/dashboard' }, { label: 'Microsoft 365' }]}
      />
      <div className="p-4 sm:p-8 max-w-3xl w-full mx-auto space-y-6">
        <div className="rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-vintage-charcoal p-6 space-y-4">
          <h2 className="text-h2 font-major font-bold">Test website access</h2>
          <p className="text-caption opacity-80">
            Sign in to Microsoft as admin@atbpcollaborative.com. The website will read the
            D99 WEBSITE ACCESS folder metadata and your default calendar, then display the results.
            This test does not change files or events and does not save a Microsoft token.
          </p>
          {!authorized ? (
            <p role="alert" className="text-red-600 dark:text-red-400">
              Sign in to the website as a superadmin with any required two-factor verification to run this test.
            </p>
          ) : missing.length ? (
            <div role="alert" className="text-amber-700 dark:text-amber-300 space-y-2">
              <p>Complete these server settings in .env.local, then restart the website:</p>
              <ul className="list-disc pl-5 font-mono text-sm">
                {missing.map((key) => <li key={key}>{key}</li>)}
              </ul>
            </div>
          ) : (
            <a
              href="/api/microsoft/start"
              className="inline-flex rounded-md bg-space-sparkle px-5 py-3 text-white font-semibold hover:opacity-90"
            >
              Test Microsoft connection
            </a>
          )}
        </div>

        {verified && (
          <div role="status" className="rounded-xl border border-black/10 dark:border-white/10 p-6 space-y-2">
            <h2 className="font-semibold">Test results</h2>
            <p>{statusText(params.drive, 'Selected OneDrive folder')}</p>
            <p>{statusText(params.calendar, 'Default calendar')}</p>
            <p className="text-sm opacity-70">Both should show HTTP 200. These results are from the website app’s token.</p>
          </div>
        )}
        {params.result && !verified && (
          <p role="alert" className="rounded-xl border border-red-300 dark:border-red-700 p-4 text-red-700 dark:text-red-300">
            {params.result === 'tested'
              ? 'The test result expired or could not be verified. Please run the test again.'
              : explanations[params.result] || 'The test did not complete. Please try again.'}
          </p>
        )}
      </div>
    </div>
  );
}
