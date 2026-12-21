import type {
  CardPurchase,
  CreditCard,
  EntryType,
  ExpandedEntry,
  FinanceEntry,
  TagItem,
} from '../types/finance';

export type TagBudgetStatus = 'ok' | 'warning' | 'exceeded';

export interface TagBudgetInfo {
  spent: number;
  limit: number;
  ratio: number;
  pct: number;
  barWidthPct: number;
  remaining: number;
  status: TagBudgetStatus;
  isAnnual: boolean;
}

export interface TagBudgetOverview {
  budgetedCount: number;
  totalSpent: number;
  totalLimit: number;
  ratio: number;
  pct: number;
  barWidthPct: number;
  status: TagBudgetStatus;
  warningCount: number;
  exceededCount: number;
  okCount: number;
}

export interface SmartSuggestionPattern {
  key: string;
  title: string;
  type: EntryType;
  lastAmount: number;
  count: number;
  lastDate: string;
  tagIds: string[];
  cardId?: string;
}

export function isExpenseEntryForBudget(entry: Pick<ExpandedEntry, 'type'>): boolean {
  return entry.type !== 'entrada' && entry.type !== 'conciliacao';
}

export function getBudgetStatusFromRatio(spent: number, limit: number): TagBudgetStatus {
  if (limit <= 0) return 'ok';
  const roundedSpent = Math.round(spent * 100);
  const roundedLimit = Math.round(limit * 100);
  if (roundedSpent > roundedLimit) return 'exceeded';
  if (roundedSpent / roundedLimit >= 0.8) return 'warning';
  return 'ok';
}

export function getBudgetStatusColor(status: TagBudgetStatus): string {
  switch (status) {
    case 'exceeded':
      return 'var(--status-danger)';
    case 'warning':
      return 'var(--status-yellow)';
    default:
      return 'var(--status-green)';
  }
}

export function computeTagBudgetInfo(
  tag: Pick<TagItem, 'monthlyBudget'>,
  expenseSpent: number,
  period: 'mes' | 'ano'
): TagBudgetInfo | null {
  if (typeof tag.monthlyBudget !== 'number' || !Number.isFinite(tag.monthlyBudget) || tag.monthlyBudget <= 0) {
    return null;
  }
  const isAnnual = period === 'ano';
  const limit = Math.round(tag.monthlyBudget * (isAnnual ? 12 : 1) * 100) / 100;
  const spent = Math.max(0, Math.round(expenseSpent * 100) / 100);
  const ratio = limit > 0 ? spent / limit : 0;
  const pct = Math.round(ratio * 100);
  const barWidthPct = Math.min(100, Math.max(0, ratio * 100));
  const remaining = Math.round((limit - spent) * 100) / 100;
  const status = getBudgetStatusFromRatio(spent, limit);

  return {
    spent,
    limit,
    ratio,
    pct,
    barWidthPct,
    remaining,
    status,
    isAnnual,
  };
}

export function computeBudgetOverview(
  tags: TagItem[],
  expenseSpentByTagId: Map<string, number>,
  period: 'mes' | 'ano'
): TagBudgetOverview {
  let budgetedCount = 0;
  let totalSpent = 0;
  let totalLimit = 0;
  let warningCount = 0;
  let exceededCount = 0;
  let okCount = 0;

  for (const tag of tags) {
    const info = computeTagBudgetInfo(tag, expenseSpentByTagId.get(tag.id) ?? 0, period);
    if (!info) continue;
    budgetedCount += 1;
    totalSpent += info.spent;
    totalLimit += info.limit;
    if (info.status === 'exceeded') exceededCount += 1;
    else if (info.status === 'warning') warningCount += 1;
    else okCount += 1;
  }

  totalSpent = Math.round(totalSpent * 100) / 100;
  totalLimit = Math.round(totalLimit * 100) / 100;
  const ratio = totalLimit > 0 ? totalSpent / totalLimit : 0;
  const pct = Math.round(ratio * 100);
  const barWidthPct = Math.min(100, Math.max(0, ratio * 100));
  const status = getBudgetStatusFromRatio(totalSpent, totalLimit);

  return {
    budgetedCount,
    totalSpent,
    totalLimit,
    ratio,
    pct,
    barWidthPct,
    status,
    warningCount,
    exceededCount,
    okCount,
  };
}

interface RawHistoryCandidate {
  title: string;
  type: EntryType;
  amount: number;
  date: string;
  createdAt: string;
  tagIds: string[];
  cardId?: string;
  order: number;
}

