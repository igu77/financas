import test from 'node:test';
import assert from 'node:assert/strict';
import type { DayProjection } from '../types/finance';
import {
  computeHeatmapLevel,
  computeMonthComparison,
  formatCompactBRLValue,
  getDayMetricValue,
} from './calendarHeatmap';

function makeDay(overrides: Partial<DayProjection> = {}): DayProjection {
  return {
    date: '2026-12-10',
    year: 2026,
    month: 12,
    day: 10,
    weekday: 4,
    isPast: false,
    isToday: false,
    isFuture: true,
    entradas: 0,
    saidas: 0,
    diariosRealizado: 0,
    diariosConsiderado: 0,
    diariosCota: 0,
    diarioUsouCota: false,
    economias: 0,
    cartao: 0,
    conciliacaoDelta: 0,
    runningBalance: 1500,
    tier: 'green',
    entries: [],
    ...overrides,
  };
}

test('computeHeatmapLevel distributes quartiles 1..4 and handles zero/invalid maxValue safely', () => {
  assert.equal(computeHeatmapLevel(0, 100), 0);
  assert.equal(computeHeatmapLevel(-50, 100), 0);
  assert.equal(computeHeatmapLevel(50, 0), 0);
  assert.equal(computeHeatmapLevel(50, -10), 0);
  assert.equal(computeHeatmapLevel(Number.NaN, 100), 0);

  assert.equal(computeHeatmapLevel(1, 100), 1);
  assert.equal(computeHeatmapLevel(25, 100), 1);
  assert.equal(computeHeatmapLevel(26, 100), 2);
  assert.equal(computeHeatmapLevel(50, 100), 2);
  assert.equal(computeHeatmapLevel(51, 100), 3);
  assert.equal(computeHeatmapLevel(75, 100), 3);
  assert.equal(computeHeatmapLevel(76, 100), 4);
  assert.equal(computeHeatmapLevel(100, 100), 4);
});

test('formatCompactBRLValue formats hundreds, thousands, millions, and negatives cleanly', () => {
  assert.equal(formatCompactBRLValue(0), '0');
  assert.equal(formatCompactBRLValue(85), '85');
  assert.equal(formatCompactBRLValue(1250), '1,3k');
  assert.equal(formatCompactBRLValue(2000), '2k');
  assert.equal(formatCompactBRLValue(-420), '-420');
  assert.equal(formatCompactBRLValue(12400), '12k');
  assert.equal(formatCompactBRLValue(-15600), '-16k');
  assert.equal(formatCompactBRLValue(1_250_000), '1,3M');
});

test('computeMonthComparison handles up, down, equal, and zero previous base without NaN/Infinity', () => {
  assert.deepEqual(computeMonthComparison(1200, 1000), {
    hasBase: true,
    percentDiff: 20,
    direction: 'up',
  });

  assert.deepEqual(computeMonthComparison(860, 1000), {
    hasBase: true,
    percentDiff: 14,
    direction: 'down',
  });

  assert.deepEqual(computeMonthComparison(1000, 1000), {
    hasBase: true,
    percentDiff: 0,
    direction: 'equal',
  });

  const noBase = computeMonthComparison(500, 0);
  assert.deepEqual(noBase, {
    hasBase: false,
    percentDiff: 0,
    direction: 'equal',
  });
  assert.equal(Number.isFinite(noBase.percentDiff), true);
});

test('getDayMetricValue differentiates projected-only daily quota and pending totals accurately', () => {
  const projectedFutureDay = makeDay({
    isFuture: true,
    diariosCota: 50,
    diariosConsiderado: 50,
    diarioUsouCota: true,
  });
  const projMetric = getDayMetricValue(projectedFutureDay, 'despesas');
  assert.equal(projMetric.value, 50);
  assert.equal(projMetric.realExpense, 0);
  assert.equal(projMetric.isProjectedOnly, true);

  const mixedDay = makeDay({
    isFuture: true,
    entradas: 3000,
    saidas: 200,
    cartao: 150,
    diariosCota: 50,
    diariosConsiderado: 50,
    diarioUsouCota: true,
    runningBalance: 2600,
    entries: [
      {
        instanceId: 'e1#1',
        sourceId: 'e1',
        occurrenceIndex: 1,
        type: 'entrada',
        effectiveColumn: 'entradas',
        title: 'Salário',
        amount: 3000,
        date: '2026-12-10',
        originalDate: '2026-12-10',
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-12-01',
        frequency: 'mensal',
        recurrenceMode: 'continua',
      },
      {
        instanceId: 's1#1',
        sourceId: 's1',
        occurrenceIndex: 1,
        type: 'saida',
        effectiveColumn: 'saidas',
        title: 'Energia',
        amount: 200,
        date: '2026-12-10',
        originalDate: '2026-12-10',
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-12-01',
        frequency: 'mensal',
        recurrenceMode: 'continua',
      },
      {
        instanceId: 'c1#1',
        sourceId: 'c1',
        occurrenceIndex: 1,
        type: 'cartao',
        effectiveColumn: 'cartao',
        title: 'Parcela 1/3',
        amount: 150,
        date: '2026-12-10',
        originalDate: '2026-12-10',
        status: 'pago',
        tagIds: [],
        createdAt: '2026-12-01',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
    ],
  });

  const expenseRes = getDayMetricValue(mixedDay, 'despesas');
  assert.equal(expenseRes.value, 400);
  assert.equal(expenseRes.realExpense, 350);
  assert.equal(expenseRes.isProjectedOnly, false);
  assert.equal(expenseRes.hasPending, true);

  assert.equal(getDayMetricValue(mixedDay, 'entradas').value, 3000);
  assert.equal(getDayMetricValue(mixedDay, 'pendentes').value, 200);
  assert.equal(getDayMetricValue(mixedDay, 'saldos').value, 2600);
});
