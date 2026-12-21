import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ExpandedEntry, MonthSummary, TagItem } from '../types/finance';
import { formatBRL, formatDateBR, maskCurrencyInput, parseBRLInput } from '../utils/format';
import {
  computeBudgetOverview,
  computeTagBudgetInfo,
  getBudgetStatusColor,
  isExpenseEntryForBudget,
} from '../utils/smartHelpers';
import { entryTypeToBadgeKind, TagChevronSwatch, TypeBadge } from './TypeBadge';

const PASTEL_PALETTE = [
  '#FEF3C7',
  '#DBEAFE',
  '#FCE7F3',
  '#DCFCE7',
  '#FFEDD5',
  '#EDE9FE',
  '#D1FAE5',
  '#E8F0FE',
  '#FDE68A',
  '#FECACA',
];

interface TagsViewProps {
  tags: TagItem[];
  currentMonth: MonthSummary;
  yearMonths: MonthSummary[];
  privacy: boolean;
  onAddTag: (tag: Omit<TagItem, 'id' | 'createdAt'>) => void;
  onUpdateTag: (id: string, patch: Partial<Omit<TagItem, 'id'>>) => void;
  onDeleteTag: (id: string) => void;
  onEditEntry: (entry: ExpandedEntry) => void;
}

export const TagsView: React.FC<TagsViewProps> = ({
  tags,
  currentMonth,
  yearMonths,
  privacy,
  onAddTag,
  onUpdateTag,
  onDeleteTag,
  onEditEntry,
}) => {
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState<'mes' | 'ano'>('mes');
  const [editMode, setEditMode] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagItem | null>(null);
  const [selectedTag, setSelectedTag] = useState<TagItem | null>(null);

  // Tag form state
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏷️');
  const [color, setColor] = useState(PASTEL_PALETTE[0]);
  const [monthlyBudgetStr, setMonthlyBudgetStr] = useState('');

  const sourceEntries = useMemo(() => {
    const months = period === 'mes' ? [currentMonth] : yearMonths;
    return months.flatMap((m) => m.days.flatMap((d) => d.entries));
  }, [period, currentMonth, yearMonths]);

  const tagStats = useMemo(() => {
    const map = new Map<string, { total: number; expenseTotal: number; items: ExpandedEntry[] }>();
    for (const entry of sourceEntries) {
      const isExpense = isExpenseEntryForBudget(entry);
      const absAmount = Math.abs(entry.amount);
      for (const tid of entry.tagIds) {
        const curr = map.get(tid) ?? { total: 0, expenseTotal: 0, items: [] };
        curr.total += absAmount;
        if (isExpense) {
          curr.expenseTotal += absAmount;
        }
        curr.items.push(entry);
        map.set(tid, curr);
      }
    }
    return map;
  }, [sourceEntries]);

  const expenseSpentByTagId = useMemo(() => {
    const map = new Map<string, number>();
    for (const [tid, stats] of tagStats.entries()) {
      map.set(tid, stats.expenseTotal);
    }
    return map;
  }, [tagStats]);

  const budgetOverview = useMemo(
    () => computeBudgetOverview(tags, expenseSpentByTagId, period),
    [tags, expenseSpentByTagId, period]
  );

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tags
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.emoji.includes(q))
      .map((t) => {
        const stats = tagStats.get(t.id);
        const total = stats?.total ?? 0;
        const expenseTotal = stats?.expenseTotal ?? 0;
        return {
          tag: t,
          total,
          expenseTotal,
          budgetInfo: computeTagBudgetInfo(t, expenseTotal, period),
          items: stats?.items ?? [],
        };
      });
  }, [tags, query, tagStats, period]);

  const chartData = useMemo(
    () =>
      filteredTags
        .filter((r) => r.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 6)
        .map((r) => ({
          name: `${r.tag.emoji} ${r.tag.name}`,
          total: Math.round(r.total * 100) / 100,
          color: r.tag.color,
        })),
    [filteredTags]
  );

  const openNewTag = () => {
    setEditingTag(null);
    setName('');
    setEmoji('🏷️');
    setColor(PASTEL_PALETTE[tags.length % PASTEL_PALETTE.length]);
    setMonthlyBudgetStr('');
    setModalOpen(true);
  };

  const openEditTag = (t: TagItem) => {
    setEditingTag(t);
    setName(t.name);
    setEmoji(t.emoji);
    setColor(t.color);
    setMonthlyBudgetStr(
      typeof t.monthlyBudget === 'number' && t.monthlyBudget > 0
        ? maskCurrencyInput(Math.round(t.monthlyBudget * 100).toString())
        : ''
    );
    setModalOpen(true);
  };

  const handleSaveTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedBudget = parseBRLInput(monthlyBudgetStr);
    const monthlyBudget = parsedBudget > 0 ? parsedBudget : undefined;
    if (editingTag) {
      onUpdateTag(editingTag.id, {
        name: name.trim(),
        emoji: emoji.trim() || '🏷️',
        color,
        monthlyBudget,
      });
    } else {
      onAddTag({
        name: name.trim(),
        emoji: emoji.trim() || '🏷️',
        color,
        monthlyBudget,
      });
    }
    setModalOpen(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col pb-28 md:px-6 md:pt-5 md:pb-12">
      {/* Header matching screenshot 3 */}
      <div className="flex items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 md:rounded-t-xl md:border">
        <h2 className="text-[15px] font-semibold lowercase text-[var(--text-secondary)]">tags</h2>

        <div className="flex items-center gap-1">
          <div className="mr-2 flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPeriod('mes')}
              className={`rounded-md px-2.5 py-1 font-medium lowercase ${
                period === 'mes'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              mês
            </button>
            <button
              type="button"
              onClick={() => setPeriod('ano')}
              className={`rounded-md px-2.5 py-1 font-medium lowercase ${
                period === 'ano'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              ano
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            aria-label="Ativar modo de edição de tags"
            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
              editMode
                ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Pencil className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={openNewTag}
            aria-label="Nova tag"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Compact Budget Summary Card when at least 1 tag has a budget */}
      {budgetOverview.budgetedCount > 0 && (
        <section
          aria-label="Resumo dos orçamentos"
          className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-4 py-3.5 md:border-x"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                Resumo dos orçamentos
              </h3>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {period === 'ano' ? 'anual' : 'mês atual'}
              </span>
            </div>
            <div className="text-[12.5px] font-semibold tabular-nums text-[var(--text-primary)]">
              <span>{formatBRL(budgetOverview.totalSpent, privacy)}</span>
              <span className="mx-1 font-normal text-[var(--text-muted)]">/</span>
              <span className="text-[var(--text-secondary)]">
                {formatBRL(budgetOverview.totalLimit, privacy)}
              </span>
              <span
                className="ml-1.5 font-bold"
                style={{ color: getBudgetStatusColor(budgetOverview.status) }}
              >
                ({budgetOverview.pct}%)
              </span>
            </div>
          </div>

          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${budgetOverview.barWidthPct}%`,
                backgroundColor: getBudgetStatusColor(budgetOverview.status),
              }}
            />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            {budgetOverview.exceededCount > 0 && (
              <span className="inline-flex items-center rounded-md bg-[var(--status-danger-bg)] px-2 py-0.5 text-[var(--status-danger-text)]">
                {budgetOverview.exceededCount}{' '}
                {budgetOverview.exceededCount === 1 ? 'estourada' : 'estouradas'} (&gt;100%)
              </span>
            )}
            {budgetOverview.warningCount > 0 && (
              <span className="inline-flex items-center rounded-md bg-[var(--status-yellow-bg)] px-2 py-0.5 text-[var(--status-yellow-text)]">
                {budgetOverview.warningCount} em atenção (≥80%)
              </span>
            )}
            {budgetOverview.exceededCount === 0 && budgetOverview.warningCount === 0 && (
              <span className="inline-flex items-center rounded-md bg-[var(--status-green-bg)] px-2 py-0.5 text-[var(--status-green-text)]">
                {budgetOverview.budgetedCount === 1
                  ? '1 tag dentro do limite'
                  : `${budgetOverview.budgetedCount} tags dentro do limite`}
              </span>
            )}
          </div>
        </section>
      )}

      {/* Filter input matching screenshot 3 */}
      <div className="flex items-center gap-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 md:border-x">
        <Search className="h-4 w-4 text-[var(--text-muted)]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="filtrar tags"
          aria-label="Filtrar tags"
          className="w-full bg-transparent text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Limpar busca"
            className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Tag list rows matching screenshot 3 */}
      <div className="bg-[var(--bg-surface)] md:rounded-b-xl md:border-x md:border-b md:border-[var(--border-hairline)]">
        {filteredTags.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Tag className="mb-2 h-8 w-8 text-[var(--text-muted)]" />
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              Nenhuma tag encontrada.
            </p>
            <button
              type="button"
              onClick={openNewTag}
              className="mt-3 rounded-xl bg-[var(--accent-cta)] px-4 py-2 text-xs font-semibold text-[var(--text-inverse)]"
            >
              Criar primeira tag
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {filteredTags.map(({ tag, total, budgetInfo }) => {
              const statusColor = budgetInfo ? getBudgetStatusColor(budgetInfo.status) : undefined;
              return (
                <li
                  key={tag.id}
                  className="flex min-h-[54px] items-center justify-between gap-2 px-4 transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <button
                    type="button"
                    onClick={() => (editMode ? openEditTag(tag) : setSelectedTag(tag))}
                    className="flex min-w-0 flex-1 flex-col py-3 text-left"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <TagChevronSwatch color={tag.color} className="h-4 w-5 shrink-0" />
                        <span className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
                          {tag.emoji} {tag.name}
                        </span>
                      </div>
                      <span className="shrink-0 text-[14px] font-medium tabular-nums text-[var(--text-primary)]">
                        {formatBRL(total, privacy)}
                      </span>
                    </div>

                    {budgetInfo && (
                      <div className="mt-2 pl-8">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                          <div
                            className="h-full rounded-full transition-all duration-200"
                            style={{
                              width: `${budgetInfo.barWidthPct}%`,
                              backgroundColor: statusColor,
                            }}
                          />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11.5px] tabular-nums">
                          <span className="text-[var(--text-secondary)]">
                            {formatBRL(budgetInfo.spent, privacy)} / {formatBRL(budgetInfo.limit, privacy)} ({budgetInfo.pct}%)
                            {budgetInfo.isAnnual ? ' · anual' : ''}
                          </span>
                          <span className="font-semibold" style={{ color: statusColor }}>
                            {budgetInfo.remaining >= 0
                              ? `Restam ${formatBRL(budgetInfo.remaining, privacy)}`
                              : `Estourou ${formatBRL(Math.abs(budgetInfo.remaining), privacy)}`}
                          </span>
                        </div>
                      </div>
                    )}
                  </button>

                  {editMode && (
                    <button
                      type="button"
                      onClick={() => onDeleteTag(tag.id)}
                      aria-label={`Excluir tag ${tag.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--type-saida)] hover:bg-[var(--status-danger-bg)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Optional Tag distribution chart */}
      {chartData.length > 0 && (
        <section className="mt-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <h3 className="mb-3 text-[13px] font-medium lowercase text-[var(--text-secondary)]">
            distribuição por tag ({period === 'mes' ? 'mês atual' : 'ano'})
          </h3>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <XAxis type="number" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={120}
                  tick={{ fontSize: 12, fill: 'var(--text-primary)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => formatBRL(Number(v ?? 0), privacy)}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="total" radius={[0, 6, 6, 0]} barSize={20}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} stroke="var(--border-strong)" strokeWidth={1} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Tag Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4">
          <div className="absolute inset-0" onClick={() => setModalOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingTag ? 'Editar tag' : 'Nova tag'}
            className="animate-sheet-up relative z-10 w-full max-w-sm rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
                {editingTag ? 'Editar tag' : 'Nova tag'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTag} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-[72px_1fr] gap-2.5">
                <label className="text-xs text-[var(--text-secondary)]">
                  Emoji
                  <input
                    type="text"
                    value={emoji}
                    onChange={(e) => setEmoji(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-center text-lg"
                  />
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Nome da tag
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex.: lazer, pet..."
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                    autoFocus
                  />
                </label>
              </div>

              <div>
                <label
                  htmlFor="tag-monthly-budget"
                  className="mb-1 block text-xs text-[var(--text-secondary)]"
                >
                  Orçamento mensal (R$)
                </label>
                <div className="flex min-h-[42px] items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 focus-within:border-[var(--accent-primary)]">
                  <span className="mr-1.5 text-xs font-semibold text-[var(--text-secondary)]">R$</span>
                  <input
                    id="tag-monthly-budget"
                    type="text"
                    inputMode="decimal"
                    value={monthlyBudgetStr}
                    onChange={(e) => setMonthlyBudgetStr(maskCurrencyInput(e.target.value))}
                    placeholder="Sem limite"
                    className="w-full bg-transparent text-sm font-medium tabular-nums text-[var(--text-primary)] outline-none placeholder:font-normal placeholder:text-[var(--text-muted)]"
                  />
                  {monthlyBudgetStr && (
                    <button
                      type="button"
                      onClick={() => setMonthlyBudgetStr('')}
                      aria-label="Remover orçamento mensal"
                      className="ml-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Deixe vazio para acompanhar sem teto
                </p>
              </div>

              <div>
                <span className="mb-1.5 block text-xs text-[var(--text-secondary)]">Cor pastel</span>
                <div className="grid grid-cols-5 gap-2">
                  {PASTEL_PALETTE.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Selecionar cor ${c}`}
                      className={`h-9 rounded-lg border-2 transition-transform ${
                        color === c ? 'scale-105 border-[var(--accent-primary)]' : 'border-[var(--border-hairline)]'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="mt-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]"
              >
                {editingTag ? 'Salvar tag' : 'Criar tag'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tag entries drill-down */}
      {selectedTag && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4">
          <div className="absolute inset-0" onClick={() => setSelectedTag(null)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Lançamentos com tag ${selectedTag.name}`}
            className="animate-sheet-up relative z-10 flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <TagChevronSwatch color={selectedTag.color} className="h-4 w-5" />
                <h3 className="text-[16px] font-bold text-[var(--text-primary)]">
                  {selectedTag.emoji} {selectedTag.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTag(null)}
                aria-label="Fechar"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="thin-scroll flex-1 overflow-y-auto px-4 py-2">
              {(tagStats.get(selectedTag.id)?.items ?? []).length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                  Nenhum lançamento vinculado a esta tag neste período.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {(tagStats.get(selectedTag.id)?.items ?? []).map((item) => (
                    <li key={item.instanceId}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTag(null);
                          onEditEntry(item);
                        }}
                        className="flex w-full items-center justify-between gap-2 py-3 text-left hover:bg-[var(--bg-subtle)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TypeBadge kind={entryTypeToBadgeKind(item.type, item.reconciliationDelta)} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              {formatDateBR(item.date)}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatBRL(Math.abs(item.amount), privacy)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
