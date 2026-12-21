import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, FileSpreadsheet, FileText, Search } from 'lucide-react';
import type {
  CreditCard,
  EntryStatus,
  EntryType,
  ExpandedEntry,
  MonthSummary,
  TagItem,
} from '../../types/finance';
import { formatBRL, formatDateBR } from '../../utils/format';
import { exportMonthsToCSV, exportMonthsToPDF, exportMonthsToXLSX } from '../../utils/export';
import { entryTypeToBadgeKind, TagChevronSwatch, TypeBadge } from '../TypeBadge';
import { AppSelect } from '../AppSelect';

interface SearchExportModuleProps {
  yearMonths: MonthSummary[];
  currentMonth: MonthSummary;
  tags: TagItem[];
  cards: CreditCard[];
  privacy: boolean;
  onBack: () => void;
  onEditEntry: (entry: ExpandedEntry) => void;
}

export const SearchExportModule: React.FC<SearchExportModuleProps> = ({
  yearMonths,
  currentMonth,
  tags,
  cards,
  privacy,
  onBack,
  onEditEntry,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<EntryType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<EntryStatus | 'all'>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [cardFilter, setCardFilter] = useState<string>('all');
  const [exportScope, setExportScope] = useState<'mes' | 'ano'>('mes');

  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const allEntries = useMemo(
    () => yearMonths.flatMap((m) => m.days.flatMap((d) => d.entries)),
    [yearMonths]
  );

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((e) => {
      if (q && !e.title.toLowerCase().includes(q)) return false;
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (tagFilter !== 'all' && !e.tagIds.includes(tagFilter)) return false;
      if (cardFilter !== 'all' && e.cardId !== cardFilter) return false;
      return true;
    });
  }, [allEntries, query, typeFilter, statusFilter, tagFilter, cardFilter]);

  const targetSummaries = exportScope === 'mes' ? [currentMonth] : yearMonths;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <button type="button" onClick={onBack} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4" />
        menu
      </button>

      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Busca avançada e exportação</h1>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Filtre movimentações de todo o ano ou baixe seus relatórios reais em PDF, Excel (.xlsx) e CSV.
        </p>
      </div>

      {/* Export panel */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Exportar relatórios</h2>
          <div className="flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-xs">
            <button type="button" onClick={() => setExportScope('mes')} className={`rounded-md px-2.5 py-1 font-semibold ${exportScope === 'mes' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'}`}>Mês atual</button>
            <button type="button" onClick={() => setExportScope('ano')} className={`rounded-md px-2.5 py-1 font-semibold ${exportScope === 'ano' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm' : 'text-[var(--text-secondary)]'}`}>Ano completo (12m)</button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => exportMonthsToPDF(targetSummaries, `horizonte-${exportScope}.pdf`)}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <FileText className="h-4 w-4 text-[var(--type-saida)]" />
            Exportar PDF
          </button>
          <button
            type="button"
            onClick={() => exportMonthsToXLSX(targetSummaries, `horizonte-${exportScope}.xlsx`)}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[var(--type-entrada)]" />
            Exportar Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={() => exportMonthsToCSV(targetSummaries, `horizonte-${exportScope}.csv`)}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Download className="h-4 w-4 text-[var(--accent-primary)]" />
            Exportar CSV
          </button>
        </div>
      </section>

      {/* Filters */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por descrição (ex.: salário, aluguel, mercado...)"
            aria-label="Buscar lançamentos"
            className="min-h-[42px] w-full bg-transparent text-sm text-[var(--text-primary)] outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <AppSelect
            value={typeFilter}
            onChange={(val) => setTypeFilter(val as EntryType | 'all')}
            compact
            title="Tipo"
            ariaLabel="Filtrar por tipo"
            options={[
              { value: 'all', label: 'Todos os tipos' },
              { value: 'entrada', label: 'Entradas', dotColor: 'var(--type-entrada)' },
              { value: 'saida', label: 'Saídas', dotColor: 'var(--type-saida)' },
              { value: 'diario', label: 'Diários', dotColor: 'var(--type-diario)' },
              { value: 'economia', label: 'Economias', dotColor: 'var(--type-economia)' },
              { value: 'assinatura', label: 'Assinaturas', dotColor: 'var(--accent-primary)' },
              { value: 'cartao', label: 'Cartão', dotColor: 'var(--type-cartao)' },
            ]}
          />

          <AppSelect
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as EntryStatus | 'all')}
            compact
            title="Status"
            ariaLabel="Filtrar por status"
            options={[
              { value: 'all', label: 'Todos status' },
              { value: 'pago', label: 'Pago / Recebido', dotColor: 'var(--status-green)' },
              { value: 'previsto', label: 'Previsto', dotColor: 'var(--status-yellow)' },
            ]}
          />

          <AppSelect
            value={tagFilter}
            onChange={setTagFilter}
            compact
            title="Tag"
            ariaLabel="Filtrar por tag"
            options={[
              { value: 'all', label: 'Todas as tags' },
              ...tags.map((t) => ({
                value: t.id,
                label: t.name,
                emoji: t.emoji,
                dotColor: t.color,
              })),
            ]}
          />

          <AppSelect
            value={cardFilter}
            onChange={setCardFilter}
            compact
            title="Cartão"
            ariaLabel="Filtrar por cartão"
            options={[
              { value: 'all', label: 'Todos cartões' },
              ...cards.map((c) => ({
                value: c.id,
                label: c.name,
                description: `Fecha dia ${c.closingDay} · Vence dia ${c.dueDay}`,
                dotColor: c.color,
              })),
            ]}
          />
        </div>
      </section>

      {/* Results list */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-hairline)] px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)]">
          {results.length} resultado(s) encontrado(s)
        </div>
        <ul className="max-h-[440px] divide-y divide-[var(--border-hairline)] overflow-y-auto thin-scroll">
          {results.slice(0, 120).map((item) => (
            <li key={item.instanceId}>
              <button
                type="button"
                onClick={() => onEditEntry(item)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-subtle)]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <TypeBadge kind={entryTypeToBadgeKind(item.type, item.reconciliationDelta)} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text-primary)]">{item.title}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                      <span>{formatDateBR(item.date)}</span>
                      <span>·</span>
                      <span>{item.status === 'pago' ? 'Pago' : 'Previsto'}</span>
                      {item.tagIds.map((tid) => {
                        const tag = tagMap.get(tid);
                        if (!tag) return null;
                        return (
                          <span key={tid} className="inline-flex items-center gap-1">
                            <TagChevronSwatch color={tag.color} className="h-2.5 w-3" />
                            {tag.name}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-[var(--text-primary)]">
                  {formatBRL(Math.abs(item.amount), privacy)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
