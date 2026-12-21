'use client';

import React from 'react';
import Link from 'next/link';
import { Menu, X, Calendar, FileText } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTheme } from '@/context/ThemeContext';
import { DESKTOP_NAV_QUERY } from '@/lib/navigation/breakpoints';
import { ROUTES } from '@/lib/navigation/routes';
import {
  WORKS_NAV_STRUCTURE,
  getFilteredStudioNav,
  getFilteredContactNav,
} from '@/lib/navigation/nav-data';
import { SitePage } from '@/types';
import { AtbpLogo } from '@/components/global/AtbpLogo';
import { NavItem } from '@/components/global/NavItem';
import { ExpandingButton } from '@/components/primitives/buttons/ExpandingButton';
import { ThemeToggle } from '@/components/global/ThemeToggle';
import { WORKS_CATEGORIES } from '@/lib/dummy-data/works/works';
import { filterCategories } from '@/components/primitives/ProjectTypologiesIcons';

import { useActiveNav } from '@/hooks';

interface HeaderProps {
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  sitePages?: SitePage[];
}

export const Header: React.FC<HeaderProps> = ({
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  sitePages,
}) => {
  const { isDarkMode, toggleTheme } = useTheme();
  const pathname = usePathname();
  const { isWorksActive, isStudioActive, isContactActive, currentCategoryFilter } = useActiveNav();
  const studioNav = React.useMemo(() => getFilteredStudioNav(sitePages), [sitePages]);
  const contactNav = React.useMemo(() => getFilteredContactNav(sitePages), [sitePages]);
  const worksSlug = pathname.startsWith('/works/') ? pathname.split('/')[2] : null;

  const isWorksLanding = pathname === '/works';
  const isStudioLanding = pathname === '/' || pathname === '/studio';
  const isContactLanding = pathname === '/contact';

  const isHeroPage = pathname === '/';
  const isHeaderTransparent = isStudioLanding || isWorksLanding || isContactLanding;

  const isWorksCategory = currentCategoryFilter === 'All' || filterCategories.includes(currentCategoryFilter) || WORKS_CATEGORIES.some(c => c.id === currentCategoryFilter);
  const isSingleProjectPage = pathname.startsWith('/works/') && worksSlug && !isWorksCategory;
  const isContactInfoPage = pathname === ROUTES.contactInfo;
  const hideHeaderCtas = isSingleProjectPage || isContactInfoPage;

  const [, setHeaderHeight] = React.useState(53);
  const headerRef = React.useRef<HTMLElement>(null);

  React.useEffect(() => {
    const updateHeight = () => {
      if (headerRef.current) {
        const height = headerRef.current.getBoundingClientRect().height;
        setHeaderHeight(height);
        document.documentElement.style.setProperty('--header-height', `${height}px`);
      }
    };
    
    updateHeight();
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  React.useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_NAV_QUERY);
    const closeOnDesktop = () => {
      if (desktop.matches) setIsMobileMenuOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [setIsMobileMenuOpen]);

  return (
    <header
      id="main-header"
      ref={headerRef}
      className={`${
        isHeaderTransparent
          ? 'absolute top-0 left-0 w-full z-40 bg-transparent border-b border-transparent text-white'
          : `sticky top-0 z-40 backdrop-blur-md transition-colors border-b duration-300 ${
              isDarkMode
                ? 'bg-vintage-charcoal/90 border-space-sparkle/20 text-bright-gray'
                : 'bg-bright-gray/90 border-space-sparkle/10 text-vintage-charcoal'
            }`
      }`}
    >
      <div 
        className={`mx-auto py-2 flex items-center justify-between transition-all duration-[2400ms] ease-[cubic-bezier(0.16,1,0.3,1)] w-full ${
          isHeroPage ? 'max-w-7xl px-4 sm:px-6' : 'max-w-[100vw] px-4 sm:px-8'
        }`}
      >
        <div className="flex items-center space-x-12 lg:space-x-16">
          <Link href={ROUTES.home} className="flex items-center cursor-pointer select-none">
            <AtbpLogo
              isDarkMode={isDarkMode}
              isHeaderTransparent={isHeaderTransparent}
              className="h-7 w-auto transition-opacity hover:opacity-90"
            />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden desktop-nav:flex items-center space-x-8 text-caption font-light tracking-widest uppercase relative">
            <NavItem
              label="Works"
              translation="Gawâ"
              isActive={isWorksActive}
              isHeaderTransparent={isHeaderTransparent}
              isDarkMode={isDarkMode}
              navGroups={WORKS_NAV_STRUCTURE}
              activeId={currentCategoryFilter}
              minWidthClass="min-w-[70px]"
              href={ROUTES.works}
              getDropdownItemHref={(id) => `${ROUTES.works}/${encodeURIComponent(id)}`}
              accordionDuration={1.8}
            />
            <NavItem
              label="Studio"
              translation="Kamí"
              isActive={isStudioActive}
              isHeaderTransparent={isHeaderTransparent}
              isDarkMode={isDarkMode}
              navGroups={studioNav}
              activeId={pathname}
              href={ROUTES.studio}
              getDropdownItemHref={(id) => id}
            />
            <NavItem
              label="Contact"
              translation="Kumustá"
              isActive={isContactActive}
              isHeaderTransparent={isHeaderTransparent}
              isDarkMode={isDarkMode}
              navGroups={contactNav}
              activeId={pathname}
              minWidthClass="min-w-[80px]"
              href={ROUTES.contact}
              getDropdownItemHref={(id) => id}
            />
          </nav>
        </div>

        {/* Action Area */}
        <div className="flex items-center space-x-2 sm:space-x-2.5 mr-0 pr-0">
          {!hideHeaderCtas && (
            <>
              <ExpandingButton
                title="Schedule a Discovery Session"
                lines={['Schedule a', 'Discovery Session']}
                icon={<Calendar size={18} className="shrink-0" />}
                href={ROUTES.discoverySession}
                isHeaderTransparent={isHeaderTransparent}
                isDarkMode={isDarkMode}
                variant="outline"
                expandedMaxWidthClass="group-hover:max-w-[140px]"
              />

              <ExpandingButton
                title="Request a Proposal"
                lines={['Request a', 'Proposal']}
                icon={<FileText size={18} className="shrink-0" />}
                href={ROUTES.requestForProposal}
                isHeaderTransparent={isHeaderTransparent}
                isDarkMode={isDarkMode}
                variant="outline"
                expandedMaxWidthClass="group-hover:max-w-[120px]"
              />
            </>
          )}

          {/* Theme switcher on mobile view (< md), placed beside mobile drawer button */}
          <div className="md:hidden flex items-center">
            <ThemeToggle
              isDarkMode={isDarkMode}
              onToggle={toggleTheme}
              className={`p-1 ${
                isHeaderTransparent ? '!text-white !border-white/30 hover:!border-white' : ''
              }`}
            />
          </div>

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Toggle mobile navigation menu"
            aria-expanded={isMobileMenuOpen}
            className={`desktop-nav:hidden p-2 cursor-pointer ${isHeaderTransparent ? 'text-white' : 'text-inherit'}`}
          >
            {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
};
