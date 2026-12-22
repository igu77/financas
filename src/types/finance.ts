export type EntryType =
  | 'entrada'
  | 'saida'
  | 'diario'
  | 'economia'
  | 'cartao'
  | 'assinatura'
  | 'conciliacao';

export type RecurrenceFrequency =
  | 'unica'
  | 'semanal'
  | 'quinzenal'
  | 'mensal'
  | 'bimestral'
  | 'anual';

export type RecurrenceMode = 'unica' | 'fixa' | 'continua';

export type EntryStatus = 'previsto' | 'pago';

export type CardMode = 'simplificado' | 'completo';

export type BalanceTier = 'danger_deep' | 'danger' | 'yellow' | 'green' | 'green_deep';

export type AppTab = 'saldos' | 'totais' | 'tags' | 'menu';

export type MenuModule =
  | 'hub'
  | 'assistente'
  | 'cartoes'
  | 'assinaturas'
  | 'metas'
  | 'dividas'
  | 'simulador'
  | 'retrospectiva'
  | 'busca'
  | 'configuracoes';

export type GridColumnKey = 'entradas' | 'saidas' | 'diarios' | 'economias' | 'cartao';

export type MobileColumnFilter = 'todas' | GridColumnKey | 'assinaturas';

export interface TagItem {
  id: string;
  name: string;
  emoji: string;
  color: string; // Hex pastel swatch
  createdAt: string; // ISO date
  monthlyBudget?: number; // Optional monthly expense budget in BRL (undefined or <= 0 means unlimited)
}

export interface EntryOverride {
  date?: string; // New YYYY-MM-DD for this specific occurrence
  amount?: number;
  title?: string;
  status?: EntryStatus;
  tagIds?: string[];
  notes?: string;
  skipped?: boolean;
}

export interface FinanceEntry {
  id: string;
  type: EntryType;
  title: string;
  amount: number; // Positive BRL value (for conciliacao, signed via reconciliationSign or negative allowed)
  date: string; // Start / due date YYYY-MM-DD
  status: EntryStatus;
  tagIds: string[];
  createdAt: string; // YYYY-MM-DD
  notes?: string;
  // Recurrence settings
  frequency: RecurrenceFrequency;
  recurrenceMode: RecurrenceMode;
  totalInstallments?: number; // When recurrenceMode === 'fixa'
  endDate?: string; // Optional end cutoff for "este e os próximos" splits
  // Overrides keyed by original scheduled occurrence index (1-based)
  overrides?: Record<number, EntryOverride>;
  // For subscriptions optionally tied to a credit card (avoids double counting)
  cardId?: string;
  // For reconciliation adjustments (can be positive or negative)
  reconciliationDelta?: number;
  // For simplified card invoice mode vs normal entries
  isSimplifiedInvoice?: boolean;
}

/** Expanded single-day instance ready for display, editing, and calculation */
export interface ExpandedEntry {
  instanceId: string; // `${sourceId}#${occurrenceIndex}`
  sourceId: string;
  occurrenceIndex: number; // 1-based
  totalInstallments?: number;
  type: EntryType;
  effectiveColumn: GridColumnKey; // Where it hits cash flow
  title: string;
  amount: number; // Signed delta for conciliacao, positive otherwise
  date: string; // YYYY-MM-DD (display / cash-flow date; invoice due date for card-linked items)
  originalDate: string; // Scheduled occurrence date before override
  billingDate?: string; // Actual billing date before credit card due-date shift (for card-linked subscriptions)
  status: EntryStatus;
  tagIds: string[];
  createdAt: string;
  frequency: RecurrenceFrequency;
  recurrenceMode: RecurrenceMode;
  notes?: string;
  cardId?: string;
  isCardGenerated?: boolean;
  cardPurchaseId?: string;
  reconciliationDelta?: number;
}

export interface CreditCard {
  id: string;
  name: string;
  color: string;
  closingDay: number; // 1..28
  dueDay: number; // 1..28
  limit: number;
  active: boolean;
}

