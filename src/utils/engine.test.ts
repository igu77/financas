import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWidgetSnapshot,
  calculateDailyQuota,
  classifyBalanceTier,
  computeFirstInvoiceDueYM,
  computeMonthRange,
  expandEntriesInRange,
  simulateDebtAmortization,
} from './engine';
import type { FinanceState, ThresholdSettings } from '../types/finance';

const baseThresholds: ThresholdSettings = {
  dangerDeepLimit: -1000,
  yellowLimit: 0,
  greenLimit: 1000,
  greenDeepLimit: 2500,
};

function makeEmptyState(overrides?: Partial<FinanceState>): FinanceState {
  return {
    version: 1,
    entries: [],
    tags: [],
    cards: [],
    cardPurchases: [],
    goals: [],
    debts: [],
    scenarios: [],
    settings: {
      theme: 'light',
      initialBalance: 1000,
      initialBalanceDate: '2026-10-01',
      monthlyDailyEstimate: 3000,
      idealSavingsPercent: 20,
      emergencyFundMonths: 6,
      cardMode: 'completo',
      thresholds: baseThresholds,
      privacyMode: false,
    },
    ...overrides,
  };
}

test('calculateDailyQuota respects 28, 29, 30, and 31 day months', () => {
  assert.equal(calculateDailyQuota(2800, 2026, 2), 100); // Non-leap Feb (28)
  assert.equal(calculateDailyQuota(2900, 2024, 2), 100); // Leap Feb (29)
  assert.equal(calculateDailyQuota(3000, 2026, 4), 100); // April (30)
  assert.equal(calculateDailyQuota(3100, 2026, 10), 100); // October (31)
});

test('classifyBalanceTier assigns all 5 traffic-light tiers correctly', () => {
  assert.equal(classifyBalanceTier(-1500, baseThresholds), 'danger_deep');
  assert.equal(classifyBalanceTier(-1000, baseThresholds), 'danger');
  assert.equal(classifyBalanceTier(-0.01, baseThresholds), 'danger');
  assert.equal(classifyBalanceTier(0, baseThresholds), 'yellow');
  assert.equal(classifyBalanceTier(999.99, baseThresholds), 'yellow');
  assert.equal(classifyBalanceTier(1000, baseThresholds), 'green');
  assert.equal(classifyBalanceTier(2499.99, baseThresholds), 'green');
  assert.equal(classifyBalanceTier(2500, baseThresholds), 'green_deep');
});

