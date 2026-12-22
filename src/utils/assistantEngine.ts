import type { ChatActionDraft, ChatHighlight } from '../types/chat';
import type {
  BalanceTier,
  EntryType,
  ExpandedEntry,
  FinanceEntry,
  FinanceState,
  MonthSummary,
  TagItem,
} from '../types/finance';
import {
  computeCardUsedLimit,
  computeMonthRange,
  round2,
  tierLabel,
  tierSeverity,
} from './engine';
import {
  addDaysToISO,
  addMonthsToYM,
  formatBRL,
  formatDateBR,
  formatDayMonth,
  formatMonthFull,
  getDaysInMonth,
  parseBRLInput,
  parseISODate,
  toISODate,
} from './format';

export interface ProactiveAlert {
  id: string;
  title: string;
  detail: string;
  tone: 'warning' | 'danger' | 'neutral';
  prompt: string;
}

export interface LocalAssistantResponse {
  content: string;
  confidence: 'high' | 'fallback';
  highlights?: ChatHighlight[];
  actionDraft?: ChatActionDraft;
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isOutflowEntry(entry: ExpandedEntry): boolean {
  return (
    entry.type === 'saida' ||
    entry.type === 'diario' ||
    entry.type === 'cartao' ||
    entry.type === 'assinatura'
  );
}

function getMonthEntries(monthSummary: MonthSummary): ExpandedEntry[] {
  const result: ExpandedEntry[] = [];
  for (const day of monthSummary.days) {
    for (const e of day.entries) {
      result.push(e);
    }
  }
  return result;
}

function computeTagSpendMap(monthSummary: MonthSummary): Map<string, number> {
  const totals = new Map<string, number>();
  for (const day of monthSummary.days) {
    for (const entry of day.entries) {
      if (!isOutflowEntry(entry)) continue;
      for (const tagId of entry.tagIds) {
        totals.set(tagId, round2((totals.get(tagId) ?? 0) + Math.abs(entry.amount)));
      }
    }
  }
  return totals;
}

/**
 * Generates up to 4 proactive, deterministic alerts from the user's real state.
 */
export function buildProactiveAlerts(
  state: FinanceState,
  todayStr: string
): ProactiveAlert[] {
  const alerts: ProactiveAlert[] = [];
  const privacy = state.settings.privacyMode;
  const { year, month } = parseISODate(todayStr);

  // Compute current + next month so 3-day / 7-day windows across month boundaries work cleanly
  const months = computeMonthRange(state, year, month, 2, todayStr);
  const currentMonth = months[0];
  if (!currentMonth) return alerts;

  const allDays = months.flatMap((m) => m.days);
  const todayDay = allDays.find((d) => d.date === todayStr);

  // 1) Bills / card invoices due today..+3 days
  const threeDaysAhead = addDaysToISO(todayStr, 3);
  const upcomingBills: ExpandedEntry[] = [];
  for (const day of allDays) {
    if (day.date < todayStr || day.date > threeDaysAhead) continue;
    for (const entry of day.entries) {
      if (
        entry.status === 'previsto' &&
        (entry.type === 'saida' || entry.type === 'cartao' || entry.type === 'assinatura')
      ) {
        upcomingBills.push(entry);
      }
    }
  }

  if (upcomingBills.length > 0) {
    const totalUpcoming = round2(
      upcomingBills.reduce((acc, item) => acc + Math.abs(item.amount), 0)
    );
    const hasDueToday = upcomingBills.some((b) => b.date === todayStr);
    const first = upcomingBills[0];
    const whenLabel =
      first.date === todayStr
        ? 'hoje'
        : first.date === addDaysToISO(todayStr, 1)
          ? 'amanhã'
          : `em ${formatDayMonth(first.date)}`;
    alerts.push({
      id: 'upcoming_bills',
      title:
        upcomingBills.length === 1
          ? `1 conta vence ${whenLabel}`
          : `${upcomingBills.length} contas vencem em até 3 dias`,
      detail: `${first.title} (${formatBRL(Math.abs(first.amount), privacy)})${
        upcomingBills.length > 1 ? ` · Total ${formatBRL(totalUpcoming, privacy)}` : ''
      }`,
      tone: hasDueToday ? 'danger' : 'warning',
      prompt: 'Quais contas vencem nos próximos dias?',
    });
  }

  // 2) Tag monthly budgets >= 80% or exceeded
  const budgetedTags = state.tags.filter(
    (t) => typeof t.monthlyBudget === 'number' && t.monthlyBudget > 0
  );
  if (budgetedTags.length > 0) {
    const tagSpend = computeTagSpendMap(currentMonth);
    const evaluated = budgetedTags
      .map((tag) => {
        const spent = tagSpend.get(tag.id) ?? 0;
        const budget = tag.monthlyBudget ?? 0;
        const pct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
        return { tag, spent, budget, pct };
      })
      .filter((item) => item.pct >= 80)
      .sort((a, b) => b.pct - a.pct);

    if (evaluated.length > 0) {
      const top = evaluated[0];
      const exceeded = top.pct >= 100;
      alerts.push({
        id: `tag_budget_${top.tag.id}`,
        title: exceeded
          ? `Orçamento de ${top.tag.name} estourado (${top.pct}%)`
          : `Orçamento de ${top.tag.name} em ${top.pct}%`,
        detail: `${formatBRL(top.spent, privacy)} de ${formatBRL(top.budget, privacy)}${
          evaluated.length > 1 ? ` · +${evaluated.length - 1} tag em atenção` : ''
        }`,
        tone: exceeded ? 'danger' : 'warning',
        prompt: 'Como estão meus orçamentos por tag neste mês?',
      });
    }
  }

  // 3) Today's diario above daily quota
  if (
    todayDay &&
    todayDay.diariosCota > 0 &&
    todayDay.diariosRealizado > todayDay.diariosCota
  ) {
    const over = round2(todayDay.diariosRealizado - todayDay.diariosCota);
    alerts.push({
      id: 'diario_above_quota',
      title: 'Gasto diário acima da cota hoje',
      detail: `${formatBRL(todayDay.diariosRealizado, privacy)} gastos (${formatBRL(over, privacy)} acima de ${formatBRL(todayDay.diariosCota, privacy)})`,
      tone: 'warning',
      prompt: 'Como está meu gasto diário neste mês?',
    });
  }

  // 4) Traffic-light drop in next 7 days
  if (todayDay) {
    const sevenDaysAhead = addDaysToISO(todayStr, 7);
    const next7Days = allDays.filter(
      (d) => d.date > todayStr && d.date <= sevenDaysAhead
    );
    const todaySev = tierSeverity(todayDay.tier);
    const worseDay = next7Days.find(
      (d) =>
        tierSeverity(d.tier) <= 2 &&
        (tierSeverity(d.tier) < todaySev || tierSeverity(d.tier) <= 1)
    );
    if (worseDay) {
      const isDanger =
        worseDay.tier === 'danger' || worseDay.tier === 'danger_deep';
      alerts.push({
        id: 'traffic_light_drop',
        title: isDanger
          ? `Saldo entra em alerta em ${formatDayMonth(worseDay.date)}`
          : `Semáforo muda para atenção em ${formatDayMonth(worseDay.date)}`,
        detail: `Projeção de ${formatBRL(worseDay.runningBalance, privacy)} (${tierLabel(worseDay.tier)})`,
        tone: isDanger ? 'danger' : 'warning',
        prompt: 'Como fica meu saldo nos próximos dias e no fim do mês?',
      });
    }
  }

  return alerts.slice(0, 4);
}

/**
 * Parses natural PT-BR quick entry commands like:
 * - "lançar R$ 45 almoço hoje"
 * - "registrar 120 mercado amanhã"
 * - "recebi 500 freela"
 * - "gastei 80,50 uber ontem"
 * Never persists automatically; returns a draft for explicit user confirmation.
 */
export function parseQuickEntryCommand(
  rawText: string,
  todayStr: string,
  tags: TagItem[] = []
): ChatActionDraft | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const norm = normalizeSearchText(trimmed);

