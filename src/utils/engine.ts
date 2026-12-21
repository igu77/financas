import type {
  BalanceTier,
  CardPurchase,
  CreditCard,
  DayProjection,
  DebtAmortizationResult,
  DebtItem,
  ExpandedEntry,
  FinanceEntry,
  FinanceState,
  GridColumnKey,
  MonthSummary,
  ThresholdSettings,
  WidgetSnapshot,
} from '../types/finance';
import {
  addDaysToISO,
  addMonthsClamped,
  addMonthsToYM,
  getDaysInMonth,
  getMonthKey,
  getWeekdayUTC,
  parseISODate,
  toISODate,
} from './format';

/** Round monetary amounts to 2 decimal places avoiding float drift */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Daily variable expense quota respecting 28, 29, 30 or 31 days */
export function calculateDailyQuota(monthlyEstimate: number, year: number, month: number): number {
  const days = getDaysInMonth(year, month);
  if (days <= 0 || monthlyEstimate <= 0) return 0;
  return round2(monthlyEstimate / days);
}

/** Classify balance into 5 traffic-light visual tiers matching the reference palette */
export function classifyBalanceTier(balance: number, thresholds: ThresholdSettings): BalanceTier {
  if (balance < thresholds.dangerDeepLimit) return 'danger_deep';
  if (balance < thresholds.yellowLimit) return 'danger';
  if (balance < thresholds.greenLimit) return 'yellow';
  if (balance < thresholds.greenDeepLimit) return 'green';
  return 'green_deep';
}

export function tierSeverity(tier: BalanceTier): number {
  switch (tier) {
    case 'danger_deep':
      return 0;
    case 'danger':
      return 1;
    case 'yellow':
      return 2;
    case 'green':
      return 3;
    case 'green_deep':
      return 4;
  }
}

export function tierLabel(tier: BalanceTier): string {
  switch (tier) {
    case 'danger_deep':
      return 'Crítico';
    case 'danger':
      return 'Negativo';
    case 'yellow':
      return 'Atenção';
    case 'green':
      return 'Confortável';
    case 'green_deep':
      return 'Excelente';
  }
}

export function mapEntryToColumn(entry: FinanceEntry): GridColumnKey {
  if (entry.type === 'entrada') return 'entradas';
  if (entry.type === 'diario') return 'diarios';
  if (entry.type === 'economia') return 'economias';
  if (entry.type === 'cartao') return 'cartao';
  if (entry.type === 'assinatura') return entry.cardId ? 'cartao' : 'saidas';
  if (entry.type === 'conciliacao') {
    const delta = entry.reconciliationDelta ?? entry.amount;
    return delta >= 0 ? 'entradas' : 'saidas';
  }
  return 'saidas';
}

/** Advance a base date by occurrence step (0-based step) */
function advanceOccurrenceDate(baseDate: string, frequency: FinanceEntry['frequency'], step: number): string {
  if (step === 0 || frequency === 'unica') return baseDate;
  switch (frequency) {
    case 'semanal':
      return addDaysToISO(baseDate, step * 7);
    case 'quinzenal':
      return addDaysToISO(baseDate, step * 14);
    case 'mensal':
      return addMonthsClamped(baseDate, step);
    case 'bimestral':
      return addMonthsClamped(baseDate, step * 2);
    case 'anual':
      return addMonthsClamped(baseDate, step * 12);
    default:
      return baseDate;
  }
}

/**
 * Determine which billing cycle (due year/month) the 1st installment of a credit card purchase hits.
 * Purchases made on or after closingDay roll over to the next closing cycle.
 */
export function computeFirstInvoiceDueYM(
  purchaseDate: string,
  closingDay: number,
  dueDay: number
): { year: number; month: number } {
  const { year, month, day } = parseISODate(purchaseDate);
  // First closing date for this purchase:
  const closesSameMonth = day < closingDay;
  const closingYM = closesSameMonth ? { year, month } : addMonthsToYM(year, month, 1);
  // If dueDay > closingDay, invoice is due in the same month as closing; otherwise in the following month
  if (dueDay > closingDay) {
    return closingYM;
  }
  return addMonthsToYM(closingYM.year, closingYM.month, 1);
}

