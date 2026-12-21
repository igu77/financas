import test from 'node:test';
import assert from 'node:assert/strict';
import type { CardPurchase, CreditCard, FinanceEntry, TagItem } from '../types/finance';
import {
  buildSmartSuggestions,
  computeBudgetOverview,
  computeTagBudgetInfo,
  filterAutocompleteSuggestions,
  formatCompactChipBRL,
  isExpenseEntryForBudget,
  selectFrequentChips,
} from './smartHelpers';

test('isExpenseEntryForBudget excludes entrada and conciliacao', () => {
  assert.equal(isExpenseEntryForBudget({ type: 'entrada' }), false);
  assert.equal(isExpenseEntryForBudget({ type: 'conciliacao' }), false);
  assert.equal(isExpenseEntryForBudget({ type: 'saida' }), true);
  assert.equal(isExpenseEntryForBudget({ type: 'diario' }), true);
  assert.equal(isExpenseEntryForBudget({ type: 'assinatura' }), true);
  assert.equal(isExpenseEntryForBudget({ type: 'cartao' }), true);
  assert.equal(isExpenseEntryForBudget({ type: 'economia' }), true);
});

test('computeTagBudgetInfo calculates thresholds (<80%, 80-100%, >100%) and annual scaling', () => {
  assert.equal(computeTagBudgetInfo({ monthlyBudget: undefined }, 100, 'mes'), null);
  assert.equal(computeTagBudgetInfo({ monthlyBudget: 0 }, 100, 'mes'), null);

  const ok = computeTagBudgetInfo({ monthlyBudget: 500 }, 320, 'mes');
  assert.ok(ok);
  assert.equal(ok.pct, 64);
  assert.equal(ok.remaining, 180);
  assert.equal(ok.status, 'ok');
  assert.equal(ok.isAnnual, false);

  const warn80 = computeTagBudgetInfo({ monthlyBudget: 500 }, 400, 'mes');
  assert.ok(warn80);
  assert.equal(warn80.pct, 80);
  assert.equal(warn80.status, 'warning');

  const warn100 = computeTagBudgetInfo({ monthlyBudget: 500 }, 500, 'mes');
  assert.ok(warn100);
  assert.equal(warn100.pct, 100);
  assert.equal(warn100.remaining, 0);
  assert.equal(warn100.status, 'warning');

  const exceeded = computeTagBudgetInfo({ monthlyBudget: 500 }, 545, 'mes');
  assert.ok(exceeded);
  assert.equal(exceeded.pct, 109);
  assert.equal(exceeded.barWidthPct, 100);
  assert.equal(exceeded.remaining, -45);
  assert.equal(exceeded.status, 'exceeded');

  const annual = computeTagBudgetInfo({ monthlyBudget: 500 }, 3000, 'ano');
  assert.ok(annual);
  assert.equal(annual.limit, 6000);
  assert.equal(annual.pct, 50);
  assert.equal(annual.isAnnual, true);
});

test('computeBudgetOverview aggregates totals and status counts', () => {
  const tags: TagItem[] = [
    { id: 't1', name: 'Alimentação', emoji: '🍔', color: '#FEF3C7', createdAt: '2026-01-01', monthlyBudget: 500 },
    { id: 't2', name: 'Transporte', emoji: '🚌', color: '#DBEAFE', createdAt: '2026-01-01', monthlyBudget: 200 },
    { id: 't3', name: 'Lazer', emoji: '🎬', color: '#FCE7F3', createdAt: '2026-01-01', monthlyBudget: 100 },
    { id: 't4', name: 'Sem limite', emoji: '🏷️', color: '#DCFCE7', createdAt: '2026-01-01' },
  ];

  const spentMap = new Map<string, number>([
    ['t1', 320], // 64% ok
    ['t2', 180], // 90% warning
    ['t3', 145], // 145% exceeded
    ['t4', 999], // ignored from overview
  ]);

  const overview = computeBudgetOverview(tags, spentMap, 'mes');
  assert.equal(overview.budgetedCount, 3);
  assert.equal(overview.totalSpent, 645);
  assert.equal(overview.totalLimit, 800);
  assert.equal(overview.pct, 81);
  assert.equal(overview.status, 'warning');
  assert.equal(overview.okCount, 1);
  assert.equal(overview.warningCount, 1);
  assert.equal(overview.exceededCount, 1);
});