  // Exclude questions / simulations
  if (
    /^(posso|quanto|qual|quais|como|onde|quando|resumo|simular|simule|se eu|da pra|consigo)\b/.test(
      norm
    ) ||
    /\b(posso gastar|se eu gastar|quanto gastei|quanto paguei)\b/.test(norm)
  ) {
    return null;
  }

  const hasInflowVerb = /\b(recebi|ganhei|entrou|lancar entrada|registrar entrada|adicionar entrada)\b/.test(
    norm
  );
  const hasSavingsVerb = /\b(guardei|economizei|investi|lancar economia|registrar economia)\b/.test(
    norm
  );
  const hasOutflowVerb = /\b(lancar|registrar|adicionar|anotar|gastei|paguei|comprei|despesa|saida|diario)\b/.test(
    norm
  );

  if (!hasInflowVerb && !hasSavingsVerb && !hasOutflowVerb) {
    return null;
  }

  // Extract amount (supports R$ 45, 45,90, 1.234,56, 80.50, 45 reais)
  const amountRegex = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+[.,]\d{1,2}|\d+)(?:\s*reais?)?/i;
  const amountMatch = trimmed.match(amountRegex);
  if (!amountMatch) return null;

  const amount = parseBRLInput(amountMatch[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  // Determine date
  let date = todayStr;
  let matchedDateToken = '';
  const { year: todayYear, month: todayMonth } = parseISODate(todayStr);

  if (/\bamanha\b/.test(norm)) {
    date = addDaysToISO(todayStr, 1);
    matchedDateToken = 'amanha';
  } else if (/\bontem\b/.test(norm)) {
    date = addDaysToISO(todayStr, -1);
    matchedDateToken = 'ontem';
  } else if (/\bhoje\b/.test(norm)) {
    date = todayStr;
    matchedDateToken = 'hoje';
  } else {
    const dmMatch = trimmed.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (dmMatch) {
      const d = Number.parseInt(dmMatch[1], 10);
      const m = Number.parseInt(dmMatch[2], 10);
      const yRaw = dmMatch[3] ? Number.parseInt(dmMatch[3], 10) : todayYear;
      const y = yRaw < 100 ? 2000 + yRaw : yRaw;
      if (m >= 1 && m <= 12 && d >= 1 && d <= getDaysInMonth(y, m)) {
        date = toISODate(y, m, d);
        matchedDateToken = dmMatch[0];
      }
    } else {
      const dayMatch = norm.match(/\bdia\s+(\d{1,2})\b/);
      if (dayMatch) {
        const d = Number.parseInt(dayMatch[1], 10);
        const maxD = getDaysInMonth(todayYear, todayMonth);
        if (d >= 1 && d <= maxD) {
          date = toISODate(todayYear, todayMonth, d);
          matchedDateToken = `dia ${dayMatch[1]}`;
        }
      }
    }
  }

  // Determine entry type
  let type: EntryType = 'saida';
  if (hasInflowVerb) {
    type = 'entrada';
  } else if (hasSavingsVerb) {
    type = 'economia';
  } else if (
    /\b(diario|almoco|jantar|cafe|lanche|padaria|uber|99|ifood|delivery|mercado|supermercado|farmacia|estacionamento)\b/.test(
      norm
    ) &&
    !/\b(saida|conta|boleto|aluguel|energia|luz|agua|internet)\b/.test(norm)
  ) {
    type = 'diario';
  }

  // Build clean title
  let titleRaw = trimmed
    .replace(amountMatch[0], ' ')
    .replace(/\b(lançar|lancar|registrar|adicionar|anotar|gastei|paguei|comprei|recebi|ganhei|entrou|guardei|economizei|investi)\b/gi, ' ')
    .replace(/\b(uma?|o|a)\s+(despesa|saída|saida|entrada|economia|diário|diario)\b/gi, ' ')
    .replace(/\b(despesa|saída|saida|entrada|economia|diário|diario)\b/gi, ' ')
    .replace(/\b(hoje|amanhã|amanha|ontem)\b/gi, ' ')
    .replace(/\bdia\s+\d{1,2}\b/gi, ' ');

  if (matchedDateToken && matchedDateToken.includes('/')) {
    titleRaw = titleRaw.replace(matchedDateToken, ' ');
  }

  titleRaw = titleRaw
    .replace(/^[\s,.:;\-–—]+|[\s,.:;\-–—]+$/g, '')
    .replace(/^(de|do|da|em|no|na|com|para|pra|por|um|uma)\s+/i, '')
    .replace(/\s+(de|do|da|em|no|na|para|pra)$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const fallbackTitle =
    type === 'entrada'
      ? 'Entrada'
      : type === 'economia'
        ? 'Economia'
        : type === 'diario'
          ? 'Gasto diário'
          : 'Saída';

  const title = titleRaw
    ? titleRaw.charAt(0).toUpperCase() + titleRaw.slice(1)
    : fallbackTitle;

  // Auto-match existing tags mentioned in text
  const tagIds: string[] = [];
  for (const tag of tags) {
    const tagNorm = normalizeSearchText(tag.name);
    if (tagNorm.length >= 2 && norm.includes(tagNorm)) {
      tagIds.push(tag.id);
    }
  }

  const pastTense = /\b(gastei|paguei|comprei|recebi|ganhei|entrou|guardei|economizei|investi)\b/.test(
    norm
  );
  const status = date > todayStr ? 'previsto' : pastTense ? 'pago' : 'previsto';

  return {
    kind: 'add_entry',
    type,
    title,
    amount: round2(amount),
    date,
    status,
    tagIds,
  };
}

function extractAmountFromQuery(text: string): number | null {
  const match = text.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+[.,]\d{1,2}|\d+)/i);
  if (!match) return null;
  const val = parseBRLInput(match[1]);
  return Number.isFinite(val) && val > 0 ? round2(val) : null;
}

