import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from '../data/seed';
import {
  answerLocally,
  buildFinancialContextSummary,
  buildProactiveAlerts,
  parseQuickEntryCommand,
} from './assistantEngine';
import {
  mergeChatThreads,
  pickLatestFinanceState,
} from '../data/syncContract';
import { extractGeminiReplyText } from './geminiClient';
import type { ChatThread } from '../types/chat';
import type { FinanceState } from '../types/finance';

function buildFixtureState(todayStr = '2026-06-10'): FinanceState {
  const base = createEmptyState('2026-01-01');
  return {
    ...base,
    settings: {
      ...base.settings,
      initialBalance: 1200,
      initialBalanceDate: '2026-06-01',
      monthlyDailyEstimate: 900, // 30/day in June
      thresholds: {
        dangerDeepLimit: -500,
        yellowLimit: 0,
        greenLimit: 400,
        greenDeepLimit: 1500,
      },
    },
    tags: [
      {
        id: 'tag_mercado',
        name: 'Mercado',
        emoji: '🛒',
        color: '#22C55E',
        createdAt: '2026-01-01',
        monthlyBudget: 500,
      },
      {
        id: 'tag_compras',
        name: 'Compras',
        emoji: '📦',
        color: '#F97316',
        createdAt: '2026-01-01',
        monthlyBudget: 300,
      },
    ],
    entries: [
      {
        id: 'e_amazon_1',
        type: 'saida',
        title: 'Amazon Prime Livros',
        amount: 120,
        date: '2026-06-04',
        status: 'pago',
        tagIds: ['tag_compras'],
        createdAt: '2026-06-04',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
      {
        id: 'e_amazon_2',
        type: 'saida',
        title: 'Amazon Teclado',
        amount: 230.5,
        date: '2026-05-18',
        status: 'pago',
        tagIds: ['tag_compras'],
        createdAt: '2026-05-18',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
      {
        id: 'e_mercado_1',
        type: 'diario',
        title: 'Supermercado Bairro',
        amount: 430,
        date: '2026-06-08',
        status: 'pago',
        tagIds: ['tag_mercado'],
        createdAt: '2026-06-08',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
      {
        id: 'e_energia_due',
        type: 'saida',
        title: 'Conta de Energia',
        amount: 280,
        date: '2026-06-12', // 2 days after todayStr
        status: 'previsto',
        tagIds: [],
        createdAt: '2026-06-01',
        frequency: 'unica',
        recurrenceMode: 'unica',
      },
    ],
  };
}

describe('Horizonte IA — assistantEngine & syncContract', () => {
  const todayStr = '2026-06-10';

  it('1) answers term search ("gastos com amazon") with exact monthly/annual totals and recent items', () => {
    const state = buildFixtureState(todayStr);
    const res = answerLocally('gastos com amazon', state, todayStr);

    assert.equal(res.confidence, 'high');
    assert.ok(res.content.includes('350,50'), `Expected annual total 350,50 in: ${res.content}`);
    assert.ok(res.content.includes('120,00'), `Expected monthly total 120,00 in: ${res.content}`);
    assert.ok(res.content.includes('Amazon Prime Livros'));
    assert.ok(res.content.includes('Amazon Teclado'));
    assert.equal(res.highlights?.length, 3);
    assert.equal(res.highlights?.[2].value, '2');
  });

  it('2) simulates spending ("posso gastar R$ 500 hoje?") and detects negative/traffic-light impact', () => {
    const state = buildFixtureState(todayStr);
    const res = answerLocally('posso gastar R$ 500 hoje?', state, todayStr);

    assert.equal(res.confidence, 'high');
    assert.ok(res.highlights && res.highlights.length === 3);
    assert.equal(res.highlights?.[0].value, 'R$ 500,00');
    // After 1200 initial - 120 - 430 - 280 - remaining June daily quotas - 500 extra -> goes negative
    assert.match(res.content.toLowerCase(), /negativo|cautela|atenção/);
    assert.equal(res.highlights?.[1].tone, 'danger');
  });

  it('3) parseQuickEntryCommand extracts amount, title, type, date and matching tags accurately', () => {
    const state = buildFixtureState(todayStr);

    const draftToday = parseQuickEntryCommand('lançar R$ 45 almoço hoje', todayStr, state.tags);
    assert.ok(draftToday);
    assert.equal(draftToday.amount, 45);
    assert.equal(draftToday.title, 'Almoço');
    assert.equal(draftToday.type, 'diario');
    assert.equal(draftToday.date, '2026-06-10');

    const draftTomorrow = parseQuickEntryCommand(
      'registrar 125,90 mercado amanhã',
      todayStr,
      state.tags
    );
    assert.ok(draftTomorrow);
    assert.equal(draftTomorrow.amount, 125.9);
    assert.equal(draftTomorrow.date, '2026-06-11');
    assert.equal(draftTomorrow.status, 'previsto');
    assert.ok(draftTomorrow.tagIds.includes('tag_mercado'));

    const draftIncome = parseQuickEntryCommand('recebi 500 freela', todayStr, state.tags);
    assert.ok(draftIncome);
    assert.equal(draftIncome.type, 'entrada');
    assert.equal(draftIncome.amount, 500);
    assert.equal(draftIncome.status, 'pago');

    // Should NOT treat simulation question as quick entry
    const notADraft = parseQuickEntryCommand('posso gastar R$ 500 hoje?', todayStr, state.tags);
    assert.equal(notADraft, null);
  });

  it('4) buildProactiveAlerts detects tag budget >= 80% and upcoming due bill', () => {
    const state = buildFixtureState(todayStr);
    const alerts = buildProactiveAlerts(state, todayStr);

    assert.ok(alerts.length >= 2, `Expected at least 2 alerts, got ${alerts.length}`);
    const billAlert = alerts.find((a) => a.id === 'upcoming_bills');
    assert.ok(billAlert, 'Expected upcoming_bills alert for Conta de Energia');
    assert.ok(billAlert.detail.includes('Conta de Energia'));

    const budgetAlert = alerts.find((a) => a.id === 'tag_budget_tag_mercado');
    assert.ok(budgetAlert, 'Expected tag_budget_tag_mercado alert (430/500 = 86%)');
    assert.ok(budgetAlert.title.includes('86%'));

    // Ensure high comfortable balance does NOT trigger false traffic-light drop alert
    const comfortableState = buildFixtureState(todayStr);
    comfortableState.settings.initialBalance = 4000;
    const comfortableAlerts = buildProactiveAlerts(comfortableState, todayStr);
    assert.equal(
      comfortableAlerts.find((a) => a.id === 'traffic_light_drop'),
      undefined,
      'Should not emit traffic-light alert when balance stays in green tier'
    );
  });

  it('5) buildFinancialContextSummary redacts R$ values when privacyMode is enabled', () => {
    const state = buildFixtureState(todayStr);
    state.settings.privacyMode = true;
    const summary = buildFinancialContextSummary(state, todayStr, 'gastos com amazon');

    assert.ok(summary.includes('MODO PRIVACIDADE ATIVO'));
    assert.ok(!summary.includes('R$ 1.200,00'));
    assert.ok(!summary.includes('R$ 230,50'));
  });

  it('6) mergeChatThreads resolves conflict by latest updatedAt and propagates deletedAt tombstone', () => {
    const local: ChatThread[] = [
      {
        id: 'thr_1',
        title: 'Local antigo',
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-01T10:05:00.000Z',
        messages: [],
      },
      {
        id: 'thr_2',
        title: 'Ativa localmente',
        createdAt: '2026-06-01T08:00:00.000Z',
        updatedAt: '2026-06-01T09:00:00.000Z',
        messages: [],
      },
    ];

    const remote: ChatThread[] = [
      {
        id: 'thr_1',
        title: 'Remoto mais recente',
        createdAt: '2026-06-01T10:00:00.000Z',
        updatedAt: '2026-06-01T12:00:00.000Z',
        messages: [],
      },
      {
        id: 'thr_2',
        title: 'Ativa localmente',
        createdAt: '2026-06-01T08:00:00.000Z',
        updatedAt: '2026-06-01T11:00:00.000Z',
        deletedAt: '2026-06-01T11:00:00.000Z',
        messages: [],
      },
    ];

    const merged = mergeChatThreads(local, remote);
    assert.equal(merged.length, 2);

    const thr1 = merged.find((t) => t.id === 'thr_1');
    assert.equal(thr1?.title, 'Remoto mais recente');
    assert.equal(thr1?.deletedAt, undefined);

    const thr2 = merged.find((t) => t.id === 'thr_2');
    assert.equal(thr2?.deletedAt, '2026-06-01T11:00:00.000Z');

    // Also verify pickLatestFinanceState
    const olderState = { ...createEmptyState('2026-06-01'), updatedAt: '2026-06-01T08:00:00.000Z' };
    const newerState = { ...createEmptyState('2026-06-01'), updatedAt: '2026-06-02T08:00:00.000Z' };
    const picked = pickLatestFinanceState(olderState, newerState);
    assert.equal(picked.winner, 'remote');
    assert.equal(picked.state.updatedAt, '2026-06-02T08:00:00.000Z');
  });

  it('7) extractGeminiReplyText extracts text from /v1beta/interactions format', () => {
    assert.equal(
      extractGeminiReplyText({ outputs: [{ type: 'text', text: 'OK' }] }),
      'OK'
    );
    assert.equal(
      extractGeminiReplyText({
        outputs: [
          { type: 'thought', text: '' },
          { type: 'text', text: 'Primeira linha' },
          { content: { parts: [{ text: 'Segunda linha' }] } },
        ],
      }),
      'Primeira linha\nSegunda linha'
    );
  });

  it('8) extractGeminiReplyText extracts text from :generateContent format', () => {
    assert.equal(
      extractGeminiReplyText({
        candidates: [{ content: { parts: [{ text: 'Olá' }] } }],
      }),
      'Olá'
    );
  });

  it('9) extractGeminiReplyText returns empty string safely on empty or invalid responses', () => {
    assert.equal(extractGeminiReplyText(null), '');
    assert.equal(extractGeminiReplyText(undefined), '');
    assert.equal(extractGeminiReplyText({}), '');
    assert.equal(extractGeminiReplyText({ outputs: [] }), '');
    assert.equal(extractGeminiReplyText({ candidates: [{ content: {} }] }), '');
    assert.equal(extractGeminiReplyText('invalid'), '');
  });
});
