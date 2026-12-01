'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Hook for Sentry or external APM when configured
    console.error('[Zenyme Application Error]', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#262420] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-[#E8E5DF] p-6 text-center space-y-4 shadow-xs">
        <h2 className="text-lg font-bold">Something went wrong</h2>
        <p className="text-xs text-[#7C756A]">
          An unexpected error occurred. Please try refreshing this view.
        </p>
        <button
          type="button"
          onClick={reset}
          className="px-4 py-2 rounded-lg text-xs font-bold bg-[#A49A87] text-[#1C1A17]"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