/** Expand all regular entries (including recurrence & overrides) inside [rangeStart, rangeEnd] */
export function expandEntriesInRange(
  entries: FinanceEntry[],
  rangeStart: string,
  rangeEnd: string,
  cardMode: 'simplificado' | 'completo' = 'completo'
): ExpandedEntry[] {
  const result: ExpandedEntry[] = [];

  for (const entry of entries) {
    // Avoid double counting: in completo mode, skip subscriptions linked to a card from direct cash flow
    // (they are injected as card statement lines instead!)
    const isCardLinkedSubscription = entry.type === 'assinatura' && Boolean(entry.cardId);
    if (isCardLinkedSubscription && cardMode === 'simplificado') {
      continue;
    }

    const effectiveEnd = entry.endDate && entry.endDate < rangeEnd ? entry.endDate : rangeEnd;
    if (entry.date > effectiveEnd && !entry.overrides) continue;

    const maxOccurrences =
      entry.recurrenceMode === 'unica' || entry.frequency === 'unica'
        ? 1
        : entry.recurrenceMode === 'fixa'
          ? Math.max(1, entry.totalInstallments ?? 1)
          : 600; // Safe upper bound (50 years monthly)

    for (let step = 0; step < maxOccurrences; step++) {
      const occIndex = step + 1;
      const originalDate = advanceOccurrenceDate(entry.date, entry.frequency, step);

      // Stop if original scheduled date has gone far past the range end
      if (originalDate > effectiveEnd) {
        // Still allow an override that moved an earlier occurrence inside range
        if (step > 0 && !entry.overrides?.[occIndex]) break;
        if (step > 120) break;
      }

      const ov = entry.overrides?.[occIndex];
      if (ov?.skipped) continue;

      const finalDate = ov?.date ?? originalDate;
      if (finalDate < rangeStart || finalDate > rangeEnd) continue;
      if (entry.endDate && originalDate > entry.endDate) continue;

      const rawAmount = ov?.amount ?? entry.amount;
      const signedAmount =
        entry.type === 'conciliacao'
          ? entry.reconciliationDelta ?? rawAmount
          : Math.abs(rawAmount);

      result.push({
        instanceId: `${entry.id}#${occIndex}`,
        sourceId: entry.id,
        occurrenceIndex: occIndex,
        totalInstallments: entry.recurrenceMode === 'fixa' ? entry.totalInstallments : undefined,
        type: entry.type,
        effectiveColumn: mapEntryToColumn(entry),
        title: ov?.title ?? entry.title,
        amount: round2(signedAmount),
        date: finalDate,
        originalDate,
        status: ov?.status ?? entry.status,
        tagIds: ov?.tagIds ?? entry.tagIds,
        createdAt: entry.createdAt,
        frequency: entry.frequency,
        recurrenceMode: entry.recurrenceMode,
        notes: ov?.notes ?? entry.notes,
        cardId: entry.cardId,
        reconciliationDelta: entry.type === 'conciliacao' ? signedAmount : undefined,
      });
    }
  }

  return result;
}

/** Expand credit card purchases into installment cash-flow events on card due dates */
export function expandCardPurchasesInRange(
  purchases: CardPurchase[],
  cards: CreditCard[],
  rangeStart: string,
  rangeEnd: string,
  todayStr: string
): ExpandedEntry[] {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const result: ExpandedEntry[] = [];

  for (const purchase of purchases) {
    const card = cardMap.get(purchase.cardId);
    if (!card || !card.active) continue;

    const firstDueYM = computeFirstInvoiceDueYM(
      purchase.purchaseDate,
      card.closingDay,
      card.dueDay
    );
    const installmentCount = Math.max(1, purchase.installments);
    const baseInstallment = Math.floor((purchase.totalAmount / installmentCount) * 100) / 100;
    const remainder = round2(purchase.totalAmount - baseInstallment * installmentCount);

    for (let i = 0; i < installmentCount; i++) {
      const dueYM = addMonthsToYM(firstDueYM.year, firstDueYM.month, i);
      const maxDay = getDaysInMonth(dueYM.year, dueYM.month);
      const dueDate = toISODate(dueYM.year, dueYM.month, Math.min(card.dueDay, maxDay));

      if (dueDate < rangeStart || dueDate > rangeEnd) continue;

      const amount = i === 0 ? round2(baseInstallment + remainder) : baseInstallment;
      result.push({
        instanceId: `cp_${purchase.id}#${i + 1}`,
        sourceId: purchase.id,
        occurrenceIndex: i + 1,
        totalInstallments: installmentCount > 1 ? installmentCount : undefined,
        type: 'cartao',
        effectiveColumn: 'cartao',
        title: `${purchase.title} (${card.name})`,
        amount,
        date: dueDate,
        originalDate: dueDate,
        status: dueDate < todayStr ? 'pago' : 'previsto',
        tagIds: purchase.tagIds,
        createdAt: purchase.createdAt,
        frequency: installmentCount > 1 ? 'mensal' : 'unica',
        recurrenceMode: installmentCount > 1 ? 'fixa' : 'unica',
        notes: purchase.notes,
        cardId: card.id,
        isCardGenerated: true,
        cardPurchaseId: purchase.id,
      });
    }
  }

  return result;
}

