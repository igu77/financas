import type { FinanceState, NotificationSettings } from '../types/finance';
import { getTodaySaoPaulo } from '../utils/format';

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  billReminders: true,
  billDaysBefore: 1,
  morningHour: 9,
  dailyCheckIn: true,
  eveningHour: 20,
  trafficLightAlert: true,
};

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
      notifications: { ...DEFAULT_NOTIFICATION_SETTINGS },
      hapticsEnabled: true,
      aiEnabled: false,
      aiModel: 'gemini-4-hydrogen',
      aiReplyMode: 'texto',
      floatingAssistantButton: true,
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
