import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { BalanceTier, DayProjection, MonthSummary } from '../types/finance';
import { formatBRL, formatMonthFull, getWeekdayUTC } from '../utils/format';
import { triggerHaptic } from '../native/haptics';
import {
  computeHeatmapLevel,
  computeMonthComparison,
  formatCompactBRLValue,
  getDayMetricValue,
  getMonthMetricDailyAverage,
  getMonthMetricTotal,
  type CalendarMetricKey,
  type HeatmapLevel,
} from '../utils/calendarHeatmap';
import { getTierCellStyle } from './TypeBadge';

const CAL_SHOW_VALUES_KEY = 'horizonte_cal_show_values';
const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const;
const HEATMAP_LEVELS: ReadonlyArray<HeatmapLevel> = [0, 1, 2, 3, 4];
const TRAFFIC_TIERS: ReadonlyArray<BalanceTier> = [
  'danger_deep',
  'danger',
  'yellow',
  'green',
  'green_deep',
];

function loadInitialShowValues(): boolean {
  try {
    return window.localStorage.getItem(CAL_SHOW_VALUES_KEY) === 'true';
  } catch {
    return false;
  }
}

interface MetricConfig {
  key: CalendarMetricKey;
  shortLabel: string;
  highlightLabel: string;
  colorVar: string;
  underlineClass: string;
  labelColorClass: string;
  drilldownKey: 'performance' | 'economizado' | 'custo' | 'diario';
  lowerIsBetter: boolean;
}

const METRICS: ReadonlyArray<MetricConfig> = [
  {
    key: 'entradas',
    shortLabel: '↑ ENTRADAS',
    highlightLabel: 'Entradas no mês',
    colorVar: 'var(--type-entrada)',
    underlineClass: 'border-[var(--type-entrada)]',
    labelColorClass: 'text-[var(--type-entrada)]',
    drilldownKey: 'performance',
    lowerIsBetter: false,
  },
  {
    key: 'despesas',
    shortLabel: '↓ DESPESAS',
    highlightLabel: 'Gasto no mês',
    colorVar: 'var(--type-saida)',
    underlineClass: 'border-[var(--type-saida)]',
    labelColorClass: 'text-[var(--type-saida)]',
    drilldownKey: 'custo',
    lowerIsBetter: true,
  },
  {
    key: 'pendentes',
    shortLabel: 'PENDENTE',
    highlightLabel: 'Pendente no mês',
    colorVar: 'var(--accent-primary)',
    underlineClass: 'border-[var(--accent-primary)]',
    labelColorClass: 'text-[var(--accent-primary)]',
    drilldownKey: 'performance',
    lowerIsBetter: true,
  },
  {
    key: 'saldos',
    shortLabel: 'SALDOS',
    highlightLabel: 'Saldo final projetado',
    colorVar: 'var(--text-primary)',
    underlineClass: 'border-[var(--text-primary)]',
    labelColorClass: 'text-[var(--text-secondary)]',
    drilldownKey: 'performance',
    lowerIsBetter: false,
  },
];

function getMetricHeatmapStyle(
  level: HeatmapLevel,
  colorVar: string
): React.CSSProperties {
  switch (level) {
    case 0:
      return {
        backgroundColor: 'var(--bg-subtle)',
        color: 'var(--text-muted)',
      };
    case 1:
      return {
        backgroundColor: `color-mix(in srgb, ${colorVar} 18%, var(--bg-subtle))`,
        color: 'var(--text-primary)',
      };
    case 2:
      return {
        backgroundColor: `color-mix(in srgb, ${colorVar} 36%, var(--bg-subtle))`,
        color: 'var(--text-primary)',
      };
    case 3:
      return {
        backgroundColor: `color-mix(in srgb, ${colorVar} 64%, var(--bg-subtle))`,
        color: '#ffffff',
      };
    case 4:
      return {
        backgroundColor: `color-mix(in srgb, ${colorVar} 92%, var(--bg-subtle))`,
        color: '#ffffff',
      };
  }
}

export interface MonthlyCalendarViewProps {
  summary: MonthSummary;
  previousSummary: MonthSummary;
  todayStr: string;
  privacy: boolean;
  onSelectDay: (day: DayProjection) => void;
  onOpenCalcDrilldown: (key: 'performance' | 'economizado' | 'custo' | 'diario') => void;
  idPrefix?: string;
  showValues?: boolean;
  onToggleShowValues?: () => void;
}

