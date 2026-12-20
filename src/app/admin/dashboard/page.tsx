/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { fetchAdminPeopleAction, fetchAdminProjectsAction, fetchAdminRolesAction } from '@/app/actions/admin-mutations';
import { AdminDashboardClient } from './AdminDashboardClient';

export const revalidate = 60;

export default async function AdminDashboardPage() {
  const [members, projects, roles] = await Promise.all([
    fetchAdminPeopleAction().catch(() => []),
    fetchAdminProjectsAction().catch(() => []),
    fetchAdminRolesAction().catch(() => []),
  ]);

  return (
    <AdminDashboardClient
      initialMembers={members}
      initialProjects={projects}
      initialRoles={roles}
    />
  );
}
