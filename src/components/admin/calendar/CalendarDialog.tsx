'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function CalendarDialog({ title, onClose, children, busy = false, wide = false }: { title: string; onClose: () => void; children: ReactNode; busy?: boolean; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
    return () => { dialog.close(); document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  return <dialog ref={ref} aria-labelledby={titleId} aria-busy={busy} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className={`fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] ${wide ? 'max-w-5xl' : 'max-w-2xl'} overflow-y-auto rounded-2xl border border-black/10 bg-white p-5 text-vintage-charcoal shadow-2xl backdrop:bg-black/60 dark:border-white/10 dark:bg-vintage-charcoal dark:text-bright-gray sm:p-7`}>
    <div className="sticky -top-5 z-20 -mx-5 -mt-5 mb-6 flex items-center justify-between gap-4 bg-white px-5 py-5 dark:bg-vintage-charcoal sm:-top-7 sm:-mx-7 sm:-mt-7 sm:px-7"><h2 id={titleId} className="text-h2 font-major font-bold">{title}</h2><button type="button" disabled={busy} onClick={onClose} aria-label="Close dialog" className="rounded-lg p-2 hover:bg-space-sparkle/10 disabled:opacity-40 cursor-pointer"><X size={20} /></button></div>
    {children}
  </dialog>;
}
