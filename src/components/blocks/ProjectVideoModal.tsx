'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

function embedUrl(url: string): string | null {
  const match = url.match(/^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/);
  if (!match || match[2].length !== 11) return null;
  const id = match[2];
  return `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&loop=1&playlist=${id}&controls=1&rel=0`;
}

export function ProjectVideoModal({ url, onClose }: { url: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const appRoot = document.getElementById('app-root');
    const previousInert = appRoot?.inert ?? false;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    if (appRoot) appRoot.inert = true;
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
      if (appRoot) appRoot.inert = previousInert;
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);

  const youtubeUrl = embedUrl(url);

  // Mount outside the page's stacking contexts and overflow containers. The
  // iframe loads at its final size; it never inherits carousel transforms.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Project video"
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/95"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <button
        className="absolute inset-0 h-full w-full cursor-pointer"
        aria-label="Close project video"
        onClick={onClose}
      />
      <div
        className="relative bg-black"
        style={{ width: '90vw', height: 'min(50.625vw, 90dvh)' }}
      >
        {youtubeUrl ? (
          <iframe
            src={youtubeUrl}
            title="Project Video"
            className="absolute inset-0 block border-0"
            style={{ width: '100%', height: '100%' }}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <video
            src={url}
            className="block h-full w-full object-contain pointer-events-auto!"
            autoPlay
            playsInline
            controls
            loop
          />
        )}
      </div>
      <button
        ref={closeRef}
        onClick={onClose}
        aria-label="Close video player"
        className="absolute right-3 top-3 rounded-full bg-black/50 p-3 text-white cursor-pointer"
      >
        <X size={24} />
      </button>
    </div>,
    document.body,
  );
}
