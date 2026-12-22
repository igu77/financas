import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Eye,
  EyeOff,
  Moon,
  Pencil,
  Plus,
  Scale,
  Sparkles,
  Sun,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  AppTab,
  DayProjection,
  EntryType,
  ExpandedEntry,
  FinanceEntry,
  GridColumnKey,
  MenuModule,
  MobileColumnFilter,
} from './types/finance';
import { useFinanceStore } from './hooks/useFinanceStore';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  registerAndroidBackButton,
  registerNativeBridgeListeners,
  type NativeShortcutAction,
} from './native/widgetBridge';
import {
  addMonthsToYM,
  formatBRL,
  formatMonthShortYearFull,
  getFrequencyLabel,
  parseISODate,
} from './utils/format';
import { computeMonthRange } from './utils/engine';
import { DesktopSidebar, MobileBottomNav, MobileHeader } from './components/HeaderAndNav';
import {
  DesktopMonthTable,
  MobileSaldosView,
  SaldosViewToggle,
  type SaldosViewMode,
} from './components/MonthGrid';
import { MonthlyCalendarView } from './components/MonthlyCalendarView';
import { CalcDrilldownKey, TotalsView } from './components/TotalsView';
import { TagsView } from './components/TagsView';
import { MenuView } from './components/MenuView';
import { EntrySheet } from './components/EntrySheet';
import { DayDetailSheet } from './components/DayDetailSheet';
import { HorizonteModal } from './components/HorizonteModal';
import { ReconcileModal } from './components/ReconcileModal';
import { ToastContainer } from './components/Toast';
import { CardsModule } from './components/modules/CardsModule';
import { GoalsModule } from './components/modules/GoalsModule';
import { DebtsModule } from './components/modules/DebtsModule';
import { WhatIfModule } from './components/modules/WhatIfModule';
import { Wrapped2026Module } from './components/modules/Wrapped2026Module';
import { SearchExportModule } from './components/modules/SearchExportModule';
import { SettingsModule } from './components/modules/SettingsModule';
import { AssistantModule } from './components/modules/AssistantModule';
import { FloatingAssistantButton } from './components/FloatingAssistantButton';
import { TypeBadge } from './components/TypeBadge';
import { hasGeminiApiKey } from './data/aiSecrets';
import { buildProactiveAlerts } from './utils/assistantEngine';
import type { ChatActionDraft } from './types/chat';

const MOBILE_SALDOS_COL_KEY = 'horizonte_mobile_saldos_col';
const SALDOS_VIEW_MODE_KEY = 'horizonte_saldos_view_mode';
const VALID_MOBILE_COLUMNS: ReadonlyArray<MobileColumnFilter> = [
  'todas',
  'diarios',
  'entradas',
  'saidas',
  'economias',
  'assinaturas',
  'cartao',
];

function loadInitialMobileColumn(): MobileColumnFilter {
  try {
    const raw = window.localStorage.getItem(MOBILE_SALDOS_COL_KEY);
    if (raw && (VALID_MOBILE_COLUMNS as ReadonlyArray<string>).includes(raw)) {
      return raw as MobileColumnFilter;
    }
  } catch {
    // Ignore storage read errors (private browsing / restricted WebView)
  }
  return 'todas';
}

const CAL_SHOW_VALUES_KEY = 'horizonte_cal_show_values';