/** Expand card-linked recurring subscriptions onto the card's due date (without double counting) */
export function expandCardSubscriptionsToDueDates(
  entries: FinanceEntry[],
  cards: CreditCard[],
  rangeStart: string,
  rangeEnd: string
): ExpandedEntry[] {
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const result: ExpandedEntry[] = [];

  for (const entry of entries) {
    if (entry.type !== 'assinatura' || !entry.cardId) continue;
    const card = cardMap.get(entry.cardId);
    if (!card || !card.active) continue;

    // Expand one extra month before rangeStart so subscriptions closing before rangeStart land in range
    const expandedStart = addMonthsClamped(rangeStart, -2);
    const expanded = expandEntriesInRange([{ ...entry, cardId: undefined }], expandedStart, rangeEnd, 'completo');
    for (const item of expanded) {
      const dueYM = computeFirstInvoiceDueYM(item.date, card.closingDay, card.dueDay);
      const maxDay = getDaysInMonth(dueYM.year, dueYM.month);
      const dueDate = toISODate(dueYM.year, dueYM.month, Math.min(card.dueDay, maxDay));
      if (dueDate < rangeStart || dueDate > rangeEnd) continue;

      result.push({
        ...item,
        date: dueDate,
        cardId: card.id,
        effectiveColumn: 'cartao',
        title: `${item.title} (${card.name})`,
      });
    }
  }
  return result;
}

/**
 * Core projection engine: computes day-by-day running free balance across a sequence of months.
 * Starts from settings.initialBalance at settings.initialBalanceDate.
 */
