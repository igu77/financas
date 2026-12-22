import React, { useMemo, useState } from 'react';
import { Check, Palette, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ExpandedEntry, MonthSummary, TagItem } from '../types/finance';
import { formatBRL, formatDateBR, maskCurrencyInput, parseBRLInput } from '../utils/format';
import {
  computeBudgetOverview,
  computeTagBudgetInfo,
  getBudgetStatusColor,
  isExpenseEntryForBudget,
} from '../utils/smartHelpers';
import { isLightColor, normalizeHexColor } from '../utils/color';
import { triggerHaptic } from '../native/haptics';
import { AppColorPicker } from './AppColorPicker';
import { entryTypeToBadgeKind, TypeBadge } from './TypeBadge';

const PRESET_TAG_COLORS: ReadonlyArray<string> = [
  '#FF6B35',
  '#EF4444',
  '#EC4899',
  '#8B5CF6',
  '#3B82F6',
  '#10B981',
  '#F59E0B',
];

const QUICK_EMOJIS: ReadonlyArray<string> = ['🍔', '🛒', '🚗', '🏠', '🎮', '👕', '✈️'];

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
  const [modalOpen, setModalOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<TagItem | null>(null);
  const [selectedTag, setSelectedTag] = useState<TagItem | null>(null);

  // Tag form state
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🍔');
  const [color, setColor] = useState<string>(PRESET_TAG_COLORS[0]);
  const [monthlyBudgetStr, setMonthlyBudgetStr] = useState('');

  const sourceEntries = useMemo(() => {
    const months = period === 'mes' ? [currentMonth] : yearMonths;
    return months.flatMap((m) => m.days.flatMap((d) => d.entries));
  }, [period, currentMonth, yearMonths]);

  const { tagStats, uniqueTaggedTotal, uniqueTaggedCount } = useMemo(() => {
    const map = new Map<string, { total: number; expenseTotal: number; items: ExpandedEntry[] }>();
    let taggedTotal = 0;
    let taggedCount = 0;

    for (const entry of sourceEntries) {
      if (entry.tagIds.length === 0) continue;
      const isExpense = isExpenseEntryForBudget(entry);
      const absAmount = Math.abs(entry.amount);
      taggedTotal += absAmount;
      taggedCount += 1;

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
    return { tagStats: map, uniqueTaggedTotal: taggedTotal, uniqueTaggedCount: taggedCount };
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
          color: normalizeHexColor(r.tag.color),
        })),
    [filteredTags]
  );

  const normalizedColor = normalizeHexColor(color);
  const isCustomColor = !PRESET_TAG_COLORS.includes(normalizedColor);
  const parsedPreviewBudget = parseBRLInput(monthlyBudgetStr);

  const closeTagModal = () => {
    setColorPickerOpen(false);
    setModalOpen(false);
  };

  const openNewTag = () => {
    triggerHaptic('light');
    setEditingTag(null);
    setName('');
    setEmoji(QUICK_EMOJIS[tags.length % QUICK_EMOJIS.length]);
    setColor(PRESET_TAG_COLORS[tags.length % PRESET_TAG_COLORS.length]);
    setMonthlyBudgetStr('');
    setColorPickerOpen(false);
    setModalOpen(true);
  };

  const openEditTag = (t: TagItem) => {
    triggerHaptic('light');
    setEditingTag(t);
    setName(t.name);
    setEmoji(t.emoji);
    setColor(normalizeHexColor(t.color));
    setMonthlyBudgetStr(
      typeof t.monthlyBudget === 'number' && t.monthlyBudget > 0
        ? maskCurrencyInput(Math.round(t.monthlyBudget * 100).toString())
        : ''
    );
    setColorPickerOpen(false);
    setModalOpen(true);
  };

  const handleDeleteTagClick = (t: TagItem) => {
    triggerHaptic('warning');
    if (selectedTag?.id === t.id) {
      setSelectedTag(null);
    }
    onDeleteTag(t.id);
  };

  const handleSaveTag = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const parsedBudget = parseBRLInput(monthlyBudgetStr);
    const monthlyBudget = parsedBudget > 0 ? parsedBudget : undefined;
    const finalColor = normalizeHexColor(color);

    triggerHaptic('success');
    if (editingTag) {
      onUpdateTag(editingTag.id, {
        name: name.trim(),
        emoji: emoji.trim() || '🏷️',
        color: finalColor,
        monthlyBudget,
      });
    } else {
      onAddTag({
        name: name.trim(),
        emoji: emoji.trim() || '🏷️',
        color: finalColor,
        monthlyBudget,
      });
    }
    closeTagModal();
  };

  const selectedTagStats = selectedTag ? tagStats.get(selectedTag.id) : undefined;
  const selectedTagBudgetInfo = selectedTag
    ? computeTagBudgetInfo(selectedTag, selectedTagStats?.expenseTotal ?? 0, period)
    : null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3.5 px-4 pt-4 pb-28 md:px-6 md:pt-5 md:pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">
            Tags
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {tags.length} {tags.length === 1 ? 'categoria' : 'categorias'} ·{' '}
            {period === 'mes' ? 'mês atual' : 'visão anual'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setPeriod('mes');
              }}
              className={`min-h-[32px] rounded-[10px] px-3 font-semibold transition-all ${
                period === 'mes'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Mês
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setPeriod('ano');
              }}
              className={`min-h-[32px] rounded-[10px] px-3 font-semibold transition-all ${
                period === 'ano'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Ano
            </button>
          </div>

          <button
            type="button"
            onClick={openNewTag}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-3.5 text-xs font-semibold text-[var(--text-inverse)] shadow-xs transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            <span>Nova tag</span>
          </button>
        </div>
      </div>

      {/* Top Summary & Integrated Budget Overview Card */}
      <section
        aria-label="Resumo das tags"
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs"
      >
        <div className="flex items-end justify-between gap-3">
          <div>
            <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
              Total movimentado por tags ({period === 'mes' ? 'mês' : 'ano'})
            </span>
            <p className="mt-0.5 text-[22px] font-bold tracking-tight tabular-nums text-[var(--text-primary)]">
              {formatBRL(uniqueTaggedTotal, privacy)}
            </p>
          </div>
          <span className="rounded-xl bg-[var(--bg-subtle)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-secondary)] tabular-nums">
            {uniqueTaggedCount} {uniqueTaggedCount === 1 ? 'lançamento' : 'lançamentos'}
          </span>
        </div>

        {budgetOverview.budgetedCount > 0 && (
          <div className="mt-3.5 border-t border-[var(--border-hairline)] pt-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Orçamentos ativos
                </h3>
                <span className="text-[11px] text-[var(--text-secondary)]">
                  · {period === 'ano' ? 'anual' : 'mês atual'}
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
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${budgetOverview.barWidthPct}%`,
                  backgroundColor: getBudgetStatusColor(budgetOverview.status),
                }}
              />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              {budgetOverview.exceededCount > 0 && (
                <span className="inline-flex items-center rounded-lg bg-[var(--status-danger-bg)] px-2 py-0.5 text-[var(--status-danger-text)]">
                  {budgetOverview.exceededCount}{' '}
                  {budgetOverview.exceededCount === 1 ? 'estourada' : 'estouradas'} (&gt;100%)
                </span>
              )}
              {budgetOverview.warningCount > 0 && (
                <span className="inline-flex items-center rounded-lg bg-[var(--status-yellow-bg)] px-2 py-0.5 text-[var(--status-yellow-text)]">
                  {budgetOverview.warningCount} em atenção (≥80%)
                </span>
              )}
              {budgetOverview.exceededCount === 0 && budgetOverview.warningCount === 0 && (
                <span className="inline-flex items-center rounded-lg bg-[var(--status-green-bg)] px-2 py-0.5 text-[var(--status-green-text)]">
                  {budgetOverview.budgetedCount === 1
                    ? '1 tag dentro do limite'
                    : `${budgetOverview.budgetedCount} tags dentro do limite`}
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Pill Search Bar */}
      <div className="flex min-h-[44px] items-center gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 shadow-xs transition-colors focus-within:border-[var(--accent-primary)]">
        <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar tag por nome ou emoji..."
          aria-label="Filtrar tags"
          className="w-full bg-transparent text-[14px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Limpar busca"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Clean Tag Cards (no left vertical bar, no color names/hex) */}
      {filteredTags.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-6 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-subtle)] text-[var(--text-muted)]">
            <Tag className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {query ? 'Nenhuma tag corresponde à busca' : 'Nenhuma tag cadastrada ainda'}
          </p>
          <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
            {query
              ? 'Tente outro termo ou limpe o filtro.'
              : 'Organize seus gastos com cores, emojis e limites mensais.'}
          </p>
          {!query && (
            <button
              type="button"
              onClick={openNewTag}
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-4 text-xs font-semibold text-[var(--text-inverse)]"
            >
              <Plus className="h-4 w-4" />
              Criar primeira tag
            </button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {filteredTags.map(({ tag, total, budgetInfo, items }) => {
            const safeColor = normalizeHexColor(tag.color);
            const statusColor = budgetInfo ? getBudgetStatusColor(budgetInfo.status) : undefined;
            return (
              <li
                key={tag.id}
                className="group rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-xs transition-all hover:border-[var(--border-strong)]"
              >
                <div className="flex items-center justify-between gap-2">
                  {/* Clickable main tag area opens drill-down */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedTag(tag);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left sm:gap-3"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-lg sm:h-11 sm:w-11 sm:text-xl"
                      style={{
                        backgroundColor: `${safeColor}22`,
                        border: `1.5px solid ${safeColor}55`,
                      }}
                    >
                      {tag.emoji}
                    </span>

                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-bold leading-snug text-[var(--text-primary)] sm:text-[15px]">
                        {tag.name}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-[var(--text-secondary)]">
                        {items.length === 0
                          ? 'Sem lançamentos'
                          : `${items.length} ${items.length === 1 ? 'lançamento' : 'lançamentos'}`}
                      </span>
                    </div>

                    <span className="shrink-0 text-right text-[14px] font-bold tabular-nums text-[var(--text-primary)] sm:text-[15px]">
                      {formatBRL(total, privacy)}
                    </span>
                  </button>

                  {/* Direct Edit & Delete actions */}
                  <div className="flex shrink-0 items-center gap-0.5 border-l border-[var(--border-hairline)] pl-1.5 sm:gap-1 sm:pl-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditTag(tag);
                      }}
                      aria-label={`Editar tag ${tag.name}`}
                      title="Editar tag"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] sm:h-8 sm:w-8 sm:rounded-xl"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteTagClick(tag);
                      }}
                      aria-label={`Excluir tag ${tag.name}`}
                      title="Excluir tag"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-[var(--status-danger-bg)] hover:text-[var(--type-saida)] sm:h-8 sm:w-8 sm:rounded-xl"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Preserved Monthly Budget Progress Bar */}
                {budgetInfo && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedTag(tag);
                    }}
                    className="mt-3 block w-full border-t border-[var(--border-hairline)]/70 pt-2.5 text-left"
                  >
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${budgetInfo.barWidthPct}%`,
                          backgroundColor: statusColor,
                        }}
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11.5px] tabular-nums">
                      <span className="text-[var(--text-secondary)]">
                        {formatBRL(budgetInfo.spent, privacy)} / {formatBRL(budgetInfo.limit, privacy)}{' '}
                        ({budgetInfo.pct}%)
                        {budgetInfo.isAnnual ? ' · anual' : ''}
                      </span>
                      <span className="font-semibold" style={{ color: statusColor }}>
                        {budgetInfo.remaining >= 0
                          ? `Restam ${formatBRL(budgetInfo.remaining, privacy)}`
                          : `Estourou ${formatBRL(Math.abs(budgetInfo.remaining), privacy)}`}
                      </span>
                    </div>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Horizontal Tag Distribution Chart */}
      {chartData.length > 0 && (
        <section className="mt-1 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              Distribuição por tag
            </h3>
            <span className="text-[11.5px] text-[var(--text-secondary)]">
              {period === 'mes' ? 'mês atual' : 'ano'}
            </span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 6, right: 18 }}>
                <XAxis type="number" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={122}
                  tick={{ fontSize: 12, fill: 'var(--text-primary)', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'var(--bg-subtle)', opacity: 0.6 }}
                  formatter={(v) => formatBRL(Number(v ?? 0), privacy)}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 14,
                    fontSize: 12,
                    color: 'var(--text-primary)',
                  }}
                />
                <Bar dataKey="total" radius={[0, 8, 8, 0]} barSize={22}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Create / Edit Tag Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] md:items-center md:p-4">
          <div className="absolute inset-0" onClick={closeTagModal} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingTag ? 'Editar tag' : 'Nova tag'}
            className="animate-sheet-up thin-scroll relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl md:rounded-3xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-[17px] font-bold text-[var(--text-primary)]">
                {editingTag ? 'Editar tag' : 'Nova tag'}
              </h3>
              <button
                type="button"
                onClick={closeTagModal}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Clean Discreet Preview (no vertical stripe, no color name, no hex) */}
            <div
              aria-label="Pré-visualização da tag"
              className="mb-4 flex items-center gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 p-3"
            >
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl transition-colors"
                style={{
                  backgroundColor: `${normalizedColor}22`,
                  border: `1.5px solid ${normalizedColor}55`,
                }}
              >
                {emoji.trim() || '🏷️'}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-bold text-[var(--text-primary)]">
                  {name.trim() || 'Nova tag'}
                </p>
                {parsedPreviewBudget > 0 && (
                  <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)] tabular-nums">
                    Teto {formatBRL(parsedPreviewBudget, privacy)}/mês
                  </p>
                )}
              </div>
            </div>

            <form onSubmit={handleSaveTag} className="flex flex-col gap-4">
              {/* Compact Emoji + Name row */}
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-[72px_1fr] gap-2.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Emoji
                    <input
                      type="text"
                      value={emoji}
                      onChange={(e) => setEmoji(e.target.value)}
                      aria-label="Emoji da tag"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-center text-xl outline-none focus:border-[var(--accent-primary)]"
                    />
                  </label>
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Nome da tag
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex.: alimentação, lazer, pet..."
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                      autoFocus
                    />
                  </label>
                </div>

                {/* Single compact row of 7 essential emojis (no extra heading) */}
                <div className="grid grid-cols-7 gap-1.5">
                  {QUICK_EMOJIS.map((em) => {
                    const active = emoji.trim() === em;
                    return (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setEmoji(em);
                        }}
                        aria-label={`Escolher emoji ${em}`}
                        className={`flex h-9 items-center justify-center rounded-xl text-lg transition-all ${
                          active
                            ? 'scale-105 bg-[var(--accent-primary-soft)] ring-2 ring-[var(--accent-primary)]'
                            : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {em}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Monthly Budget (Preserved Passo 1) */}
              <div>
                <label
                  htmlFor="tag-monthly-budget"
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Orçamento mensal (R$)
                </label>
                <div className="flex min-h-[44px] items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 focus-within:border-[var(--accent-primary)]">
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

              {/* Single-row 7 balanced colors + 8th custom AppColorPicker button */}
              <div>
                <span className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                  Cor da tag
                </span>
                <div className="grid grid-cols-8 items-center justify-items-center gap-1.5">
                  {PRESET_TAG_COLORS.map((swatchHex, idx) => {
                    const isSelected = normalizedColor === swatchHex;
                    return (
                      <button
                        key={swatchHex}
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setColor(swatchHex);
                        }}
                        aria-label={`Selecionar cor ${idx + 1}`}
                        aria-pressed={isSelected}
                        className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform ${
                          isSelected
                            ? 'scale-105 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatchHex }}
                      >
                        {isSelected && (
                          <Check className="h-4 w-4 text-white drop-shadow-xs" strokeWidth={3} />
                        )}
                      </button>
                    );
                  })}

                  {/* 8th circular button: opens custom AppColorPicker */}
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setColorPickerOpen(true);
                    }}
                    aria-label="Escolher cor personalizada"
                    aria-pressed={isCustomColor}
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition-transform ${
                      isCustomColor
                        ? 'scale-105 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]'
                        : 'p-[2px] hover:scale-105'
                    }`}
                    style={
                      isCustomColor
                        ? { backgroundColor: normalizedColor }
                        : {
                            background:
                              'conic-gradient(from 0deg, #FF6B35, #F59E0B, #10B981, #3B82F6, #8B5CF6, #EC4899, #FF6B35)',
                          }
                    }
                  >
                    {isCustomColor ? (
                      <Check
                        className={`h-4 w-4 drop-shadow-xs ${
                          isLightColor(normalizedColor) ? 'text-slate-900' : 'text-white'
                        }`}
                        strokeWidth={3}
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--bg-surface)] text-[var(--text-primary)]">
                        <Palette className="h-4 w-4" />
                      </span>
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="mt-1 min-h-[46px] rounded-2xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)] shadow-xs transition-opacity hover:opacity-90 active:scale-[0.99]"
              >
                {editingTag ? 'Salvar alterações' : 'Criar tag'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Custom Portal Color Picker */}
      <AppColorPicker
        open={colorPickerOpen}
        value={normalizedColor}
        onChange={(hex) => setColor(hex)}
        onClose={() => setColorPickerOpen(false)}
      />

      {/* Tag Entries Drill-Down Modal */}
      {selectedTag && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] md:items-center md:p-4">
          <div className="absolute inset-0" onClick={() => setSelectedTag(null)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Lançamentos com tag ${selectedTag.name}`}
            className="animate-sheet-up relative z-10 flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl md:rounded-3xl"
          >
            {(() => {
              const safeColor = normalizeHexColor(selectedTag.color);
              return (
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 py-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-lg"
                      style={{
                        backgroundColor: `${safeColor}22`,
                        border: `1.5px solid ${safeColor}55`,
                      }}
                    >
                      {selectedTag.emoji}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[16px] font-bold text-[var(--text-primary)]">
                        {selectedTag.name}
                      </h3>
                      <p className="text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                        {formatBRL(selectedTagStats?.total ?? 0, privacy)} ·{' '}
                        {period === 'mes' ? 'mês atual' : 'ano'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedTag;
                        setSelectedTag(null);
                        openEditTag(target);
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar tag
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedTag(null)}
                      aria-label="Fechar"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              );
            })()}

            {selectedTagBudgetInfo && (
              <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-5 py-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${selectedTagBudgetInfo.barWidthPct}%`,
                      backgroundColor: getBudgetStatusColor(selectedTagBudgetInfo.status),
                    }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11.5px] tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    {formatBRL(selectedTagBudgetInfo.spent, privacy)} /{' '}
                    {formatBRL(selectedTagBudgetInfo.limit, privacy)} ({selectedTagBudgetInfo.pct}%)
                  </span>
                  <span
                    className="font-semibold"
                    style={{ color: getBudgetStatusColor(selectedTagBudgetInfo.status) }}
                  >
                    {selectedTagBudgetInfo.remaining >= 0
                      ? `Restam ${formatBRL(selectedTagBudgetInfo.remaining, privacy)}`
                      : `Estourou ${formatBRL(Math.abs(selectedTagBudgetInfo.remaining), privacy)}`}
                  </span>
                </div>
              </div>
            )}

            <div className="thin-scroll flex-1 overflow-y-auto px-4 py-2">
              {(selectedTagStats?.items ?? []).length === 0 ? (
                <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
                  Nenhum lançamento vinculado a esta tag neste período.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {(selectedTagStats?.items ?? []).map((item) => (
                    <li key={item.instanceId}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTag(null);
                          onEditEntry(item);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-xl px-1.5 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TypeBadge
                            kind={
                              item.type === 'assinatura'
                                ? 'assinatura'
                                : entryTypeToBadgeKind(item.type, item.reconciliationDelta)
                            }
                            size="sm"
                          />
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
