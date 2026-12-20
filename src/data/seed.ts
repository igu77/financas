import type { FinanceState } from '../types/finance';
import { getTodaySaoPaulo } from '../utils/format';

/**
 * Clean empty initial state for Horizonte de Saldos.
 * Zero mock entries, tags, cards, goals, debts, or scenarios.
 */
export function createEmptyState(referenceDate?: string): FinanceState {
  const startDate = referenceDate ?? (typeof window !== 'undefined' ? getTodaySaoPaulo() : '2026-01-01');
  return {
    version: 1,
    settings: {
      theme: 'light',
      initialBalance: 0,
      initialBalanceDate: startDate,
      monthlyDailyEstimate: 0,
      idealSavingsPercent: 20,
      emergencyFundMonths: 6,
      cardMode: 'completo',
      privacyMode: false,
      thresholds: {
        dangerDeepLimit: -1000,
        yellowLimit: 0,
        greenLimit: 1000,
        greenDeepLimit: 3000,
      },
    },
    tags: [],
    cards: [],
    cardPurchases: [],
    entries: [],
    goals: [],
    debts: [],
    scenarios: [],
  };
}

export const EMPTY_STATE: FinanceState = createEmptyState('2026-01-01');
