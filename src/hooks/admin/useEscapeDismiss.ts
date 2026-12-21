'use client';

import { useEffect, useRef } from 'react';

const openDialogs: symbol[] = [];

/** Dismiss only the most recently opened dialog; let child pop-ups handle Escape first. */
export function useEscapeDismiss(isOpen: boolean, onClose: () => void) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const id = Symbol('admin-dialog');
    openDialogs.push(id);
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || openDialogs.at(-1) !== id) return;
      event.preventDefault();
      close.current();
    };
    window.addEventListener('keydown', dismiss);
    return () => {
      window.removeEventListener('keydown', dismiss);
      const index = openDialogs.indexOf(id);
      if (index !== -1) openDialogs.splice(index, 1);
    };
  }, [isOpen]);
}
