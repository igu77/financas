import type {
  BalanceTier,
  DayProjection,
  FinanceState,
  NotificationSettings,
  ScheduledNotificationItem,
} from '../types/finance';
import { DEFAULT_NOTIFICATION_SETTINGS } from '../data/seed';
import { computeMonthRange, tierLabel } from './engine';
import {
  addDaysToISO,
  formatBRL,
  formatDayMonth,
  parseISODate,
} from './format';

const MAX_SCHEDULED_NOTIFICATIONS = 45;

export function normalizeNotificationSettings(
  raw?: Partial<NotificationSettings> | null
): NotificationSettings {
  const merged = { ...DEFAULT_NOTIFICATION_SETTINGS, ...(raw ?? {}) };
  const daysBefore: 0 | 1 | 2 =
    merged.billDaysBefore === 0 || merged.billDaysBefore === 2 ? merged.billDaysBefore : 1;
  const morningHour = Number.isFinite(merged.morningHour)
    ? Math.max(6, Math.min(12, Math.round(merged.morningHour)))
    : DEFAULT_NOTIFICATION_SETTINGS.morningHour;
  const eveningHour = Number.isFinite(merged.eveningHour)
    ? Math.max(17, Math.min(23, Math.round(merged.eveningHour)))
    : DEFAULT_NOTIFICATION_SETTINGS.eveningHour;

  return {
    enabled: Boolean(merged.enabled),
    billReminders: Boolean(merged.billReminders),
    billDaysBefore: daysBefore,
    morningHour,
    dailyCheckIn: Boolean(merged.dailyCheckIn),
    eveningHour,
    trafficLightAlert: Boolean(merged.trafficLightAlert),
  };
}

/**
 * Builds a deterministic local timestamp (ms since epoch) for a given YYYY-MM-DD and hour:minute.
 */
export function buildTriggerTimestampMs(isoDate: string, hour: number, minute = 0): number {
  const { year, month, day } = parseISODate(isoDate);
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
}

/**
 * Generates a deterministic positive 32-bit integer notification ID from kind + YYYY-MM-DD.
 */
export function stableNotificationId(
  kind: 'bill' | 'checkin' | 'traffic_light',
  isoDate: string
): number {
  const prefix = kind === 'bill' ? 10 : kind === 'checkin' ? 20 : 30;
  const { year, month, day } = parseISODate(isoDate);
  return prefix * 1_000_000 + (year % 100) * 10_000 + month * 100 + day;
}

function tierSeverity(tier: BalanceTier): number {
  switch (tier) {
    case 'green_deep':
      return 0;
    case 'green':
      return 1;
    case 'yellow':
      return 2;
    case 'danger':
      return 3;
    case 'danger_deep':
      return 4;
  }
}

/**
 * Builds the upcoming smart local notification schedule for the next `horizonDays` days
 * using the real financial projection engine (`computeMonthRange`).
 * Respects `privacyMode` so lock-screen alerts do not expose BRL amounts when enabled.
 */
