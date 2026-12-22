import type { ChatThread } from '../types/chat';
import { mergeChatThreads } from './syncContract';

const CHAT_STORAGE_KEY = 'horizonte_chat_threads_v1';
const MAX_ACTIVE_THREADS = 40;
const MAX_TOMBSTONES = 40;

/**
 * Decoupled repository for Horizonte IA chat threads.
 * Persisted independently from FinanceState so conversations can be synced
 * alongside financial data without inflating or polluting transaction backups.
 */
export interface ChatRepository {
  loadThreads(): ChatThread[];
  loadActiveThreads(): ChatThread[];
  saveThreads(threads: ChatThread[]): void;
  upsertThread(thread: ChatThread): ChatThread[];
  softDeleteThread(id: string): ChatThread[];
  clearAll(): void;
  exportThreads(): ChatThread[];
  importThreads(incoming: unknown): ChatThread[];
}

function sanitizeThreads(raw: unknown): ChatThread[] {
  if (!Array.isArray(raw)) return [];
  const valid: ChatThread[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Partial<ChatThread>;
    if (typeof t.id !== 'string' || !t.id.trim()) continue;
    if (typeof t.createdAt !== 'string' || typeof t.updatedAt !== 'string') continue;
    valid.push({
      id: t.id,
      title: typeof t.title === 'string' && t.title.trim() ? t.title : 'Conversa',
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
      deletedAt: typeof t.deletedAt === 'string' ? t.deletedAt : undefined,
      messages: Array.isArray(t.messages) ? t.messages : [],
    });
  }
  return valid;
}

function sortByUpdatedDesc(threads: ChatThread[]): ChatThread[] {
  return [...threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function pruneThreads(threads: ChatThread[]): ChatThread[] {
  const sorted = sortByUpdatedDesc(threads);
  const active = sorted.filter((t) => !t.deletedAt).slice(0, MAX_ACTIVE_THREADS);
  const tombstones = sorted.filter((t) => Boolean(t.deletedAt)).slice(0, MAX_TOMBSTONES);
  return sortByUpdatedDesc([...active, ...tombstones]);
}

class LocalStorageChatRepository implements ChatRepository {
  loadThreads(): ChatThread[] {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    try {
      const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
      if (!raw) return [];
      return sortByUpdatedDesc(sanitizeThreads(JSON.parse(raw)));
    } catch {
      return [];
    }
  }

  loadActiveThreads(): ChatThread[] {
    return this.loadThreads().filter((t) => !t.deletedAt);
  }

  saveThreads(threads: ChatThread[]): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const pruned = pruneThreads(threads);
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(pruned));
    } catch {
      // Quota exceeded or restricted storage
    }
  }

  upsertThread(thread: ChatThread): ChatThread[] {
    const existing = this.loadThreads();
    const nowIso = new Date().toISOString();
    const stamped: ChatThread = {
      ...thread,
      updatedAt: thread.updatedAt || nowIso,
    };
    const next = existing.some((t) => t.id === stamped.id)
      ? existing.map((t) => (t.id === stamped.id ? stamped : t))
      : [stamped, ...existing];
    const pruned = pruneThreads(next);
    this.saveThreads(pruned);
    return pruned.filter((t) => !t.deletedAt);
  }

  softDeleteThread(id: string): ChatThread[] {
    const existing = this.loadThreads();
    const nowIso = new Date().toISOString();
    const next = existing.map((t) =>
      t.id === id
        ? {
            ...t,
            deletedAt: nowIso,
            updatedAt: nowIso,
          }
        : t
    );
    const pruned = pruneThreads(next);
    this.saveThreads(pruned);
    return pruned.filter((t) => !t.deletedAt);
  }

  clearAll(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }

  exportThreads(): ChatThread[] {
    return this.loadThreads();
  }

  importThreads(incoming: unknown): ChatThread[] {
    const cleaned = sanitizeThreads(incoming);
    if (cleaned.length === 0) return this.loadActiveThreads();
    const merged = mergeChatThreads(this.loadThreads(), cleaned);
    this.saveThreads(merged);
    return merged.filter((t) => !t.deletedAt);
  }
}

export const chatRepository: ChatRepository = new LocalStorageChatRepository();
