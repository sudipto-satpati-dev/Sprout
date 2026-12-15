import type { CachedOfflineFood, QueuedMutation } from './types';

const DB_NAME = 'sprout_offline_v1';
const DB_VERSION = 1;
const STORE_NAME = 'mutations';
const FALLBACK_STORAGE_KEY = 'sprout_offline_queue_fallback_v1';

type QueueListener = () => void;
const listeners = new Set<QueueListener>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeOfflineQueue(listener: QueueListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_user', 'userId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readFallbackQueue(): QueuedMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedMutation[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackQueue(items: QueuedMutation[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export async function listQueuedMutations(userId: string): Promise<QueuedMutation[]> {
  if (!hasIndexedDb()) {
    return readFallbackQueue()
      .filter((m) => m.userId === userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  try {
    const db = await openQueueDb();
    return await new Promise<QueuedMutation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_user');
      const req = index.getAll(IDBKeyRange.only(userId));
      req.onsuccess = () => {
        const rows = (req.result as QueuedMutation[]) ?? [];
        rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(rows);
      };
      req.onerror = () => reject(req.error ?? new Error('Failed to read offline queue'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return readFallbackQueue()
      .filter((m) => m.userId === userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
}

export async function enqueueMutation(mutation: QueuedMutation): Promise<void> {
  if (!hasIndexedDb()) {
    const current = readFallbackQueue().filter((m) => m.id !== mutation.id);
    current.push(mutation);
    writeFallbackQueue(current);
    notifyListeners();
    return;
  }

  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(mutation);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to enqueue offline mutation'));
      };
    });
  } catch {
    const current = readFallbackQueue().filter((m) => m.id !== mutation.id);
    current.push(mutation);
    writeFallbackQueue(current);
  }

  notifyListeners();
}

export async function removeQueuedMutation(id: string): Promise<void> {
  if (!hasIndexedDb()) {
    writeFallbackQueue(readFallbackQueue().filter((m) => m.id !== id));
    notifyListeners();
    return;
  }

  try {
    const db = await openQueueDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to remove queued mutation'));
      };
    });
  } catch {
    writeFallbackQueue(readFallbackQueue().filter((m) => m.id !== id));
  }

  notifyListeners();
}

export async function updateQueuedMutation(mutation: QueuedMutation): Promise<void> {
  await enqueueMutation(mutation);
}

// =====================================================================
// Offline Favorites & Recents Cache (so logging works offline)
// =====================================================================

function getOfflineFoodsKey(userId: string, bucket: 'favorites' | 'recent'): string {
  return `sprout_offline_${bucket}_v1_${userId}`;
}

export function readOfflineCachedFoods(
  userId: string,
  bucket: 'favorites' | 'recent',
): CachedOfflineFood[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getOfflineFoodsKey(userId, bucket));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CachedOfflineFood[]) : [];
  } catch {
    return [];
  }
}

export function writeOfflineCachedFoods(
  userId: string,
  bucket: 'favorites' | 'recent',
  foods: CachedOfflineFood[],
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getOfflineFoodsKey(userId, bucket),
      JSON.stringify(foods.slice(0, 40)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function upsertOfflineCachedFood(
  userId: string,
  bucket: 'favorites' | 'recent',
  food: CachedOfflineFood,
): CachedOfflineFood[] {
  const existing = readOfflineCachedFoods(userId, bucket).filter((f) => f.id !== food.id);
  const next = [food, ...existing].slice(0, 40);
  writeOfflineCachedFoods(userId, bucket, next);
  return next;
}