export function buildNotificationSchedule(
  state: FinanceState,
  todayStr: string,
  nowMs: number = Date.now(),
  horizonDays = 14
): ScheduledNotificationItem[] {
  const notif = normalizeNotificationSettings(state.settings.notifications);
  if (!notif.enabled) return [];

  const safeHorizon = Math.max(1, Math.min(30, Math.round(horizonDays)));
  const privacy = Boolean(state.settings.privacyMode);
  const todayYM = parseISODate(todayStr);

  // Compute enough months to cover yesterday (for tier transitions) + horizonDays + billDaysBefore
  const prevMonthDate = parseISODate(addDaysToISO(todayStr, -1));
  const startYear = prevMonthDate.year;
  const startMonth = prevMonthDate.month;
  const monthCount =
    prevMonthDate.month !== todayYM.month || prevMonthDate.year !== todayYM.year ? 3 : 2;

  const months = computeMonthRange(state, startYear, startMonth, monthCount, todayStr);
  const dayByDate = new Map<string, DayProjection>();
  for (const m of months) {
    for (const d of m.days) {
      dayByDate.set(d.date, d);
    }
  }

  const maxTriggerDate = addDaysToISO(todayStr, safeHorizon);
  const items: ScheduledNotificationItem[] = [];

  // 1. Bill & credit card invoice reminders
  if (notif.billReminders) {
    const scanDays = safeHorizon + notif.billDaysBefore;
    for (let offset = 0; offset <= scanDays; offset += 1) {
      const dueDate = addDaysToISO(todayStr, offset);
      const dayRow = dayByDate.get(dueDate);
      if (!dayRow) continue;

      const dueBills = dayRow.entries.filter(
        (e) =>
          e.status !== 'pago' &&
          e.amount > 0 &&
          (e.type === 'saida' || e.type === 'cartao' || e.type === 'assinatura')
      );
      if (dueBills.length === 0) continue;

      const triggerDate = addDaysToISO(dueDate, -notif.billDaysBefore);
      if (triggerDate < todayStr || triggerDate > maxTriggerDate) continue;

      const triggerAtMs = buildTriggerTimestampMs(triggerDate, notif.morningHour, 0);
      if (triggerAtMs <= nowMs) continue;

      const whenLabel =
        notif.billDaysBefore === 0
          ? 'hoje'
          : notif.billDaysBefore === 1
            ? 'amanhã'
            : `em ${notif.billDaysBefore} dias (${formatDayMonth(dueDate)})`;

      let title: string;
      let body: string;

      if (dueBills.length === 1) {
        const bill = dueBills[0];
        title =
          bill.type === 'cartao'
            ? 'Fatura próxima do vencimento'
            : 'Conta prevista para vencer';
        body = privacy
          ? `${bill.title} vence ${whenLabel}. Toque para conferir.`
          : `${bill.title} (${formatBRL(bill.amount)}) vence ${whenLabel}.`;
      } else {
        const totalAmount = dueBills.reduce((sum, b) => sum + b.amount, 0);
        const topTitles = dueBills.slice(0, 2).map((b) => b.title).join(', ');
        const extraSuffix = dueBills.length > 2 ? ` e +${dueBills.length - 2}` : '';
        const titleWhen =
          notif.billDaysBefore === 0
            ? 'hoje'
            : notif.billDaysBefore === 1
              ? 'amanhã'
              : `em ${formatDayMonth(dueDate)}`;

        title = `${dueBills.length} contas vencem ${titleWhen}`;
        body = privacy
          ? `${topTitles}${extraSuffix}. Toque para conferir o dia ${formatDayMonth(dueDate)}.`
          : `${topTitles}${extraSuffix} — total de ${formatBRL(totalAmount)}.`;
      }

      items.push({
        id: stableNotificationId('bill', dueDate),
        kind: 'bill',
        channelId: 'horizonte_contas',
        title,
        body,
        triggerAtMs,
        isoDate: triggerDate,
        action: 'ver_dia',
        targetDate: dueDate,
      });
    }
  }

  // 2. Evening daily check-in for Diários
  if (notif.dailyCheckIn) {
    const checkInDays = Math.min(safeHorizon, 14);
    for (let offset = 0; offset < checkInDays; offset += 1) {
      const isoDate = addDaysToISO(todayStr, offset);
      const triggerAtMs = buildTriggerTimestampMs(isoDate, notif.eveningHour, 0);
      if (triggerAtMs <= nowMs) continue;

      const dayRow = dayByDate.get(isoDate);
      // If user already logged a Diário expense today, skip tonight's reminder
      if (offset === 0 && dayRow && dayRow.diariosRealizado > 0) {
        continue;
      }

      const dayQuota = dayRow?.diariosCota ?? 0;
      const body =
        !privacy && dayQuota > 0
          ? `Registre seus gastos de hoje. Cota diária prevista: ${formatBRL(dayQuota)}.`
          : 'Teve algum gasto hoje? Toque para lançar rápido no seu Diário.';

      items.push({
        id: stableNotificationId('checkin', isoDate),
        kind: 'checkin',
        channelId: 'horizonte_diario',
        title: 'Check-in dos gastos diários',
        body,
        triggerAtMs,
        isoDate,
        action: 'lancar_diario',
        targetDate: isoDate,
      });
    }
  }

  // 3. Balance traffic-light worsening alerts (no daily spam across consecutive alert days)
  if (notif.trafficLightAlert) {
    const yesterdayRow = dayByDate.get(addDaysToISO(todayStr, -1));
    let prevSeverity = yesterdayRow ? tierSeverity(yesterdayRow.tier) : 1;

    for (let offset = 0; offset <= safeHorizon; offset += 1) {
      const targetDate = addDaysToISO(todayStr, offset);
      const dayRow = dayByDate.get(targetDate);
      if (!dayRow) continue;

      const currentSev = tierSeverity(dayRow.tier);
      const worsenedIntoAlert = currentSev >= 2 && currentSev > prevSeverity;
      prevSeverity = currentSev;

      if (!worsenedIntoAlert) continue;

      // Prefer alerting 1 day ahead in the morning; if already past that morning, alert on target morning
      let triggerDate = offset > 0 ? addDaysToISO(targetDate, -1) : targetDate;
      let triggerAtMs = buildTriggerTimestampMs(triggerDate, notif.morningHour, 0);
      if (triggerAtMs <= nowMs && offset > 0) {
        triggerDate = targetDate;
        triggerAtMs = buildTriggerTimestampMs(triggerDate, notif.morningHour, 0);
      }
      if (triggerAtMs <= nowMs || triggerDate > maxTriggerDate) continue;

      const title =
        currentSev === 4
          ? 'Alerta crítico no semáforo de saldo'
          : currentSev === 3
            ? 'Saldo previsto ficará negativo'
            : 'Atenção: saldo entrando na faixa amarela';

      const dateLabel = targetDate === todayStr ? 'hoje' : `em ${formatDayMonth(targetDate)}`;
      const body = privacy
        ? `Sua projeção ${dateLabel} entra em "${tierLabel(dayRow.tier)}". Toque para revisar.`
        : `Sua projeção ${dateLabel} chega a ${formatBRL(dayRow.runningBalance)} (${tierLabel(dayRow.tier)}).`;

      items.push({
        id: stableNotificationId('traffic_light', targetDate),
        kind: 'traffic_light',
        channelId: 'horizonte_semaforo',
        title,
        body,
        triggerAtMs,
        isoDate: triggerDate,
        action: 'ver_dia',
        targetDate,
      });
    }
  }

  // Sort chronologically, deduplicate by ID, and cap cleanly for Android AlarmManager
  items.sort((a, b) => a.triggerAtMs - b.triggerAtMs || a.id - b.id);
  const seen = new Set<number>();
  const unique: ScheduledNotificationItem[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push(item);
    if (unique.length >= MAX_SCHEDULED_NOTIFICATIONS) break;
  }

  return unique;
}