export function buildSmartSuggestions(
  historyEntries: FinanceEntry[],
  historyPurchases: CardPurchase[],
  cards: CreditCard[],
  validTagIds?: Set<string>
): SmartSuggestionPattern[] {
  const validCardIds = new Set(cards.map((c) => c.id));
  const candidates: RawHistoryCandidate[] = [];
  let order = 0;

  for (const entry of historyEntries) {
    if (entry.type === 'conciliacao') continue;
    const trimmed = entry.title.trim();
    if (!trimmed) continue;
    candidates.push({
      title: trimmed,
      type: entry.type,
      amount: Math.abs(entry.amount),
      date: entry.date,
      createdAt: entry.createdAt ?? '',
      tagIds: entry.tagIds ?? [],
      cardId: entry.cardId,
      order: order++,
    });
  }

  for (const purchase of historyPurchases) {
    const trimmed = purchase.title.trim();
    if (!trimmed) continue;
    candidates.push({
      title: trimmed,
      type: 'cartao',
      amount: Math.abs(purchase.totalAmount),
      date: purchase.purchaseDate,
      createdAt: purchase.createdAt ?? '',
      tagIds: purchase.tagIds ?? [],
      cardId: purchase.cardId,
      order: order++,
    });
  }

  const grouped = new Map<
    string,
    SmartSuggestionPattern & { latestCreatedAt: string; latestOrder: number }
  >();

  for (const cand of candidates) {
    const key = cand.title.toLowerCase();
    const sanitizedTags = validTagIds
      ? cand.tagIds.filter((tid) => validTagIds.has(tid))
      : [...cand.tagIds];
    const sanitizedCardId =
      cand.cardId && validCardIds.has(cand.cardId) ? cand.cardId : undefined;

    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, {
        key,
        title: cand.title,
        type: cand.type,
        lastAmount: cand.amount,
        count: 1,
        lastDate: cand.date,
        tagIds: sanitizedTags,
        cardId: sanitizedCardId,
        latestCreatedAt: cand.createdAt,
        latestOrder: cand.order,
      });
      continue;
    }

    existing.count += 1;
    const isNewer =
      cand.date > existing.lastDate ||
      (cand.date === existing.lastDate &&
        (cand.createdAt > existing.latestCreatedAt ||
          (cand.createdAt === existing.latestCreatedAt && cand.order > existing.latestOrder)));

    if (isNewer) {
      existing.title = cand.title;
      existing.type = cand.type;
      existing.lastAmount = cand.amount;
      existing.lastDate = cand.date;
      existing.tagIds = sanitizedTags;
      existing.cardId = sanitizedCardId;
      existing.latestCreatedAt = cand.createdAt;
      existing.latestOrder = cand.order;
    }
  }

  return Array.from(grouped.values())
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      if (b.lastDate !== a.lastDate) return b.lastDate.localeCompare(a.lastDate);
      return a.title.localeCompare(b.title, 'pt-BR');
    })
    .map(({ latestCreatedAt: _c, latestOrder: _o, ...pattern }) => pattern);
}

export function selectFrequentChips(
  patterns: SmartSuggestionPattern[],
  selectedType: EntryType,
  limit = 6
): SmartSuggestionPattern[] {
  if (patterns.length === 0 || limit <= 0) return [];
  const sameType = patterns.filter((p) => p.type === selectedType);
  const others = patterns.filter((p) => p.type !== selectedType);
  return [...sameType, ...others].slice(0, limit);
}

export function filterAutocompleteSuggestions(
  patterns: SmartSuggestionPattern[],
  query: string,
  appliedKey: string | null,
  limit = 4
): SmartSuggestionPattern[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2 || limit <= 0) return [];

  const prefixMatches: SmartSuggestionPattern[] = [];
  const containsMatches: SmartSuggestionPattern[] = [];

  for (const p of patterns) {
    if (appliedKey && p.key === appliedKey && normalized === appliedKey) {
      continue;
    }
    if (p.key.startsWith(normalized)) {
      prefixMatches.push(p);
    } else if (p.key.includes(normalized)) {
      containsMatches.push(p);
    }
  }

  return [...prefixMatches, ...containsMatches].slice(0, limit);
}

/** Compact BRL string for chips (e.g. "R$ 60" for integers, "R$ 45,90" when cents exist) */
export function formatCompactChipBRL(value: number): string {
  const rounded = Math.round(Math.abs(value) * 100) / 100;
  const hasCents = Math.round(rounded * 100) % 100 !== 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  })
    .format(rounded)
    .replace(/\u00A0/g, ' ');
}