export const MonthlyCalendarView: React.FC<MonthlyCalendarViewProps> = ({
  summary,
  previousSummary,
  todayStr,
  privacy,
  onSelectDay,
  onOpenCalcDrilldown,
  idPrefix = '',
  showValues: controlledShowValues,
  onToggleShowValues,
}) => {
  const [activeMetric, setActiveMetric] = useState<CalendarMetricKey>('despesas');
  const [internalShowValues, setInternalShowValues] = useState<boolean>(loadInitialShowValues);
  const showValues = controlledShowValues ?? internalShowValues;

  const handleToggleValues = () => {
    triggerHaptic('light');
    if (onToggleShowValues) {
      onToggleShowValues();
      return;
    }
    setInternalShowValues((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CAL_SHOW_VALUES_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  const handleSelectMetric = (metric: CalendarMetricKey) => {
    if (metric !== activeMetric) {
      triggerHaptic('light');
      setActiveMetric(metric);
    }
  };

  const activeConfig = useMemo(
    () => METRICS.find((m) => m.key === activeMetric) ?? METRICS[1],
    [activeMetric]
  );

  const monthTotals = useMemo(
    () => ({
      entradas: getMonthMetricTotal(summary, 'entradas'),
      despesas: getMonthMetricTotal(summary, 'despesas'),
      pendentes: getMonthMetricTotal(summary, 'pendentes'),
      saldos: getMonthMetricTotal(summary, 'saldos'),
    }),
    [summary]
  );

  const previousActiveTotal = useMemo(
    () => getMonthMetricTotal(previousSummary, activeMetric),
    [previousSummary, activeMetric]
  );

  const currentActiveTotal = monthTotals[activeMetric];

  const comparison = useMemo(
    () => computeMonthComparison(currentActiveTotal, previousActiveTotal),
    [currentActiveTotal, previousActiveTotal]
  );

  const dailyAverage = useMemo(
    () => getMonthMetricDailyAverage(summary, activeMetric),
    [summary, activeMetric]
  );

  const leadingEmptyCells = useMemo(
    () => getWeekdayUTC(summary.year, summary.month, 1),
    [summary.year, summary.month]
  );

  const dayMetrics = useMemo(
    () => summary.days.map((day) => ({ day, metric: getDayMetricValue(day, activeMetric) })),
    [summary.days, activeMetric]
  );

  const maxPositiveValue = useMemo(() => {
    if (activeMetric === 'saldos') return 0;
    let maxReal = 0;
    let maxAny = 0;
    for (const { day, metric } of dayMetrics) {
      if (metric.value > maxAny) maxAny = metric.value;
      if (!(activeMetric === 'despesas' && day.isFuture && metric.isProjectedOnly)) {
        if (metric.value > maxReal) maxReal = metric.value;
      }
    }
    return maxReal > 0 ? maxReal : maxAny;
  }, [dayMetrics, activeMetric]);

  const monthTitle = formatMonthFull(summary.year, summary.month);
  const effectiveShowValues = showValues && !privacy;

  const isPositiveOutcome =
    comparison.direction === 'equal'
      ? null
      : activeConfig.lowerIsBetter
        ? comparison.direction === 'down'
        : comparison.direction === 'up';

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5 px-3 pt-1 pb-24 md:px-0 md:pt-0 md:pb-8">
      {/* Main Card: Atividade (1 mês por vez) */}
      <section
        aria-label={`Atividade de ${monthTitle}`}
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5"
      >
        {/* Top Row: Title + Month Subtitle + Circular R$ Toggle */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
              Atividade
            </h2>
            <p className="text-xs capitalize text-[var(--text-secondary)]">
              {monthTitle}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleValues}
            aria-label={
              showValues
                ? 'Ocultar valores nos dias do calendário'
                : 'Exibir valores abreviados nos dias do calendário'
            }
            aria-pressed={showValues}
            title={showValues ? 'Ocultar valores nos quadrados' : 'Mostrar valores nos quadrados'}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold tracking-tight transition-colors ${
              showValues
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            R$
          </button>
        </div>

        {/* Interactive 4-Metric Strip */}
        <div
          role="tablist"
          aria-label="Métrica do mapa de calor"
          className="grid grid-cols-4 gap-1.5 border-b border-[var(--border-hairline)]"
        >
          {METRICS.map((m) => {
            const isActive = m.key === activeMetric;
            const total = monthTotals[m.key];
            return (
              <button
                key={m.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectMetric(m.key)}
                className={`flex min-w-0 flex-col items-center gap-1 border-b-2 px-0.5 pb-2.5 pt-1 text-center transition-colors ${
                  isActive
                    ? m.underlineClass
                    : 'border-transparent opacity-70 hover:opacity-100'
                }`}
              >
                <span
                  className={`w-full truncate text-[10px] font-semibold tracking-wide ${m.labelColorClass}`}
                >
                  {m.shortLabel}
                </span>
                <span className="w-full truncate text-[11px] font-bold tabular-nums text-[var(--text-primary)] sm:text-[12.5px]">
                  {formatBRL(total, privacy)}
                </span>
              </button>
            );
          })}
        </div>

        {/* 7-Column Heatmap Grid */}
        <div className="flex flex-col gap-1.5">
          {/* Weekday Initials */}
          <div className="grid grid-cols-7 gap-1.5" aria-hidden="true">
            {WEEKDAY_INITIALS.map((letter, idx) => (
              <span
                key={`${letter}-${idx}`}
                className="py-0.5 text-center text-[11px] font-medium text-[var(--text-muted)]"
              >
                {letter}
              </span>
            ))}
          </div>

          {/* Calendar Day Cells */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: leadingEmptyCells }, (_, idx) => (
              <div key={`empty-${idx}`} aria-hidden="true" className="aspect-square" />
            ))}

            {dayMetrics.map(({ day, metric }) => {
              const isToday = day.isToday || day.date === todayStr;
              const isProjectedQuotaTile =
                activeMetric === 'despesas' && day.isFuture && metric.isProjectedOnly;

              const level: HeatmapLevel =
                activeMetric === 'saldos' || isProjectedQuotaTile
                  ? 0
                  : computeHeatmapLevel(metric.value, maxPositiveValue);

              const tileStyle: React.CSSProperties | undefined = isProjectedQuotaTile
                ? undefined
                : activeMetric === 'saldos'
                  ? getTierCellStyle(day.tier)
                  : getMetricHeatmapStyle(level, activeConfig.colorVar);

              const showCompactValue =
                effectiveShowValues &&
                (activeMetric === 'saldos' || Math.abs(metric.value) >= 0.5);

              const showPendingDot = activeMetric !== 'pendentes' && metric.hasPending;
              const isDarkFilled =
                !isProjectedQuotaTile &&
                activeMetric !== 'saldos' &&
                (level === 3 || level === 4);

              return (
                <button
                  key={day.date}
                  id={`${idPrefix}calendar-day-cell-${day.date}`}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onSelectDay(day);
                  }}
                  aria-label={`Dia ${day.day} de ${monthTitle}, ${activeConfig.highlightLabel}: ${formatBRL(metric.value, privacy)}`}
                  style={tileStyle}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-xl transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                    isProjectedQuotaTile
                      ? 'border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)]'
                      : ''
                  } ${
                    isToday
                      ? 'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]'
                      : ''
                  }`}
                >
                  {showPendingDot && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-1 right-1 h-1 w-1 rounded-full ${
                        isDarkFilled ? 'bg-white/90' : 'bg-[var(--accent-primary)]'
                      }`}
                    />
                  )}

                  <span
                    className={`tabular-nums leading-none ${
                      showCompactValue
                        ? 'text-[11px] font-bold sm:text-[12px]'
                        : level === 4
                          ? 'text-[13px] font-bold'
                          : 'text-[13px] font-semibold'
                    }`}
                  >
                    {day.day}
                  </span>

                  {showCompactValue && (
                    <span className="mt-0.5 max-w-full truncate px-0.5 text-[9px] font-semibold tabular-nums leading-none opacity-90 sm:text-[10px]">
                      {formatCompactBRLValue(metric.value)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Subtle Grid Footer: Intensity Legend + Daily Average */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
          {activeMetric === 'saldos' ? (
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
              <span>Crítico</span>
              <span className="flex items-center gap-1" aria-hidden="true">
                {TRAFFIC_TIERS.map((tier) => (
                  <span
                    key={tier}
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: getTierCellStyle(tier).backgroundColor }}
                  />
                ))}
              </span>
              <span>Forte</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
              <span>Menos</span>
              <span className="flex items-center gap-1" aria-hidden="true">
                {HEATMAP_LEVELS.map((lvl) => (
                  <span
                    key={lvl}
                    className="h-2.5 w-2.5 rounded-[3px] border border-[var(--border-hairline)]/60"
                    style={{
                      backgroundColor: getMetricHeatmapStyle(lvl, activeConfig.colorVar)
                        .backgroundColor,
                    }}
                  />
                ))}
              </span>
              <span>Mais</span>
            </div>
          )}

          <span className="text-[11.5px] font-medium text-[var(--text-secondary)] tabular-nums">
            Média/dia{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              {formatBRL(dailyAverage, privacy)}
            </strong>
          </span>
        </div>
      </section>

      {/* Bottom Comparison Highlight Card (no left vertical bar) */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic('light');
          onOpenCalcDrilldown(activeConfig.drilldownKey);
        }}
        className="group flex w-full flex-col gap-2 rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-5 text-left transition-colors hover:bg-[var(--bg-subtle)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-secondary)]">
            {activeConfig.highlightLabel}
          </span>
          <ChevronRight className="h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[var(--accent-primary)]" />
        </div>

        <div className="text-3xl font-extrabold tracking-tight tabular-nums text-[var(--text-primary)]">
          {formatBRL(currentActiveTotal, privacy)}
        </div>

        {comparison.hasBase ? (
          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
            <span
              className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                isPositiveOutcome === null
                  ? 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                  : isPositiveOutcome
                    ? 'bg-[var(--status-green-bg)] text-[var(--status-green-text)]'
                    : 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
              }`}
            >
              {comparison.direction === 'equal'
                ? 'Igual ao mês passado'
                : comparison.direction === 'down'
                  ? `${comparison.percentDiff}% abaixo`
                  : `${comparison.percentDiff}% acima`}
            </span>
            <span className="text-[var(--text-secondary)] tabular-nums">
              {privacy
                ? 'vs mês passado'
                : `vs ${formatBRL(previousActiveTotal, false)} mês passado`}
            </span>
          </div>
        ) : (
          <p className="pt-0.5 text-xs text-[var(--text-secondary)]">
            Sem base comparativa no mês anterior
          </p>
        )}
      </button>
    </div>
  );
};
