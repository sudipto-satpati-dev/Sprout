import type { ReactNode } from 'react';
import { OfflineSyncProvider } from '@/components/providers/offline-sync-provider';
import { BottomNav } from '@/components/shared/bottom-nav';
import { PwaInstallPrompt } from '@/components/shared/pwa-install-prompt';
import { QuickAddFab } from '@/components/shared/quick-add-fab';
import { TopBar } from '@/components/shared/top-bar';
import type { UnitSystem } from '@/types';

interface AppShellProps {
  children: ReactNode;
  userContext?: {
    userId: string;
    todayIso: string;
    unitSystem: UnitSystem;
    waterTargetMl: number;
    startWeightKg: number | null;
  } | null;
}

export function AppShell({ children, userContext }: AppShellProps) {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <TopBar userId={userContext?.userId ?? null} />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-28">
        <PwaInstallPrompt />
        {userContext ? (
          <OfflineSyncProvider userId={userContext.userId}>
            {children}
          </OfflineSyncProvider>
        ) : (
          children
        )}
      </main>
      <QuickAddFab userContext={userContext ?? null} />
      <BottomNav />
    </div>
  );
}