function loadInitialSaldosViewMode(): SaldosViewMode {
  try {
    const raw = window.localStorage.getItem(SALDOS_VIEW_MODE_KEY);
    if (raw === 'lista' || raw === 'calendario') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'lista';
}

function loadInitialCalendarShowValues(): boolean {
  try {
    return window.localStorage.getItem(CAL_SHOW_VALUES_KEY) === 'true';
  } catch {
    return false;
  }
}

function scrollToVisibleDayElement(dateStr: string) {
  const candidates = [
    document.getElementById(`day-row-${dateStr}`),
    document.getElementById(`mobile-day-row-${dateStr}`),
    document.getElementById(`calendar-day-cell-${dateStr}`),
    document.getElementById(`mobile-calendar-day-cell-${dateStr}`),
  ].filter((el): el is HTMLElement => el !== null);
  const visible = candidates.find((el) => el.offsetParent !== null) ?? candidates[0];
  visible?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export default function App() {
  const store = useFinanceStore();
  const isOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);
  const { state, todayStr, simMode } = store;

  const todayYM = parseISODate(todayStr);

  // Navigation state
  const [activeTab, setActiveTab] = useState<AppTab>('saldos');
  const [menuModule, setMenuModule] = useState<MenuModule>('hub');
  const [anchorYear, setAnchorYear] = useState(todayYM.year);
  const [anchorMonth, setAnchorMonth] = useState(todayYM.month);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileColumn, setMobileColumn] = useState<MobileColumnFilter>(loadInitialMobileColumn);
  const [saldosViewMode, setSaldosViewMode] = useState<SaldosViewMode>(loadInitialSaldosViewMode);
  const [calendarShowValues, setCalendarShowValues] = useState<boolean>(
    loadInitialCalendarShowValues
  );

  const handleChangeMobileColumn = useCallback((col: MobileColumnFilter) => {
    setMobileColumn(col);
    try {
      window.localStorage.setItem(MOBILE_SALDOS_COL_KEY, col);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const handleChangeSaldosViewMode = useCallback((mode: SaldosViewMode) => {
    setSaldosViewMode(mode);
    try {
      window.localStorage.setItem(SALDOS_VIEW_MODE_KEY, mode);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const handleToggleCalendarShowValues = useCallback(() => {
    setCalendarShowValues((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CAL_SHOW_VALUES_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  // Modals & sheets
  const [entrySheetOpen, setEntrySheetOpen] = useState(false);
  const [entryDefaultDate, setEntryDefaultDate] = useState(todayStr);
  const [entryDefaultType, setEntryDefaultType] = useState<EntryType>('diario');
  const [editingEntry, setEditingEntry] = useState<ExpandedEntry | null>(null);
  const [selectedDayDate, setSelectedDayDate] = useState<string | null>(null);
  const [horizonOpen, setHorizonOpen] = useState(false);
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [pendingCalcDrilldown, setPendingCalcDrilldown] = useState<CalcDrilldownKey | null>(null);
  const [initialEditPurchaseId, setInitialEditPurchaseId] = useState<string | null>(null);
  const handleClearInitialEditPurchase = useCallback(() => setInitialEditPurchaseId(null), []);

  // Horizonte IA quick-access return target
  const assistantReturnRef = useRef<{ tab: AppTab; module: MenuModule } | null>(null);
  const isAssistantOpen = activeTab === 'menu' && menuModule === 'assistente';

  const handleOpenAssistant = useCallback(() => {
    if (activeTab === 'menu' && menuModule === 'assistente') return;
    assistantReturnRef.current = { tab: activeTab, module: menuModule };
    setActiveTab('menu');
    setMenuModule('assistente');
  }, [activeTab, menuModule]);

  const handleBackFromAssistant = useCallback(() => {
    const target = assistantReturnRef.current;
    assistantReturnRef.current = null;
    if (target) {
      setActiveTab(target.tab);
      setMenuModule(target.module);
    } else {
      setActiveTab('menu');
      setMenuModule('hub');
    }
  }, []);

  const handleQuickAddFromAssistant = useCallback(
    (draft: ChatActionDraft) => {
      store.addEntry({
        type: draft.type,
        title: draft.title,
        amount: draft.amount,
        date: draft.date,
        status: draft.status,
        tagIds: draft.tagIds,
        frequency: 'unica',
        recurrenceMode: 'unica',
      });
    },
    [store]
  );

  const executeShortcutAction = useCallback(
    (payloadOrAction: NativeShortcutAction | { action: NativeShortcutAction; date?: string }) => {
      const action = typeof payloadOrAction === 'string' ? payloadOrAction : payloadOrAction.action;
      const targetDate =
        typeof payloadOrAction === 'string' || !payloadOrAction.date
          ? todayStr
          : payloadOrAction.date;
      const targetYM = parseISODate(targetDate);

      const openEntryModal = (type: EntryType) => {
        setEditingEntry(null);
        setEntryDefaultDate(targetDate);
        setEntryDefaultType(type);
        setEntrySheetOpen(true);
      };

      const focusDateOnSaldos = (column?: GridColumnKey) => {
        setAnchorYear(targetYM.year);
        setAnchorMonth(targetYM.month);
        if (column) setMobileColumn(column);
        setActiveTab('saldos');
        setMenuModule('hub');
        setTimeout(() => {
          scrollToVisibleDayElement(targetDate);
        }, 90);
      };

      switch (action) {
        case 'add':
        case 'lancar_diario':
        case 'lancar_principal':
          openEntryModal('diario');
          break;
        case 'lancar_entrada':
          openEntryModal('entrada');
          break;
        case 'lancar_saida':
          openEntryModal('saida');
          break;
        case 'lancar_extra':
          // Real app type with lime-green circular "E" badge is 'economia'
          openEntryModal('economia');
          break;
        case 'lancar_cartao':
          openEntryModal('cartao');
          break;
        case 'diario':
          focusDateOnSaldos('diarios');
          break;
        case 'today':
        case 'hoje':
          focusDateOnSaldos();
          break;
        case 'ver_dia':
          focusDateOnSaldos();
          setSelectedDayDate(targetDate);
          break;
        case 'totais':
          setActiveTab('totais');
          setMenuModule('hub');
          break;
      }
    },
    [todayStr]
  );

  // Handle PWA shortcut query params (?action=..., ?tab=..., ?date=YYYY-MM-DD)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    const tab = params.get('tab');
    const dateParam = params.get('date') ?? undefined;
    if (tab === 'totais' || tab === 'tags' || tab === 'menu' || tab === 'saldos') {
      setActiveTab(tab);
    }
    if (action) {
      const normalized = action.toLowerCase();
      if (
        normalized === 'add' ||
        normalized === 'today' ||
        normalized === 'hoje' ||
        normalized === 'ver_dia' ||
        normalized === 'diario' ||
        normalized === 'totais' ||
        normalized === 'lancar_entrada' ||
        normalized === 'lancar_saida' ||
        normalized === 'lancar_diario' ||
        normalized === 'lancar_extra' ||
        normalized === 'lancar_cartao' ||
        normalized === 'lancar_principal'
      ) {
        executeShortcutAction({ action: normalized, date: dateParam });
      }
    }
  }, [executeShortcutAction]);

  // Handle Android Widgets & App Shortcuts (cold-start + onNewIntent) and foreground sync
  useEffect(() => {
    return registerNativeBridgeListeners(executeShortcutAction);
  }, [executeShortcutAction]);

  // Keep fresh state ref for Android hardware/gesture Back button
  const backStateRef = useRef({
    monthPickerOpen,
    reconcileOpen,
    horizonOpen,
    selectedDayDate,
    entrySheetOpen,
    activeTab,
    menuModule,
  });
  useEffect(() => {
    backStateRef.current = {
      monthPickerOpen,
      reconcileOpen,
      horizonOpen,
      selectedDayDate,
      entrySheetOpen,
      activeTab,
      menuModule,
    };
  }, [
    monthPickerOpen,
    reconcileOpen,
    horizonOpen,
    selectedDayDate,
    entrySheetOpen,
    activeTab,
    menuModule,
  ]);

  useEffect(() => {
    return registerAndroidBackButton(() => {
      const s = backStateRef.current;
      if (s.monthPickerOpen) {
        setMonthPickerOpen(false);
        return true;
      }
      if (s.reconcileOpen) {
        setReconcileOpen(false);
        return true;
      }
      if (s.horizonOpen) {
        setHorizonOpen(false);
        return true;
      }
      if (s.entrySheetOpen) {
        setEntrySheetOpen(false);
        return true;
      }
      if (s.selectedDayDate) {
        setSelectedDayDate(null);
        return true;
      }
      if (s.activeTab === 'menu' && s.menuModule !== 'hub') {
        if (s.menuModule === 'assistente' && assistantReturnRef.current) {
          const target = assistantReturnRef.current;
          assistantReturnRef.current = null;
          setActiveTab(target.tab);
          setMenuModule(target.module);
          return true;
        }
        setMenuModule('hub');
        return true;
      }
      if (s.activeTab !== 'saldos') {
        setActiveTab('saldos');
        return true;
      }
      return false;
    });
  }, []);

  // Compute 4 months starting 1 month before anchor so previousMonthSummary + 3 visible months require zero extra passes
  const prevAnchor = useMemo(
    () => addMonthsToYM(anchorYear, anchorMonth, -1),
    [anchorYear, anchorMonth]
  );

  const fourMonthRange = useMemo(
    () => computeMonthRange(state, prevAnchor.year, prevAnchor.month, 4, todayStr),
    [state, prevAnchor.year, prevAnchor.month, todayStr]
  );

  const previousMonthSummary = fourMonthRange[0];
  const visibleMonths = useMemo(() => fourMonthRange.slice(1), [fourMonthRange]);

  // Compute 6-month series starting from anchor for Totais charts & table
  const totalsSeries = useMemo(
    () => computeMonthRange(state, anchorYear, anchorMonth, 6, todayStr),
    [state, anchorYear, anchorMonth, todayStr]
  );

  const currentMonthSummary = visibleMonths[0];
  const lastVisibleMonth = visibleMonths[visibleMonths.length - 1];

  // Dynamic 9-tier palette for 3x3 Horizonte icon
  const horizonTiers = useMemo(() => {
    const months = store.horizonYearMonths;
    return Array.from({ length: 9 }, (_, i) => months[i + 3]?.closingTier ?? months[i]?.closingTier ?? 'green');
  }, [store.horizonYearMonths]);

  // Live selected day (always reflects latest recalculated state)
  const selectedDay: DayProjection | null = useMemo(() => {
    if (!selectedDayDate) return null;
    for (const m of visibleMonths) {
      const found = m.days.find((d) => d.date === selectedDayDate);
      if (found) return found;
    }
    return null;
  }, [selectedDayDate, visibleMonths]);

  // Projected balance for today (for reconciliation modal)
  const todayProjectedBalance = useMemo(() => {
    const [m] = computeMonthRange(state, todayYM.year, todayYM.month, 1, todayStr);
    return m.days.find((d) => d.date === todayStr)?.runningBalance ?? state.settings.initialBalance;
  }, [state, todayYM.year, todayYM.month, todayStr]);

  // Subtle proactive alert indicator for FloatingAssistantButton
  const hasAssistantAlerts = useMemo(
    () => buildProactiveAlerts(state, todayStr).length > 0,
    [state, todayStr]
  );

  // Navigation helpers
  const shiftMonth = (delta: number) => {
    const next = addMonthsToYM(anchorYear, anchorMonth, delta);
    setAnchorYear(next.year);
    setAnchorMonth(next.month);
  };

  const handleGoToday = () => {
    setAnchorYear(todayYM.year);
    setAnchorMonth(todayYM.month);
    setActiveTab('saldos');
    setMenuModule('hub');
    setTimeout(() => {
      scrollToVisibleDayElement(todayStr);
    }, 80);
  };

  const handleOpenAdd = (date = todayStr, type: EntryType = 'diario') => {
    setEditingEntry(null);
    setEntryDefaultDate(date);
    setEntryDefaultType(type);
    setEntrySheetOpen(true);
  };

  const handleOpenEdit = (entry: ExpandedEntry) => {
    if (entry.isCardGenerated) {
      setActiveTab('menu');
      setMenuModule('cartoes');
      if (entry.cardPurchaseId) {
        setInitialEditPurchaseId(entry.cardPurchaseId);
      } else {
        store.pushToast('Compras de cartão são gerenciadas na tela de Cartões.');
      }
      return;
    }
    setEditingEntry(entry);
    setEntryDefaultDate(entry.date);
    setEntryDefaultType(entry.type);
    setEntrySheetOpen(true);
  };

  const handleEditSubscriptionEntry = useCallback((sub: FinanceEntry) => {
    const expanded: ExpandedEntry = {
      instanceId: `${sub.id}#1`,
      sourceId: sub.id,
      occurrenceIndex: 1,
      totalInstallments: sub.totalInstallments,
      type: sub.type,
      effectiveColumn: sub.cardId ? 'cartao' : 'saidas',
      title: sub.title,
      amount: sub.amount,
      date: sub.date,
      originalDate: sub.date,
      billingDate: sub.cardId ? sub.date : undefined,
      status: sub.status,
      tagIds: sub.tagIds,
      createdAt: sub.createdAt,
      frequency: sub.frequency,
      recurrenceMode: sub.recurrenceMode,
      notes: sub.notes,
      cardId: sub.cardId,
    };
    setEditingEntry(expanded);
    setEntryDefaultDate(sub.date);
    setEntryDefaultType(sub.type);
    setEntrySheetOpen(true);
  }, []);

  const subscriptionsList = useMemo(
    () => state.entries.filter((e) => e.type === 'assinatura'),
    [state.entries]
  );

  const rangeLabel = `${formatMonthShortYearFull(
    currentMonthSummary.year,
    currentMonthSummary.month
  )} – ${formatMonthShortYearFull(lastVisibleMonth.year, lastVisibleMonth.month)}`;

  return (
    <div className="flex min-h-dvh w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Left Sidebar */}
      <DesktopSidebar
        activeTab={activeTab}
        onChangeTab={(tab) => {
          assistantReturnRef.current = null;
          setActiveTab(tab);
          setMenuModule('hub');
        }}
        onOpenAdd={() => handleOpenAdd(todayStr, 'diario')}
        onGoToday={handleGoToday}
        onOpenHorizon={() => setHorizonOpen(true)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        todayStr={todayStr}
        horizonTiers={horizonTiers}
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Simulation Mode banner */}
        {simMode && (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sim-border)] bg-[var(--sim-bg)] px-4 py-2 text-xs font-medium text-[var(--sim-text)]">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                <strong>Modo Simulação ativo</strong> — teste compras, parcelas ou rendas sem alterar seus dados reais.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={store.discardSimulation}
                className="rounded-lg border border-[var(--sim-border)] px-2.5 py-1 text-xs font-semibold hover:bg-black/5"
              >
                Descartar
              </button>
              <button
                type="button"
                onClick={store.applySimulation}
                className="rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-90"
              >
                Salvar no real
              </button>
            </div>
          </div>
        )}

        {/* Offline Banner */}
        {!isOnline && (
          <div className="no-print flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-xs font-semibold text-white">
            <WifiOff className="h-3.5 w-3.5" />
            Modo offline — seus dados locais seguem salvos no dispositivo.
          </div>
        )}

        {/* Desktop Header */}
        <header className="no-print hidden h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 md:flex">
          <div className="flex shrink-0 items-center gap-3">
            <h1 className="text-[18px] font-bold lowercase tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0">
              {activeTab === 'menu' && menuModule !== 'hub'
                ? menuModule === 'assistente'
                  ? 'horizonte ia'
                  : menuModule
                : activeTab}
            </h1>
            {activeTab === 'saldos' && (
              <SaldosViewToggle
                viewMode={saldosViewMode}
                onChange={handleChangeSaldosViewMode}
                compactOnMd
              />
            )}
          </div>

          {/* Center period selector matching desktop screenshot 4 */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-12)}
              aria-label="Ano anterior"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ChevronsLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mês anterior"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMonthPickerOpen(true)}
              className="flex h-9 items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-semibold lowercase text-[var(--text-primary)] whitespace-nowrap hover:bg-[var(--bg-subtle)]"
            >
              {activeTab === 'saldos' && saldosViewMode === 'lista'
                ? rangeLabel
                : formatMonthShortYearFull(anchorYear, anchorMonth)}
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Próximo mês"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(12)}
              aria-label="Próximo ano"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <ChevronsRight className="h-4 w-4" />
            </button>
          </div>

          {/* Discreet desktop utility actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenAssistant}
              title="Assistente financeiro Horizonte IA"
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-colors ${
                isAssistantOpen
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-primary)]'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              horizonte ia
            </button>
            <button
              type="button"
              onClick={() => setReconcileOpen(true)}
              title="Ajustar saldo ao banco"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <Scale className="h-3.5 w-3.5" />
              conciliar
            </button>
            {!simMode && (
              <button
                type="button"
                onClick={store.startSimulation}
                title="Simulação manual em tempo real"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-primary)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                simular
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                store.updateSettings({
                  privacyMode: !state.settings.privacyMode,
                })
              }
              aria-label={state.settings.privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
              aria-pressed={state.settings.privacyMode}
              title={state.settings.privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                state.settings.privacyMode
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {state.settings.privacyMode ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                store.updateSettings({
                  theme: state.settings.theme === 'dark' ? 'light' : 'dark',
                })
              }
              aria-label={state.settings.theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              {state.settings.theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Mobile Top Bar (hidden during full-screen Horizonte IA chat) */}
        {!isAssistantOpen && (
          <MobileHeader
            year={anchorYear}
            month={anchorMonth}
            todayStr={todayStr}
            horizonTiers={horizonTiers}
            privacyMode={state.settings.privacyMode}
            onTogglePrivacy={() =>
              store.updateSettings({
                privacyMode: !state.settings.privacyMode,
              })
            }
            onPrevMonth={() => shiftMonth(-1)}
            onNextMonth={() => shiftMonth(1)}
            onGoToday={handleGoToday}
            onOpenAssistant={handleOpenAssistant}
            showAssistantButton={state.settings.floatingAssistantButton === false}
            onOpenHorizon={() => setHorizonOpen(true)}
            onOpenMonthPicker={() => setMonthPickerOpen(true)}
          />
        )}

        {/* === ACTIVE VIEW === */}
        <main className="min-w-0 flex-1 bg-[var(--bg-canvas)]">
          {activeTab === 'saldos' && (
            <>
              {/* Mobile view (< md): Lista (3-column sheet) or Calendário (1-month heatmap) */}
              <div className="md:hidden">
                <MobileSaldosView
                  summary={currentMonthSummary}
                  previousSummary={previousMonthSummary}
                  privacy={state.settings.privacyMode}
                  viewMode={saldosViewMode}
                  onChangeViewMode={handleChangeSaldosViewMode}
                  activeColumn={mobileColumn}
                  onChangeColumn={handleChangeMobileColumn}
                  onSelectDay={(d) => setSelectedDayDate(d.date)}
                  onQuickAddDaily={() => handleOpenAdd(todayStr, 'diario')}
                  onOpenReconcile={() => setReconcileOpen(true)}
                  onStartSim={store.startSimulation}
                  simMode={simMode}
                  onOpenCalcDrilldown={(key) => {
                    setPendingCalcDrilldown(key);
                    setActiveTab('totais');
                  }}
                  todayStr={todayStr}
                  calendarShowValues={calendarShowValues}
                  onToggleCalendarShowValues={handleToggleCalendarShowValues}
                />
              </div>

              {/* Desktop / Tablet view (>= md): Lista (3 months) or Calendário (1 month heatmap) */}
              <div className="hidden flex-col gap-3 p-4 md:flex">
                {saldosViewMode === 'calendario' ? (
                  <div className="py-2">
                    <MonthlyCalendarView
                      summary={currentMonthSummary}
                      previousSummary={previousMonthSummary}
                      todayStr={todayStr}
                      privacy={state.settings.privacyMode}
                      onSelectDay={(d) => setSelectedDayDate(d.date)}
                      onOpenCalcDrilldown={(key) => {
                        setPendingCalcDrilldown(key);
                        setActiveTab('totais');
                      }}
                      showValues={calendarShowValues}
                      onToggleShowValues={handleToggleCalendarShowValues}
                    />
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-4 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setPendingCalcDrilldown('performance');
                          setActiveTab('totais');
                        }}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <div>
                          <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">
                            performance · {formatMonthShortYearFull(anchorYear, anchorMonth)}
                          </span>
                          <div
                            className={`text-base font-bold tabular-nums ${
                              currentMonthSummary.calculations.performance < 0
                                ? 'text-[var(--type-saida)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {formatBRL(currentMonthSummary.calculations.performance, state.settings.privacyMode)}
                          </div>
                        </div>
                        <span className="text-[11px] lowercase text-[var(--text-secondary)]">
                          {currentMonthSummary.calculations.performanceStatus}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPendingCalcDrilldown('economizado');
                          setActiveTab('totais');
                        }}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <div>
                          <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">economizado</span>
                          <div className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                            {currentMonthSummary.calculations.economizadoPercent.toFixed(1).replace('.', ',')}%
                          </div>
                        </div>
                        <span className="text-[11px] lowercase text-[var(--text-secondary)]">
                          {currentMonthSummary.calculations.economizadoStatus}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPendingCalcDrilldown('custo');
                          setActiveTab('totais');
                        }}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <div>
                          <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">custo de vida</span>
                          <div className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                            {formatBRL(currentMonthSummary.calculations.custoDeVida, state.settings.privacyMode)}
                          </div>
                        </div>
                        <span className="text-[11px] lowercase text-[var(--text-secondary)]">
                          {currentMonthSummary.calculations.custoDeVidaStatus}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setPendingCalcDrilldown('diario');
                          setActiveTab('totais');
                        }}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <div>
                          <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">diário médio</span>
                          <div className="text-base font-bold tabular-nums text-[var(--text-primary)]">
                            {formatBRL(currentMonthSummary.calculations.diarioMedio, state.settings.privacyMode)}
                          </div>
                        </div>
                        <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                          cota {formatBRL(currentMonthSummary.dailyQuota, state.settings.privacyMode)}
                        </span>
                      </button>
                    </div>

                    {/* Horizontal multi-month spreadsheet window (3 months side by side) */}
                    <div className="thin-scroll flex gap-4 overflow-x-auto pb-3">
                      {visibleMonths.map((summary) => (
                        <DesktopMonthTable
                          key={summary.key}
                          summary={summary}
                          privacy={state.settings.privacyMode}
                          onSelectDay={(d) => setSelectedDayDate(d.date)}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {activeTab === 'totais' && (
            <TotalsView
              currentMonth={currentMonthSummary}
              multiMonthSeries={totalsSeries}
              cards={state.cards}
              idealSavingsPercent={state.settings.idealSavingsPercent}
              privacy={state.settings.privacyMode}
              initialDrilldown={pendingCalcDrilldown}
              onClearInitialDrilldown={() => setPendingCalcDrilldown(null)}
              onEditEntry={handleOpenEdit}
              onOpenCardsModule={() => {
                setActiveTab('menu');
                setMenuModule('cartoes');
              }}
            />
          )}

          {activeTab === 'tags' && (
            <TagsView
              tags={state.tags}
              currentMonth={currentMonthSummary}
              yearMonths={store.horizonYearMonths}
              privacy={state.settings.privacyMode}
              onAddTag={store.addTag}
              onUpdateTag={store.updateTag}
              onDeleteTag={store.deleteTag}
              onEditEntry={handleOpenEdit}
            />
          )}

          {activeTab === 'menu' && (
            <>
              {menuModule === 'hub' && (
                <MenuView
                  onSelectModule={(mod) => {
                    if (mod === 'assistente') {
                      assistantReturnRef.current = { tab: 'menu', module: 'hub' };
                    }
                    setMenuModule(mod);
                  }}
                  cardsCount={state.cards.length}
                  goalsCount={state.goals.length}
                  debtsCount={state.debts.length}
                  subscriptionsCount={subscriptionsList.length}
                  scenariosCount={state.scenarios.length}
                  aiActive={Boolean(state.settings.aiEnabled && hasGeminiApiKey())}
                />
              )}

              {menuModule === 'assistente' && (
                <AssistantModule
                  state={state}
                  todayStr={todayStr}
                  onBack={handleBackFromAssistant}
                  onOpenSettings={() => {
                    assistantReturnRef.current = null;
                    setActiveTab('menu');
                    setMenuModule('configuracoes');
                  }}
                  onQuickAddEntry={handleQuickAddFromAssistant}
                  onUpdateSettings={store.updateSettings}
                />
              )}

              {menuModule === 'cartoes' && (
                <CardsModule
                  cards={state.cards}
                  purchases={state.cardPurchases}
                  entries={state.entries}
                  tags={state.tags}
                  cardMode={state.settings.cardMode}
                  currentMonth={currentMonthSummary}
                  todayStr={todayStr}
                  privacy={state.settings.privacyMode}
                  onBack={() => setMenuModule('hub')}
                  onChangeCardMode={(mode) => store.updateSettings({ cardMode: mode })}
                  onAddCard={store.addCard}
                  onUpdateCard={store.updateCard}
                  onDeleteCard={store.deleteCard}
                  onAddPurchase={store.addCardPurchase}
                  onUpdatePurchase={store.updateCardPurchase}
                  onDeletePurchase={store.deleteCardPurchase}
                  initialEditPurchaseId={initialEditPurchaseId}
                  onClearInitialEditPurchase={handleClearInitialEditPurchase}
                  onEditSubscription={handleEditSubscriptionEntry}
                />
              )}

              {menuModule === 'assinaturas' && (
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pt-4 pb-28 md:px-6 md:pb-12">
                  <div className="flex items-center justify-between">
                    <button type="button" onClick={() => setMenuModule('hub')} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)]">
                      <ArrowLeft className="h-4 w-4" />
                      menu
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAdd(todayStr, 'assinatura')}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-3.5 text-xs font-semibold text-[var(--text-inverse)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Nova assinatura
                    </button>
                  </div>
                  <h1 className="text-xl font-bold text-[var(--text-primary)]">Assinaturas e recorrências</h1>
                  <section className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                    <ul className="divide-y divide-[var(--border-hairline)]">
                      {subscriptionsList.length === 0 ? (
                        <li className="py-10 text-center text-sm text-[var(--text-secondary)]">
                          Nenhuma assinatura cadastrada.
                        </li>
                      ) : (
                        subscriptionsList.map((sub) => {
                          const card = state.cards.find((c) => c.id === sub.cardId);
                          const billingDay = parseISODate(sub.date).day;
                          return (
                            <li
                              key={sub.id}
                              className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--bg-subtle)]/60"
                            >
                              <button
                                type="button"
                                onClick={() => handleEditSubscriptionEntry(sub)}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <TypeBadge kind={card ? 'cartao' : 'saida'} size="sm" />
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                    {sub.title}
                                  </p>
                                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                    {getFrequencyLabel(sub.frequency, sub.recurrenceMode)} · dia {billingDay} ·{' '}
                                    {card ? `No cartão ${card.name}` : 'Débito em conta'}
                                  </p>
                                </div>
                              </button>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="mr-1 text-sm font-bold tabular-nums text-[var(--text-primary)]">
                                  {formatBRL(sub.amount, state.settings.privacyMode)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleEditSubscriptionEntry(sub)}
                                  aria-label={`Editar assinatura ${sub.title}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                                >
                                  <Pencil className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => store.deleteEntryThisAndFuture(sub.id, 1, sub.date)}
                                  aria-label={`Excluir assinatura ${sub.title}`}
                                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--type-saida)]"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  </section>
                </div>
              )}

              {menuModule === 'metas' && (
                <GoalsModule
                  goals={state.goals}
                  monthlyCostOfLiving={currentMonthSummary.calculations.custoDeVida}
                  emergencyFundMonths={state.settings.emergencyFundMonths}
                  todayStr={todayStr}
                  privacy={state.settings.privacyMode}
                  onBack={() => setMenuModule('hub')}
                  onUpdateEmergencyMonths={(months) =>
                    store.updateSettings({ emergencyFundMonths: months })
                  }
                  onAddGoal={store.addGoal}
                  onUpdateGoal={store.updateGoal}
                  onDeleteGoal={store.deleteGoal}
                  onAddEntry={store.addEntry}
                />
              )}

              {menuModule === 'dividas' && (
                <DebtsModule
                  debts={state.debts}
                  todayStr={todayStr}
                  privacy={state.settings.privacyMode}
                  onBack={() => setMenuModule('hub')}
                  onAddDebt={store.addDebt}
                  onUpdateDebt={store.updateDebt}
                  onDeleteDebt={store.deleteDebt}
                  onAddEntry={store.addEntry}
                />
              )}

              {menuModule === 'simulador' && (
                <WhatIfModule
                  realState={store.realState}
                  scenarios={state.scenarios}
                  cards={state.cards}
                  tags={state.tags}
                  todayStr={todayStr}
                  privacy={state.settings.privacyMode}
                  onBack={() => setMenuModule('hub')}
                  onSaveScenario={store.saveScenario}
                  onDeleteScenario={store.deleteScenario}
                  onApplyScenario={store.applyScenarioToReal}
                />
              )}

              {menuModule === 'retrospectiva' && (
                <Wrapped2026Module
                  state={state}
                  todayStr={todayStr}
                  onBack={() => setMenuModule('hub')}
                />
              )}

              {menuModule === 'busca' && (
                <SearchExportModule
                  yearMonths={store.horizonYearMonths}
                  currentMonth={currentMonthSummary}
                  tags={state.tags}
                  cards={state.cards}
                  privacy={state.settings.privacyMode}
                  onBack={() => setMenuModule('hub')}
                  onEditEntry={handleOpenEdit}
                />
              )}

              {menuModule === 'configuracoes' && (
                <SettingsModule
                  state={state}
                  todayStr={todayStr}
                  onBack={() => setMenuModule('hub')}
                  onUpdateSettings={store.updateSettings}
                  onResetAll={store.resetAllData}
                  onImportJSON={store.importBackupJSON}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Discreet install banner when Chrome exposes beforeinstallprompt (auto-hidden in standalone) */}
      {!pwa.isInstalled && pwa.isInstallable && !installBannerDismissed && (
        <div
          className="no-print fixed right-3 left-3 z-40 mx-auto flex max-w-md items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-lg md:right-5 md:bottom-5 md:left-auto"
          style={{ bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))' }}
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
              Instalar Horizonte de Saldos
            </p>
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              Abrir direto da tela inicial em tela cheia
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={pwa.install}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 text-xs font-semibold text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Instalar
            </button>
            <button
              type="button"
              onClick={() => setInstallBannerDismissed(true)}
              aria-label="Fechar aviso de instalação"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Navigation (hidden during full-screen Horizonte IA chat) */}
      {!isAssistantOpen && (
        <MobileBottomNav
          activeTab={activeTab}
          onChangeTab={(tab) => {
            assistantReturnRef.current = null;
            setActiveTab(tab);
            setMenuModule('hub');
          }}
          onOpenAdd={() => handleOpenAdd(todayStr, 'diario')}
        />
      )}

      {/* Draggable Floating Assistant Button (auto-docks to edges, auto-hides over modals & chat) */}
      <FloatingAssistantButton
        visible={
          (state.settings.floatingAssistantButton ?? true) &&
          !isAssistantOpen &&
          !entrySheetOpen &&
          !selectedDayDate &&
          !horizonOpen &&
          !reconcileOpen &&
          !monthPickerOpen
        }
        onOpen={handleOpenAssistant}
        hasAlert={hasAssistantAlerts}
        aiActive={Boolean(state.settings.aiEnabled)}
      />

      {/* Sheets & Modals */}
      <EntrySheet
        open={entrySheetOpen}
        onClose={() => setEntrySheetOpen(false)}
        defaultDate={entryDefaultDate}
        todayStr={todayStr}
        defaultType={entryDefaultType}
        editingEntry={editingEntry}
        tags={state.tags}
        cards={state.cards}
        cardMode={state.settings.cardMode}
        historyEntries={state.entries}
        historyPurchases={state.cardPurchases}
        onSaveNew={(payload) => store.addEntry(payload)}
        onSaveEdit={(scope, entry, payload) => {
          if (scope === 'single') {
            store.updateEntrySingleOccurrence(entry.sourceId, entry.occurrenceIndex, {
              title: payload.title,
              amount: payload.amount,
              ...(payload.date ? { date: payload.date } : {}),
              status: payload.status,
              tagIds: payload.tagIds,
              notes: payload.notes,
            });
          } else {
            store.updateEntryThisAndFuture(entry.sourceId, entry.occurrenceIndex, entry.originalDate, {
              title: payload.title,
              amount: payload.amount,
              ...(payload.date ? { date: payload.date } : {}),
              status: payload.status,
              tagIds: payload.tagIds,
              notes: payload.notes,
              frequency: payload.frequency,
              recurrenceMode: payload.recurrenceMode,
              totalInstallments: payload.totalInstallments,
              ...(entry.type === 'assinatura' ? { cardId: payload.cardId } : {}),
            });
          }
        }}
        onDelete={(scope, entry) => {
          if (scope === 'single') {
            store.deleteEntrySingleOccurrence(entry.sourceId, entry.occurrenceIndex);
          } else {
            store.deleteEntryThisAndFuture(entry.sourceId, entry.occurrenceIndex, entry.originalDate);
          }
        }}
        onAddCardPurchase={(p) => store.addCardPurchase(p)}
      />

      <DayDetailSheet
        day={selectedDay}
        tags={state.tags}
        privacy={state.settings.privacyMode}
        onClose={() => setSelectedDayDate(null)}
        onAddOnDay={(date, type) => {
          setSelectedDayDate(null);
          handleOpenAdd(date, type);
        }}
        onEditEntry={(entry) => {
          setSelectedDayDate(null);
          handleOpenEdit(entry);
        }}
        onToggleStatus={store.toggleEntryStatus}
        onDeleteSingleOccurrence={store.deleteEntrySingleOccurrence}
        onDeleteThisAndFuture={store.deleteEntryThisAndFuture}
      />

      <HorizonteModal
        open={horizonOpen}
        onClose={() => setHorizonOpen(false)}
        yearMonths={store.horizonYearMonths}
        thresholds={state.settings.thresholds}
        privacy={state.settings.privacyMode}
        onUpdateThresholds={(patch) =>
          store.updateSettings({ thresholds: { ...state.settings.thresholds, ...patch } })
        }
        onJumpToMonth={(y, m) => {
          setAnchorYear(y);
          setAnchorMonth(m);
          setActiveTab('saldos');
        }}
      />

      <ReconcileModal
        open={reconcileOpen}
        onClose={() => setReconcileOpen(false)}
        currentProjected={todayProjectedBalance}
        todayStr={todayStr}
        onConfirm={store.reconcileBalance}
      />

      {/* Quick Month/Year Jump Picker */}
      {monthPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]">
          <div className="absolute inset-0" onClick={() => setMonthPickerOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Escolher mês e ano" className="animate-sheet-up relative z-10 w-full max-w-xs rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setAnchorYear((y) => y - 1)} aria-label="Ano anterior" className="p-1 text-[var(--text-secondary)]">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-base font-bold tabular-nums text-[var(--text-primary)]">{anchorYear}</span>
                <button type="button" onClick={() => setAnchorYear((y) => y + 1)} aria-label="Próximo ano" className="p-1 text-[var(--text-secondary)]">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <button type="button" onClick={() => setMonthPickerOpen(false)} aria-label="Fechar" className="p-1 text-[var(--text-secondary)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'].map((lbl, idx) => {
                const m = idx + 1;
                const active = m === anchorMonth;
                return (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      setAnchorMonth(m);
                      setMonthPickerOpen(false);
                    }}
                    className={`min-h-[40px] rounded-xl text-sm font-semibold lowercase transition-colors ${
                      active
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={store.toasts} onDismiss={store.dismissToast} />
    </div>
  );
}