export interface CardPurchase {
  id: string;
  cardId: string;
  title: string;
  totalAmount: number;
  installments: number; // 1 = à vista
  purchaseDate: string; // YYYY-MM-DD
  tagIds: string[];
  createdAt: string;
  notes?: string;
}

export interface GoalItem {
  id: string;
  title: string;
  emoji: string;
  color: string;
  currentAmount: number;
  targetAmount: number;
  targetDate?: string; // YYYY-MM-DD
  isEmergencyFund?: boolean;
  createdAt: string;
}

export interface DebtItem {
  id: string;
  name: string;
  balance: number; // Saldo devedor atual
  monthlyInterestRate: number; // e.g., 1.8 = 1.8% a.m.
  remainingMonths: number;
  monthlyPayment: number;
  dueDay: number;
  system: 'PRICE' | 'SAC';
  notes?: string;
  createdAt: string;
}

export interface ThresholdSettings {
  dangerDeepLimit: number; // e.g. -1000
  yellowLimit: number; // e.g. 0
  greenLimit: number; // e.g. 1000
  greenDeepLimit: number; // e.g. 2500
}

export interface NotificationSettings {
  enabled: boolean;
  billReminders: boolean;
  billDaysBefore: 0 | 1 | 2;
  morningHour: number; // 6..12
  dailyCheckIn: boolean;
  eveningHour: number; // 17..23
  trafficLightAlert: boolean;
}

export type NotificationChannelId =
  | 'horizonte_contas'
  | 'horizonte_diario'
  | 'horizonte_semaforo';

export interface ScheduledNotificationItem {
  id: number;
  kind: 'bill' | 'checkin' | 'traffic_light';
  channelId: NotificationChannelId;
  title: string;
  body: string;
  triggerAtMs: number;
  isoDate: string; // Trigger date YYYY-MM-DD
  action: string; // Deep-link shortcut action token
  targetDate?: string; // Target YYYY-MM-DD date to focus/open
}

export interface AppSettings {
  theme: 'light' | 'dark';
  initialBalance: number; // Starting free account balance on anchorDate
  initialBalanceDate: string; // YYYY-MM-DD
  monthlyDailyEstimate: number; // Total monthly budget for Diários (divided by 28/29/30/31)
  idealSavingsPercent: number; // e.g. 20 (%)
  emergencyFundMonths: number; // e.g. 6 months of Custo de Vida
  cardMode: CardMode;
  thresholds: ThresholdSettings;
  privacyMode: boolean; // Hides R$ values in Retrospectiva / optional global toggle
  notifications?: NotificationSettings;
  hapticsEnabled?: boolean; // Native tactile feedback on Android (default true)
  displayName?: string; // Optional first name for Horizonte IA greeting
  aiEnabled?: boolean; // Optional Gemini cloud replies (default false = local engine only)
  aiModel?: 'gemini-4-hydrogen' | 'gemini-2.5-flash' | 'gemini-2.5-flash-lite';
  aiReplyMode?: 'texto' | 'audio';
  floatingAssistantButton?: boolean; // Draggable floating button for Horizonte IA (default true)
}

export interface WhatIfScenario {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  entries: FinanceEntry[];
  cardPurchases: CardPurchase[];
  monthlyDailyEstimateDelta: number;
}

export interface FinanceState {
  version: number;
  updatedAt?: string; // ISO timestamp for future cloud sync reconciliation
  entries: FinanceEntry[];
  tags: TagItem[];
  cards: CreditCard[];
  cardPurchases: CardPurchase[];
  goals: GoalItem[];
  debts: DebtItem[];
  scenarios: WhatIfScenario[];
  settings: AppSettings;
}

