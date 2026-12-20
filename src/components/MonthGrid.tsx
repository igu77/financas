import React, { useState } from 'react';
import { ChevronDown, Plus, Scale, Sparkles } from 'lucide-react';
import type { DayProjection, GridColumnKey, MonthSummary } from '../types/finance';
import { formatBRL, formatMonthFull, formatMonthShort } from '../utils/format';
import {
  columnToBadgeKind,
  getTierCellStyle,
  PastDayCheckTriangle,
  TypeBadge,
} from './TypeBadge';

const DESKTOP_COLUMNS: Array<{ key: GridColumnKey; label: string }> = [
  { key: 'entradas', label: 'entradas' },
  { key: 'saidas', label: 'saídas' },
  { key: 'diarios', label: 'diários' },
  { key: 'economias', label: 'economias' },
  { key: 'cartao', label: 'cartão' },
];

const COLUMN_OPTIONS: Array<{ key: GridColumnKey; label: string }> = [
  { key: 'diarios', label: 'diários' },
  { key: 'entradas', label: 'entradas' },
  { key: 'saidas', label: 'saídas' },
  { key: 'economias', label: 'economias' },
  { key: 'cartao', label: 'cartão' },
];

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

interface CompactMonthColumnProps {
  summary: MonthSummary;
  privacy: boolean;
  activeColumn: GridColumnKey;
  onChangeColumn: (col: GridColumnKey) => void;
  onSelectDay: (day: DayProjection) => void;
  onQuickAddDaily: () => void;
  onOpenReconcile: () => void;
  onStartSim: () => void;
  simMode: boolean;
  onOpenCalcDrilldown: (key: 'performance' | 'economizado' | 'custo' | 'diario') => void;
  todayStr: string;
}

/** Mobile & Tablet crisp 3-column grid (dia | switchable dropdown | saldos) matching screenshot 1 */
export const MobileSaldosView: React.FC<CompactMonthColumnProps> = ({
  summary,
  privacy,
  activeColumn,
  onChangeColumn,
  onSelectDay,
  onQuickAddDaily,
  onOpenReconcile,
  onStartSim,
  simMode,
  onOpenCalcDrilldown,
  todayStr,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const currentOption = COLUMN_OPTIONS.find((o) => o.key === activeColumn) ?? COLUMN_OPTIONS[0];
  const todayRow = summary.days.find((d) => d.date === todayStr);
  const { calculations } = summary;

  return (
    <div className="flex flex-col pb-24">
      {/* Compact 4-calculation strip (clicáveis / drill-down) */}
      <div className="grid grid-cols-2 gap-2 px-3 pt-2 pb-2 sm:grid-cols-4">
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

      {/* Quick daily chip + discreet shortcuts */}
      <div className="flex items-center justify-between gap-2 px-3 pb-2">
        <button
          type="button"
          onClick={onQuickAddDaily}
          className="flex min-h-[40px] flex-1 items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-left transition-colors hover:border-[var(--border-strong)]"
        >
          <div className="flex items-center gap-2 min-w-0">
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

        <button
          type="button"
          onClick={onOpenReconcile}
          aria-label="Conciliar saldo com o banco"
          title="Ajustar ao banco"
          className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <Scale className="h-4 w-4" />
        </button>

        {!simMode && (
          <button
            type="button"
            onClick={onStartSim}
            aria-label="Iniciar simulação manual"
            title="Simular cenário"
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
          >
            <Sparkles className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Column header row matching screenshot 1 */}
      <div className="sticky top-[56px] z-20 flex items-center border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[13px] font-medium text-[var(--text-secondary)]">
        <div className="w-[52px] shrink-0 border-r border-[var(--border-hairline)] py-2.5 text-center lowercase">
          dia
        </div>

        <div className="relative flex flex-1 items-center px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => setDropdownOpen((v) => !v)}
            aria-expanded={dropdownOpen}
            className="inline-flex min-h-[34px] items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-[13px] font-semibold lowercase text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <TypeBadge kind={columnToBadgeKind(activeColumn)} size="sm" />
            <span>{currentOption.label}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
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
                className="animate-fade-in absolute top-full left-2.5 z-40 mt-1 w-44 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 shadow-lg"
              >
                {COLUMN_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onChangeColumn(opt.key);
                      setDropdownOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-[13.5px] lowercase transition-colors ${
                      opt.key === activeColumn
                        ? 'bg-[var(--accent-primary-soft)] font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <TypeBadge kind={columnToBadgeKind(opt.key)} size="sm" />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="w-[140px] shrink-0 py-2.5 pr-3.5 text-right lowercase">
          saldos
        </div>
      </div>

      {/* Daily rows matching screenshot 1 */}
      <div className="flex flex-col bg-[var(--bg-surface)]">
        {summary.days.map((day, idx) => {
          const isAlt = idx % 2 === 1;
          const { value, isQuota } = getDayColumnValue(day, activeColumn);
          const isZero = Math.abs(value) < 0.005;

          return (
            <button
              key={day.date}
              id={`mobile-day-row-${day.date}`}
              type="button"
              onClick={() => onSelectDay(day)}
              className="flex min-h-[46px] w-full items-stretch border-b border-[var(--border-hairline)] text-left transition-colors active:bg-[var(--bg-elevated)]"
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

              <div
                className="flex w-[140px] shrink-0 items-center justify-end px-3.5 text-[14.5px] font-semibold tabular-nums"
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
          <div className="flex flex-1 items-center justify-between px-3">
            <TypeBadge kind={columnToBadgeKind(activeColumn)} size="sm" />
            <span className="text-[14px] tabular-nums text-[var(--text-primary)]">
              {formatBRL(getMonthColumnTotal(summary, activeColumn), privacy)}
            </span>
          </div>
          <div
            className="flex w-[140px] shrink-0 items-center justify-end px-3.5 text-[14.5px] font-bold tabular-nums"
            style={getTierCellStyle(summary.closingTier)}
          >
            {formatBRL(summary.closingBalance, privacy)}
          </div>
        </div>
      </div>
    </div>
  );
};
