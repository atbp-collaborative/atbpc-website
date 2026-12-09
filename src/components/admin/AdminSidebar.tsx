/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  FolderKanban,
  FileText,
  Layers,
  X,
  ShieldCheck,
  ShieldAlert,
  ClipboardList,
  BriefcaseBusiness,
  Handshake,
  ChevronDown,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTheme } from '@/context/ThemeContext';
import { useAdminAuth } from '@/hooks/admin/useAdminAuth';
import { useAdminNav } from '@/context/AdminNavContext';
import { AtbpLogo } from '@/components/global/AtbpLogo';
import { ThemeToggle } from '@/components/global/ThemeToggle';
import { AdminRole } from '@/types';

interface AdminSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

const NAV_ITEMS = [
  {
    name: 'Dashboard',
    href: '/admin/dashboard',
    icon: LayoutDashboard,
  },
  {
    name: 'Calendar',
    href: '/admin/calendar',
    icon: CalendarDays,
    subtitle: 'scheduler & requests',
  },
  {
    name: 'Manage People',
    href: '/admin/people',
    icon: Users,
    subtitle: 'our-people/ directory',
  },
  {
    name: 'Manage Roles',
    href: '/admin/roles',
    icon: ShieldCheck,
    subtitle: 'roles, tracks & assignments',
  },
  {
    name: 'Manage Projects',
    href: '/admin/projects',
    icon: FolderKanban,
    subtitle: 'works/ portfolio',
  },
  {
    name: 'Manage Content',
    href: '/admin/content',
    icon: Layers,
    subtitle: 'pages, stages, services & CMS',
  },
  {
    name: 'Manage General Info',
    href: '/admin/general-info',
    icon: FileText,
    subtitle: 'legal, privacy, contacts',
  },
  {
    name: 'Proposal Requests',
    href: '/admin/proposal-requests',
    icon: ClipboardList,
  },
  {
    name: 'Applications',
    href: '/admin/applications',
    icon: BriefcaseBusiness,
  },
  {
    name: 'Partner Applications',
    href: '/admin/partner-applications',
    icon: Handshake,
  },
  {
    name: 'Super Admin Panel',
    href: '/admin/super-panel',
    icon: ShieldAlert,
    subtitle: 'accounts, maintenance & security',
  },
];

