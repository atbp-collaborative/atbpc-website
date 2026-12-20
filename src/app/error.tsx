'use client';

import { useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { ROUTES } from '@/lib/navigation/routes';

export default function ErrorBoundary({
  error,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { isDarkMode } = useTheme();

  useEffect(() => {
    console.error('[ErrorBoundary caught error]:', error);
  }, [error]);

  return (
    <div
      className={`min-h-[80vh] flex flex-col items-center justify-center px-4 sm:px-8 text-center select-none transition-colors duration-300 ${
        isDarkMode ? 'text-bright-gray' : 'text-vintage-charcoal'
      }`}
    >
      <div className="max-w-md w-full space-y-6">
        <div className="space-y-2">
          <h1 className="text-h1 sm:text-[2.25rem] font-major font-bold tracking-tight lowercase">
            something went off course
          </h1>
          <p className="text-caption sm:text-mini font-light opacity-75 max-w-sm mx-auto leading-relaxed">
            An unexpected error occurred while loading this view. Return to the homepage to continue.
          </p>
          {error.digest && (
            <p className="text-[10px] font-mono opacity-40">
              Digest: {error.digest}
            </p>
          )}
        </div>

        <div className="pt-2 flex justify-center">
          <a href={ROUTES.home} className="inline-flex items-center justify-center rounded-xl bg-space-sparkle px-5 py-2.5 text-caption font-medium text-white transition-colors hover:bg-space-sparkle/85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-space-sparkle">
            Go to Homepage
          </a>
        </div>
      </div>
    </div>
  );
}