function extractSearchTerm(rawQuery: string): string | null {
  const norm = normalizeSearchText(rawQuery);
  const patterns = [
    /(?:gastos?|gastei|paguei|despesas?|compras?|lancamentos?)\s+(?:com|em|no|na|de|do|da)\s+([a-z0-9\s\-]{2,40})/,
    /(?:buscar|procurar|encontrar|filtrar|mostrar|ver)\s+(?:por\s+)?([a-z0-9\s\-]{2,40})/,
    /(?:quanto\s+(?:foi|deu|custou|saiu)\s+(?:de|com|no|na|em)\s+)([a-z0-9\s\-]{2,40})/,
  ];

  for (const pattern of patterns) {
    const m = norm.match(pattern);
    if (m && m[1]) {
      const cleaned = m[1]
        .replace(/\b(esse mes|este mes|neste mes|no mes|no ano|esse ano|este ano|hoje|ontem|aqui)\b/g, '')
        .replace(/[?!.,]+$/g, '')
        .trim();
      if (cleaned.length >= 2) return cleaned;
    }
  }
  return null;
}

function findMatchingEntries(
  entries: ExpandedEntry[],
  tags: TagItem[],
  term: string
): ExpandedEntry[] {
  const normTerm = normalizeSearchText(term);
  if (normTerm.length < 2) return [];

  const matchingTagIds = new Set(
    tags
      .filter((t) => normalizeSearchText(t.name).includes(normTerm))
      .map((t) => t.id)
  );

  return entries.filter((e) => {
    const titleNorm = normalizeSearchText(e.title);
    const notesNorm = normalizeSearchText(e.notes ?? '');
    if (titleNorm.includes(normTerm) || notesNorm.includes(normTerm)) return true;
    return e.tagIds.some((id) => matchingTagIds.has(id));
  });
}

function entryTypeLabel(type: EntryType): string {
  switch (type) {
    case 'entrada':
      return 'Entrada';
    case 'saida':
      return 'Saída';
    case 'diario':
      return 'Diário';
    case 'economia':
      return 'Economia';
    case 'cartao':
      return 'Cartão';
    case 'assinatura':
      return 'Assinatura';
    case 'conciliacao':
      return 'Conciliação';
  }
}

/**
 * Builds a concise, grounded Portuguese summary of the user's finances
 * (capped well under ~1,200 words) to feed Gemini when hybrid cloud mode is active.
 */