test('midnight rule: past uses real (0 if empty), today uses quota until real logged, future uses quota', () => {
  const state = makeEmptyState({
    entries: [
      {
        id: 'd1',
        type: 'diario',
        title: 'Almoço',
        amount: 55,
        date: '2026-10-02',
        status: 'pago',
        tagIds: [],
        createdAt: '2026-10-02',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
      {
        id: 'd2',
        type: 'diario',
        title: 'Café hoje',
        amount: 25,
        date: '2026-10-03',
        status: 'pago',
        tagIds: [],
        createdAt: '2026-10-03',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
    ],
    settings: {
      ...makeEmptyState().settings,
      initialBalance: 1000,
      initialBalanceDate: '2026-10-01',
      monthlyDailyEstimate: 3100, // R$ 100/day in Oct
    },
  });

  const [oct] = computeMonthRange(state, 2026, 10, 1, '2026-10-03');
  const day1 = oct.days[0]; // Past, empty -> R$ 0,00
  const day2 = oct.days[1]; // Past, real R$ 55
  const day3 = oct.days[2]; // Today, real R$ 25 logged -> replaces quota
  const day4 = oct.days[3]; // Future -> uses quota R$ 100

  assert.equal(day1.diariosConsiderado, 0);
  assert.equal(day1.runningBalance, 1000);
  assert.equal(day2.diariosConsiderado, 55);
  assert.equal(day2.runningBalance, 945);
  assert.equal(day3.diariosConsiderado, 25);
  assert.equal(day3.diarioUsouCota, false);
  assert.equal(day3.runningBalance, 920);
  assert.equal(day4.diariosConsiderado, 100);
  assert.equal(day4.diarioUsouCota, true);
  assert.equal(day4.runningBalance, 820);
});

test('today with no daily logged yet uses daily quota', () => {
  const state = makeEmptyState({
    settings: {
      ...makeEmptyState().settings,
      initialBalance: 500,
      initialBalanceDate: '2026-10-01',
      monthlyDailyEstimate: 3100, // 100/day
    },
  });

  const [oct] = computeMonthRange(state, 2026, 10, 1, '2026-10-02');
  assert.equal(oct.days[0].diariosConsiderado, 0); // Oct 1 past empty
  assert.equal(oct.days[1].diariosConsiderado, 100); // Oct 2 today empty -> quota
  assert.equal(oct.days[1].diarioUsouCota, true);
  assert.equal(oct.days[1].runningBalance, 400);
});

test('savings reduce free balance and 4 monthly calculations match formulas', () => {
  const state = makeEmptyState({
    entries: [
      {
        id: 'sal',
        type: 'entrada',
        title: 'Salário',
        amount: 5000,
        date: '2026-11-05',
        status: 'pago',
        tagIds: [],
        createdAt: '2026-11-01',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
      {
        id: 'alu',
        type: 'saida',
        title: 'Aluguel',
        amount: 2000,
        date: '2026-11-10',
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-11-01',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
      {
        id: 'eco',
        type: 'economia',
        title: 'Reserva',
        amount: 1000,
        date: '2026-11-06',
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-11-01',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
    ],
    settings: {
      ...makeEmptyState().settings,
      initialBalance: 0,
      initialBalanceDate: '2026-11-01',
      monthlyDailyEstimate: 1500, // 50/day in 30-day Nov
      idealSavingsPercent: 20,
    },
  });

  const [nov] = computeMonthRange(state, 2026, 11, 1, '2026-11-01');
  // Daily considered = 30 * 50 = 1500
  // Performance = 5000 - 2000 - 0 - 1000 - 1500 = 500
  // Economizado = 1000 / 5000 = 20% -> 'ideal'
  // Custo de Vida = 2000 + 0 + 1500 = 3500 -> 'dentro da renda'
  assert.equal(nov.calculations.performance, 500);
  assert.equal(nov.calculations.performanceStatus, 'sobrou dinheiro');
  assert.equal(nov.calculations.economizadoPercent, 20);
  assert.equal(nov.calculations.economizadoStatus, 'ideal');
  assert.equal(nov.calculations.custoDeVida, 3500);
  assert.equal(nov.calculations.custoDeVidaStatus, 'dentro da renda');
  assert.equal(nov.closingBalance, 500);
});

test('credit card closing/due date rollover & installment split avoid double counting', () => {
  // Closing day 25, due day 5 (next month)
  const beforeClose = computeFirstInvoiceDueYM('2026-10-20', 25, 5);
  assert.deepEqual(beforeClose, { year: 2026, month: 11 });

  const afterClose = computeFirstInvoiceDueYM('2026-10-26', 25, 5);
  assert.deepEqual(afterClose, { year: 2026, month: 12 });

  const state = makeEmptyState({
    cards: [
      { id: 'c1', name: 'Nubank', color: '#820AD1', closingDay: 25, dueDay: 5, limit: 5000, active: true },
    ],
    cardPurchases: [
      {
        id: 'p1',
        cardId: 'c1',
        title: 'Notebook',
        totalAmount: 3000,
        installments: 3,
        purchaseDate: '2026-10-10',
        tagIds: [],
        createdAt: '2026-10-10',
      },
    ],
    entries: [
      {
        id: 'sub1',
        type: 'assinatura',
        title: 'Streaming',
        amount: 50,
        date: '2026-10-12',
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-10-01',
        frequency: 'mensal',
        recurrenceMode: 'continua',
        cardId: 'c1',
      },
    ],
    settings: {
      ...makeEmptyState().settings,
      initialBalance: 0,
      initialBalanceDate: '2026-10-01',
      monthlyDailyEstimate: 0,
      cardMode: 'completo',
    },
  });

  const [oct, nov, dec] = computeMonthRange(state, 2026, 10, 3, '2026-10-01');
  // In Oct, purchase on Oct 10 hits Nov 5 invoice (NOT Oct!)
  assert.equal(oct.totals.cartao, 0);
  // Subscription must NOT be counted as saida either (no double counting!)
  assert.equal(oct.totals.saidas, 0);
  // In Nov, Nov 5 gets installment 1/3 (1000) + subscription (50) = 1050
  assert.equal(nov.totals.cartao, 1050);
  assert.equal(nov.totals.saidas, 0);
  assert.equal(dec.totals.cartao, 1050);
});

test('recurrence expansion honors fixed installments and per-occurrence overrides', () => {
  const expanded = expandEntriesInRange(
    [
      {
        id: 'r1',
        type: 'saida',
        title: 'Curso',
        amount: 200,
        date: '2026-10-15',
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-10-01',
        frequency: 'mensal',
        recurrenceMode: 'fixa',
        totalInstallments: 3,
        overrides: {
          2: { amount: 250, title: 'Curso (com material)' },
        },
      },
    ],
    '2026-10-01',
    '2027-02-28',
    'completo'
  );

  assert.equal(expanded.length, 3);
  assert.equal(expanded[0].amount, 200);
  assert.equal(expanded[1].amount, 250);
  assert.equal(expanded[1].title, 'Curso (com material)');
  assert.equal(expanded[2].date, '2026-12-15');
});

test('simulateDebtAmortization computes saved interest and reduced months', () => {
  const res = simulateDebtAmortization(
    {
      id: 'd1',
      name: 'Financiamento',
      balance: 10000,
      monthlyInterestRate: 1.5,
      remainingMonths: 24,
      monthlyPayment: 500,
      dueDay: 15,
      system: 'PRICE',
      createdAt: '2026-01-01',
    },
    200,
    1000
  );

  assert.ok(res.monthsSaved > 0);
  assert.ok(res.interestSaved > 0);
  assert.ok(res.newMonths < res.originalMonths);
});

test('buildWidgetSnapshot preserves legacy fields and computes 7-day rollover across month boundary', () => {
  const state = makeEmptyState({
    entries: [
      {
        id: 'd_today',
        type: 'diario',
        title: 'Mercado',
        amount: 120,
        date: '2026-12-28',
        status: 'pago',
        tagIds: [],
        createdAt: '2026-12-28',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
    ],
    settings: {
      ...makeEmptyState().settings,
      theme: 'dark',
      initialBalance: 2000,
      initialBalanceDate: '2026-12-01',
      monthlyDailyEstimate: 3100, // 100/day in Dec & Jan
    },
  });

  const snap = buildWidgetSnapshot(state, '2026-12-28');
  // Legacy fields intact
  assert.equal(snap.referenceDate, '2026-12-28');
  assert.equal(typeof snap.saldoHoje, 'number');
  assert.equal(snap.diarioHojeGasto, 120);
  assert.equal(snap.diarioCotaDia, 100);
  assert.equal(snap.shortcutAddUrl, '/?action=add');
  assert.equal(snap.shortcutTodayUrl, '/?action=today');
  // Enriched fields
  assert.match(snap.atualizadoEm, /^\d{2}:\d{2}$/);
  assert.equal(snap.diario.previsto, 100);
  assert.equal(snap.diario.diasRestantes, 3);
  assert.equal(snap.saldosProximos.length, 7);
  assert.equal(snap.saldosProximos[0].labelCurta, 'hoje');
  assert.equal(snap.saldosProximos[0].isoDate, '2026-12-28');
  assert.equal(snap.saldosProximos[1].labelCurta, 'amanhã');
  assert.equal(snap.saldosProximos[4].isoDate, '2027-01-01');
  assert.equal(snap.saldosProximos[4].dataDM, '01/01');
  assert.equal(snap.tema.isDark, true);
  assert.equal(snap.tema.accentOrange, '#FF7A45');
  assert.ok(snap.tema.tiers.vermelho_forte.bgHex.startsWith('#'));
});

test('negative initialBalance propagates accurately in daily projection', () => {
  const state = makeEmptyState({
    entries: [
      {
        id: 'inc1',
        type: 'entrada',
        title: 'Freela',
        amount: 800,
        date: '2026-10-03',
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-10-01',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
    ],
    settings: {
      ...makeEmptyState().settings,
      initialBalance: -500,
      initialBalanceDate: '2026-10-01',
      monthlyDailyEstimate: 0,
    },
  });

  const [oct] = computeMonthRange(state, 2026, 10, 1, '2026-10-01');
  assert.equal(oct.openingBalance, -500);
  assert.equal(oct.days[0].runningBalance, -500);
  assert.equal(oct.days[0].tier, 'danger');
  assert.equal(oct.days[2].runningBalance, 300);
  assert.equal(oct.days[2].tier, 'yellow');
  assert.equal(oct.closingBalance, 300);
});


