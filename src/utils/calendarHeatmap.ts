import type { DayProjection, MonthSummary } from '../types/finance';

export type CalendarMetricKey = 'despesas' | 'entradas' | 'pendentes' | 'saldos';

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4;

export interface DayMetricValue {
  value: number;
  realExpense: number;
  isProjectedOnly: boolean;
  hasPending: boolean;
}

export interface MonthComparisonResult {
  hasBase: boolean;
  percentDiff: number;
  direction: 'up' | 'down' | 'equal';
}

export function getDayPendingTotal(day: DayProjection): number {
  let sum = 0;
  for (const e of day.entries) {
    if (e.status === 'previsto' && e.type !== 'entrada' && e.type !== 'conciliacao') {
      sum += Math.abs(e.amount);
    }
  }
  return Math.round(sum * 100) / 100;
}

export function hasDayPendingEntries(day: DayProjection): boolean {
  return day.entries.some(
    (e) => e.status === 'previsto' && e.type !== 'entrada' && e.type !== 'conciliacao'
  );
}

/**
 * Computes the metric value and metadata for a single calendar day.
 */
export function getDayMetricValue(
  day: DayProjection,
  metric: CalendarMetricKey
): DayMetricValue {
  const realExpense = Math.round((day.saidas + day.cartao + day.diariosRealizado) * 100) / 100;
  const hasPending = hasDayPendingEntries(day);

  switch (metric) {
    case 'despesas': {
      const value = Math.round((day.saidas + day.cartao + day.diariosConsiderado) * 100) / 100;
      const isProjectedOnly = day.diarioUsouCota && day.diariosCota > 0 && realExpense < 0.005;
      return { value, realExpense, isProjectedOnly, hasPending };
    }
    case 'entradas':
      return {
        value: Math.round(day.entradas * 100) / 100,
        realExpense,
        isProjectedOnly: false,
        hasPending,
      };
    case 'pendentes':
      return {
        value: getDayPendingTotal(day),
        realExpense,
        isProjectedOnly: false,
        hasPending,
      };
    case 'saldos':
      return {
        value: Math.round(day.runningBalance * 100) / 100,
        realExpense,
        isProjectedOnly: false,
        hasPending,
      };
  }
}

export function getMonthMetricTotal(summary: MonthSummary, metric: CalendarMetricKey): number {
  switch (metric) {
    case 'despesas':
      return (
        Math.round(
          (summary.totals.saidas + summary.totals.diariosConsiderado + summary.totals.cartao) * 100
        ) / 100
      );
    case 'entradas':
      return Math.round(summary.totals.entradas * 100) / 100;
    case 'pendentes': {
      const sum = summary.days.reduce((acc, d) => acc + getDayPendingTotal(d), 0);
      return Math.round(sum * 100) / 100;
    }
    case 'saldos':
      return Math.round(summary.closingBalance * 100) / 100;
  }
}

export function getMonthMetricDailyAverage(
  summary: MonthSummary,
  metric: CalendarMetricKey
): number {
  if (summary.days.length === 0) return 0;
  if (metric === 'saldos') {
    const sum = summary.days.reduce((acc, d) => acc + d.runningBalance, 0);
    return Math.round((sum / summary.days.length) * 100) / 100;
  }
  const total = getMonthMetricTotal(summary, metric);
  return Math.round((total / summary.days.length) * 100) / 100;
}

/**
 * Distributes positive values into 4 intensity levels (1..4) and returns 0 for <= 0 or invalid maxValue.
 */
export function computeHeatmapLevel(value: number, maxValue: number): HeatmapLevel {
  if (!Number.isFinite(value) || !Number.isFinite(maxValue) || value <= 0 || maxValue <= 0) {
    return 0;
  }
  const ratio = value / maxValue;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

/**
 * Formats compact numeric strings to fit cleanly inside calendar heatmap tiles.
 * Examples: 85 -> "85", 1250 -> "1,3k", -420 -> "-420", 12400 -> "12k".
 */
export function formatCompactBRLValue(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const normalized = Math.abs(value) < 0.5 ? 0 : value;
  const sign = normalized < 0 ? '-' : '';
  const abs = Math.abs(normalized);

  if (abs >= 1_000_000) {
    const millions = abs / 1_000_000;
    if (millions < 10) {
      const rounded = Math.round(millions * 10) / 10;
      if (rounded >= 10) return `${sign}${Math.round(rounded)}M`;
      const str = Number.isInteger(rounded)
        ? String(rounded)
        : rounded.toFixed(1).replace('.', ',');
      return `${sign}${str}M`;
    }
    return `${sign}${Math.round(millions)}M`;
  }

  if (abs >= 1000) {
    const thousands = abs / 1000;
    if (thousands < 10) {
      const rounded = Math.round(thousands * 10) / 10;
      if (rounded >= 10) return `${sign}${Math.round(rounded)}k`;
      const str = Number.isInteger(rounded)
        ? String(rounded)
        : rounded.toFixed(1).replace('.', ',');
      return `${sign}${str}k`;
    }
    return `${sign}${Math.round(thousands)}k`;
  }

  return `${sign}${Math.round(abs)}`;
}

/**
 * Compares current month total against previous month total safely without NaN or Infinity.
 */
export function computeMonthComparison(
  currentTotal: number,
  previousTotal: number
): MonthComparisonResult {
  if (
    !Number.isFinite(currentTotal) ||
    !Number.isFinite(previousTotal) ||
    Math.abs(previousTotal) < 0.005
  ) {
    return { hasBase: false, percentDiff: 0, direction: 'equal' };
  }

  const diff = currentTotal - previousTotal;
  if (Math.abs(diff) < 0.005) {
    return { hasBase: true, percentDiff: 0, direction: 'equal' };
  }

  const rawPercent = (diff / Math.abs(previousTotal)) * 100;
  const percentDiff = Math.round(Math.abs(rawPercent));
  if (percentDiff === 0) {
    return { hasBase: true, percentDiff: 0, direction: 'equal' };
  }

  return {
    hasBase: true,
    percentDiff,
    direction: diff > 0 ? 'up' : 'down',
  };
}
