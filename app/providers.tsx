'use client';

import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { GalaSessionProvider } from '@/lib/session';

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: 1, refetchOnWindowFocus: true },
        },
      }),
  );
  return (
    <GalaSessionProvider>
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster position='top-center' richColors />
      </QueryClientProvider>
    </GalaSessionProvider>
  );
}
