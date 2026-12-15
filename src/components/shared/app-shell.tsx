import type { ReactNode } from 'react';
import { BottomNav } from '@/components/shared/bottom-nav';
import { PwaInstallPrompt } from '@/components/shared/pwa-install-prompt';
import { QuickAddFab } from '@/components/shared/quick-add-fab';
import { TopBar } from '@/components/shared/top-bar';

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      <TopBar />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pt-4 pb-28">
        <PwaInstallPrompt />
        {children}
      </main>
      <QuickAddFab />
      <BottomNav />
    </div>
  );
}
