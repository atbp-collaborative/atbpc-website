import { createClient } from '@/lib/supabase/server';

export async function getSchedulerAdmin() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { error: 'Authentication required', status: 401 as const };
  const { data: profile, error: profileError } = await supabase.from('admin_users').select('role').eq('id', user.id).single();
  if (profileError || !profile || !['superadmin', 'admin'].includes(profile.role)) {
    return { error: 'Scheduler admin access required', status: 403 as const };
  }
  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError || assurance?.currentLevel !== 'aal2') {
    return { error: 'Complete two-factor authentication to access the scheduler', status: 403 as const, reason: 'mfa' as const };
  }
  return { supabase, user };
}