const NAV_GROUPS = [
  {
    name: 'Content Management',
    hrefs: ['/admin/people', '/admin/roles', '/admin/projects'],
  },
  {
    name: 'Info Management',
    hrefs: ['/admin/content', '/admin/general-info'],
  },
  {
    name: 'Requests Management',
    hrefs: ['/admin/proposal-requests', '/admin/applications', '/admin/partner-applications'],
  },
];

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  isOpen,
  onClose,
}) => {
  const pathname = usePathname();
  const { isDarkMode, toggleTheme } = useTheme();
  const { user } = useAdminAuth();
  const adminNav = useAdminNav();

  const activeIsOpen = isOpen ?? adminNav.isMobileDrawerOpen;
  const activeOnClose = onClose ?? adminNav.closeMobileDrawer;

  const userRole: AdminRole = user?.role || 'superadmin';

  // Role-based navigation filtering:
  // - editor: Dashboard and Manage Projects only
  // - superadmin: Full navigation including Super Admin Panel
  // - admin: Full navigation excluding Super Admin Panel
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (userRole === 'editor') {
      return item.href === '/admin/dashboard' || item.href === '/admin/projects';
    }
    if (item.href === '/admin/super-panel') {
      return userRole === 'superadmin';
    }
    return true;
  });

  const isItemActive = (href: string) =>
    pathname === href || (href !== '/admin/dashboard' && pathname.startsWith(`${href}/`));

  const visibleGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: visibleNavItems.filter((item) => group.hrefs.includes(item.href)),
  })).filter((group) => group.items.length > 0);

  const activeGroup = visibleGroups.find((group) => group.items.some((item) => isItemActive(item.href)))?.name;
  const [openGroup, setOpenGroup] = React.useState<string | null>(activeGroup || null);

  React.useEffect(() => {
    if (activeGroup) setOpenGroup(activeGroup);
  }, [activeGroup]);

  const renderNavItem = (item: (typeof NAV_ITEMS)[number], nested = false) => {
    const Icon = item.icon;
    const isActive = isItemActive(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={activeOnClose}
        className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-caption font-medium transition-all group ${nested ? 'ml-3' : ''} ${
          isActive
            ? 'bg-space-sparkle text-white font-semibold shadow-xs'
            : isDarkMode
              ? 'text-bright-gray/70 hover:text-white hover:bg-white/5'
              : 'text-vintage-charcoal/70 hover:text-black hover:bg-black/5'
        }`}
      >
        <Icon
          size={18}
          className={`shrink-0 transition-transform group-hover:scale-110 ${
            isActive ? 'text-white' : 'text-space-sparkle'
          }`}
        />
        <div className="flex-1 min-w-0">
          <span className="block truncate">{item.name}</span>
          {item.subtitle && (
            <span className={`block text-micro truncate font-mono ${isActive ? 'text-white/80' : 'opacity-40'}`}>
              {item.subtitle}
            </span>
          )}
        </div>
      </Link>
    );
  };

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col">
      {/* Brand header */}
      <div className="flex shrink-0 items-center justify-between pb-4 border-b border-black/10 dark:border-white/10">
        <Link href="/admin/dashboard" className="group block space-y-1.5" onClick={activeOnClose}>
          <AtbpLogo isDarkMode={isDarkMode} className="h-6 w-auto" />
          <span className="text-micro font-mono uppercase tracking-widest text-space-sparkle block font-medium">
            Admin Dashboard
          </span>
        </Link>

        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle isDarkMode={isDarkMode} onToggle={toggleTheme} className="!w-8 !h-8" />
          {activeOnClose && (
            <button
              onClick={activeOnClose}
              className="p-1.5 opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Close sidebar"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      {/* Navigation is the only scrolling area so the profile stays visible. */}
      <nav aria-label="Admin navigation" className="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain pr-1">
        {visibleNavItems.filter((item) => item.href === '/admin/dashboard').map((item) => renderNavItem(item))}
        {visibleNavItems.filter((item) => item.href === '/admin/calendar').map((item) => renderNavItem(item))}
        {visibleGroups.length > 0 && <div role="separator" aria-label="Content management" className="mx-3 my-3 border-t border-black/10 dark:border-white/10" />}
        {visibleGroups.map((group) => {
          const isExpanded = openGroup === group.name;
          const containsActiveItem = group.items.some((item) => isItemActive(item.href));

          return (
            <section key={group.name} className="space-y-1">
              <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setOpenGroup(isExpanded ? null : group.name)}
                className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-left text-caption font-semibold transition-colors cursor-pointer ${
                  containsActiveItem
                    ? 'text-space-sparkle'
                    : isDarkMode
                      ? 'text-bright-gray/80 hover:bg-white/5 hover:text-white'
                      : 'text-vintage-charcoal/80 hover:bg-black/5 hover:text-black'
                }`}
              >
                <span>{group.name}</span>
                <ChevronDown size={16} className={`shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
              </button>
              {isExpanded && <div className="space-y-1">{group.items.map((item) => renderNavItem(item, true))}</div>}
            </section>
          );
        })}
        {visibleNavItems.filter((item) => item.href === '/admin/super-panel').map((item) => renderNavItem(item))}
      </nav>

      {/* Bottom section: user profile */}
      <div className="mt-4 shrink-0 pt-4 border-t border-black/10 dark:border-white/10">
        {/* User Card */}
        <div
          className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
            isDarkMode
              ? 'bg-vintage-charcoal/60 border-white/10'
              : 'bg-white border-black/10 shadow-xs'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-space-sparkle/20 text-space-sparkle flex items-center justify-center shrink-0">
              <ShieldCheck size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-caption font-semibold truncate leading-none mb-1">
                {user?.name || 'Studio Administrator'}
              </p>
              <p className="text-micro opacity-50 truncate font-mono">
                {user?.email || 'admin@atbp.ph'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:flex flex-col w-64 shrink-0 p-5 border-r h-screen sticky top-0 overflow-hidden transition-colors ${
          isDarkMode
            ? 'bg-vintage-charcoal/95 border-white/10 text-bright-gray'
            : 'bg-white border-black/10 text-vintage-charcoal'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar */}
      <AnimatePresence>
        {activeIsOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs cursor-pointer"
              onClick={activeOnClose}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className={`fixed inset-y-0 left-0 w-72 p-5 z-10 flex flex-col shadow-2xl transition-colors ${
                isDarkMode
                  ? 'bg-vintage-charcoal border-r border-white/10 text-bright-gray'
                  : 'bg-white border-r border-black/10 text-vintage-charcoal'
              }`}
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
