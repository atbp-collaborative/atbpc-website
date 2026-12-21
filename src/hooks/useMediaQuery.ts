import { useState, useEffect } from 'react';

export function useMediaQuery(query: string): boolean {
  // The first browser render must match the server; read the viewport after
  // hydration so responsive content (including accordion icons) stays in sync.
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const media = window.matchMedia(query);
    setMatches(media.matches);

    const listener = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };

    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [query]);

  return matches;
}