export interface DayProjection {
  date: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  weekday: number; // 0..6
  isPast: boolean;
  isToday: boolean;
  isFuture: boolean;
  entradas: number;
  saidas: number;
  diariosRealizado: number;
  diariosConsiderado: number; // Applied to running balance (real if past or today w/ entries; quota otherwise)
  diariosCota: number;
  diarioUsouCota: boolean; // True when future day or today with no real diario yet
  economias: number;
  cartao: number;
  conciliacaoDelta: number;
  runningBalance: number;
  tier: BalanceTier;
  entries: ExpandedEntry[];
}

export interface MonthSummary {
  year: number;
  month: number; // 1..12
  key: string; // YYYY-MM
  daysInMonth: number;
  dailyQuota: number;
  days: DayProjection[];
  openingBalance: number;
  closingBalance: number;
  minBalance: number;
  maxBalance: number;
  worstTier: BalanceTier;
  closingTier: BalanceTier;
  totals: {
    entradas: number;
    saidas: number; // Includes non-card subscriptions & regular expenses
    diariosRealizado: number;
    diariosProjetadoRestante: number; // Sum of quota on days where quota applies
    diariosConsiderado: number;
    economias: number;
    cartao: number;
    conciliacaoDelta: number;
  };
  // The 4 core monthly calculations (clicáveis / drill-down)
  calculations: {
    performance: number;
    performanceStatus: 'sobrou dinheiro' | 'no limite' | 'faltou dinheiro';
    economizadoAmount: number;
    economizadoPercent: number;
    economizadoStatus: 'ideal' | 'bom' | 'abaixo do ideal';
    custoDeVida: number;
    custoDeVidaStatus: 'dentro da renda' | 'acima da renda';
    diarioMedio: number;
    diarioDiasContados: number; // Days elapsed with real data (or days past/today)
    diarioCotaDiaria: number;
  };
  cardTotalsById: Record<string, number>;
}

export type WidgetStatusKey =
  | 'vermelho_forte'
  | 'vermelho'
  | 'atencao'
  | 'verde'
  | 'verde_forte';

export interface WidgetDiarioSnapshot {
  medio: number;
  previsto: number;
  gastoHoje: number;
  limiteHoje: number;
  progressoPct: number;
  restanteMes: number;
  diasRestantes: number;
  medioFormatado: string;
  previstoFormatado: string;
  gastoHojeFormatado: string;
  limiteHojeFormatado: string;
  restanteMesFormatado: string;
}

export interface WidgetSaldoDiaSnapshot {
  isoDate: string;
  labelCurta: string; // "hoje", "amanhã" ou "DD/MM"
  dataDM: string; // "DD/MM"
  saldo: number;
  saldoFormatado: string;
  statusKey: WidgetStatusKey;
  bgHex: string;
  textHex: string;
}

export interface WidgetThemeSnapshot {
  isDark: boolean;
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  accentOrange: string;
  diarioPink: string;
  entradaGreen: string;
  saidaRed: string;
  economiaLime: string;
  cartaoPurple: string;
  tiers: Record<WidgetStatusKey, { bgHex: string; textHex: string; label: string }>;
}

/** Compact JSON state ready for native widgets (WidgetKit / Android AppWidget) */
export interface WidgetSnapshot {
  updatedAt: string;
  atualizadoEm: string;
  referenceDate: string;
  saldoHoje: number;
  tierHoje: BalanceTier;
  saldoFimMes: number;
  tierFimMes: BalanceTier;
  diarioHojeGasto: number;
  diarioCotaDia: number;
  diarioMedioMes: number;
  performanceMes: number;
  shortcutAddUrl: string;
  shortcutTodayUrl: string;
  // Rich fields for One UI 8.5+ multi-widget suite
  diario: WidgetDiarioSnapshot;
  saldosProximos: WidgetSaldoDiaSnapshot[];
  tema: WidgetThemeSnapshot;
}

export interface DebtAmortizationResult {
  originalMonths: number;
  newMonths: number;
  monthsSaved: number;
  originalTotalInterest: number;
  newTotalInterest: number;
  interestSaved: number;
  schedule: Array<{
    month: number;
    originalBalance: number;
    acceleratedBalance: number;
  }>;
}
