import React from 'react';
import { CheckCircle2, Circle, Plus, X } from 'lucide-react';
import type {
  DayProjection,
  EntryStatus,
  EntryType,
  ExpandedEntry,
  TagItem,
} from '../types/finance';
import {
  formatBRL,
  formatDateBR,
  formatDayMonth,
  getFrequencyLabel,
  getWeekdayShort,
} from '../utils/format';
import { tierLabel } from '../utils/engine';
import { entryTypeToBadgeKind, getTierCellStyle, TagChevronSwatch, TypeBadge } from './TypeBadge';

interface DayDetailSheetProps {
  day: DayProjection | null;
  tags: TagItem[];
  privacy: boolean;
  onClose: () => void;
  onAddOnDay: (date: string, type: EntryType) => void;
  onEditEntry: (entry: ExpandedEntry) => void;
  onToggleStatus: (sourceId: string, occIndex: number, currentStatus: EntryStatus) => void;
}

export const DayDetailSheet: React.FC<DayDetailSheetProps> = ({
  day,
  tags,
  privacy,
  onClose,
  onAddOnDay,
  onEditEntry,
  onToggleStatus,
}) => {
  if (!day) return null;
  const tagMap = new Map(tags.map((t) => [t.id, t]));

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Movimentações de ${formatDateBR(day.date)}`}
        className="animate-sheet-up relative z-10 flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
      >
        <div className="flex justify-center pt-2.5 md:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
              {formatDateBR(day.date)}{' '}
              <span className="text-sm font-normal lowercase text-[var(--text-secondary)]">
                · {getWeekdayShort(day.weekday)}
                {day.isToday ? ' (hoje)' : ''}
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {day.diarioUsouCota
                ? `Diário usando cota prevista de ${formatBRL(day.diariosCota, privacy)}`
                : `Diário realizado: ${formatBRL(day.diariosRealizado, privacy)} (cota ${formatBRL(day.diariosCota, privacy)})`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do dia"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Balance strip */}
        <div
          className="flex items-center justify-between px-5 py-3"
          style={getTierCellStyle(day.tier)}
        >
          <span className="text-xs font-semibold">Saldo projetado no fim do dia · {tierLabel(day.tier)}</span>
          <span className="text-base font-bold tabular-nums">
            {formatBRL(day.runningBalance, privacy)}
          </span>
        </div>

        {/* Entries list */}
        <div className="thin-scroll flex-1 overflow-y-auto px-4 py-3">
          {day.entries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm font-medium text-[var(--text-secondary)]">
                Nenhum lançamento manual nesta data.
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {day.isPast
                  ? 'Por ser dia passado, o diário assumiu R$ 0,00.'
                  : 'Use os atalhos abaixo para registrar rapidamente.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)]">
              {day.entries.map((entry) => {
                const isPaid = entry.status === 'pago';
                const freqLabel = getFrequencyLabel(
                  entry.frequency,
                  entry.recurrenceMode,
                  entry.occurrenceIndex,
                  entry.totalInstallments
                );
                return (
                  <li key={entry.instanceId} className="flex items-center gap-2.5 py-3">
                    {!entry.isCardGenerated ? (
                      <button
                        type="button"
                        onClick={() => onToggleStatus(entry.sourceId, entry.occurrenceIndex, entry.status)}
                        aria-label={`Marcar "${entry.title}" como ${isPaid ? 'previsto' : 'pago'}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        {isPaid ? (
                          <CheckCircle2 className="h-5 w-5 text-[var(--status-green)]" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                        <TypeBadge kind="cartao" size="sm" />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditEntry(entry)}
                      className="flex min-w-0 flex-1 flex-col text-left"
                    >
                      <div className="flex items-center gap-2">
                        {!entry.isCardGenerated && (
                          <TypeBadge
                            kind={entryTypeToBadgeKind(entry.type, entry.reconciliationDelta)}
                            size="xs"
                          />
                        )}
                        <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {entry.title}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                        <span>{isPaid ? (entry.type === 'entrada' ? 'Recebido' : 'Pago') : 'Previsto'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{freqLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>criado em {formatDayMonth(entry.createdAt)}</span>
                        {entry.tagIds.map((tid) => {
                          const tag = tagMap.get(tid);
                          if (!tag) return null;
                          return (
                            <span key={tid} className="inline-flex items-center gap-1 text-[var(--text-primary)]">
                              <TagChevronSwatch color={tag.color} className="h-2.5 w-3" />
                              {tag.name}
                            </span>
                          );
                        })}
                      </div>
                    </button>

                    <span
                      className={`shrink-0 text-sm font-bold tabular-nums ${
                        entry.type === 'entrada' || (entry.type === 'conciliacao' && (entry.reconciliationDelta ?? 0) >= 0)
                          ? 'text-[var(--type-entrada)]'
                          : entry.type === 'economia'
                            ? 'text-[var(--type-economia)]'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatBRL(Math.abs(entry.amount), privacy)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Quick add buttons */}
        <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
          <button
            type="button"
            onClick={() => onAddOnDay(day.date, 'diario')}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
          >
            <TypeBadge kind="diario" size="xs" />
            <span>Diário</span>
          </button>
          <button
            type="button"
            onClick={() => onAddOnDay(day.date, 'saida')}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--text-primary)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
          >
            <TypeBadge kind="saida" size="xs" />
            <span>Saída</span>
          </button>
          <button
            type="button"
            onClick={() => onAddOnDay(day.date, 'entrada')}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-2 text-xs font-semibold text-[var(--text-inverse)] hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Outro</span>
          </button>
        </div>
      </div>
    </div>
  );
};
