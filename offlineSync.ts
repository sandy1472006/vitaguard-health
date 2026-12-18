import { useCallback, useEffect, useRef, useState } from 'react';

export interface OfflineQueueItem {
  id: string;
  kind: 'health_reading' | 'symptom_checkin' | 'medication_ack';
  payload: Record<string, unknown>;
  createdAt: string;
}

const DB_NAME = 'vitaguard_offline_store';
const DB_VERSION = 1;
const QUEUE_STORE = 'pending_queue';
const CACHE_STORE = 'dashboard_cache';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readAllQueueItems(): Promise<OfflineQueueItem[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function putQueueItem(item: OfflineQueueItem): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function removeQueueItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    const store = tx.objectStore(QUEUE_STORE);
    for (const id of ids) store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveCachedDashboardSnapshot(key: string, data: unknown): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      tx.objectStore(CACHE_STORE).put({ key, data, savedAt: new Date().toISOString() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Best-effort offline cache
  }
}

export async function loadCachedDashboardSnapshot<T>(
  key: string,
): Promise<{ data: T; savedAt: string } | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readonly');
      const req = tx.objectStore(CACHE_STORE).get(key);
      req.onsuccess = () =>
        resolve((req.result as { data: T; savedAt: string } | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export function generateClientEventId(prefix = 'vg'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function useOfflineSync(
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>,
  onSynced?: () => void,
) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [pendingItems, setPendingItems] = useState<OfflineQueueItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncingRef = useRef(false);

  const effectiveOnline = isOnline && !simulatedOffline;

  const refreshPending = useCallback(async () => {
    const items = await readAllQueueItems();
    setPendingItems(items);
    return items;
  }, []);

  const flushQueue = useCallback(async () => {
    if (!effectiveOnline || syncingRef.current) return { synced: 0 };
    const items = await readAllQueueItems();
    if (items.length === 0) return { synced: 0 };

    syncingRef.current = true;
    setSyncing(true);
    try {
      const res = await apiFetch('/api/patient/sync', {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      if (!res.ok) return { synced: 0 };
      const json = (await res.json()) as { syncedIds?: string[] };
      const syncedIds = json.syncedIds ?? items.map((i) => i.id);
      await removeQueueItems(syncedIds);
      await refreshPending();
      setLastSyncedAt(new Date().toISOString());
      onSynced?.();
      return { synced: syncedIds.length };
    } catch {
      return { synced: 0 };
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [apiFetch, effectiveOnline, onSynced, refreshPending]);

  useEffect(() => {
    refreshPending();
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshPending]);

  useEffect(() => {
    if (effectiveOnline && pendingItems.length > 0) {
      flushQueue();
    }
  }, [effectiveOnline, pendingItems.length, flushQueue]);

  const enqueueItem = useCallback(
    async (kind: OfflineQueueItem['kind'], payload: Record<string, unknown>) => {
      const id = generateClientEventId(kind);
      const item: OfflineQueueItem = {
        id,
        kind,
        payload: { ...payload, clientObservationId: id, clientEventId: id },
        createdAt: new Date().toISOString(),
      };
      await putQueueItem(item);
      await refreshPending();
      return item;
    },
    [refreshPending],
  );

  return {
    isOnline: effectiveOnline,
    browserOnline: isOnline,
    simulatedOffline,
    setSimulatedOffline,
    pendingItems,
    pendingCount: pendingItems.length,
    syncing,
    lastSyncedAt,
    enqueueItem,
    flushQueue,
    refreshPending,
  };
}
