import type { FinanceState } from '../types/finance';
import { createEmptyState, DEFAULT_NOTIFICATION_SETTINGS } from './seed';

const STORAGE_KEY = 'horizonte_saldos_state_v3';

/**
 * Decoupled repository contract so LocalStorage can be swapped
 * seamlessly for Supabase / PostgreSQL cloud sync without touching UI code.
 */
export interface FinanceRepository {
  load(): FinanceState;
  save(state: FinanceState): void;
  reset(): FinanceState;
  exportJSON(state: FinanceState): string;
  importJSON(json: string): FinanceState;
}

function normalizeState(parsed: Partial<FinanceState>, fallback: FinanceState): FinanceState {
  return {
    ...fallback,
    ...parsed,
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    cards: Array.isArray(parsed.cards) ? parsed.cards : [],
    cardPurchases: Array.isArray(parsed.cardPurchases) ? parsed.cardPurchases : [],
    entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    goals: Array.isArray(parsed.goals) ? parsed.goals : [],
    debts: Array.isArray(parsed.debts) ? parsed.debts : [],
    scenarios: Array.isArray(parsed.scenarios) ? parsed.scenarios : [],
    settings: {
      ...fallback.settings,
      ...(parsed.settings ?? {}),
      thresholds: {
        ...fallback.settings.thresholds,
        ...(parsed.settings?.thresholds ?? {}),
      },
      notifications: {
        ...DEFAULT_NOTIFICATION_SETTINGS,
        ...(parsed.settings?.notifications ?? {}),
      },
      hapticsEnabled: parsed.settings?.hapticsEnabled ?? true,
    },
  };
}

class LocalStorageFinanceRepository implements FinanceRepository {
  load(): FinanceState {
    const empty = createEmptyState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw) as Partial<FinanceState>;
      if (!parsed || typeof parsed !== 'object' || !parsed.settings || !Array.isArray(parsed.entries)) {
        return empty;
      }
      return normalizeState(parsed, empty);
    } catch {
      return empty;
    }
  }

  save(state: FinanceState): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Quota exceeded or restricted storage; keep app interactive in memory
    }
  }

  reset(): FinanceState {
    const fresh = createEmptyState();
    this.save(fresh);
    return fresh;
  }

  exportJSON(state: FinanceState): string {
    return JSON.stringify(state, null, 2);
  }

  importJSON(json: string): FinanceState {
    const parsed = JSON.parse(json) as Partial<FinanceState>;
    if (!parsed || !Array.isArray(parsed.entries) || !parsed.settings) {
      throw new Error('Arquivo de backup inválido.');
    }
    const normalized = normalizeState(parsed, createEmptyState());
    this.save(normalized);
    return normalized;
  }
}

export const financeRepository: FinanceRepository = new LocalStorageFinanceRepository();
