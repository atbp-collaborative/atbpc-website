import 'server-only';

import { createClient as createSessionClient } from '@/lib/supabase/server';
import { getAdminClient } from '@/lib/supabase/admin';

export async function isMicrosoftTestAdmin(): Promise<boolean> {
  try {
    // The Microsoft connection always requires a real superadmin session, even in gate-pass mode.
    const session = await createSessionClient();
    const { data: { user }, error } = await session.auth.getUser();
    if (error || !user) return false;

    const { data: assurance, error: assuranceError } =
      await session.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assuranceError ||
        (assurance?.nextLevel === 'aal2' && assurance.currentLevel !== 'aal2')) return false;

    const { data: profile, error: profileError } = await getAdminClient()
      .from('admin_users')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    return !profileError && profile?.role === 'superadmin';
  } catch {
    return false;
  }
}
