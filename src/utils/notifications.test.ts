import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyState } from '../data/seed';
import type { FinanceState } from '../types/finance';
import {
  buildNotificationSchedule,
  buildTriggerTimestampMs,
  normalizeNotificationSettings,
} from './notifications';

function makeBaseState(today = '2026-05-10'): FinanceState {
  const base = createEmptyState(today);
  base.settings.initialBalance = 2000;
  base.settings.initialBalanceDate = '2026-05-01';
  base.settings.monthlyDailyEstimate = 930; // R$ 30/dia in May (31 days)
  base.settings.notifications = {
    enabled: true,
    billReminders: true,
    billDaysBefore: 1,
    morningHour: 9,
    dailyCheckIn: true,
    eveningHour: 20,
    trafficLightAlert: true,
  };
  return base;
}

test('returns empty schedule when notifications are disabled', () => {
  const state = makeBaseState('2026-05-10');
  state.settings.notifications!.enabled = false;
  const nowMs = buildTriggerTimestampMs('2026-05-10', 8, 0);
  const items = buildNotificationSchedule(state, '2026-05-10', nowMs, 14);
  assert.equal(items.length, 0);
});

test('schedules bill reminders according to billDaysBefore and skips paid or income entries', () => {
  const state = makeBaseState('2026-05-10');
  state.settings.notifications!.dailyCheckIn = false;
  state.settings.notifications!.trafficLightAlert = false;
  state.settings.notifications!.billDaysBefore = 2;
  state.settings.notifications!.morningHour = 8;

  state.entries = [
    {
      id: 'e1',
      type: 'saida',
      title: 'Aluguel',
      amount: 1200,
      date: '2026-05-15',
      status: 'previsto',
      tagIds: [],
      createdAt: '2026-05-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
    {
      id: 'e2',
      type: 'assinatura',
      title: 'Internet Fibra',
      amount: 120,
      date: '2026-05-15',
      status: 'previsto',
      tagIds: [],
      createdAt: '2026-05-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
    {
      id: 'e3',
      type: 'saida',
      title: 'Conta já paga',
      amount: 300,
      date: '2026-05-14',
      status: 'pago',
      tagIds: [],
      createdAt: '2026-05-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
    {
      id: 'e4',
      type: 'entrada',
      title: 'Salário',
      amount: 5000,
      date: '2026-05-14',
      status: 'previsto',
      tagIds: [],
      createdAt: '2026-05-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
  ];

  const nowMs = buildTriggerTimestampMs('2026-05-10', 7, 0);
  const items = buildNotificationSchedule(state, '2026-05-10', nowMs, 10);

  assert.equal(items.length, 1);
  assert.equal(items[0].kind, 'bill');
  assert.equal(items[0].channelId, 'horizonte_contas');
  assert.equal(items[0].isoDate, '2026-05-13'); // 2 days before 2026-05-15
  assert.equal(items[0].targetDate, '2026-05-15');
  assert.equal(items[0].action, 'ver_dia');
  assert.equal(items[0].triggerAtMs, buildTriggerTimestampMs('2026-05-13', 8, 0));
  assert.match(items[0].title, /2 contas vencem/);
  assert.match(items[0].body, /Aluguel, Internet Fibra/);
  assert.match(items[0].body, /1\.320,00/);
});

test('daily check-in skips today when a diario entry was already logged today', () => {
  const state = makeBaseState('2026-05-10');
  state.settings.notifications!.billReminders = false;
  state.settings.notifications!.trafficLightAlert = false;
  state.entries = [
    {
      id: 'd1',
      type: 'diario',
      title: 'Almoço',
      amount: 35,
      date: '2026-05-10',
      status: 'pago',
      tagIds: [],
      createdAt: '2026-05-10',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
  ];

  const nowMs = buildTriggerTimestampMs('2026-05-10', 14, 0);
  const items = buildNotificationSchedule(state, '2026-05-10', nowMs, 3);

  assert.equal(items.length, 2); // Skips 2026-05-10, schedules 11 and 12
  assert.equal(items[0].isoDate, '2026-05-11');
  assert.equal(items[0].action, 'lancar_diario');
  assert.equal(items[1].isoDate, '2026-05-12');
});

test('traffic-light alerts fire on worsening tier transitions without spamming every consecutive red day', () => {
  const state = makeBaseState('2026-05-10');
  state.settings.initialBalance = 1500;
  state.settings.monthlyDailyEstimate = 0;
  state.settings.notifications!.billReminders = false;
  state.settings.notifications!.dailyCheckIn = false;

  // Balance stays R$ 1500 (green >= 1000) until May 13 when it drops to -200 (danger < 0),
  // and stays -200 on May 14 and 15, then drops further to -1500 (danger_deep < -1000) on May 16.
  state.entries = [
    {
      id: 'big1',
      type: 'saida',
      title: 'Cartão grande',
      amount: 1700,
      date: '2026-05-13',
      status: 'previsto',
      tagIds: [],
      createdAt: '2026-05-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
    {
      id: 'big2',
      type: 'saida',
      title: 'Imposto',
      amount: 1300,
      date: '2026-05-16',
      status: 'previsto',
      tagIds: [],
      createdAt: '2026-05-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
  ];

  const nowMs = buildTriggerTimestampMs('2026-05-10', 8, 0);
  const items = buildNotificationSchedule(state, '2026-05-10', nowMs, 10);

  assert.equal(items.length, 2);
  assert.equal(items[0].kind, 'traffic_light');
  assert.equal(items[0].channelId, 'horizonte_semaforo');
  assert.equal(items[0].targetDate, '2026-05-13');
  assert.equal(items[0].isoDate, '2026-05-12'); // 1 day ahead
  assert.match(items[0].title, /negativo/);

  assert.equal(items[1].targetDate, '2026-05-16');
  assert.equal(items[1].isoDate, '2026-05-15');
  assert.match(items[1].title, /crítico/);
});

test('privacyMode hides R$ amounts from all scheduled notification bodies', () => {
  const state = makeBaseState('2026-05-10');
  state.settings.privacyMode = true;
  state.settings.initialBalance = 500;
  state.entries = [
    {
      id: 'e1',
      type: 'saida',
      title: 'Condomínio',
      amount: 900,
      date: '2026-05-12',
      status: 'previsto',
      tagIds: [],
      createdAt: '2026-05-01',
      frequency: 'unica',
      recurrenceMode: 'unica',
    },
  ];

  const nowMs = buildTriggerTimestampMs('2026-05-10', 8, 0);
  const items = buildNotificationSchedule(state, '2026-05-10', nowMs, 4);

  assert.ok(items.length > 0);
  for (const item of items) {
    assert.ok(!item.body.includes('R$'), `Expected privacy-safe body, got: ${item.body}`);
  }
});

test('normalizeNotificationSettings clamps out-of-range hours and handles undefined', () => {
  const defaults = normalizeNotificationSettings(undefined);
  assert.equal(defaults.enabled, false);
  assert.equal(defaults.morningHour, 9);
  assert.equal(defaults.eveningHour, 20);
  assert.equal(defaults.billDaysBefore, 1);

  const clamped = normalizeNotificationSettings({
    enabled: true,
    morningHour: 3,
    eveningHour: 29,
    billDaysBefore: 99 as 1,
  });
  assert.equal(clamped.morningHour, 6);
  assert.equal(clamped.eveningHour, 23);
  assert.equal(clamped.billDaysBefore, 1);
});