export function buildFinancialContextSummary(
  state: FinanceState,
  todayStr: string,
  userQuery: string
): string {
  const privacy = state.settings.privacyMode;
  const { year, month } = parseISODate(todayStr);
  const prevYM = addMonthsToYM(year, month, -1);
  const range4 = computeMonthRange(state, prevYM.year, prevYM.month, 4, todayStr);

  const prevMonth = range4[0];
  const currentMonth = range4[1];
  const nextMonth = range4[2];
  const nextMonth2 = range4[3];

  const todayDay = currentMonth?.days.find((d) => d.date === todayStr);
  const lines: string[] = [];

  lines.push(`Data de referência (hoje): ${formatDateBR(todayStr)}.`);
  if (privacy) {
    lines.push(
      '[MODO PRIVACIDADE ATIVO]: valores monetários em R$ foram ocultados. Responda usando percentuais, contagens, datas e status do semáforo, sem inventar valores.'
    );
  }

  const fmt = (v: number) => (privacy ? '[oculto]' : formatBRL(v, false));

  if (todayDay) {
    lines.push(
      `Saldo hoje: ${fmt(todayDay.runningBalance)} (semáforo: ${tierLabel(todayDay.tier)}). ` +
        `Diário hoje: ${fmt(todayDay.diariosRealizado)} de cota ${fmt(todayDay.diariosCota)}.`
    );
  }

  const describeMonth = (label: string, m?: MonthSummary) => {
    if (!m) return;
    lines.push(
      `- ${label} (${formatMonthFull(m.year, m.month)}): Entradas ${fmt(m.totals.entradas)} | ` +
        `Saídas ${fmt(m.totals.saidas)} | Diários ${fmt(m.totals.diariosConsiderado)} | ` +
        `Cartão ${fmt(m.totals.cartao)} | Economias ${fmt(m.totals.economias)} | ` +
        `Performance ${fmt(m.calculations.performance)} (${m.calculations.performanceStatus}) | ` +
        `Saldo fim ${fmt(m.closingBalance)} | Menor saldo ${fmt(m.minBalance)} (${tierLabel(m.worstTier)}).`
    );
  };

  lines.push('Resumo de meses:');
  describeMonth('Mês anterior', prevMonth);
  describeMonth('Mês atual', currentMonth);
  describeMonth('Próximo mês', nextMonth);
  describeMonth('Mês +2', nextMonth2);

  // Tag budgets
  if (currentMonth && state.tags.length > 0) {
    const tagSpend = computeTagSpendMap(currentMonth);
    const budgeted = state.tags
      .filter((t) => typeof t.monthlyBudget === 'number' && t.monthlyBudget > 0)
      .map((t) => {
        const spent = tagSpend.get(t.id) ?? 0;
        const pct = t.monthlyBudget ? Math.round((spent / t.monthlyBudget) * 100) : 0;
        return `${t.name}: ${fmt(spent)} / ${fmt(t.monthlyBudget ?? 0)} (${pct}%)`;
      });
    if (budgeted.length > 0) {
      lines.push(`Orçamentos por tag (mês atual): ${budgeted.join('; ')}.`);
    }
  }

  // Cards
  const activeCards = state.cards.filter((c) => c.active);
  if (activeCards.length > 0 && currentMonth) {
    const cardSummary = activeCards.map((c) => {
      const invoice = currentMonth.cardTotalsById[c.id] ?? 0;
      const used = computeCardUsedLimit(c.id, state.cardPurchases, state.cards, todayStr);
      const pct = c.limit > 0 ? Math.round((used / c.limit) * 100) : 0;
      return `${c.name} (fatura mês: ${fmt(invoice)}, limite usado: ${fmt(used)}/${fmt(c.limit)} · ${pct}%)`;
    });
    lines.push(`Cartões ativos: ${cardSummary.join('; ')}.`);
  }

  // Upcoming 14-day bills
  const horizon14 = addDaysToISO(todayStr, 14);
  const upcoming = [currentMonth, nextMonth]
    .filter((m): m is MonthSummary => Boolean(m))
    .flatMap((m) => m.days)
    .filter((d) => d.date >= todayStr && d.date <= horizon14)
    .flatMap((d) =>
      d.entries.filter(
        (e) =>
          e.status === 'previsto' &&
          (e.type === 'saida' || e.type === 'cartao' || e.type === 'assinatura')
      )
    )
    .slice(0, 12);

  if (upcoming.length > 0) {
    lines.push(
      `Contas previstas próximos 14 dias: ${upcoming
        .map((e) => `${formatDayMonth(e.date)} ${e.title} (${fmt(Math.abs(e.amount))})`)
        .join('; ')}.`
    );
  }

  // Goals & Debts
  if (state.goals.length > 0) {
    lines.push(
      `Metas: ${state.goals
        .slice(0, 6)
        .map((g) => {
          const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
          return `${g.title} (${fmt(g.currentAmount)}/${fmt(g.targetAmount)} · ${pct}%)`;
        })
        .join('; ')}.`
    );
  }
  if (state.debts.length > 0) {
    lines.push(
      `Dívidas: ${state.debts
        .slice(0, 6)
        .map((d) => `${d.name} (saldo ${fmt(d.balance)}, ${d.remainingMonths}x de ${fmt(d.monthlyPayment)})`)
        .join('; ')}.`
    );
  }

  // Query-matched entries across the current year
  const searchTerm = extractSearchTerm(userQuery);
  const candidateTokens = searchTerm
    ? [searchTerm]
    : normalizeSearchText(userQuery)
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !['como', 'qual', 'quais', 'quanto', 'posso', 'saldo', 'gastei', 'gastos', 'contas', 'mes', 'atual'].includes(w))
        .slice(0, 3);

  if (candidateTokens.length > 0) {
    const yearMonths = computeMonthRange(state, year, 1, 12, todayStr);
    const yearEntries = yearMonths.flatMap((m) => getMonthEntries(m));
    const matched = yearEntries.filter((entry) =>
      candidateTokens.some((tok) => findMatchingEntries([entry], state.tags, tok).length > 0)
    );
    if (matched.length > 0) {
      const totalYear = round2(matched.reduce((s, e) => s + Math.abs(e.amount), 0));
      const latest = [...matched].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
      lines.push(
        `Lançamentos relacionados à pergunta no ano (${matched.length} itens, total ${fmt(totalYear)}): ` +
          latest
            .map((e) => `${formatDateBR(e.date)} ${e.title} (${entryTypeLabel(e.type)}, ${fmt(Math.abs(e.amount))})`)
            .join('; ') +
          '.'
      );
    }
  }

  return lines.join('\n');
}

/**
 * Deterministic offline Local Engine for Horizonte IA.
 * Always works without internet or Gemini API key.
 */
