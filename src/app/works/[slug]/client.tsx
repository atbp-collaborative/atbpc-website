'use client';

import React, { useRef, useEffect, useState, useMemo, Suspense } from 'react';
import { motion } from 'motion/react';
import { LayoutGrid, ArrowLeft, ChevronLeft, ChevronRight, MapPin, Play, ArrowUpRight, X } from 'lucide-react';
import { notFound, useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { Project, Member } from '@/types';
import { useTheme } from '@/context/ThemeContext';
import { ROUTES, projectRoute, memberRoute } from '@/lib/navigation/routes';
import { WORKS_CATEGORIES } from '@/lib/dummy-data/works/works';
import { filterCategories, categoryNavItems, getFilterIcon } from '@/components/primitives/ProjectTypologiesIcons';
import { sortProjectsCanonically } from '@/lib/projects/project-helpers';
import { useCarouselScroll } from '@/hooks/useCarouselScroll';

import { Button } from '@/components/primitives/buttons/Button';
import { ExpandingButton } from '@/components/primitives/buttons/ExpandingButton';
import { Accordion } from '@/components/primitives/Accordion';
import { BreadcrumbButton } from '@/components/primitives/buttons/BreadcrumbButton';
import { ImageWithFade } from '@/components/primitives/ImageWithFade';
import { DEFAULT_SHIMMER_BLUR_DATA_URL } from '@/lib/images/image-placeholders';
import { isUnsplashUrl, unsplashLoader } from '@/lib/imageLoaders';
import { ProjectVideoModal } from '@/components/blocks/ProjectVideoModal';
import { ProjectCard } from '@/components/blocks/ProjectCard';
import { PROJECT_PLACEHOLDER_IMAGE } from '@/lib/projects/project-constants';

interface ProjectDetailProps {
  project: Project;
  members: Member[];
}

function ProjectDetailContent({
  project,
  members,
}: ProjectDetailProps) {
  const { isDarkMode } = useTheme();
  const router = useRouter();
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  const filterName = project.subcategory || project.mainCategory || project.category || 'All Works';
  const isAllWorks = filterName === 'All' || filterName === 'All Works' || filterName === 'works';
  const backLabel = isAllWorks ? 'Back to all works' : `Back to ${filterName}`;

  const contributors = useMemo(() => {
    return members.filter((member) =>
      member.involvement.some((inv) => inv.projectId === project.id)
    );
  }, [project.id, members]);

  const mediaItems = useMemo(() => {
    const items: Array<{ type: 'image' | 'video'; url: string; duration?: string }> = [];
    const images = project.images?.length ? project.images : [PROJECT_PLACEHOLDER_IMAGE];
    images.forEach((img) => {
      items.push({ type: 'image', url: img });
    });
    if (project.video) {
      items.push({ type: 'video', url: project.video, duration: '0:07' });
    }
    return items;
  }, [project.video, project.images]);

  // Older projects may predate the orientation column. Use the browser's
  // decoded dimensions for any image whose orientation hasn't been saved.
  const [detectedPortraits, setDetectedPortraits] = useState<Set<string>>(() => new Set());
  const continuous = project.images?.some(url =>
    project.imageOrientations?.[url] === 'portrait' ||
    (!project.imageOrientations?.[url] && detectedPortraits.has(url))
  ) ?? false;
  useEffect(() => {
    setCurrentSlideIndex(0);
    if (carouselRef.current) {
      carouselRef.current.scrollTo({ left: 0 });
    }
  }, [project.id]);

  // Auto-scroll image/video carousel every 5 seconds (stops at the last image / penultimate item if there's a video)
  useEffect(() => {
    if (continuous) return;
    const hasVideo = mediaItems.some(item => item.type === 'video');
    const lastImageIndex = hasVideo ? mediaItems.length - 2 : mediaItems.length - 1;

    if (currentSlideIndex >= lastImageIndex || mediaItems[currentSlideIndex]?.type === 'video') {
      return;
    }

    const timer = setInterval(() => {
      if (carouselRef.current) {
        const nextIndex = currentSlideIndex + 1;
        const slide = carouselRef.current.children[nextIndex] as HTMLElement;
        if (slide) {
          carouselRef.current.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
        }
      }
    }, 5000);

    return () => clearInterval(timer);
  }, [currentSlideIndex, mediaItems, continuous]);

  const [isVideoExpanded, setIsVideoExpanded] = useState<boolean>(false);

  const exitExpandedVideo = () => {
    setIsVideoExpanded(false);
  };

  const handleScroll = () => {
    const track = carouselRef.current;
    if (!track || isVideoExpanded) return;
    const slides = Array.from(track.children) as HTMLElement[];
    const maxLeft = track.scrollWidth - track.clientWidth;
    let index = 0;
    if (maxLeft > 0 && track.scrollLeft >= maxLeft - 1) {
      index = slides.length - 1;
    } else {
      for (let i = 1; i < slides.length; i++) {
        if (track.scrollLeft < (slides[i - 1].offsetLeft + slides[i].offsetLeft) / 2) break;
        index = i;
      }
    }
    setCurrentSlideIndex(index);
  };

  useEffect(() => {
    setIsVideoExpanded(mediaItems[currentSlideIndex]?.type === 'video');
  }, [currentSlideIndex, mediaItems]);

  const goToSlide = (index: number) => {
    const track = carouselRef.current;
    const slide = track?.children[index] as HTMLElement | undefined;
    if (!track || !slide) return;
    const isVideo = mediaItems[index]?.type === 'video';
    setCurrentSlideIndex(index);
    setIsVideoExpanded(isVideo);
    track.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
  };

  const nextSlide = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    goToSlide((currentSlideIndex + 1) % mediaItems.length);
  };

  const prevSlide = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const track = carouselRef.current;
    if (!track || currentSlideIndex === 0) return;
    let previous = currentSlideIndex - 1;
    // Multiple trailing portraits can already be visible at the right edge.
    while (continuous && previous > 0 && (track.children[previous] as HTMLElement).offsetLeft >= track.scrollLeft - 1) {
      previous--;
    }
    goToSlide(previous);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        prevSlide();
      } else if (e.key === 'ArrowRight') {
        nextSlide();
      } else if (e.key === 'Escape' && isVideoExpanded) {
        exitExpandedVideo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentSlideIndex, isVideoExpanded]);

  const renderProjectSpecs = () => (
    <div className="flex flex-col space-y-4">
      {project.specs.area && (
        <div>
          <span className="opacity-50 block uppercase text-caption font-semibold tracking-wider mb-1">Floor Area</span>
          <span className="font-medium text-mini">{project.specs.area}</span>
        </div>
      )}
      <div>
        <span className="opacity-50 block uppercase text-caption font-semibold tracking-wider mb-1">Contract Type</span>
        <span className="font-medium text-mini block capitalize">{project.specs.scope}</span>
      </div>
      {project.specs.materials && (
        <div>
          <span className="opacity-50 block uppercase text-caption font-semibold tracking-wider mb-1">Featured Materials</span>
          <div className="flex flex-wrap gap-1.5 mt-1">
            {project.specs.materials.map((m, i) => (
              <span key={i} className={`px-2 py-0.5 rounded-none text-micro font-sans ${
                isDarkMode ? 'bg-space-sparkle/10 text-bright-gray' : 'bg-space-sparkle/5 text-vintage-charcoal'
              }`}>
                {m}
              </span>
            ))}
          </div>
        </div>
      )}
      {contributors.length > 0 && (
        <div className="pt-0.5">
          <span className="opacity-50 block uppercase text-caption font-semibold tracking-wider mb-1.5">Project Contributors</span>
          <ul className="space-y-1.5">
            {contributors.map((member) => (
              <li key={member.id} className="flex items-start space-x-2 font-light opacity-90">
                <span className="text-space-sparkle font-semibold mt-0.5">•</span>
                <Link
                  href={`${memberRoute(member.id)}?from=project`}
                  className={`text-left hover:text-space-sparkle hover:underline transition-all focus:outline-none cursor-pointer flex items-center gap-1 font-medium ${
                    isDarkMode ? "text-bright-gray/90" : "text-vintage-charcoal/90"
                  }`}
                >
                  <span>{member.name.replace(/,\s*$/, '')}</span>
                  <ArrowUpRight size={12} className="opacity-65 text-space-sparkle shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );

  return (
    <div 
      id={`project-detail-${project.id}`}
      className="w-full mx-auto px-4 sm:px-8 py-2 select-none flex flex-col lg:flex-1 lg:min-h-0 h-auto lg:h-full justify-start overflow-y-auto lg:overflow-hidden"
    >
      {isVideoExpanded && project.video && (
        <ProjectVideoModal url={project.video} onClose={exitExpandedVideo} />
      )}
      <BreadcrumbButton
        label={backLabel}
        className="mt-6 sm:mt-8 mb-4 sm:mb-5"
        onClick={() => {
          if (isAllWorks) {
            router.push('/works');
          } else {
            router.push(`/works/${encodeURIComponent(filterName)}`);
          }
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,min(41.6667%,32rem))_minmax(0,1fr)] gap-6 lg:flex-1 lg:min-h-0 pb-1 lg:overflow-hidden">
        
        {/* Carousel & CTA Container */}
        <div className="min-w-0 lg:order-2 flex flex-col justify-start lg:h-full lg:min-h-0 space-y-3 lg:overflow-hidden">
          
          <div className="space-y-3 w-full relative lg:flex-1 lg:min-h-0 flex flex-col justify-start lg:overflow-hidden">
            
            <div className="relative aspect-video w-full max-h-full">
              <div className="absolute inset-0 overflow-hidden bg-space-sparkle/10 rounded-lg group/carousel cursor-default">
                  <div className="relative w-full h-full overflow-hidden bg-space-sparkle/5">
                    <div 
                      ref={carouselRef}
                      className={`relative no-scrollbar w-full h-full ${continuous ? 'flex gap-[5px]' : 'grid grid-flow-col auto-cols-[100%]'} ${!continuous ? 'snap-x snap-mandatory' : ''} overflow-x-auto`}
                      onScroll={handleScroll}
                    >
                      {mediaItems.map((item, idx) => (
                        <div key={idx} className={`flex-none min-w-0 h-full relative ${continuous && item.type === 'image' ? 'w-auto' : 'w-full snap-center'}`}>
                          {item.type === 'video' ? (
                            <div className="relative w-full h-full bg-black">
                              <button
                                className="flex h-full w-full items-center justify-center gap-2 text-white cursor-pointer"
                                onClick={() => setIsVideoExpanded(true)}
                                aria-label="Play project video"
                              >
                                <Play size={28} /> Watch video
                              </button>
                            </div>
                          ) : (
                            <Image
                              src={item.url}
                              alt={`${project.title} slide ${idx + 1}`}
                              {...(continuous ? { width: 1024, height: 768 } : { fill: true })}
                              loading={!continuous && !project.imageOrientations?.[item.url] ? 'eager' : undefined}
                              onLoad={({ currentTarget }) => {
                                if (!continuous && !project.imageOrientations?.[item.url] && currentTarget.naturalHeight > currentTarget.naturalWidth) {
                                  setDetectedPortraits(previous => new Set(previous).add(item.url));
                                }
                              }}
                              sizes="(min-width: 1024px) 58vw, 100vw"
                              loader={isUnsplashUrl(item.url) ? unsplashLoader : undefined}
                              className={continuous ? 'block h-full w-auto max-w-none pointer-events-none' : 'object-cover pointer-events-none'}
                              draggable={false}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                  
                  {/* Left/Right Buttons */}
                  {!isVideoExpanded && currentSlideIndex !== 0 && (
                  <button 
                    aria-label="Previous project image"
                    onClick={prevSlide}
                    className="absolute left-4 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 text-white hover:bg-black/70 transition-all md:opacity-0 md:group-hover/carousel:opacity-100 opacity-100 cursor-pointer z-10"
                  >
                    <ChevronLeft size={20} />
                  </button>
                )}
                {!isVideoExpanded && (() => {
                  const hasVideo = mediaItems.some(item => item.type === 'video');
                  const isLastImageBeforeVideo = hasVideo && currentSlideIndex === mediaItems.length - 2;

                  if (isLastImageBeforeVideo) {
                    return (
                      <ExpandingButton onClick={nextSlide} layout="collapse" variant="custom" text="Watch Video" icon={<Play size={16} fill="currentColor" className="flex-shrink-0" />} expandedMaxWidthClass="max-w-[100px]" className="absolute right-4 top-1/2 -translate-y-1/2 bg-black/40 text-white hover:bg-black/70 shadow-lg z-10 animate-pulse hover:animate-none" />
                    );
                  }

                  return (
                    <button 
                      aria-label="Next project slide"
                      onClick={nextSlide}
                      className="absolute right-4 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/40 text-white hover:bg-black/70 transition-all md:opacity-0 md:group-hover/carousel:opacity-100 opacity-100 cursor-pointer z-10"
                    >
                      <ChevronRight size={20} />
                    </button>
                  );
                })()}

                {/* Slider Bullets */}
                <div className="absolute bottom-3 left-0 w-full flex justify-center items-center px-2 z-20 pointer-events-none">
                  <div className="flex items-center space-x-2 pointer-events-auto">
                    {mediaItems.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => goToSlide(idx)}
                        className={`w-2 h-2 rounded-full transition-all cursor-pointer ${
                          currentSlideIndex === idx 
                            ? 'bg-space-sparkle scale-125' 
                            : 'bg-space-sparkle/30 hover:bg-space-sparkle/60'
                        }`}
                        aria-label={`Go to slide ${idx + 1}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column CTA (LG/XL only) */}
          <div className={`hidden lg:flex flex-col justify-start gap-3 w-full shrink-0 border-t border-space-sparkle/10 pt-4 pb-1 ${isDarkMode ? 'bg-vintage-charcoal' : 'bg-bright-gray'}`}>
            <span className="font-sans text-caption font-semibold tracking-tight opacity-80 uppercase text-left">Inspired by this project?</span>
            <div className="flex flex-col sm:flex-row gap-3 w-full">
              <Button
                type="filled"
                label="Schedule discovery"
                href={ROUTES.discoverySession}
                className="rounded-xl! font-medium py-2 text-mini flex-1"
              />
              <Button
                type="filled"
                label="Request proposal"
                href={ROUTES.requestForProposal}
                className="rounded-xl! font-medium py-2 text-mini flex-1"
              />
            </div>
          </div>
        </div>

        {/* High-End Architectural Writeup & Specs */}
        <div 
          className="min-w-0 lg:order-1 flex flex-col justify-start lg:h-full lg:min-h-0 py-0.5 lg:overflow-y-auto no-scrollbar lg:relative"
        >
          {/* Sticky Header */}
          <div className={`lg:sticky lg:top-0 lg:z-10 pb-3 flex flex-col shrink-0 ${isDarkMode ? 'bg-vintage-charcoal' : 'bg-bright-gray'}`}>
            <h1 className="font-sans text-h2 sm:text-h1 font-bold tracking-tight shrink-0">
              {project.title}
            </h1>

            <div className="flex items-center space-x-2 text-mini font-sans opacity-60 shrink-0 mt-1">
              <MapPin size={12} />
              <span>{project.location}</span>
            </div>
          </div>

          {/* Main Content Area (Writeup & Specs) */}
          <div className="flex flex-col gap-6 w-full lg:min-h-0 overflow-visible mt-2 mb-4">
            {/* Writeup */}
            <div className="w-full shrink-0">
              <p className="text-caption sm:text-body leading-relaxed font-light opacity-90 whitespace-pre-line text-justify">
                {project.fullWriteup}
              </p>
            </div>

            {/* Specs / Overview */}
            <div className="w-full shrink-0">
              <Accordion 
                title="Project Overview" 
                isDarkMode={isDarkMode} 
                size="sm" 
                defaultOpen={false}
                autoOpenOn1440={true}
              >
                <div className="pb-2 pt-1 text-mini pl-[5px]">
                  {renderProjectSpecs()}
                </div>
              </Accordion>
            </div>
          </div>

          {/* Mobile CTA (shown only on mobile < 1024px) */}
          <div className={`flex lg:hidden flex-col justify-start gap-3 w-full shrink-0 border-t border-space-sparkle/10 pt-4 pb-1 ${isDarkMode ? 'bg-vintage-charcoal' : 'bg-bright-gray'}`}>
            <span className="font-sans text-caption font-semibold tracking-tight opacity-80 uppercase text-center">Inspired by this project?</span>
            <div className="flex flex-col sm:flex-row gap-3 w-full">
              <Button
                type="filled"
                label="Schedule discovery"
                href={ROUTES.discoverySession}
                className="rounded-xl! font-medium py-2 text-mini flex-1"
              />
              <Button
                type="filled"
                label="Request proposal"
                href={ROUTES.requestForProposal}
                className="rounded-xl! font-medium py-2 text-mini flex-1"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Page CTA (Tablet only: md to lg) - Now hidden as tablet stacks like mobile */}
      <div className={`hidden flex-row justify-between items-center w-full shrink-0 border-t border-space-sparkle/10 pt-4 pb-1 mt-auto gap-4 ${isDarkMode ? 'bg-vintage-charcoal' : 'bg-bright-gray'}`}>
        <span className="font-sans text-caption font-semibold tracking-tight opacity-80 uppercase shrink-0">Inspired by this project?</span>
        <div className="flex flex-row gap-3 min-w-[300px] w-auto">
          <Button
            type="filled"
            label="Schedule discovery"
            href={ROUTES.discoverySession}
            className="rounded-xl! font-medium py-2 text-mini flex-1"
          />
          <Button
            type="filled"
            label="Request proposal"
            href={ROUTES.requestForProposal}
            className="rounded-xl! font-medium py-2 text-mini flex-1"
          />
        </div>
      </div>
    </div>
  );
}

const ProjectDetail: React.FC<ProjectDetailProps> = (props) => {
  return (
    <Suspense fallback={null}>
      <ProjectDetailContent {...props} />
    </Suspense>
  );
};

interface WorksSlugClientProps {
  slug: string;
  initialProject?: Project | null;
  initialMembers?: Member[];
  initialProjects?: Project[];
}

export default function WorksSlugClient({
  slug,
  initialProject = null,
  initialMembers = [],
  initialProjects = [],
}: WorksSlugClientProps) {
  const router = useRouter();
  const { isDarkMode } = useTheme();

  // Server-provided empty lists are valid; they must render the invitation
  // rather than trigger repeated client fetches or a perpetual loading state.
  const projects = initialProjects;
  const members = initialMembers;
  const project = initialProject;
  const projectFilter = decodeURIComponent(slug) || 'All';
  const setProjectFilter = (filter: string) => {
    if (filter === 'All') {
      router.push(`${ROUTES.works}/All`);
    } else {
      router.push(`${ROUTES.works}/${encodeURIComponent(filter)}`);
    }
  };

  const filteredProjects = useMemo(() => {
    const list = projectFilter === 'All'
      ? projects
      : projects.filter(p =>
          p.category === projectFilter ||
          p.mainCategory === projectFilter ||
          p.subcategory === projectFilter
        );
    return sortProjectsCanonically(list);
  }, [projects, projectFilter]);

  const { carouselRef, canScrollPrev, canScrollNext, dragHandlers, handleScroll } = useCarouselScroll<HTMLDivElement>({
    resetKey: projectFilter,
  });

  if (project) {
    return <ProjectDetail key={project.id} project={project} members={members} />;
  }

  // Check if valid category
  const isValidCategory = filterCategories.includes(projectFilter) || WORKS_CATEGORIES.some(c => c.id === projectFilter);
  if (!isValidCategory && projectFilter !== 'All') {
    notFound();
  }

  const activeMainCard = WORKS_CATEGORIES.find(card => 
    card.id === projectFilter || card.subcategories.some(sub => sub.id === projectFilter)
  );

  const hasProjects = (category: string) => projects.some(project =>
    project.category === category || project.mainCategory === category || project.subcategory === category);
  const displayFilterCategories = (activeMainCard
    ? ['All', ...activeMainCard.subcategories.map(sub => sub.id)]
    : ['All', ...filterCategories]).filter(category => category === 'All' || hasProjects(category));
  const displayCategoryNavItems = categoryNavItems.filter(category => hasProjects(category.id));
  const isAllFilter = projectFilter === 'All' || projectFilter === activeMainCard?.id;

  return (
    <div 
      className="w-full mx-auto px-4 sm:px-8 select-none flex flex-col flex-1 min-h-0 h-full py-2 sm:py-3 overflow-hidden justify-between space-y-3"
    >
      <div className="flex-1 flex flex-col min-h-0 h-full justify-between space-y-3 sm:space-y-4 w-full overflow-hidden">
        {/* Top Area: Page Title & Subtext in ONE LINE (Aligned Left) + Homepage Carousel Dots */}
        <div className="shrink-0 pb-2 border-b border-space-sparkle/10 flex flex-row items-center justify-between w-full gap-4 overflow-hidden">
          {/* Page Title & Subtext stacked on mobile/tablet, inline on desktop */}
          <div className="flex flex-col lg:flex-row lg:items-baseline gap-y-1 lg:gap-x-3.5 min-w-0 flex-1 text-left">
            <h2 className="font-sans text-h2 sm:text-h1 font-semibold tracking-tight lowercase shrink-0 leading-none">
              {activeMainCard ? activeMainCard.title : projectFilter === 'All' ? 'works' : projectFilter.toLowerCase()}
            </h2>
            {/* Desktop tagline */}
            <span className="hidden lg:inline text-caption lg:text-body font-light opacity-80 italic leading-none tracking-wide truncate">
              {activeMainCard ? activeMainCard.tagline : 'a collection of our work'}
            </span>
            {/* Mobile selected Typology */}
            <span className="inline lg:hidden text-caption font-light opacity-80 italic leading-none tracking-wide truncate">
              {projectFilter === 'All' || (activeMainCard && projectFilter === activeMainCard.id)
                ? (activeMainCard ? activeMainCard.tagline : 'a collection of our work')
                : projectFilter}
            </span>
          </div>

          {/* Right: Category Quick-Jump Navigation Tabs */}
          <div className="flex flex-nowrap items-center justify-end gap-1.5 sm:gap-2 shrink-0 self-start md:self-auto overflow-x-auto no-scrollbar max-w-[50%] md:max-w-full">
            {displayCategoryNavItems.map((cat) => {
              const isCatActive = cat.id === 'All' ? projectFilter === 'All' : activeMainCard?.id === cat.id;
              return (
                <motion.button
                  layout
                  key={cat.id}
                  aria-label={cat.id === 'All' ? 'View all works' : `View ${cat.title} works`}
                  aria-pressed={isCatActive}
                  onClick={() => setProjectFilter(cat.id)}
                  className={`group relative h-8 sm:h-9 min-w-[34px] sm:min-w-[36px] rounded-full overflow-hidden transition-all duration-300 px-2.5 sm:px-3 flex items-center justify-center shrink-0 cursor-pointer ${
                    isCatActive
                      ? isDarkMode ? 'bg-white text-vintage-charcoal font-bold' : 'bg-vintage-charcoal text-white font-bold'
                      : isDarkMode ? 'text-bright-gray/60 hover:text-white hover:bg-white/10' : 'text-vintage-charcoal/60 hover:text-vintage-charcoal hover:bg-black/5'
                  }`}
                >
                  <div className="flex items-center justify-center">
                     <span className={`transition-all duration-300 ease-out overflow-hidden whitespace-nowrap font-sans text-mini sm:text-caption tracking-wider lowercase font-semibold ${
                      isCatActive 
                        ? 'max-w-0 md:max-w-[120px] opacity-0 md:opacity-100 mr-0 md:mr-1.5' 
                        : 'max-w-0 md:group-hover:max-w-[120px] opacity-0 md:group-hover:opacity-100 md:group-hover:mr-1.5'
                    }`}>
                      {cat.title}
                    </span>
                    <span className="shrink-0 flex items-center justify-center">
                      {cat.icon}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>

          {/* Typology Category (Sticky on mobile) */}
          <div className={`sticky top-[48px] md:top-auto md:relative z-20 flex flex-row items-center justify-between gap-2.5 pt-2 pb-2 md:pb-0 shrink-0 w-full overflow-hidden ${
            isDarkMode ? 'bg-vintage-charcoal md:bg-transparent' : 'bg-bright-gray md:bg-transparent'
          }`}>
            {/* Left: Filter Icons array */}
            <div className="flex flex-row flex-nowrap items-center justify-start gap-1.5 sm:gap-2 text-caption font-medium uppercase tracking-wider overflow-x-auto no-scrollbar max-w-full">
              {displayFilterCategories.map(category => {
                const isSelected = category === 'All'
                  ? (projectFilter === 'All' || (activeMainCard && projectFilter === activeMainCard.id))
                  : projectFilter === category;
                return (
                  <motion.button
                    layout
                    key={category}
                    aria-label={`Filter: ${category}`}
                    aria-pressed={Boolean(isSelected)}
                    onClick={() => {
                      if (category === 'All') {
                        if (activeMainCard && projectFilter === activeMainCard.id) {
                          // Already on the main category "All" view, do nothing.
                          return;
                        } else if (activeMainCard) {
                          setProjectFilter(activeMainCard.id);
                        } else {
                          // We are at the global level and 'All' is clicked, do nothing.
                          return;
                        }
                      } else {
                        setProjectFilter(category);
                      }
                    }}
                    className={`group relative h-8 sm:h-9 min-w-[34px] sm:min-w-[36px] rounded-full overflow-hidden transition-all duration-300 px-2.5 sm:px-3 flex items-center justify-center shrink-0 cursor-pointer ${
                      isSelected
                        ? isDarkMode
                          ? 'bg-space-sparkle/30 text-white font-bold border border-white/30'
                          : 'bg-space-sparkle/15 text-space-sparkle font-bold border border-space-sparkle/30'
                        : isDarkMode
                          ? 'text-bright-gray/60 hover:text-white hover:bg-white/5 border border-white/10'
                          : 'text-space-sparkle/60 hover:text-space-sparkle hover:bg-black/5 border border-space-sparkle/15'
                    }`}
                  >
                    <div className="flex items-center justify-center">
                      <span className="shrink-0 flex items-center justify-center">
                        {getFilterIcon(category)}
                      </span>
                      <span className={`transition-all duration-300 ease-out overflow-hidden whitespace-nowrap font-sans text-mini sm:text-caption tracking-wider lowercase font-semibold ${
                        isSelected 
                          ? 'max-w-0 md:max-w-[200px] opacity-0 md:opacity-100 ml-0 md:ml-1.5' 
                          : 'max-w-0 md:group-hover:max-w-[200px] opacity-0 md:group-hover:opacity-100 md:group-hover:ml-1.5'
                      }`}>
                        {category.toLowerCase()}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>

            {/* Two small arrow buttons for carousel navigation */}
            {filteredProjects.length >= 4 && (
              <div className="hidden md:flex tablet-portrait:hidden! items-center space-x-1.5 sm:space-x-2 shrink-0">
                <button
                  onClick={() => handleScroll('left')}
                  disabled={!canScrollPrev}
                  aria-label="Previous Projects"
                  className={`p-1.5 sm:p-2 rounded-full transition-all duration-300 cursor-pointer ${
                    !canScrollPrev ? 'opacity-30 cursor-not-allowed' : ''
                  } ${
                    isDarkMode
                      ? 'bg-white/10 text-white hover:bg-white/25 border border-white/15'
                      : 'bg-black/5 text-vintage-charcoal hover:bg-black/15 border border-space-sparkle/15'
                  }`}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  onClick={() => handleScroll('right')}
                  disabled={!canScrollNext}
                  aria-label="Next Projects"
                  className={`p-1.5 sm:p-2 rounded-full transition-all duration-300 cursor-pointer ${
                    !canScrollNext ? 'opacity-30 cursor-not-allowed' : ''
                  } ${
                    isDarkMode
                      ? 'bg-white/10 text-white hover:bg-white/25 border border-white/15'
                      : 'bg-black/5 text-vintage-charcoal hover:bg-black/15 border border-space-sparkle/15'
                  }`}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>

          <div className="relative w-full flex-1 min-h-0 flex flex-col items-center group/carousel">
            {filteredProjects.length === 0 ? (
              isAllFilter ? <div className="w-full flex-1 overflow-y-auto flex items-center justify-center py-6 sm:py-10">
                <div className="w-full max-w-3xl rounded-2xl border border-space-sparkle/20 bg-space-sparkle/5 px-5 py-8 sm:p-12 text-center">
                  <h3 className="font-major text-h2 sm:text-h1 font-semibold tracking-tight">Your project could be the first story we tell here.</h3>
                  <p className="max-w-xl mx-auto mt-4 text-caption sm:text-body font-light opacity-80 leading-relaxed">Every great space begins with an idea. Share yours with us, and let’s turn a blank canvas into a place that’s unmistakably you.</p>
                  <div className="mt-7 flex flex-col sm:flex-row items-stretch justify-center gap-3">
                    <Button type="filled" label="Schedule a Discovery Session" href={ROUTES.discoverySession} className="rounded-xl! whitespace-normal! text-center px-5 py-3" />
                    <Button type="filled" label="Request a Proposal" href={ROUTES.requestForProposal} className="rounded-xl! whitespace-normal! text-center px-5 py-3" />
                  </div>
                </div>
              </div> :
              <div className="w-full text-center py-12 opacity-60 text-caption sm:text-body font-light">
                No projects found in this category.
              </div>
            ) : (
              <div
                ref={carouselRef}
                {...dragHandlers}
                className="w-full h-full overflow-y-auto md:overflow-y-hidden md:overflow-x-auto tablet-portrait:overflow-y-auto! tablet-portrait:overflow-x-hidden! no-scrollbar overscroll-x-contain flex flex-col md:flex-row tablet-portrait:flex-col! gap-[2px] items-stretch py-1 cursor-grab active:cursor-grabbing"
                style={{
                  '--max-items-desktop': Math.min(filteredProjects.length, 4.5),
                  '--max-items-tablet': Math.min(filteredProjects.length, 3.5),
                } as React.CSSProperties}
              >
                {filteredProjects.map((project, idx) => (
                  <ProjectCard
                    priority={idx < 3}
                    key={project.id}
                    project={project}
                    totalProjects={filteredProjects.length}
                    isDarkMode={isDarkMode}
                    onClick={() => {
                      router.push(projectRoute(project.slug || project.id));
                    }}
                  />
                ))}
              </div>
            )}
          </div>


        </div>
    </div>
  );
}









