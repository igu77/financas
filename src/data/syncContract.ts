import type { ChatThread } from '../types/chat';
import type { FinanceState } from '../types/finance';

const DEVICE_ID_STORAGE_KEY = 'horizonte_device_id_v1';

/**
 * Unified cloud sync payload combining financial state and chat history.
 * Security invariant: device-local AI secrets (Gemini API key) are NEVER part of this bundle.
 */
export interface CloudSyncBundle {
  schemaVersion: 1;
  exportedAt: string; // ISO timestamp
  deviceId: string;
  financeState: FinanceState;
  chatThreads: ChatThread[];
}

export interface CloudSyncSession {
  signedIn: boolean;
  userId?: string;
  email?: string;
  lastSyncedAt?: string;
}

/**
 * Provider-agnostic cloud sync contract (e.g. Firebase Firestore, Supabase, or custom backend)
 * prepared for future mobile ↔ desktop synchronization.
 */
export interface CloudSyncProvider {
  isConfigured(): boolean;
  getSession(): Promise<CloudSyncSession>;
  pull(): Promise<CloudSyncBundle | null>;
  push(bundle: CloudSyncBundle): Promise<void>;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 'device_server';
  }
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const nextId = `dev_${randomPart}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Deterministic thread reconciliation for multi-device sync:
 * - Merges by `thread.id`.
 * - Resolves conflicts via last-write-wins on `updatedAt` (ties keep local).
 * - Preserves `deletedAt` tombstones whenever the winning revision is deleted
 *   or when a tombstone is newer than the competing revision.
 */
export function mergeChatThreads(
  local: ChatThread[],
  remote: ChatThread[]
): ChatThread[] {
  const map = new Map<string, ChatThread>();

  for (const thread of local) {
    map.set(thread.id, thread);
  }

  for (const remoteThread of remote) {
    const existing = map.get(remoteThread.id);
    if (!existing) {
      map.set(remoteThread.id, remoteThread);
      continue;
    }

    const localMs = Math.max(
      parseTimestampMs(existing.updatedAt),
      parseTimestampMs(existing.deletedAt)
    );
    const remoteMs = Math.max(
      parseTimestampMs(remoteThread.updatedAt),
      parseTimestampMs(remoteThread.deletedAt)
    );

    if (remoteMs > localMs) {
      map.set(remoteThread.id, remoteThread);
    } else if (remoteMs === localMs) {
      // Same timestamp tie-break: honor deletion tombstone if present on either side, else keep local
      if (remoteThread.deletedAt && !existing.deletedAt) {
        map.set(remoteThread.id, remoteThread);
      } else {
        map.set(remoteThread.id, existing);
      }
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt)
  );
}

/**
 * Compares two FinanceState snapshots by `updatedAt` to select the newest revision.
 * Ties default to `local` to avoid overwriting unsaved local edits.
 */
export function pickLatestFinanceState(
  local: FinanceState,
  remote: FinanceState
): { winner: 'local' | 'remote'; state: FinanceState } {
  const localMs = parseTimestampMs(local.updatedAt);
  const remoteMs = parseTimestampMs(remote.updatedAt);
  if (remoteMs > localMs) {
    return { winner: 'remote', state: remote };
  }
  return { winner: 'local', state: local };
}

export function buildCloudSyncBundle(
  financeState: FinanceState,
  chatThreads: ChatThread[]
): CloudSyncBundle {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    deviceId: getOrCreateDeviceId(),
    financeState,
    chatThreads,
  };
}
