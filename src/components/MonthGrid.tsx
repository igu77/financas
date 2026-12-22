import React, { useState } from 'react';
import { CalendarDays, Check, ChevronDown, Plus, Scale, Sparkles, Table2 } from 'lucide-react';
import type {
  DayProjection,
  ExpandedEntry,
  GridColumnKey,
  MobileColumnFilter,
  MonthSummary,
} from '../types/finance';
import { formatBRL, formatMonthFull, formatMonthShort } from '../utils/format';
import { triggerHaptic } from '../native/haptics';
import { MonthlyCalendarView } from './MonthlyCalendarView';
import {
  columnToBadgeKind,
  entryTypeToBadgeKind,
  getTierCellStyle,
  mobileColumnToBadgeKind,
  PastDayCheckTriangle,
  TypeBadge,
  type BadgeKind,
} from './TypeBadge';

const DESKTOP_COLUMNS: Array<{ key: GridColumnKey; label: string }> = [
  { key: 'entradas', label: 'entradas' },
  { key: 'saidas', label: 'saídas' },
  { key: 'diarios', label: 'diários' },
  { key: 'economias', label: 'economias' },
  { key: 'cartao', label: 'cartão' },
];

const MOBILE_COLUMN_OPTIONS: Array<{
  key: MobileColumnFilter;
  label: string;
  subtitle?: string;
}> = [
  { key: 'todas', label: 'todas', subtitle: 'Todas as movimentações' },
  { key: 'diarios', label: 'diários' },
  { key: 'entradas', label: 'entradas' },
  { key: 'saidas', label: 'saídas' },
  { key: 'economias', label: 'economias' },
  { key: 'assinaturas', label: 'assinaturas' },
  { key: 'cartao', label: 'cartão' },
];

function getDaySubscriptions(day: DayProjection): { items: ExpandedEntry[]; total: number } {
  const items = day.entries.filter((e) => e.type === 'assinatura');
  const total = items.reduce((sum, e) => sum + Math.abs(e.amount), 0);
  return { items, total };
}

function getMonthSubscriptionsTotal(summary: MonthSummary): number {
  return summary.days.reduce((sum, day) => sum + getDaySubscriptions(day).total, 0);
}

function getMonthNetResult(summary: MonthSummary): number {
  const { totals } = summary;
  return (
    totals.entradas -
    totals.saidas -
    totals.cartao -
    totals.diariosConsiderado -
    totals.economias +
    totals.conciliacaoDelta
  );
}

function getAllModeEntryMeta(entry: ExpandedEntry): {
  badgeKind: BadgeKind;
  isPositive: boolean;
  valueClass: string;
} {
  const isPositive =
    entry.type === 'entrada' ||
    (entry.type === 'conciliacao' && (entry.reconciliationDelta ?? entry.amount) >= 0);

  const badgeKind: BadgeKind =
    entry.type === 'assinatura'
      ? 'assinatura'
      : entryTypeToBadgeKind(entry.type, entry.reconciliationDelta);

  if (isPositive) {
    return { badgeKind, isPositive: true, valueClass: 'text-[var(--type-entrada)]' };
  }
  if (entry.type === 'economia') {
    return { badgeKind, isPositive: false, valueClass: 'text-[var(--type-economia)]' };
  }
  if (entry.type === 'diario') {
    return { badgeKind, isPositive: false, valueClass: 'text-[var(--type-diario)]' };
  }
  if (entry.type === 'cartao') {
    return { badgeKind, isPositive: false, valueClass: 'text-[var(--type-cartao)]' };
  }
  return { badgeKind, isPositive: false, valueClass: 'text-[var(--text-primary)]' };
}

function getDayColumnValue(day: DayProjection, col: GridColumnKey): { value: number; isQuota: boolean } {
  switch (col) {
    case 'entradas':
      return { value: day.entradas, isQuota: false };
    case 'saidas':
      return { value: day.saidas, isQuota: false };
    case 'diarios':
      return { value: day.diariosConsiderado, isQuota: day.diarioUsouCota };
    case 'economias':
      return { value: day.economias, isQuota: false };
    case 'cartao':
      return { value: day.cartao, isQuota: false };
  }
}