test('buildSmartSuggestions groups, deduplicates, ignores conciliacao, validates cards, and sorts', () => {
  const cards: CreditCard[] = [
    { id: 'c1', name: 'Nubank', color: '#7c3aed', closingDay: 25, dueDay: 5, limit: 5000, active: true },
  ];
  const entries: FinanceEntry[] = [
    {
      id: 'e1',
      type: 'diario',
      title: 'posto',
      amount: 50,
      date: '2026-12-01',
      status: 'pago',
      tagIds: ['t_transp'],
      createdAt: '2026-12-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
    {
      id: 'e2',
      type: 'diario',
      title: 'Posto',
      amount: 60,
      date: '2026-12-10',
      status: 'pago',
      tagIds: ['t_transp', 't_deleted'],
      createdAt: '2026-12-10',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
    {
      id: 'e3',
      type: 'conciliacao',
      title: 'Ajuste de conciliação',
      amount: 120,
      date: '2026-12-15',
      status: 'pago',
      tagIds: [],
      createdAt: '2026-12-15',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
    {
      id: 'e4',
      type: 'saida',
      title: 'Aluguel',
      amount: 1800,
      date: '2026-12-05',
      status: 'previsto',
      tagIds: ['t_casa'],
      createdAt: '2026-12-05',
      frequency: 'mensal',
      recurrenceMode: 'continua',
    },
  ];
  const purchases: CardPurchase[] = [
    {
      id: 'p1',
      cardId: 'c1',
      title: 'Mercado Extra',
      totalAmount: 240,
      installments: 1,
      purchaseDate: '2026-12-12',
      tagIds: ['t_alim'],
      createdAt: '2026-12-12',
    },
    {
      id: 'p2',
      cardId: 'c_removed',
      title: 'Mercado Extra',
      totalAmount: 190,
      installments: 1,
      purchaseDate: '2026-12-02',
      tagIds: [],
      createdAt: '2026-12-02',
    },
  ];

  const validTagIds = new Set(['t_transp', 't_casa', 't_alim']);
  const patterns = buildSmartSuggestions(entries, purchases, cards, validTagIds);

  assert.equal(patterns.length, 3);
  // Both 'Mercado Extra' (count 2, 2026-12-12) and 'Posto' (count 2, 2026-12-10) beat 'Aluguel' (count 1)
  assert.equal(patterns[0].title, 'Mercado Extra');
  assert.equal(patterns[0].type, 'cartao');
  assert.equal(patterns[0].lastAmount, 240);
  assert.equal(patterns[0].cardId, 'c1');
  assert.equal(patterns[0].count, 2);

  assert.equal(patterns[1].title, 'Posto');
  assert.equal(patterns[1].lastAmount, 60);
  assert.deepEqual(patterns[1].tagIds, ['t_transp']);

  // Prioritizing selected type
  const chipsForSaida = selectFrequentChips(patterns, 'saida', 6);
  assert.equal(chipsForSaida[0].title, 'Aluguel');
  assert.equal(chipsForSaida.length, 3);

  // Autocomplete
  assert.deepEqual(filterAutocompleteSuggestions(patterns, 'p', null, 4), []);
  const ac = filterAutocompleteSuggestions(patterns, 'po', null, 4);
  assert.equal(ac.length, 1);
  assert.equal(ac[0].title, 'Posto');

  // Excludes exact match when already applied
  const acAfterApplied = filterAutocompleteSuggestions(patterns, 'Posto', 'posto', 4);
  assert.equal(acAfterApplied.length, 0);

  // Compact BRL formatting for chips
  assert.equal(formatCompactChipBRL(60), 'R$ 60');
  assert.equal(formatCompactChipBRL(45.9), 'R$ 45,90');
});