export function computeMonthRange(
  state: FinanceState,
  startYear: number,
  startMonth: number,
  monthCount: number,
  todayStr: string
): MonthSummary[] {
  const { settings, entries, cards, cardPurchases } = state;
  const endYM = addMonthsToYM(startYear, startMonth, monthCount - 1);
  const viewStart = toISODate(startYear, startMonth, 1);
  const viewEnd = toISODate(endYM.year, endYM.month, getDaysInMonth(endYM.year, endYM.month));

  // Start simulating from the earlier of initialBalanceDate or viewStart
  const simStart = settings.initialBalanceDate <= viewStart ? settings.initialBalanceDate : viewStart;

  // Regular entries (excluding card-linked subscriptions when cardMode === 'completo', handled separately below)
  const nonCardLinkedEntries =
    settings.cardMode === 'completo'
      ? entries.filter((e) => !(e.type === 'assinatura' && e.cardId))
      : entries.filter((e) => e.type !== 'cartao' || e.isSimplifiedInvoice);

  const regularExpanded = expandEntriesInRange(
    nonCardLinkedEntries,
    simStart,
    viewEnd,
    settings.cardMode
  );

  // If in 'completo' mode, include card purchases + card-linked subscriptions on due dates
  const cardExpanded =
    settings.cardMode === 'completo'
      ? [
          ...expandCardPurchasesInRange(cardPurchases, cards, simStart, viewEnd, todayStr),
          ...expandCardSubscriptionsToDueDates(entries, cards, simStart, viewEnd),
        ]
      : [];

  // In 'simplificado' mode, include manual 'cartao' invoices only (no cardPurchases double count)
  const allExpanded =
    settings.cardMode === 'completo'
      ? [...regularExpanded.filter((e) => !e.isCardGenerated && e.type !== 'cartao'), ...cardExpanded]
      : regularExpanded;

  // Group expanded entries by ISO date for O(1) day lookup
  const byDate = new Map<string, ExpandedEntry[]>();
  for (const item of allExpanded) {
    const arr = byDate.get(item.date);
    if (arr) {
      arr.push(item);
    } else {
      byDate.set(item.date, [item]);
    }
  }

  // Walk from initialBalanceDate up to day before viewStart to get exact openingBalance
  let runningBalance = settings.initialBalance;

  if (simStart < viewStart) {
    let cursor = simStart;
    while (cursor < viewStart) {
      const { year, month } = parseISODate(cursor);
      const dailyQuota = calculateDailyQuota(settings.monthlyDailyEstimate, year, month);
      const dayItems = byDate.get(cursor) ?? [];

      let entradas = 0;
      let saidas = 0;
      let diariosRealizado = 0;
      let economias = 0;
      let cartao = 0;
      let conciliacaoDelta = 0;

      for (const item of dayItems) {
        if (item.type === 'conciliacao') {
          conciliacaoDelta += item.amount;
        } else if (item.effectiveColumn === 'entradas') {
          entradas += item.amount;
        } else if (item.effectiveColumn === 'saidas') {
          saidas += item.amount;
        } else if (item.effectiveColumn === 'diarios') {
          diariosRealizado += item.amount;
        } else if (item.effectiveColumn === 'economias') {
          economias += item.amount;
        } else if (item.effectiveColumn === 'cartao') {
          cartao += item.amount;
        }
      }

      const isPast = cursor < todayStr;
      const isToday = cursor === todayStr;
      const diariosConsiderado = isPast
        ? diariosRealizado
        : isToday
          ? diariosRealizado > 0
            ? diariosRealizado
            : dailyQuota
          : dailyQuota;

      runningBalance = round2(
        runningBalance +
          entradas +
          conciliacaoDelta -
          saidas -
          cartao -
          economias -
          diariosConsiderado
      );

      cursor = addDaysToISO(cursor, 1);
    }
  }

  // Build MonthSummary objects for each requested month
  const summaries: MonthSummary[] = [];

  for (let mOffset = 0; mOffset < monthCount; mOffset++) {
    const { year, month } = addMonthsToYM(startYear, startMonth, mOffset);
    const daysInMonth = getDaysInMonth(year, month);
    const dailyQuota = calculateDailyQuota(settings.monthlyDailyEstimate, year, month);
    const openingBalance = runningBalance;

    const days: DayProjection[] = [];
    let totalEntradas = 0;
    let totalSaidas = 0;
    let totalDiariosRealizado = 0;
    let totalDiariosProjetadoRestante = 0;
    let totalDiariosConsiderado = 0;
    let totalEconomias = 0;
    let totalCartao = 0;
    let totalConciliacaoDelta = 0;
    let minBalance = Infinity;
    let maxBalance = -Infinity;
    let worstTier: BalanceTier = 'green_deep';
    let daysWithRealDiario = 0;
    let elapsedDaysCount = 0;
    const cardTotalsById: Record<string, number> = {};

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = toISODate(year, month, day);
      const isPast = dateStr < todayStr;
      const isToday = dateStr === todayStr;
      const isFuture = dateStr > todayStr;
      const dayItems = (byDate.get(dateStr) ?? []).slice().sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));

      let entradas = 0;
      let saidas = 0;
      let diariosRealizado = 0;
      let economias = 0;
      let cartao = 0;
      let conciliacaoDelta = 0;

      for (const item of dayItems) {
        if (item.type === 'conciliacao') {
          conciliacaoDelta += item.amount;
          if (item.amount >= 0) entradas += item.amount;
          else saidas += Math.abs(item.amount);
        } else if (item.effectiveColumn === 'entradas') {
          entradas += item.amount;
        } else if (item.effectiveColumn === 'saidas') {
          saidas += item.amount;
        } else if (item.effectiveColumn === 'diarios') {
          diariosRealizado += item.amount;
        } else if (item.effectiveColumn === 'economias') {
          economias += item.amount;
        } else if (item.effectiveColumn === 'cartao') {
          cartao += item.amount;
          if (item.cardId) {
            cardTotalsById[item.cardId] = round2((cardTotalsById[item.cardId] ?? 0) + item.amount);
          }
        }
      }

      // Midnight rule for Diário de Gastos Variáveis:
      // - Past days: real amount logged (R$ 0,00 if none)
      // - Today: starts with dailyQuota until real amount is logged, then switches to real amount
      // - Future days: always dailyQuota
      const diarioUsouCota = isFuture || (isToday && diariosRealizado <= 0);
      const diariosConsiderado = isPast
        ? round2(diariosRealizado)
        : isToday
          ? diariosRealizado > 0
            ? round2(diariosRealizado)
            : dailyQuota
          : dailyQuota;

      if (diarioUsouCota) {
        totalDiariosProjetadoRestante = round2(totalDiariosProjetadoRestante + dailyQuota);
      }
      if (isPast || isToday) {
        elapsedDaysCount += 1;
        if (diariosRealizado > 0) daysWithRealDiario += 1;
      }

      // Only apply day delta starting from initialBalanceDate
      if (dateStr >= settings.initialBalanceDate) {
        const netEntradas = round2(entradas);
        const netSaidas = round2(saidas);
        runningBalance = round2(
          runningBalance + netEntradas - netSaidas - cartao - economias - diariosConsiderado
        );
      }

      const tier = classifyBalanceTier(runningBalance, settings.thresholds);
      if (runningBalance < minBalance) minBalance = runningBalance;
      if (runningBalance > maxBalance) maxBalance = runningBalance;
      if (tierSeverity(tier) < tierSeverity(worstTier)) worstTier = tier;

      totalEntradas = round2(totalEntradas + entradas);
      totalSaidas = round2(totalSaidas + saidas);
      totalDiariosRealizado = round2(totalDiariosRealizado + diariosRealizado);
      totalDiariosConsiderado = round2(totalDiariosConsiderado + diariosConsiderado);
      totalEconomias = round2(totalEconomias + economias);
      totalCartao = round2(totalCartao + cartao);
      totalConciliacaoDelta = round2(totalConciliacaoDelta + conciliacaoDelta);

      days.push({
        date: dateStr,
        year,
        month,
        day,
        weekday: getWeekdayUTC(year, month, day),
        isPast,
        isToday,
        isFuture,
        entradas: round2(entradas),
        saidas: round2(saidas),
        diariosRealizado: round2(diariosRealizado),
        diariosConsiderado,
        diariosCota: dailyQuota,
        diarioUsouCota,
        economias: round2(economias),
        cartao: round2(cartao),
        conciliacaoDelta: round2(conciliacaoDelta),
        runningBalance,
        tier,
        entries: dayItems,
      });
    }

    const closingBalance = runningBalance;
    const closingTier = classifyBalanceTier(closingBalance, settings.thresholds);

    // 4 Core Monthly Calculations
    const performance = round2(
      totalEntradas - totalSaidas - totalCartao - totalEconomias - totalDiariosConsiderado
    );
    const performanceStatus =
      performance > 0.01 ? 'sobrou dinheiro' : performance < -0.01 ? 'faltou dinheiro' : 'no limite';

    const economizadoPercent =
      totalEntradas > 0 ? round2((totalEconomias / totalEntradas) * 100) : 0;
    const economizadoStatus =
      economizadoPercent >= settings.idealSavingsPercent
        ? 'ideal'
        : economizadoPercent >= settings.idealSavingsPercent * 0.5
          ? 'bom'
          : 'abaixo do ideal';

    const custoDeVida = round2(totalSaidas + totalCartao + totalDiariosConsiderado);
    const custoDeVidaStatus =
      custoDeVida <= totalEntradas ? 'dentro da renda' : 'acima da renda';

    // Diário Médio: average real daily spend across elapsed days with real entries (or elapsed days)
    const diarioDiasContados = daysWithRealDiario > 0 ? elapsedDaysCount : 0;
    const diarioMedio =
      diarioDiasContados > 0 ? round2(totalDiariosRealizado / diarioDiasContados) : 0;

    summaries.push({
      year,
      month,
      key: getMonthKey(year, month),
      daysInMonth,
      dailyQuota,
      days,
      openingBalance,
      closingBalance,
      minBalance: Number.isFinite(minBalance) ? minBalance : closingBalance,
      maxBalance: Number.isFinite(maxBalance) ? maxBalance : closingBalance,
      worstTier,
      closingTier,
      totals: {
        entradas: totalEntradas,
        saidas: totalSaidas,
        diariosRealizado: totalDiariosRealizado,
        diariosProjetadoRestante: totalDiariosProjetadoRestante,
        diariosConsiderado: totalDiariosConsiderado,
        economias: totalEconomias,
        cartao: totalCartao,
        conciliacaoDelta: totalConciliacaoDelta,
      },
      calculations: {
        performance,
        performanceStatus,
        economizadoAmount: totalEconomias,
        economizadoPercent,
        economizadoStatus,
        custoDeVida,
        custoDeVidaStatus,
        diarioMedio,
        diarioDiasContados,
        diarioCotaDiaria: dailyQuota,
      },
      cardTotalsById,
    });
  }

  return summaries;
}