function getMonthColumnTotal(summary: MonthSummary, col: GridColumnKey): number {
  switch (col) {
    case 'entradas':
      return summary.totals.entradas;
    case 'saidas':
      return summary.totals.saidas;
    case 'diarios':
      return summary.totals.diariosConsiderado;
    case 'economias':
      return summary.totals.economias;
    case 'cartao':
      return summary.totals.cartao;
  }
}

interface DesktopMonthTableProps {
  summary: MonthSummary;
  privacy: boolean;
  onSelectDay: (day: DayProjection) => void;
  onQuickAddType?: (date: string, col: GridColumnKey) => void;
}

/** Full 7-column spreadsheet month grid matching the desktop reference screenshot */
export const DesktopMonthTable: React.FC<DesktopMonthTableProps> = ({
  summary,
  privacy,
  onSelectDay,
}) => {
  return (
    <section
      aria-label={`Projeção de ${formatMonthFull(summary.year, summary.month)}`}
      className="flex w-[800px] shrink-0 flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-2.5">
        <h2 className="text-[15px] font-semibold lowercase tracking-tight text-[var(--text-primary)]">
          {formatMonthFull(summary.year, summary.month)}
        </h2>
        <span className="text-xs text-[var(--text-secondary)] tabular-nums">
          cota diária {formatBRL(summary.dailyQuota, privacy)}
        </span>
      </div>

      <table className="w-full table-fixed border-collapse text-left text-[12px]">
        <thead>
          <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[11.5px] font-semibold text-[var(--text-secondary)]">
            <th className="w-[42px] border-r border-[var(--border-hairline)] px-1 py-2.5 text-center font-medium lowercase">
              dia
            </th>
            {DESKTOP_COLUMNS.map((col) => (
              <th
                key={col.key}
                className="w-[126px] border-r border-[var(--border-hairline)] px-2 py-2.5 font-semibold lowercase"
              >
                <div className="flex items-center justify-between gap-1">
                  <TypeBadge kind={columnToBadgeKind(col.key)} size="xs" />
                  <span className="text-[var(--text-primary)]">{col.label}</span>
                </div>
              </th>
            ))}
            <th className="w-[128px] px-2.5 py-2.5 text-right font-semibold lowercase text-[var(--text-secondary)]">
              saldos
            </th>
          </tr>
        </thead>

        <tbody>
          {summary.days.map((day, idx) => {
            const isAlt = idx % 2 === 1;
            const rowBg = day.isToday ? 'bg-[var(--bg-elevated)]/60' : 'hover:bg-[var(--bg-subtle)]';
            return (
              <tr
                key={day.date}
                id={`day-row-${day.date}`}
                onClick={() => onSelectDay(day)}
                className={`cursor-pointer border-b border-[var(--border-hairline)] transition-colors ${rowBg}`}
              >
                <td
                  className={`relative h-[33px] border-r border-[var(--border-hairline)] px-1 text-center font-semibold tabular-nums ${
                    day.isToday
                      ? 'bg-[var(--today-bg)] text-[var(--today-text)]'
                      : isAlt
                        ? 'bg-[var(--day-alt-bg)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  {day.isPast && !day.isToday && <PastDayCheckTriangle />}
                  <span className="relative z-10">{day.day}</span>
                </td>

                {DESKTOP_COLUMNS.map((col) => {
                  const { value, isQuota } = getDayColumnValue(day, col.key);
                  const isZero = Math.abs(value) < 0.005;
                  return (
                    <td
                      key={col.key}
                      className="h-[33px] border-r border-[var(--border-hairline)] px-2 tabular-nums"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <TypeBadge
                          kind={
                            col.key === 'diarios' && isQuota
                              ? 'diario_prev'
                              : columnToBadgeKind(col.key)
                          }
                          size="xs"
                          muted={isZero}
                        />
                        <span
                          className={`whitespace-nowrap text-right text-[11.5px] ${
                            isZero
                              ? 'text-[var(--text-muted)] opacity-40'
                              : isQuota
                                ? 'text-[var(--text-secondary)]'
                                : 'font-medium text-[var(--text-primary)]'
                          }`}
                        >
                          {formatBRL(value, privacy)}
                        </span>
                      </div>
                    </td>
                  );
                })}

                <td
                  className="h-[33px] whitespace-nowrap px-2.5 text-right text-[12px] font-semibold tabular-nums transition-colors"
                  style={getTierCellStyle(day.tier)}
                >
                  {formatBRL(day.runningBalance, privacy)}
                </td>
              </tr>
            );
          })}
        </tbody>

        <tfoot>
          <tr className="border-t border-[var(--border-strong)] bg-[var(--bg-subtle)] font-semibold">
            <td className="border-r border-[var(--border-hairline)] px-1 py-2.5 text-center text-[11px] text-[var(--text-secondary)]">
              Σ
            </td>
            {DESKTOP_COLUMNS.map((col) => (
              <td
                key={col.key}
                className="border-r border-[var(--border-hairline)] px-2 py-2.5 tabular-nums"
              >
                <div className="flex items-center justify-between gap-1">
                  <TypeBadge kind={columnToBadgeKind(col.key)} size="xs" />
                  <span className="whitespace-nowrap text-right text-[11.5px] text-[var(--text-primary)]">
                    {formatBRL(getMonthColumnTotal(summary, col.key), privacy)}
                  </span>
                </div>
              </td>
            ))}
            <td
              className="whitespace-nowrap px-2.5 py-2.5 text-right text-[12px] font-bold tabular-nums"
              style={getTierCellStyle(summary.closingTier)}
            >
              {formatBRL(summary.closingBalance, privacy)}
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
};

export type SaldosViewMode = 'lista' | 'calendario';

interface SaldosViewToggleProps {
  viewMode: SaldosViewMode;
  onChange: (mode: SaldosViewMode) => void;
  compactOnMd?: boolean;
}

/** Compact segmented control to switch between Lista and Calendário (heatmap) views */
export const SaldosViewToggle: React.FC<SaldosViewToggleProps> = ({
  viewMode,
  onChange,
  compactOnMd = false,
}) => {
  const handleSelect = (mode: SaldosViewMode) => {
    if (mode !== viewMode) {
      triggerHaptic('light');
      onChange(mode);
    }
  };

  const labelClass = compactOnMd ? 'hidden lg:inline' : 'inline';

  return (
    <div
      role="group"
      aria-label="Modo de visualização de Saldos"
      className="inline-flex shrink-0 items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5"
    >
      <button
        type="button"
        onClick={() => handleSelect('lista')}
        aria-label="Visualização em lista"
        aria-pressed={viewMode === 'lista'}
        title="Lista"
        className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2.5 text-xs font-semibold transition-colors ${
          viewMode === 'lista'
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Table2 className="h-3.5 w-3.5 shrink-0" />
        <span className={labelClass}>Lista</span>
      </button>
      <button
        type="button"
        onClick={() => handleSelect('calendario')}
        aria-label="Visualização em calendário"
        aria-pressed={viewMode === 'calendario'}
        title="Calendário"
        className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[10px] px-2.5 text-xs font-semibold transition-colors ${
          viewMode === 'calendario'
            ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <CalendarDays className="h-3.5 w-3.5 shrink-0" />
        <span className={labelClass}>Calendário</span>
      </button>
    </div>
  );
};

interface CompactMonthColumnProps {
  summary: MonthSummary;
  previousSummary: MonthSummary;
  privacy: boolean;
  viewMode: SaldosViewMode;
  onChangeViewMode: (mode: SaldosViewMode) => void;
  activeColumn: MobileColumnFilter;
  onChangeColumn: (col: MobileColumnFilter) => void;
  onSelectDay: (day: DayProjection) => void;
  onQuickAddDaily: () => void;
  onOpenReconcile: () => void;
  onStartSim: () => void;
  simMode: boolean;
  onOpenCalcDrilldown: (key: 'performance' | 'economizado' | 'custo' | 'diario') => void;
  todayStr: string;
  calendarShowValues?: boolean;
  onToggleCalendarShowValues?: () => void;
}

/** Mobile & Tablet crisp 3-column grid (Lista) + 1-month Heatmap Calendar switchable view */
export const MobileSaldosView: React.FC<CompactMonthColumnProps> = ({
  summary,
  previousSummary,
  privacy,
  viewMode,
  onChangeViewMode,
  activeColumn,
  onChangeColumn,
  onSelectDay,
  onQuickAddDaily,
  onOpenReconcile,
  onStartSim,
  simMode,
  onOpenCalcDrilldown,
  todayStr,
  calendarShowValues,
  onToggleCalendarShowValues,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const currentOption =
    MOBILE_COLUMN_OPTIONS.find((o) => o.key === activeColumn) ?? MOBILE_COLUMN_OPTIONS[0];
  const todayRow = summary.days.find((d) => d.date === todayStr);
  const { calculations } = summary;
  const monthNetResult = getMonthNetResult(summary);
  const monthSubsTotal = getMonthSubscriptionsTotal(summary);

  return (
    <div className={`flex flex-col ${viewMode === 'lista' ? 'pb-24' : ''}`}>
      {/* Balanced top toolbar: Lista | Calendário switcher + Conciliar & Simular */}
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2">
        <SaldosViewToggle viewMode={viewMode} onChange={onChangeViewMode} />

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenReconcile}
            aria-label="Conciliar saldo com o banco"
            title="Ajustar ao banco"
            className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Scale className="h-4 w-4" />
          </button>

          {!simMode && (
            <button
              type="button"
              onClick={onStartSim}
              aria-label="Iniciar simulação manual"
              title="Simular cenário"
              className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
            >
              <Sparkles className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Quick daily chip (always full-width, never squeezed) */}
      <div className="px-3 pb-2">
        <button
          type="button"
          onClick={onQuickAddDaily}
          className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-left transition-colors hover:border-[var(--border-strong)]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <TypeBadge kind="diario" size="sm" />
            <div className="truncate text-[12px]">
              <span className="font-semibold text-[var(--text-primary)]">Diário hoje: </span>
              <span className="tabular-nums text-[var(--text-secondary)]">
                {formatBRL(todayRow?.diariosRealizado ?? 0, privacy)} / {formatBRL(summary.dailyQuota, privacy)}
              </span>
            </div>
          </div>
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--type-diario)] text-white">
            <Plus className="h-3.5 w-3.5" strokeWidth={2.8} />
          </span>
        </button>
      </div>

      {viewMode === 'calendario' ? (
        <MonthlyCalendarView
          summary={summary}
          previousSummary={previousSummary}
          todayStr={todayStr}
          privacy={privacy}
          onSelectDay={onSelectDay}
          onOpenCalcDrilldown={onOpenCalcDrilldown}
          idPrefix="mobile-"
          showValues={calendarShowValues}
          onToggleShowValues={onToggleCalendarShowValues}
        />
      ) : (
        <>
          {/* Compact 4-calculation strip (clicáveis / drill-down) */}
          <div className="grid grid-cols-2 gap-2 px-3 pb-2 sm:grid-cols-4">
            <button
              type="button"
              onClick={() => onOpenCalcDrilldown('performance')}
              className="flex flex-col items-start rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">performance</span>
              <span
                className={`mt-0.5 text-[14px] font-bold tabular-nums ${
                  calculations.performance < 0 ? 'text-[var(--type-saida)]' : 'text-[var(--text-primary)]'
                }`}
              >
                {formatBRL(calculations.performance, privacy)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCalcDrilldown('economizado')}
              className="flex flex-col items-start rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">economizado</span>
              <span className="mt-0.5 text-[14px] font-bold tabular-nums text-[var(--text-primary)]">
                {calculations.economizadoPercent.toFixed(1).replace('.', ',')}%
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCalcDrilldown('custo')}
              className="flex flex-col items-start rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">custo de vida</span>
              <span className="mt-0.5 text-[14px] font-bold tabular-nums text-[var(--text-primary)]">
                {formatBRL(calculations.custoDeVida, privacy)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCalcDrilldown('diario')}
              className="flex flex-col items-start rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-subtle)]"
            >
              <span className="text-[11px] font-medium lowercase text-[var(--text-secondary)]">diário médio</span>
              <span className="mt-0.5 text-[14px] font-bold tabular-nums text-[var(--text-primary)]">
                {formatBRL(calculations.diarioMedio, privacy)}
              </span>
            </button>
          </div>

          {/* Column header row */}
          <div className="sticky top-[56px] z-20 flex items-center border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-secondary)]">
        <div className="w-[52px] shrink-0 border-r border-[var(--border-hairline)] py-2.5 text-center lowercase">
          dia
        </div>

        <div className="relative flex min-w-0 flex-1 items-center px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setDropdownOpen((v) => !v);
            }}
            aria-expanded={dropdownOpen}
            aria-haspopup="menu"
            className="inline-flex min-h-[34px] items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-[13px] font-semibold lowercase text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <TypeBadge kind={mobileColumnToBadgeKind(activeColumn)} size="sm" />
            <span className="truncate">{currentOption.label}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
                dropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {dropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setDropdownOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                aria-label="Filtrar coluna de movimentações"
                className="animate-fade-in absolute top-full left-2.5 z-40 mt-1.5 w-60 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 shadow-xl"
              >
                {MOBILE_COLUMN_OPTIONS.map((opt) => {
                  const isActive = opt.key === activeColumn;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      role="menuitemradio"
                      aria-checked={isActive}
                      onClick={() => {
                        triggerHaptic('light');
                        onChangeColumn(opt.key);
                        setDropdownOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TypeBadge kind={mobileColumnToBadgeKind(opt.key)} size="sm" />
                        <div className="min-w-0">
                          <span
                            className={`block truncate text-[13.5px] lowercase leading-tight ${
                              isActive ? 'font-bold' : 'font-medium'
                            }`}
                          >
                            {opt.label}
                          </span>
                          {opt.subtitle && (
                            <span className="mt-0.5 block truncate text-[11px] font-normal text-[var(--text-secondary)]">
                              {opt.subtitle}
                            </span>
                          )}
                        </div>
                      </div>
                      {isActive && (
                        <Check
                          className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                          strokeWidth={2.6}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="w-[128px] shrink-0 py-2.5 pr-3 text-right lowercase sm:w-[140px] sm:pr-3.5">
          saldos
        </div>
      </div>

      {/* Daily rows */}
      <div className="flex flex-col bg-[var(--bg-surface)]">
        {summary.days.map((day, idx) => {
          const isAlt = idx % 2 === 1;

          const renderCenterCell = () => {
            if (activeColumn === 'todas') {
              const entries = day.entries;
              const visibleEntries = entries.slice(0, 3);
              const extraCount = entries.length - visibleEntries.length;
              const showQuota = day.diarioUsouCota && day.diariosCota > 0;

              if (entries.length > 0) {
                return (
                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-2.5 py-2">
                    {visibleEntries.map((entry) => {
                      const meta = getAllModeEntryMeta(entry);
                      return (
                        <div
                          key={entry.instanceId}
                          className="flex min-w-0 items-center justify-between gap-1.5"
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <TypeBadge kind={meta.badgeKind} size="xs" />
                            <span className="truncate text-[11.5px] font-medium leading-tight text-[var(--text-primary)]">
                              {entry.title}
                            </span>
                          </div>
                          <span
                            className={`shrink-0 whitespace-nowrap text-[11.5px] font-semibold tabular-nums leading-tight ${meta.valueClass}`}
                          >
                            {meta.isPositive && !privacy ? '+' : ''}
                            {formatBRL(Math.abs(entry.amount), privacy)}
                          </span>
                        </div>
                      );
                    })}

                    {extraCount > 0 && (
                      <div className="flex items-center justify-end">
                        <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                          +{extraCount} mais
                        </span>
                      </div>
                    )}

                    {showQuota && (
                      <div className="flex min-w-0 items-center justify-between gap-1.5 opacity-70">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <TypeBadge kind="diario_prev" size="xs" />
                          <span className="truncate text-[10.5px] leading-tight text-[var(--text-secondary)]">
                            cota diário
                          </span>
                        </div>
                        <span className="shrink-0 whitespace-nowrap text-[10.5px] tabular-nums leading-tight text-[var(--text-secondary)]">
                          {formatBRL(day.diariosCota, privacy)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              }

              if (showQuota) {
                return (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-2.5 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <TypeBadge kind="diario_prev" size="sm" />
                      <span className="truncate text-[12px] text-[var(--text-secondary)]">
                        cota diário
                      </span>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[13px] tabular-nums text-[var(--text-secondary)]">
                      {formatBRL(day.diariosCota, privacy)}
                    </span>
                  </div>
                );
              }

              return (
                <div className="flex flex-1 items-center justify-end px-3">
                  <span className="text-[13px] text-[var(--text-muted)] opacity-45">—</span>
                </div>
              );
            }

            if (activeColumn === 'assinaturas') {
              const { items, total } = getDaySubscriptions(day);
              const isZero = items.length === 0 || Math.abs(total) < 0.005;
              return (
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <TypeBadge kind="assinatura" size="sm" muted={isZero} />
                    {!isZero && (
                      <span className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                        {items.length === 1 ? items[0].title : `${items.length} assinaturas`}
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap text-[13.5px] tabular-nums ${
                      isZero
                        ? 'text-[var(--text-muted)] opacity-60'
                        : 'font-semibold text-[var(--text-primary)]'
                    }`}
                  >
                    {formatBRL(total, privacy)}
                  </span>
                </div>
              );
            }

            const { value, isQuota } = getDayColumnValue(day, activeColumn);
            const isZero = Math.abs(value) < 0.005;
            return (
              <div className="flex flex-1 items-center justify-between gap-2 px-3">
                <TypeBadge
                  kind={
                    activeColumn === 'diarios' && isQuota
                      ? 'diario_prev'
                      : columnToBadgeKind(activeColumn)
                  }
                  size="sm"
                  muted={isZero}
                />
                <span
                  className={`text-[14px] tabular-nums ${
                    isZero
                      ? 'text-[var(--text-muted)] opacity-60'
                      : isQuota
                        ? 'text-[var(--text-secondary)]'
                        : 'font-medium text-[var(--text-primary)]'
                  }`}
                >
                  {formatBRL(value, privacy)}
                </span>
              </div>
            );
          };

          return (
            <button
              key={day.date}
              id={`mobile-day-row-${day.date}`}
              type="button"
              onClick={() => onSelectDay(day)}
              className="flex min-h-[48px] w-full items-stretch border-b border-[var(--border-hairline)] text-left transition-colors active:bg-[var(--bg-elevated)]"
            >
              <div
                className={`relative flex w-[52px] shrink-0 items-center justify-center border-r border-[var(--border-hairline)] text-[14px] font-semibold tabular-nums ${
                  day.isToday
                    ? 'bg-[var(--today-bg)] text-[var(--today-text)]'
                    : isAlt
                      ? 'bg-[var(--day-alt-bg)] text-[var(--text-primary)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                {day.isPast && !day.isToday && <PastDayCheckTriangle />}
                <span className="relative z-10">{day.day}</span>
              </div>

              {renderCenterCell()}

              <div
                className="flex w-[128px] shrink-0 items-center justify-end px-2.5 text-[13.5px] font-semibold tabular-nums sm:w-[140px] sm:px-3.5 sm:text-[14.5px]"
                style={getTierCellStyle(day.tier)}
              >
                {formatBRL(day.runningBalance, privacy)}
              </div>
            </button>
          );
        })}

        {/* Month totals footer row */}
        <div className="flex min-h-[48px] items-stretch border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] font-semibold">
          <div className="flex w-[52px] shrink-0 items-center justify-center border-r border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
            {formatMonthShort(summary.year, summary.month).slice(0, 3)}
          </div>
          <div className="flex min-w-0 flex-1 items-center justify-between gap-2 px-3">
            {activeColumn === 'todas' ? (
              <>
                <div className="flex min-w-0 items-center gap-1.5">
                  <TypeBadge kind="todas" size="sm" />
                  <span className="truncate text-[11.5px] font-medium lowercase text-[var(--text-secondary)]">
                    resultado
                  </span>
                </div>
                <span
                  className={`shrink-0 whitespace-nowrap text-[13.5px] font-bold tabular-nums ${
                    monthNetResult >= 0
                      ? 'text-[var(--type-entrada)]'
                      : 'text-[var(--type-saida)]'
                  }`}
                >
                  {monthNetResult > 0 && !privacy ? '+' : ''}
                  {formatBRL(monthNetResult, privacy)}
                </span>
              </>
            ) : activeColumn === 'assinaturas' ? (
              <>
                <TypeBadge kind="assinatura" size="sm" />
                <span className="whitespace-nowrap text-[14px] tabular-nums text-[var(--text-primary)]">
                  {formatBRL(monthSubsTotal, privacy)}
                </span>
              </>
            ) : (
              <>
                <TypeBadge kind={columnToBadgeKind(activeColumn)} size="sm" />
                <span className="whitespace-nowrap text-[14px] tabular-nums text-[var(--text-primary)]">
                  {formatBRL(getMonthColumnTotal(summary, activeColumn), privacy)}
                </span>
              </>
            )}
          </div>
          <div
            className="flex w-[128px] shrink-0 items-center justify-end px-2.5 text-[13.5px] font-bold tabular-nums sm:w-[140px] sm:px-3.5 sm:text-[14.5px]"
            style={getTierCellStyle(summary.closingTier)}
          >
            {formatBRL(summary.closingBalance, privacy)}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