export function answerLocally(
  query: string,
  state: FinanceState,
  todayStr: string
): LocalAssistantResponse {
  const trimmed = query.trim();
  const norm = normalizeSearchText(trimmed);
  const privacy = state.settings.privacyMode;
  const { year, month } = parseISODate(todayStr);

  // 1) Quick Entry Command (returns draft for user confirmation)
  const draft = parseQuickEntryCommand(trimmed, todayStr, state.tags);
  if (draft) {
    const dateLabel =
      draft.date === todayStr
        ? 'hoje'
        : draft.date === addDaysToISO(todayStr, 1)
          ? 'amanhã'
          : formatDateBR(draft.date);
    return {
      confidence: 'high',
      content: `Preparei o lançamento de ${entryTypeLabel(draft.type).toLowerCase()} "${draft.title}" no valor de ${formatBRL(draft.amount, privacy)} para ${dateLabel}. Confira os detalhes abaixo e toque em "Salvar em Saldos" para confirmar.`,
      actionDraft: draft,
      highlights: [
        { label: 'Tipo', value: entryTypeLabel(draft.type), tone: 'neutral' },
        {
          label: 'Valor',
          value: formatBRL(draft.amount, privacy),
          tone: draft.type === 'entrada' ? 'positive' : 'danger',
        },
        { label: 'Data', value: formatDateBR(draft.date), tone: 'neutral' },
      ],
    };
  }

  // Compute current + next month once for fast queries
  const months2 = computeMonthRange(state, year, month, 2, todayStr);
  const currentMonth = months2[0];
  const nextMonth = months2[1];
  const allDays2 = months2.flatMap((m) => m.days);
  const todayDay = allDays2.find((d) => d.date === todayStr);

  // 2) Spending simulation: "posso gastar R$ X hoje / esse mês?"
  if (
    /\b(posso gastar|se eu gastar|da pra gastar|consigo gastar|simular|simule|posso comprar)\b/.test(
      norm
    )
  ) {
    const amount = extractAmountFromQuery(trimmed);
    if (amount && amount > 0) {
      const targetDate = /\bamanha\b/.test(norm)
        ? addDaysToISO(todayStr, 1)
        : todayStr;
      const simulatedEntry: FinanceEntry = {
        id: '__sim_assistant__',
        type: 'saida',
        title: 'Simulação Horizonte IA',
        amount,
        date: targetDate,
        status: 'previsto',
        tagIds: [],
        createdAt: todayStr,
        frequency: 'unica',
        recurrenceMode: 'unica',
      };
      const simState: FinanceState = {
        ...state,
        entries: [...state.entries, simulatedEntry],
      };

      const simMonths = computeMonthRange(simState, year, month, 2, todayStr);
      const end30 = addDaysToISO(todayStr, 30);
      const baseWindow = allDays2.filter((d) => d.date >= todayStr && d.date <= end30);
      const simWindow = simMonths
        .flatMap((m) => m.days)
        .filter((d) => d.date >= todayStr && d.date <= end30);

      const baseMinDay = baseWindow.reduce(
        (min, d) => (d.runningBalance < min.runningBalance ? d : min),
        baseWindow[0]
      );
      const simMinDay = simWindow.reduce(
        (min, d) => (d.runningBalance < min.runningBalance ? d : min),
        simWindow[0]
      );

      if (simMinDay && baseMinDay) {
        const simWorstTier: BalanceTier = simMinDay.tier;
        const baseWorstTier: BalanceTier = baseMinDay.tier;
        const dropsTier = tierSeverity(simWorstTier) < tierSeverity(baseWorstTier);
        const goesNegative = simMinDay.runningBalance < 0;

        let verdict: string;
        if (goesNegative) {
          verdict = `Atenção: gastar ${formatBRL(amount, privacy)} agora deixa seu saldo negativo nos próximos 30 dias (mínimo de ${formatBRL(simMinDay.runningBalance, privacy)} em ${formatDayMonth(simMinDay.date)}, semáforo "${tierLabel(simWorstTier)}").`;
        } else if (dropsTier && tierSeverity(simWorstTier) <= 2) {
          verdict = `Cabe no saldo, mas com cautela: esse gasto de ${formatBRL(amount, privacy)} rebaixa seu semáforo de "${tierLabel(baseWorstTier)}" para "${tierLabel(simWorstTier)}", com menor saldo de ${formatBRL(simMinDay.runningBalance, privacy)} em ${formatDayMonth(simMinDay.date)}.`;
        } else {
          verdict = `Sim, cabe no seu horizonte: mesmo com ${formatBRL(amount, privacy)}, seu menor saldo nos próximos 30 dias fica em ${formatBRL(simMinDay.runningBalance, privacy)} (${formatDayMonth(simMinDay.date)}), mantendo o semáforo em "${tierLabel(simWorstTier)}".`;
        }

        return {
          confidence: 'high',
          content: verdict,
          highlights: [
            { label: 'Gasto simulado', value: formatBRL(amount, privacy), tone: 'neutral' },
            {
              label: 'Menor saldo (30d)',
              value: formatBRL(simMinDay.runningBalance, privacy),
              tone: goesNegative ? 'danger' : dropsTier ? 'warning' : 'positive',
            },
            {
              label: 'Semáforo',
              value: tierLabel(simWorstTier),
              tone: goesNegative ? 'danger' : tierSeverity(simWorstTier) <= 2 ? 'warning' : 'positive',
            },
          ],
        };
      }
    }
  }

  // 3) Explicit term / merchant / tag search (check BEFORE generic month/summary when user asks "gastos com X")
  const explicitTerm = extractSearchTerm(trimmed);
  if (explicitTerm) {
    const yearMonths = computeMonthRange(state, year, 1, 12, todayStr);
    const yearEntries = yearMonths.flatMap((m) => getMonthEntries(m));
    const currentEntries = currentMonth ? getMonthEntries(currentMonth) : [];

    const matchedYear = findMatchingEntries(yearEntries, state.tags, explicitTerm);
    const matchedMonth = findMatchingEntries(currentEntries, state.tags, explicitTerm);

    if (matchedYear.length === 0) {
      return {
        confidence: 'high',
        content: `Não encontrei lançamentos relacionados a "${explicitTerm}" em ${year}. Verifique a grafia ou confira se o item está cadastrado com outro nome ou tag.`,
      };
    }

    const sumMonth = round2(
      matchedMonth.reduce((acc, e) => acc + Math.abs(e.amount), 0)
    );
    const sumYear = round2(
      matchedYear.reduce((acc, e) => acc + Math.abs(e.amount), 0)
    );
    const recent = [...matchedYear]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);

    const recentLines = recent
      .map(
        (e) =>
          `• ${formatDateBR(e.date)} — ${e.title}: ${formatBRL(Math.abs(e.amount), privacy)}`
      )
      .join('\n');

    return {
      confidence: 'high',
      content: `Encontrei ${matchedYear.length} lançamento${matchedYear.length === 1 ? '' : 's'} para "${explicitTerm}" em ${year}, somando ${formatBRL(sumYear, privacy)} no ano (${formatBRL(sumMonth, privacy)} em ${formatMonthFull(year, month)}).\n\nMais recentes:\n${recentLines}`,
      highlights: [
        { label: 'No mês atual', value: formatBRL(sumMonth, privacy), tone: 'neutral' },
        { label: `Total em ${year}`, value: formatBRL(sumYear, privacy), tone: 'danger' },
        { label: 'Ocorrências', value: `${matchedYear.length}`, tone: 'neutral' },
      ],
    };
  }

  // 4) Upcoming bills / pending items
  if (/\b(contas? venc|vencendo|vencimento|pendentes?|a pagar|proximas? contas?|boletos?)\b/.test(norm)) {
    const horizon14 = addDaysToISO(todayStr, 14);
    const pending = allDays2
      .filter((d) => d.date >= todayStr && d.date <= horizon14)
      .flatMap((d) =>
        d.entries.filter(
          (e) =>
            e.status === 'previsto' &&
            (e.type === 'saida' || e.type === 'cartao' || e.type === 'assinatura')
        )
      )
      .sort((a, b) => a.date.localeCompare(b.date));

    if (pending.length === 0) {
      return {
        confidence: 'high',
        content: 'Nenhuma conta ou fatura prevista para vencer nos próximos 14 dias. Tudo tranquilo por enquanto.',
        highlights: [
          { label: 'Próximos 14 dias', value: '0 contas', tone: 'positive' },
        ],
      };
    }

    const totalPending = round2(
      pending.reduce((acc, e) => acc + Math.abs(e.amount), 0)
    );
    const listText = pending
      .slice(0, 6)
      .map(
        (e) =>
          `• ${formatDayMonth(e.date)} — ${e.title}: ${formatBRL(Math.abs(e.amount), privacy)}`
      )
      .join('\n');

    return {
      confidence: 'high',
      content: `Você tem ${pending.length} conta${pending.length === 1 ? '' : 's'} prevista${pending.length === 1 ? '' : 's'} nos próximos 14 dias, totalizando ${formatBRL(totalPending, privacy)}:\n\n${listText}`,
      highlights: [
        { label: 'Total previsto', value: formatBRL(totalPending, privacy), tone: 'warning' },
        { label: 'Quantidade', value: `${pending.length}`, tone: 'neutral' },
        { label: 'Próxima', value: formatDayMonth(pending[0].date), tone: 'neutral' },
      ],
    };
  }

  // 5) Specific day / end-of-month / today balance
  if (/\b(saldo|quanto tenho|quanto vou ter|fim do mes|final do mes)\b/.test(norm)) {
    const dayNumMatch = norm.match(/\bdia\s+(\d{1,2})\b/);
    const dmMatch = trimmed.match(/\b(\d{1,2})\/(\d{1,2})\b/);

    if (dmMatch) {
      const d = Number.parseInt(dmMatch[1], 10);
      const m = Number.parseInt(dmMatch[2], 10);
      const targetYear = m < month ? year + 1 : year;
      const targetMonths = computeMonthRange(state, targetYear, m, 1, todayStr);
      const targetDate = toISODate(targetYear, m, Math.min(d, getDaysInMonth(targetYear, m)));
      const targetDay = targetMonths[0]?.days.find((item) => item.date === targetDate);
      if (targetDay) {
        return {
          confidence: 'high',
          content: `A projeção de saldo para ${formatDateBR(targetDay.date)} é de ${formatBRL(targetDay.runningBalance, privacy)}, com semáforo em "${tierLabel(targetDay.tier)}".`,
          highlights: [
            { label: formatDayMonth(targetDay.date), value: formatBRL(targetDay.runningBalance, privacy), tone: targetDay.runningBalance < 0 ? 'danger' : 'positive' },
            { label: 'Semáforo', value: tierLabel(targetDay.tier), tone: tierSeverity(targetDay.tier) <= 2 ? 'warning' : 'positive' },
          ],
        };
      }
    }

    if (dayNumMatch && currentMonth) {
      const d = Number.parseInt(dayNumMatch[1], 10);
      const clamped = Math.max(1, Math.min(d, currentMonth.daysInMonth));
      const targetDay = currentMonth.days.find((item) => item.day === clamped);
      if (targetDay) {
        return {
          confidence: 'high',
          content: `No dia ${formatDateBR(targetDay.date)}, seu saldo projetado é de ${formatBRL(targetDay.runningBalance, privacy)} (${tierLabel(targetDay.tier)}).`,
          highlights: [
            { label: `Saldo dia ${clamped}`, value: formatBRL(targetDay.runningBalance, privacy), tone: targetDay.runningBalance < 0 ? 'danger' : 'positive' },
            { label: 'Semáforo', value: tierLabel(targetDay.tier), tone: tierSeverity(targetDay.tier) <= 2 ? 'warning' : 'positive' },
            { label: 'Fim do mês', value: formatBRL(currentMonth.closingBalance, privacy), tone: currentMonth.closingBalance < 0 ? 'danger' : 'neutral' },
          ],
        };
      }
    }

    if (/\b(fim do mes|final do mes|fechar o mes|fechamento)\b/.test(norm) && currentMonth) {
      return {
        confidence: 'high',
        content: `A projeção para o fim de ${formatMonthFull(year, month)} é de ${formatBRL(currentMonth.closingBalance, privacy)} (${tierLabel(currentMonth.closingTier)}). O menor saldo previsto no mês é ${formatBRL(currentMonth.minBalance, privacy)}.`,
        highlights: [
          { label: 'Saldo fim do mês', value: formatBRL(currentMonth.closingBalance, privacy), tone: currentMonth.closingBalance < 0 ? 'danger' : 'positive' },
          { label: 'Menor saldo', value: formatBRL(currentMonth.minBalance, privacy), tone: currentMonth.minBalance < 0 ? 'danger' : 'neutral' },
          { label: 'Semáforo', value: tierLabel(currentMonth.closingTier), tone: tierSeverity(currentMonth.closingTier) <= 2 ? 'warning' : 'positive' },
        ],
      };
    }

    if (todayDay && currentMonth) {
      return {
        confidence: 'high',
        content: `Hoje (${formatDateBR(todayStr)}), seu saldo projetado é de ${formatBRL(todayDay.runningBalance, privacy)} (${tierLabel(todayDay.tier)}). Até o fim de ${formatMonthFull(year, month)}, a previsão é fechar em ${formatBRL(currentMonth.closingBalance, privacy)}.`,
        highlights: [
          { label: 'Saldo hoje', value: formatBRL(todayDay.runningBalance, privacy), tone: todayDay.runningBalance < 0 ? 'danger' : 'positive' },
          { label: 'Fim do mês', value: formatBRL(currentMonth.closingBalance, privacy), tone: currentMonth.closingBalance < 0 ? 'danger' : 'neutral' },
          { label: 'Menor saldo', value: formatBRL(currentMonth.minBalance, privacy), tone: currentMonth.minBalance < 0 ? 'danger' : 'neutral' },
        ],
      };
    }
  }

  // 6) Tag monthly budgets
  if (/\b(orcamento|orcamentos|tags?|limite das? tags?|estourei)\b/.test(norm) && currentMonth) {
    const tagSpend = computeTagSpendMap(currentMonth);
    const budgeted = state.tags
      .filter((t) => typeof t.monthlyBudget === 'number' && t.monthlyBudget > 0)
      .map((tag) => {
        const spent = tagSpend.get(tag.id) ?? 0;
        const budget = tag.monthlyBudget ?? 0;
        const pct = budget > 0 ? Math.round((spent / budget) * 100) : 0;
        return { tag, spent, budget, pct };
      })
      .sort((a, b) => b.pct - a.pct);

    if (budgeted.length === 0) {
      return {
        confidence: 'high',
        content: 'Você ainda não definiu orçamentos mensais nas suas tags. Abra a aba Tags para configurar um limite mensal por categoria.',
      };
    }

    const exceededCount = budgeted.filter((b) => b.pct >= 100).length;
    const warningCount = budgeted.filter((b) => b.pct >= 80 && b.pct < 100).length;
    const lines = budgeted
      .slice(0, 6)
      .map(
        (b) =>
          `• ${b.tag.name}: ${formatBRL(b.spent, privacy)} de ${formatBRL(b.budget, privacy)} (${b.pct}%)`
      )
      .join('\n');

    return {
      confidence: 'high',
      content: `Situação dos orçamentos em ${formatMonthFull(year, month)}:\n\n${lines}`,
      highlights: [
        { label: 'Com limite', value: `${budgeted.length} tags`, tone: 'neutral' },
        { label: 'Em atenção', value: `${warningCount}`, tone: warningCount > 0 ? 'warning' : 'positive' },
        { label: 'Estourados', value: `${exceededCount}`, tone: exceededCount > 0 ? 'danger' : 'positive' },
      ],
    };
  }

  // 7) Credit cards
  if (/\b(cartao|cartoes|fatura|faturas|limite)\b/.test(norm) && currentMonth) {
    const activeCards = state.cards.filter((c) => c.active);
    if (activeCards.length === 0) {
      return {
        confidence: 'high',
        content: `Nenhum cartão de crédito ativo cadastrado. Total de lançamentos na coluna Cartão em ${formatMonthFull(year, month)}: ${formatBRL(currentMonth.totals.cartao, privacy)}.`,
      };
    }

    const totalInvoice = currentMonth.totals.cartao;
    const nextInvoice = nextMonth?.totals.cartao ?? 0;
    const lines = activeCards
      .map((card) => {
        const inv = currentMonth.cardTotalsById[card.id] ?? 0;
        const used = computeCardUsedLimit(card.id, state.cardPurchases, state.cards, todayStr);
        const pct = card.limit > 0 ? Math.round((used / card.limit) * 100) : 0;
        return `• ${card.name}: fatura ${formatBRL(inv, privacy)} · limite usado ${formatBRL(used, privacy)} / ${formatBRL(card.limit, privacy)} (${pct}%)`;
      })
      .join('\n');

    return {
      confidence: 'high',
      content: `Resumo dos seus cartões em ${formatMonthFull(year, month)}:\n\n${lines}`,
      highlights: [
        { label: 'Faturas do mês', value: formatBRL(totalInvoice, privacy), tone: 'danger' },
        { label: 'Próximo mês', value: formatBRL(nextInvoice, privacy), tone: 'neutral' },
        { label: 'Cartões ativos', value: `${activeCards.length}`, tone: 'neutral' },
      ],
    };
  }

  // 8) Goals & Debts
  if (/\b(meta|metas|reserva|objetivo|divida|dividas|emprestimo)\b/.test(norm)) {
    const wantsDebts = /\b(divida|dividas|emprestimo)\b/.test(norm);
    if (wantsDebts) {
      if (state.debts.length === 0) {
        return {
          confidence: 'high',
          content: 'Você não tem dívidas cadastradas no módulo Dívidas.',
        };
      }
      const totalDebt = round2(state.debts.reduce((acc, d) => acc + d.balance, 0));
      const totalMonthly = round2(state.debts.reduce((acc, d) => acc + d.monthlyPayment, 0));
      const lines = state.debts
        .slice(0, 5)
        .map((d) => `• ${d.name}: saldo ${formatBRL(d.balance, privacy)} (${d.remainingMonths}x de ${formatBRL(d.monthlyPayment, privacy)})`)
        .join('\n');
      return {
        confidence: 'high',
        content: `Resumo das suas dívidas:\n\n${lines}`,
        highlights: [
          { label: 'Saldo devedor', value: formatBRL(totalDebt, privacy), tone: 'danger' },
          { label: 'Parcelas/mês', value: formatBRL(totalMonthly, privacy), tone: 'warning' },
          { label: 'Contratos', value: `${state.debts.length}`, tone: 'neutral' },
        ],
      };
    }

    if (state.goals.length === 0) {
      return {
        confidence: 'high',
        content: 'Você ainda não cadastrou metas financeiras. Você pode criar sua reserva ou objetivos em Menu → Metas.',
      };
    }
    const totalCurrent = round2(state.goals.reduce((acc, g) => acc + g.currentAmount, 0));
    const totalTarget = round2(state.goals.reduce((acc, g) => acc + g.targetAmount, 0));
    const avgPct = totalTarget > 0 ? Math.round((totalCurrent / totalTarget) * 100) : 0;
    const lines = state.goals
      .slice(0, 5)
      .map((g) => {
        const pct = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
        return `• ${g.title}: ${formatBRL(g.currentAmount, privacy)} de ${formatBRL(g.targetAmount, privacy)} (${pct}%)`;
      })
      .join('\n');
    return {
      confidence: 'high',
      content: `Progresso das suas metas (${avgPct}% no total):\n\n${lines}`,
      highlights: [
        { label: 'Acumulado', value: formatBRL(totalCurrent, privacy), tone: 'positive' },
        { label: 'Objetivo total', value: formatBRL(totalTarget, privacy), tone: 'neutral' },
        { label: 'Progresso', value: `${avgPct}%`, tone: 'positive' },
      ],
    };
  }

  // 9) Month Summary / Daily spending
  if (
    /\b(resumo|diario|gasto diario|performance|custo de vida|mes atual|este mes|esse mes|como estou)\b/.test(
      norm
    ) &&
    currentMonth
  ) {
    if (/\b(diario|cota diaria)\b/.test(norm) && !/\bresumo\b/.test(norm)) {
      const todaySpent = todayDay?.diariosRealizado ?? 0;
      const quota = currentMonth.dailyQuota;
      return {
        confidence: 'high',
        content: `Seu gasto diário médio em ${formatMonthFull(year, month)} está em ${formatBRL(currentMonth.calculations.diarioMedio, privacy)}/dia, contra a cota de ${formatBRL(quota, privacy)}/dia. Hoje você gastou ${formatBRL(todaySpent, privacy)}.`,
        highlights: [
          { label: 'Hoje', value: formatBRL(todaySpent, privacy), tone: quota > 0 && todaySpent > quota ? 'warning' : 'positive' },
          { label: 'Média do mês', value: formatBRL(currentMonth.calculations.diarioMedio, privacy), tone: 'neutral' },
          { label: 'Cota diária', value: formatBRL(quota, privacy), tone: 'neutral' },
        ],
      };
    }

    const totalOut = round2(
      currentMonth.totals.saidas +
        currentMonth.totals.diariosConsiderado +
        currentMonth.totals.cartao
    );
    return {
      confidence: 'high',
      content: `Resumo de ${formatMonthFull(year, month)}: entradas de ${formatBRL(currentMonth.totals.entradas, privacy)}, saídas totais (fixas + diários + cartão) de ${formatBRL(totalOut, privacy)} e economias de ${formatBRL(currentMonth.totals.economias, privacy)}. A performance está em "${currentMonth.calculations.performanceStatus}" e a projeção fecha o mês em ${formatBRL(currentMonth.closingBalance, privacy)} (${tierLabel(currentMonth.closingTier)}).`,
      highlights: [
        { label: 'Entradas', value: formatBRL(currentMonth.totals.entradas, privacy), tone: 'positive' },
        { label: 'Saídas totais', value: formatBRL(totalOut, privacy), tone: 'danger' },
        {
          label: 'Saldo fim do mês',
          value: formatBRL(currentMonth.closingBalance, privacy),
          tone: currentMonth.closingBalance < 0 ? 'danger' : 'positive',
        },
      ],
    };
  }

  // 10) Implicit term match against user's own entries/tags (e.g. user just types "amazon" or "mercado")
  if (norm.length >= 3 && norm.split(/\s+/).length <= 3) {
    const yearMonths = computeMonthRange(state, year, 1, 12, todayStr);
    const yearEntries = yearMonths.flatMap((m) => getMonthEntries(m));
    const matched = findMatchingEntries(yearEntries, state.tags, norm);
    if (matched.length > 0) {
      const currentEntries = currentMonth ? getMonthEntries(currentMonth) : [];
      const matchedMonth = findMatchingEntries(currentEntries, state.tags, norm);
      const sumMonth = round2(matchedMonth.reduce((acc, e) => acc + Math.abs(e.amount), 0));
      const sumYear = round2(matched.reduce((acc, e) => acc + Math.abs(e.amount), 0));
      const recent = [...matched].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
      const recentLines = recent
        .map((e) => `• ${formatDateBR(e.date)} — ${e.title}: ${formatBRL(Math.abs(e.amount), privacy)}`)
        .join('\n');
      return {
        confidence: 'high',
        content: `Encontrei ${matched.length} lançamento${matched.length === 1 ? '' : 's'} com "${trimmed}" em ${year}, somando ${formatBRL(sumYear, privacy)} (${formatBRL(sumMonth, privacy)} neste mês):\n\n${recentLines}`,
        highlights: [
          { label: 'No mês atual', value: formatBRL(sumMonth, privacy), tone: 'neutral' },
          { label: `Total em ${year}`, value: formatBRL(sumYear, privacy), tone: 'danger' },
          { label: 'Ocorrências', value: `${matched.length}`, tone: 'neutral' },
        ],
      };
    }
  }

  // 11) Fallback for open-ended questions
  const closingLabel = currentMonth
    ? `${formatBRL(currentMonth.closingBalance, privacy)} (${tierLabel(currentMonth.closingTier)})`
    : 'indisponível';

  return {
    confidence: 'fallback',
    content: `No modo local offline consigo responder consultas objetivas sobre seus dados — como "resumo do mês", "contas vencendo", "gastos com mercado", "posso gastar R$ 200 hoje?" ou "lançar R$ 45 almoço hoje". No momento, sua projeção fecha ${formatMonthFull(year, month)} em ${closingLabel}. Para análises abertas e conversas avançadas, ative o Gemini em Configurações.`,
    highlights: currentMonth
      ? [
          {
            label: 'Saldo hoje',
            value: formatBRL(todayDay?.runningBalance ?? currentMonth.openingBalance, privacy),
            tone: (todayDay?.runningBalance ?? 0) < 0 ? 'danger' : 'positive',
          },
          {
            label: 'Fim do mês',
            value: formatBRL(currentMonth.closingBalance, privacy),
            tone: currentMonth.closingBalance < 0 ? 'danger' : 'neutral',
          },
        ]
      : undefined,
  };
}