/** Calculate used credit card limit based on unpaid/future installments */
export function computeCardUsedLimit(
  cardId: string,
  purchases: CardPurchase[],
  cards: CreditCard[],
  todayStr: string
): number {
  const { year, month } = parseISODate(todayStr);
  const endYM = addMonthsToYM(year, month, 36);
  const futureEnd = toISODate(endYM.year, endYM.month, 28);
  const expanded = expandCardPurchasesInRange(
    purchases.filter((p) => p.cardId === cardId),
    cards,
    todayStr,
    futureEnd,
    todayStr
  );
  return round2(expanded.reduce((acc, item) => acc + item.amount, 0));
}

/** Simulate early amortization / extra monthly payment on a debt (PRICE or SAC) */
export function simulateDebtAmortization(
  debt: DebtItem,
  extraMonthlyPayment: number,
  lumpSumPayment = 0
): DebtAmortizationResult {
  const r = Math.max(0, debt.monthlyInterestRate) / 100;
  const maxMonths = 360;
  const safeExtra = Math.max(0, extraMonthlyPayment);
  const safeLump = Math.max(0, lumpSumPayment);

  if (debt.system === 'SAC') {
    const baseAmort = debt.remainingMonths > 0 ? debt.balance / debt.remainingMonths : debt.balance;

    const runSacSchedule = (balanceStart: number, monthlyAmort: number) => {
      let bal = Math.max(0, balanceStart);
      let totalInterest = 0;
      const balances: number[] = [];
      if (monthlyAmort <= 0 || bal <= 0.01) {
        return { months: 0, totalInterest: 0, balances };
      }
      for (let m = 1; m <= maxMonths && bal > 0.01; m++) {
        const interest = bal * r;
        totalInterest += interest;
        const amort = Math.min(bal, monthlyAmort);
        bal = Math.max(0, bal - amort);
        balances.push(round2(bal));
      }
      return { months: balances.length, totalInterest: round2(totalInterest), balances };
    };

    const orig = runSacSchedule(debt.balance, baseAmort);
    const accel = runSacSchedule(Math.max(0, debt.balance - safeLump), baseAmort + safeExtra);

    const len = Math.max(orig.balances.length, accel.balances.length, 1);
    const schedule = [];
    for (let i = 0; i < Math.min(len, 60); i++) {
      schedule.push({
        month: i + 1,
        originalBalance: orig.balances[i] ?? 0,
        acceleratedBalance: accel.balances[i] ?? 0,
      });
    }

    return {
      originalMonths: orig.months,
      newMonths: accel.months,
      monthsSaved: Math.max(0, orig.months - accel.months),
      originalTotalInterest: orig.totalInterest,
      newTotalInterest: accel.totalInterest,
      interestSaved: round2(Math.max(0, orig.totalInterest - accel.totalInterest)),
      schedule,
    };
  }

  const runSchedule = (balanceStart: number, payment: number) => {
    let bal = Math.max(0, balanceStart);
    let totalInterest = 0;
    const balances: number[] = [];
    for (let m = 1; m <= maxMonths && bal > 0.01; m++) {
      const interest = bal * r;
      totalInterest += interest;
      const effectivePay = Math.min(bal + interest, payment);
      if (effectivePay <= interest && r > 0) {
        // Payment doesn't cover interest; cap to avoid infinite loop
        balances.push(round2(bal));
        break;
      }
      bal = Math.max(0, bal + interest - effectivePay);
      balances.push(round2(bal));
    }
    return { months: balances.length, totalInterest: round2(totalInterest), balances };
  };

  const basePayment = Math.max(
    debt.monthlyPayment,
    debt.remainingMonths > 0 ? debt.balance / debt.remainingMonths : debt.balance
  );
  const orig = runSchedule(debt.balance, basePayment);
  const accel = runSchedule(Math.max(0, debt.balance - safeLump), basePayment + safeExtra);

  const len = Math.max(orig.balances.length, accel.balances.length, 1);
  const schedule = [];
  for (let i = 0; i < Math.min(len, 60); i++) {
    schedule.push({
      month: i + 1,
      originalBalance: orig.balances[i] ?? 0,
      acceleratedBalance: accel.balances[i] ?? 0,
    });
  }

  return {
    originalMonths: orig.months,
    newMonths: accel.months,
    monthsSaved: Math.max(0, orig.months - accel.months),
    originalTotalInterest: orig.totalInterest,
    newTotalInterest: accel.totalInterest,
    interestSaved: round2(Math.max(0, orig.totalInterest - accel.totalInterest)),
    schedule,
  };
}

