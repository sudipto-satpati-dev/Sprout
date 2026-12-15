'use client';

import { useQueryClient } from '@tanstack/react-query';
import { CloudOff, RefreshCw } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { listQueuedMutations, subscribeOfflineQueue } from '@/lib/offline/queue';
import { flushOfflineQueue } from '@/lib/offline/sync';
import { createClient } from '@/lib/supabase/client';

interface OfflineSyncContextValue {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  syncNow: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue>({
  isOnline: true,
  pendingCount: 0,
  isSyncing: false,
  syncNow: async () => {},
});

export function useOfflineSync(): OfflineSyncContextValue {
  return useContext(OfflineSyncContext);
}

function subscribeOnlineStatus(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

export function OfflineSyncProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    () => true,
  );
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshPendingCount = useCallback(async () => {
    const items = await listQueuedMutations(userId);
    setPendingCount(items.length);
  }, [userId]);

  const syncNow = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      await refreshPendingCount();
      return;
    }

    const current = await listQueuedMutations(userId);
    if (current.length === 0) {
      setPendingCount(0);
      return;
    }

    setIsSyncing(true);
    try {
      const supabase = createClient();
      const result = await flushOfflineQueue(supabase, userId);
      setPendingCount(result.remaining);

      if (result.synced > 0) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['diary', userId] }),
          queryClient.invalidateQueries({ queryKey: ['water', userId] }),
          queryClient.invalidateQueries({ queryKey: ['weight', userId] }),
          queryClient.invalidateQueries({ queryKey: ['workouts', userId] }),
        ]);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [queryClient, refreshPendingCount, userId]);

  useEffect(() => {
    let active = true;
    void listQueuedMutations(userId).then((items) => {
      if (active) setPendingCount(items.length);
    });
    const unsub = subscribeOfflineQueue(() => {
      void listQueuedMutations(userId).then((items) => {
        if (active) setPendingCount(items.length);
      });
    });
    return () => {
      active = false;
      unsub();
    };
  }, [userId]);

  useEffect(() => {
    if (!isOnline) return;
    const timer = window.setTimeout(() => {
      void syncNow();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOnline, syncNow]);

  useEffect(() => {
    function handleResume() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        void syncNow();
      }
    }

    window.addEventListener('focus', handleResume);
    document.addEventListener('visibilitychange', handleResume);
    return () => {
      window.removeEventListener('focus', handleResume);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [syncNow]);

  return (
    <OfflineSyncContext.Provider value={{ isOnline, pendingCount, isSyncing, syncNow }}>
      {!isOnline || pendingCount > 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-3 flex items-center justify-between gap-2 rounded-[14px] border border-border bg-card px-3.5 py-2.5 text-xs font-medium text-foreground ambient-card"
        >
          <div className="flex items-center gap-2 min-w-0">
            {!isOnline ? (
              <CloudOff className="h-4 w-4 shrink-0 text-macro-carbs" strokeWidth={1.9} />
            ) : (
              <RefreshCw
                className={`h-4 w-4 shrink-0 text-brand-text ${isSyncing ? 'animate-spin' : ''}`}
                strokeWidth={1.9}
              />
            )}
            <span className="truncate">
              {!isOnline
                ? pendingCount > 0
                  ? `Offline · ${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'} saved locally`
                  : 'Offline · Favorites & recents ready to log'
                : isSyncing
                  ? `Syncing ${pendingCount} offline ${pendingCount === 1 ? 'change' : 'changes'}...`
                  : `${pendingCount} ${pendingCount === 1 ? 'change' : 'changes'} waiting to sync`}
            </span>
          </div>

          {isOnline && pendingCount > 0 && !isSyncing ? (
            <button
              type="button"
              onClick={() => void syncNow()}
              className="shrink-0 rounded-full bg-primary-soft px-3 py-1 text-[11px] font-semibold text-brand-text hover:bg-emerald/20"
            >
              Sync now
            </button>
          ) : null}
        </div>
      ) : null}
      {children}
    </OfflineSyncContext.Provider>
  );
}
