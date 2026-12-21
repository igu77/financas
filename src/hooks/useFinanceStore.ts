import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { financeRepository } from '../data/repository';
import type {
  AppSettings,
  CardPurchase,
  CreditCard,
  DebtItem,
  EntryOverride,
  EntryStatus,
  FinanceEntry,
  FinanceState,
  GoalItem,
  TagItem,
  WhatIfScenario,
} from '../types/finance';
import {
  addDaysToISO,
  generateId,
  getTodaySaoPaulo,
} from '../utils/format';
import { buildWidgetSnapshot, computeMonthRange } from '../utils/engine';
import {
  buildNotificationSchedule,
  normalizeNotificationSettings,
} from '../utils/notifications';
import {
  cancelNativeNotifications,
  configureNativeStatusBar,
  syncNativeNotifications,
  syncWidgetSnapshotToNative,
  WIDGET_SNAPSHOT_STORAGE_KEY,
} from '../native/widgetBridge';
import { setHapticsEnabled, triggerHaptic } from '../native/haptics';

export interface ToastItem {
  id: string;
  message: string;
  onUndo?: () => void;
}

export function useFinanceStore() {
  const [realState, setRealState] = useState<FinanceState>(() => financeRepository.load());
  // Real-time manual simulation scratchpad on Saldos screen
  const [simMode, setSimMode] = useState(false);
  const [simState, setSimState] = useState<FinanceState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [todayStr, setTodayStr] = useState<string>(() => getTodaySaoPaulo());
  const toastTimerMap = useRef<Map<string, number>>(new Map());

  // Midnight roll-over checker (America/Sao_Paulo)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const nextToday = getTodaySaoPaulo();
      setTodayStr((prev) => (prev !== nextToday ? nextToday : prev));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Sync dark mode class on <html>
  const activeState = simMode && simState ? simState : realState;
  useEffect(() => {
    const root = document.documentElement;
    if (realState.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    void configureNativeStatusBar(realState.settings.theme);
  }, [realState.settings.theme]);

  // Sync native haptics user preference
  useEffect(() => {
    setHapticsEnabled(realState.settings.hapticsEnabled ?? true);
  }, [realState.settings.hapticsEnabled]);

  // Persist real state & expose compact widget snapshot + smart notifications to native Android bridge
  useEffect(() => {
    financeRepository.save(realState);
    try {
      const snap = buildWidgetSnapshot(realState, todayStr);
      const json = JSON.stringify(snap);
      window.localStorage.setItem(WIDGET_SNAPSHOT_STORAGE_KEY, json);
      void syncWidgetSnapshotToNative(json);
    } catch {
      // Ignore storage errors
    }

    try {
      const notifSettings = normalizeNotificationSettings(realState.settings.notifications);
      if (notifSettings.enabled) {
        const schedule = buildNotificationSchedule(realState, todayStr);
        void syncNativeNotifications(schedule);
      } else {
        void cancelNativeNotifications();
      }
    } catch {
      // Ignore notification scheduling errors
    }
  }, [realState, todayStr]);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimerMap.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      toastTimerMap.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, onUndo?: () => void) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, message, onUndo }]);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, 5500);
      toastTimerMap.current.set(id, timer);
    },
    [dismissToast]
  );

  const mutateState = useCallback(
    (updater: (prev: FinanceState) => FinanceState, allowUndo = false, undoMessage = 'Alteração realizada') => {
      if (simMode && simState) {
        setSimState((prev) => (prev ? updater(prev) : prev));
        return;
      }
      setRealState((prev) => {
        const snapshot = allowUndo ? prev : null;
        const next = updater(prev);
        if (snapshot) {
          setTimeout(() => {
            pushToast(undoMessage, () => {
              setRealState(snapshot);
              pushToast('Alteração desfeita.');
            });
          }, 0);
        }
        return next;
      });
    },
    [simMode, simState, pushToast]
  );

  // Simulation Mode controls
  const startSimulation = useCallback(() => {
    setSimState(structuredClone(realState));
    setSimMode(true);
    pushToast('Modo Simulação ativo — alterações são temporárias.');
  }, [realState, pushToast]);

  const discardSimulation = useCallback(() => {
    setSimMode(false);
    setSimState(null);
    pushToast('Simulação descartada.');
  }, [pushToast]);

  const applySimulation = useCallback(() => {
    if (simState) {
      const prev = realState;
      setRealState(structuredClone(simState));
      pushToast('Simulação aplicada aos seus dados reais.', () => {
        setRealState(prev);
      });
    }
    setSimMode(false);
    setSimState(null);
  }, [simState, realState, pushToast]);

  // === Entry CRUD ===
  const addEntry = useCallback(
    (entry: Omit<FinanceEntry, 'id' | 'createdAt'>) => {
      const created: FinanceEntry = {
        ...entry,
        id: generateId('ent'),
        createdAt: todayStr,
      };
      mutateState(
        (prev) => ({ ...prev, entries: [...prev.entries, created] }),
        true,
        `Lançamento "${created.title}" adicionado.`
      );
      triggerHaptic('success');
      return created;
    },
    [mutateState, todayStr]
  );

  const updateEntrySingleOccurrence = useCallback(
    (sourceId: string, occurrenceIndex: number, patch: EntryOverride) => {
      mutateState(
        (prev) => ({
          ...prev,
          entries: prev.entries.map((e) => {
            if (e.id !== sourceId) return e;
            const prevOv = e.overrides?.[occurrenceIndex] ?? {};
            return {
              ...e,
              overrides: {
                ...(e.overrides ?? {}),
                [occurrenceIndex]: { ...prevOv, ...patch },
              },
            };
          }),
        }),
        true,
        'Ocorrência atualizada.'
      );
      triggerHaptic('success');
    },
    [mutateState]
  );

  const updateEntryThisAndFuture = useCallback(
    (
      sourceId: string,
      occurrenceIndex: number,
      originalDate: string,
      updatedFields: Partial<Omit<FinanceEntry, 'id' | 'createdAt' | 'overrides'>>
    ) => {
      mutateState(
        (prev) => {
          const target = prev.entries.find((e) => e.id === sourceId);
          if (!target) return prev;

          // If editing the 1st occurrence (or single non-recurring entry), just update in place
          if (occurrenceIndex <= 1 || target.recurrenceMode === 'unica') {
            return {
              ...prev,
              entries: prev.entries.map((e) =>
                e.id === sourceId ? { ...e, ...updatedFields } : e
              ),
            };
          }

          // Split series: terminate old entry the day before originalDate, create new entry starting here
          const cutoff = addDaysToISO(originalDate, -1);
          const remainingInstallments =
            target.recurrenceMode === 'fixa' && target.totalInstallments
              ? Math.max(1, target.totalInstallments - (occurrenceIndex - 1))
              : undefined;

          const trimmedOld: FinanceEntry = {
            ...target,
            endDate: cutoff,
            recurrenceMode: 'fixa',
            totalInstallments: occurrenceIndex - 1,
          };

          const newSeries: FinanceEntry = {
            ...target,
            ...updatedFields,
            id: generateId('ent'),
            date: updatedFields.date ?? originalDate,
            createdAt: todayStr,
            endDate: undefined,
            overrides: undefined,
            recurrenceMode: updatedFields.recurrenceMode ?? target.recurrenceMode,
            totalInstallments:
              (updatedFields.recurrenceMode ?? target.recurrenceMode) === 'fixa'
                ? updatedFields.totalInstallments ?? remainingInstallments
                : undefined,
          };

          return {
            ...prev,
            entries: prev.entries.flatMap((e) => (e.id === sourceId ? [trimmedOld, newSeries] : [e])),
          };
        },
        true,
        'Série atualizada deste lançamento em diante.'
      );
      triggerHaptic('success');
    },
    [mutateState, todayStr]
  );

  const deleteEntrySingleOccurrence = useCallback(
    (sourceId: string, occurrenceIndex: number) => {
      mutateState(
        (prev) => {
          const target = prev.entries.find((e) => e.id === sourceId);
          if (!target) return prev;
          if (target.recurrenceMode === 'unica') {
            return {
              ...prev,
              entries: prev.entries.filter((e) => e.id !== sourceId),
            };
          }
          return {
            ...prev,
            entries: prev.entries.map((e) =>
              e.id === sourceId
                ? {
                    ...e,
                    overrides: {
                      ...(e.overrides ?? {}),
                      [occurrenceIndex]: { ...(e.overrides?.[occurrenceIndex] ?? {}), skipped: true },
                    },
                  }
                : e
            ),
          };
        },
        true,
        'Lançamento excluído.'
      );
    },
    [mutateState]
  );

  const deleteEntryThisAndFuture = useCallback(
    (sourceId: string, occurrenceIndex: number, originalDate: string) => {
      mutateState(
        (prev) => {
          const target = prev.entries.find((e) => e.id === sourceId);
          if (!target) return prev;
          if (occurrenceIndex <= 1 || target.recurrenceMode === 'unica') {
            return {
              ...prev,
              entries: prev.entries.filter((e) => e.id !== sourceId),
            };
          }
          const cutoff = addDaysToISO(originalDate, -1);
          return {
            ...prev,
            entries: prev.entries.map((e) =>
              e.id === sourceId
                ? {
                    ...e,
                    endDate: cutoff,
                    recurrenceMode: 'fixa',
                    totalInstallments: occurrenceIndex - 1,
                  }
                : e
            ),
          };
        },
        true,
        'Este e os próximos lançamentos foram excluídos.'
      );
    },
    [mutateState]
  );

  const toggleEntryStatus = useCallback(
    (sourceId: string, occurrenceIndex: number, currentStatus: EntryStatus) => {
      const nextStatus: EntryStatus = currentStatus === 'pago' ? 'previsto' : 'pago';
      updateEntrySingleOccurrence(sourceId, occurrenceIndex, { status: nextStatus });
    },
    [updateEntrySingleOccurrence]
  );

  // Quick reconciliation entry
  const reconcileBalance = useCallback(
    (bankBalance: number, currentProjected: number, dateStr: string, note?: string) => {
      const delta = Math.round((bankBalance - currentProjected) * 100) / 100;
      if (Math.abs(delta) < 0.01) {
        pushToast('Seu saldo já está alinhado com o banco.');
        return;
      }
      addEntry({
        type: 'conciliacao',
        title: note?.trim() || 'Ajuste de conciliação',
        amount: Math.abs(delta),
        reconciliationDelta: delta,
        date: dateStr,
        status: 'pago',
        tagIds: [],
        frequency: 'unica',
        recurrenceMode: 'unica',
        notes: `Saldo real informado: R$ ${bankBalance.toFixed(2).replace('.', ',')} (projetado era R$ ${currentProjected.toFixed(2).replace('.', ',')})`,
      });
    },
    [addEntry, pushToast]
  );

  // === Tags CRUD ===
  const addTag = useCallback(
    (tag: Omit<TagItem, 'id' | 'createdAt'>) => {
      mutateState((prev) => ({
        ...prev,
        tags: [...prev.tags, { ...tag, id: generateId('tag'), createdAt: todayStr }],
      }));
      pushToast(`Tag "${tag.name}" criada.`);
    },
    [mutateState, todayStr, pushToast]
  );

  const updateTag = useCallback(
    (id: string, patch: Partial<Omit<TagItem, 'id'>>) => {
      mutateState((prev) => ({
        ...prev,
        tags: prev.tags.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    [mutateState]
  );

  const deleteTag = useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          tags: prev.tags.filter((t) => t.id !== id),
          entries: prev.entries.map((e) => ({
            ...e,
            tagIds: e.tagIds.filter((tid) => tid !== id),
          })),
          cardPurchases: prev.cardPurchases.map((p) => ({
            ...p,
            tagIds: p.tagIds.filter((tid) => tid !== id),
          })),
        }),
        true,
        'Tag removida.'
      );
    },
    [mutateState]
  );

  // === Credit Cards CRUD ===
  const addCard = useCallback(
    (card: Omit<CreditCard, 'id'>) => {
      mutateState((prev) => ({
        ...prev,
        cards: [...prev.cards, { ...card, id: generateId('card') }],
      }));
      pushToast(`Cartão "${card.name}" adicionado.`);
    },
    [mutateState, pushToast]
  );

  const updateCard = useCallback(
    (id: string, patch: Partial<CreditCard>) => {
      mutateState(
        (prev) => ({
          ...prev,
          cards: prev.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }),
        true,
        'Cartão atualizado.'
      );
    },
    [mutateState]
  );

  const deleteCard = useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          cards: prev.cards.filter((c) => c.id !== id),
          cardPurchases: prev.cardPurchases.filter((p) => p.cardId !== id),
          entries: prev.entries.map((e) =>
            e.cardId === id ? { ...e, cardId: undefined } : e
          ),
        }),
        true,
        'Cartão removido.'
      );
    },
    [mutateState]
  );

  const addCardPurchase = useCallback(
    (purchase: Omit<CardPurchase, 'id' | 'createdAt'>) => {
      mutateState(
        (prev) => ({
          ...prev,
          cardPurchases: [
            ...prev.cardPurchases,
            { ...purchase, id: generateId('cp'), createdAt: todayStr },
          ],
        }),
        true,
        `Compra "${purchase.title}" lançada no cartão.`
      );
      triggerHaptic('success');
    },
    [mutateState, todayStr]
  );

  const updateCardPurchase = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          CardPurchase,
          'cardId' | 'title' | 'totalAmount' | 'installments' | 'purchaseDate' | 'tagIds' | 'notes'
        >
      >
    ) => {
      mutateState(
        (prev) => ({
          ...prev,
          cardPurchases: prev.cardPurchases.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        }),
        true,
        'Compra do cartão atualizada.'
      );
    },
    [mutateState]
  );

  const deleteCardPurchase = useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({
          ...prev,
          cardPurchases: prev.cardPurchases.filter((p) => p.id !== id),
        }),
        true,
        'Compra do cartão excluída.'
      );
    },
    [mutateState]
  );

  // === Goals CRUD ===
  const addGoal = useCallback(
    (goal: Omit<GoalItem, 'id' | 'createdAt'>) => {
      mutateState((prev) => ({
        ...prev,
        goals: [
          ...(goal.isEmergencyFund
            ? prev.goals.map((g) => (g.isEmergencyFund ? { ...g, isEmergencyFund: false } : g))
            : prev.goals),
          { ...goal, id: generateId('goal'), createdAt: todayStr },
        ],
      }));
      pushToast(`Meta "${goal.title}" criada.`);
    },
    [mutateState, todayStr, pushToast]
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<GoalItem>) => {
      mutateState(
        (prev) => ({
          ...prev,
          goals: prev.goals.map((g) => {
            if (g.id === id) return { ...g, ...patch };
            if (patch.isEmergencyFund && g.isEmergencyFund) {
              return { ...g, isEmergencyFund: false };
            }
            return g;
          }),
        }),
        true,
        'Meta atualizada.'
      );
    },
    [mutateState]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }),
        true,
        'Meta removida.'
      );
    },
    [mutateState]
  );

  // === Debts CRUD ===
  const addDebt = useCallback(
    (debt: Omit<DebtItem, 'id' | 'createdAt'>) => {
      mutateState((prev) => ({
        ...prev,
        debts: [...prev.debts, { ...debt, id: generateId('debt'), createdAt: todayStr }],
      }));
      pushToast(`Dívida "${debt.name}" cadastrada.`);
    },
    [mutateState, todayStr, pushToast]
  );

  const updateDebt = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          DebtItem,
          | 'name'
          | 'balance'
          | 'monthlyInterestRate'
          | 'remainingMonths'
          | 'monthlyPayment'
          | 'dueDay'
          | 'system'
          | 'notes'
        >
      >
    ) => {
      mutateState(
        (prev) => ({
          ...prev,
          debts: prev.debts.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        }),
        true,
        'Dívida atualizada.'
      );
    },
    [mutateState]
  );

  const deleteDebt = useCallback(
    (id: string) => {
      mutateState(
        (prev) => ({ ...prev, debts: prev.debts.filter((d) => d.id !== id) }),
        true,
        'Dívida removida.'
      );
    },
    [mutateState]
  );

  // === What-If Scenarios ===
  const saveScenario = useCallback(
    (scenario: Omit<WhatIfScenario, 'id' | 'createdAt'>) => {
      setRealState((prev) => ({
        ...prev,
        scenarios: [
          ...prev.scenarios,
          { ...scenario, id: generateId('scen'), createdAt: todayStr },
        ],
      }));
      pushToast(`Cenário "${scenario.name}" salvo.`);
    },
    [todayStr, pushToast]
  );

  const deleteScenario = useCallback(
    (id: string) => {
      setRealState((prev) => ({
        ...prev,
        scenarios: prev.scenarios.filter((s) => s.id !== id),
      }));
      pushToast('Cenário descartado.');
    },
    [pushToast]
  );

  const applyScenarioToReal = useCallback(
    (scenario: WhatIfScenario) => {
      const prevSnapshot = realState;
      setRealState((prev) => ({
        ...prev,
        entries: [
          ...prev.entries,
          ...scenario.entries.map((e) => ({
            ...e,
            id: generateId('ent'),
            title: e.title.replace(/^\[E se\?\]\s*/i, ''),
          })),
        ],
        cardPurchases: [
          ...prev.cardPurchases,
          ...scenario.cardPurchases.map((p) => ({ ...p, id: generateId('cp') })),
        ],
        settings: {
          ...prev.settings,
          monthlyDailyEstimate: Math.max(
            0,
            prev.settings.monthlyDailyEstimate + scenario.monthlyDailyEstimateDelta
          ),
        },
      }));
      pushToast(`Cenário "${scenario.name}" aplicado aos dados reais.`, () => {
        setRealState(prevSnapshot);
      });
    },
    [realState, pushToast]
  );

  // === Settings & Backup ===
  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setRealState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
        thresholds: patch.thresholds
          ? { ...prev.settings.thresholds, ...patch.thresholds }
          : prev.settings.thresholds,
        notifications: patch.notifications
          ? normalizeNotificationSettings({
              ...prev.settings.notifications,
              ...patch.notifications,
            })
          : prev.settings.notifications,
      },
    }));
  }, []);

  const resetAllData = useCallback(() => {
    const fresh = financeRepository.reset();
    setRealState(fresh);
    setSimMode(false);
    setSimState(null);
    pushToast('Todos os dados locais foram limpos.');
  }, [pushToast]);

  const importBackupJSON = useCallback(
    (json: string) => {
      const restored = financeRepository.importJSON(json);
      setRealState(restored);
      pushToast('Backup restaurado com sucesso.');
    },
    [pushToast]
  );

  // Cached 12-month horizon from current year for quick header badge
  const horizonYearMonths = useMemo(() => {
    const y = Number.parseInt(todayStr.slice(0, 4), 10) || 2026;
    return computeMonthRange(activeState, y, 1, 12, todayStr);
  }, [activeState, todayStr]);

  return {
    state: activeState,
    realState,
    todayStr,
    simMode,
    startSimulation,
    discardSimulation,
    applySimulation,
    toasts,
    dismissToast,
    pushToast,
    addEntry,
    updateEntrySingleOccurrence,
    updateEntryThisAndFuture,
    deleteEntrySingleOccurrence,
    deleteEntryThisAndFuture,
    toggleEntryStatus,
    reconcileBalance,
    addTag,
    updateTag,
    deleteTag,
    addCard,
    updateCard,
    deleteCard,
    addCardPurchase,
    updateCardPurchase,
    deleteCardPurchase,
    addGoal,
    updateGoal,
    deleteGoal,
    addDebt,
    updateDebt,
    deleteDebt,
    saveScenario,
    deleteScenario,
    applyScenarioToReal,
    updateSettings,
    resetAllData,
    importBackupJSON,
    horizonYearMonths,
  };
}