function mapTierToStatusKey(tier: BalanceTier): 'vermelho_forte' | 'vermelho' | 'atencao' | 'verde' | 'verde_forte' {
  switch (tier) {
    case 'danger_deep':
      return 'vermelho_forte';
    case 'danger':
      return 'vermelho';
    case 'yellow':
      return 'atencao';
    case 'green':
      return 'verde';
    case 'green_deep':
      return 'verde_forte';
  }
}

function formatBRLWidget(value: number): string {
  const safe = Number.isFinite(value) && Math.abs(value) >= 0.005 ? value : 0;
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
      .format(safe)
      .replace(/\u00A0/g, ' ');
  } catch {
    return `R$ ${safe.toFixed(2).replace('.', ',')}`;
  }
}

function formatTimeSaoPaulo(date: Date): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
}

/** Build compact JSON snapshot ready for native iOS WidgetKit / Android AppWidgets */
export function buildWidgetSnapshot(
  state: FinanceState,
  todayStr: string
): WidgetSnapshot {
  const { year, month, day: todayDay } = parseISODate(todayStr);
  // Compute 2 months so saldosProximos always has 7+ consecutive days even at month end
  const [summary, nextSummary] = computeMonthRange(state, year, month, 2, todayStr);
  const todayRow = summary.days.find((d) => d.date === todayStr) ?? summary.days[summary.days.length - 1];

  const isDark = state.settings.theme === 'dark';
  const tierPalette: Record<
    'vermelho_forte' | 'vermelho' | 'atencao' | 'verde' | 'verde_forte',
    { bgHex: string; textHex: string; label: string }
  > = isDark
    ? {
        vermelho_forte: { bgHex: '#7F292F', textHex: '#FFE5E6', label: 'Crítico' },
        vermelho: { bgHex: '#542327', textHex: '#FFD6D8', label: 'Negativo' },
        atencao: { bgHex: '#524118', textHex: '#FEF0C3', label: 'Atenção' },
        verde: { bgHex: '#184E34', textHex: '#CCFAE0', label: 'Confortável' },
        verde_forte: { bgHex: '#23531D', textHex: '#D7F8CF', label: 'Excelente' },
      }
    : {
        vermelho_forte: { bgHex: '#EA6D71', textHex: '#1E1213', label: 'Crítico' },
        vermelho: { bgHex: '#F6C4C6', textHex: '#2A1415', label: 'Negativo' },
        atencao: { bgHex: '#FBE9B7', textHex: '#2C240C', label: 'Atenção' },
        verde: { bgHex: '#8FF7BD', textHex: '#0F291A', label: 'Confortável' },
        verde_forte: { bgHex: '#93D97E', textHex: '#11260B', label: 'Excelente' },
      };

  const allUpcomingDays = [...summary.days, ...(nextSummary?.days ?? [])].filter(
    (d) => d.date >= todayStr
  );
  const saldosProximos = allUpcomingDays.slice(0, 7).map((d, idx) => {
    const statusKey = mapTierToStatusKey(d.tier);
    const dataDM = `${String(d.day).padStart(2, '0')}/${String(d.month).padStart(2, '0')}`;
    const labelCurta = idx === 0 ? 'hoje' : idx === 1 ? 'amanhã' : dataDM;
    return {
      isoDate: d.date,
      labelCurta,
      dataDM,
      saldo: d.runningBalance,
      saldoFormatado: formatBRLWidget(d.runningBalance),
      statusKey,
      bgHex: tierPalette[statusKey].bgHex,
      textHex: tierPalette[statusKey].textHex,
    };
  });

  const diarioMedio = summary.calculations.diarioMedio;
  const diarioPrevisto = summary.dailyQuota;
  const gastoHoje = todayRow?.diariosRealizado ?? 0;
  const progressoPct =
    diarioPrevisto > 0
      ? Math.round(Math.max(0, Math.min(999, (diarioMedio / diarioPrevisto) * 100)))
      : diarioMedio > 0
        ? 100
        : 0;
  const restanteMes = round2(
    Math.max(0, state.settings.monthlyDailyEstimate - summary.totals.diariosRealizado)
  );
  const diasRestantes = Math.max(0, summary.daysInMonth - todayDay);

  const now = new Date();
  return {
    updatedAt: now.toISOString(),
    atualizadoEm: formatTimeSaoPaulo(now),
    referenceDate: todayStr,
    saldoHoje: todayRow?.runningBalance ?? state.settings.initialBalance,
    tierHoje: todayRow?.tier ?? 'green',
    saldoFimMes: summary.closingBalance,
    tierFimMes: summary.closingTier,
    diarioHojeGasto: gastoHoje,
    diarioCotaDia: diarioPrevisto,
    diarioMedioMes: diarioMedio,
    performanceMes: summary.calculations.performance,
    shortcutAddUrl: '/?action=add',
    shortcutTodayUrl: '/?action=today',
    diario: {
      medio: diarioMedio,
      previsto: diarioPrevisto,
      gastoHoje,
      limiteHoje: diarioPrevisto,
      progressoPct,
      restanteMes,
      diasRestantes,
      medioFormatado: formatBRLWidget(diarioMedio),
      previstoFormatado: formatBRLWidget(diarioPrevisto),
      gastoHojeFormatado: formatBRLWidget(gastoHoje),
      limiteHojeFormatado: formatBRLWidget(diarioPrevisto),
      restanteMesFormatado: formatBRLWidget(restanteMes),
    },
    saldosProximos,
    tema: {
      isDark,
      bgCanvas: isDark ? '#111315' : '#FFFFFF',
      bgSurface: isDark ? '#1A1D21' : '#FFFFFF',
      bgElevated: isDark ? '#23272C' : '#F2F3F5',
      border: isDark ? '#282C32' : '#EBEBEE',
      textPrimary: isDark ? '#F1F3F5' : '#1E2022',
      textSecondary: isDark ? '#A1A7B3' : '#686D76',
      accentOrange: isDark ? '#FF7A45' : '#FF6B35',
      diarioPink: isDark ? '#F44CA4' : '#EC268F',
      entradaGreen: isDark ? '#34D36E' : '#2D9B4E',
      saidaRed: isDark ? '#F85763' : '#E63946',
      economiaLime: isDark ? '#8FD942' : '#70C123',
      cartaoPurple: isDark ? '#9D6AFF' : '#7C3AED',
      tiers: tierPalette,
    },
  };
}

