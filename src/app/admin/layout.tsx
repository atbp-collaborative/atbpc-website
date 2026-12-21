/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import type { Metadata } from 'next';
import { AdminLayoutClient } from '@/components/admin/AdminLayoutClient';
import { createClient } from '@/lib/supabase/server';
import type { AdminUiPreferences } from '@/types';

export const metadata: Metadata = {
  title: 'ATBPC Admin Dashboard',
  description: 'ATBP Collaborative Admin Management System',
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  let initialPreferences: AdminUiPreferences | undefined;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data } = await supabase.from('admin_users').select('ui_preferences').eq('id', user.id).maybeSingle();
      initialPreferences = data?.ui_preferences || undefined;
    }
  } catch { /* Authentication pages can render without a session. */ }
  return <AdminLayoutClient initialPreferences={initialPreferences}>{children}</AdminLayoutClient>;
}
