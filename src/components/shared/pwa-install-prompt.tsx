'use client';

import { Download, X } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const emptySubscribe = () => () => {};

function getIsIosSafariSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in window.navigator &&
      Boolean((window.navigator as { standalone?: boolean }).standalone));
  if (isStandalone) return false;

  const ua = window.navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isSafari = /safari/.test(ua) && !/crios|fxios|edgios/.test(ua);
  return isIos && isSafari;
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    null,
  );
  const [dismissed, setDismissed] = useState(false);

  const showIosHint = useSyncExternalStore(
    emptySubscribe,
    getIsIosSafariSnapshot,
    () => false,
  );

  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  if (dismissed || (!deferredPrompt && !showIosHint)) {
    return null;
  }

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  }

  return (
    <div
      role="region"
      aria-label="Install Sprout app"
      className="mb-4 flex items-center justify-between gap-3 rounded-[20px] border border-emerald/30 bg-card p-3.5 ambient-card"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-soft">
          <Download className="h-5 w-5 text-brand-text" strokeWidth={1.75} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Install Sprout</p>
          <p className="text-xs text-muted-foreground">
            {deferredPrompt
              ? 'Add Sprout to your home screen for quick offline access.'
              : 'Tap Share, then "Add to Home Screen" on iOS.'}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {deferredPrompt ? (
          <Button type="button" size="sm" onClick={handleInstallClick}>
            Install
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Dismiss install prompt"
          onClick={() => setDismissed(true)}
          className="text-muted-foreground"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </Button>
      </div>
    </div>
  );
}