/** Aggregate annual Wrapped / Retrospectiva metrics */
export interface WrappedYearData {
  year: number;
  totalEntradas: number;
  totalSaidas: number;
  totalCartao: number;
  totalEconomizado: number;
  totalDiarios: number;
  totalMovimentado: number;
  savingsRate: number;
  bestMonth: { label: string; key: string; performance: number };
  worstMonth: { label: string; key: string; performance: number };
  highestInvoice: { label: string; value: number };
  lowestInvoice: { label: string; value: number };
  annualDiarioMedio: number;
  topTags: Array<{ id: string; name: string; emoji: string; color: string; total: number; share: number }>;
  monthlySeries: Array<{
    month: number;
    label: string;
    entradas: number;
    despesas: number;
    economias: number;
    performance: number;
    saldoFinal: number;
    cartao: number;
  }>;
  greenMonthsCount: number;
}

export type Wrapped2026Data = WrappedYearData;

export function buildWrappedForYear(
  state: FinanceState,
  year: number,
  todayStr: string
): WrappedYearData {
  const summaries = computeMonthRange(state, year, 1, 12, todayStr);
  const shortLabels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const baseKey = `${year}-01`;

  let totalEntradas = 0;
  let totalSaidas = 0;
  let totalCartao = 0;
  let totalEconomizado = 0;
  let totalDiarios = 0;
  let greenMonthsCount = 0;
  let bestMonth = { label: shortLabels[0], key: baseKey, performance: -Infinity };
  let worstMonth = { label: shortLabels[0], key: baseKey, performance: Infinity };
  let highestInvoice = { label: shortLabels[0], value: 0 };
  let lowestInvoice = { label: shortLabels[0], value: Infinity };
  let totalDiarioDays = 0;

  const tagTotals = new Map<string, number>();

  const monthlySeries = summaries.map((m, idx) => {
    totalEntradas = round2(totalEntradas + m.totals.entradas);
    totalSaidas = round2(totalSaidas + m.totals.saidas);
    totalCartao = round2(totalCartao + m.totals.cartao);
    totalEconomizado = round2(totalEconomizado + m.totals.economias);
    totalDiarios = round2(totalDiarios + m.totals.diariosConsiderado);
    totalDiarioDays += m.daysInMonth;

    if (m.closingTier === 'green' || m.closingTier === 'green_deep') {
      greenMonthsCount += 1;
    }

    if (m.calculations.performance > bestMonth.performance) {
      bestMonth = { label: shortLabels[idx], key: m.key, performance: m.calculations.performance };
    }
    if (m.calculations.performance < worstMonth.performance) {
      worstMonth = { label: shortLabels[idx], key: m.key, performance: m.calculations.performance };
    }

    if (m.totals.cartao > highestInvoice.value) {
      highestInvoice = { label: shortLabels[idx], value: m.totals.cartao };
    }
    if (m.totals.cartao > 0 && m.totals.cartao < lowestInvoice.value) {
      lowestInvoice = { label: shortLabels[idx], value: m.totals.cartao };
    }

    for (const d of m.days) {
      for (const e of d.entries) {
        if (e.type === 'entrada') continue;
        for (const tid of e.tagIds) {
          tagTotals.set(tid, round2((tagTotals.get(tid) ?? 0) + Math.abs(e.amount)));
        }
      }
    }

    return {
      month: m.month,
      label: shortLabels[idx],
      entradas: m.totals.entradas,
      despesas: round2(m.totals.saidas + m.totals.cartao + m.totals.diariosConsiderado),
      economias: m.totals.economias,
      performance: m.calculations.performance,
      saldoFinal: m.closingBalance,
      cartao: m.totals.cartao,
    };
  });

  const tagSumAll = Array.from(tagTotals.values()).reduce((a, b) => a + b, 0);
  const topTags = state.tags
    .map((t) => {
      const total = tagTotals.get(t.id) ?? 0;
      return {
        id: t.id,
        name: t.name,
        emoji: t.emoji,
        color: t.color,
        total,
        share: tagSumAll > 0 ? round2((total / tagSumAll) * 100) : 0,
      };
    })
    .filter((t) => t.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  return {
    year,
    totalEntradas,
    totalSaidas,
    totalCartao,
    totalEconomizado,
    totalDiarios,
    totalMovimentado: round2(totalEntradas + totalSaidas + totalCartao + totalEconomizado + totalDiarios),
    savingsRate: totalEntradas > 0 ? round2((totalEconomizado / totalEntradas) * 100) : 0,
    bestMonth,
    worstMonth,
    highestInvoice,
    lowestInvoice: {
      label: lowestInvoice.label,
      value: Number.isFinite(lowestInvoice.value) ? lowestInvoice.value : 0,
    },
    annualDiarioMedio: totalDiarioDays > 0 ? round2(totalDiarios / totalDiarioDays) : 0,
    topTags,
    monthlySeries,
    greenMonthsCount,
  };
}

export function buildWrapped2026(state: FinanceState, todayStr: string): WrappedYearData {
  return buildWrappedForYear(state, 2026, todayStr);
}
