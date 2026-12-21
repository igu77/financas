import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Circle, Plus, Trash2, X } from 'lucide-react';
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
import { SwipeableEntryRow } from './SwipeableEntryRow';

interface DayDetailSheetProps {
  day: DayProjection | null;
  tags: TagItem[];
  privacy: boolean;
  onClose: () => void;
  onAddOnDay: (date: string, type: EntryType) => void;
  onEditEntry: (entry: ExpandedEntry) => void;
  onToggleStatus: (sourceId: string, occIndex: number, currentStatus: EntryStatus) => void;
  onDeleteSingleOccurrence: (sourceId: string, occIndex: number) => void;
  onDeleteThisAndFuture: (sourceId: string, occIndex: number, originalDate: string) => void;
}

export const DayDetailSheet: React.FC<DayDetailSheetProps> = ({
  day,
  tags,
  privacy,
  onClose,
  onAddOnDay,
  onEditEntry,
  onToggleStatus,
  onDeleteSingleOccurrence,
  onDeleteThisAndFuture,
}) => {
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<ExpandedEntry | null>(null);

  if (!day) return null;
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const hasSwipeableEntries = day.entries.some((entry) => !entry.isCardGenerated);

  const handleSwipeDelete = (entry: ExpandedEntry) => {
    if (entry.recurrenceMode === 'unica') {
      onDeleteSingleOccurrence(entry.sourceId, entry.occurrenceIndex);
    } else {
      setPendingDeleteEntry(entry);
    }
  };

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
            <>
              <ul className="divide-y divide-[var(--border-hairline)]">
                {day.entries.map((entry) => {
                  const isPaid = entry.status === 'pago';
                  const canSwipe = !entry.isCardGenerated;
                  const rightSwipeLabel = isPaid
                    ? 'Previsto'
                    : entry.type === 'entrada'
                      ? 'Recebido'
                      : 'Pago';
                  const freqLabel = getFrequencyLabel(
                    entry.frequency,
                    entry.recurrenceMode,
                    entry.occurrenceIndex,
                    entry.totalInstallments
                  );
                  return (
                    <li key={entry.instanceId} className="py-1">
                      <SwipeableEntryRow
                        canToggleStatus={canSwipe}
                        canDelete={canSwipe}
                        rightLabel={rightSwipeLabel}
                        leftLabel="Excluir"
                        onSwipeRight={() =>
                          onToggleStatus(entry.sourceId, entry.occurrenceIndex, entry.status)
                        }
                        onSwipeLeft={() => handleSwipeDelete(entry)}
                      >
                        <div className="flex items-center gap-2.5 py-2">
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
                        </div>
                      </SwipeableEntryRow>
                    </li>
                  );
                })}
              </ul>

              {hasSwipeableEntries && (
                <p className="mt-2.5 text-center text-[11px] text-[var(--text-muted)]">
                  Dica: arraste um lançamento para marcar como pago ou excluir
                </p>
              )}
            </>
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

        {/* Recurring delete scope mini-modal (portaled to body above sheets & toasts) */}
        {pendingDeleteEntry &&
          typeof document !== 'undefined' &&
          createPortal(
            <div className="fixed inset-0 z-[75] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] md:items-center md:p-4">
              <div
                className="absolute inset-0"
                onClick={() => setPendingDeleteEntry(null)}
                aria-hidden="true"
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Excluir lançamento recorrente"
                className="animate-sheet-up pb-safe relative z-10 flex w-full max-w-sm flex-col gap-3 rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl md:rounded-2xl md:pb-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-[var(--type-saida)]">
                    <Trash2 className="h-4 w-4 shrink-0" />
                    <h3 className="text-[15px] font-bold text-[var(--text-primary)]">
                      Excluir lançamento recorrente
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteEntry(null)}
                    aria-label="Cancelar exclusão"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Como deseja excluir <strong className="text-[var(--text-primary)]">{pendingDeleteEntry.title}</strong>?
                </p>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteSingleOccurrence(
                        pendingDeleteEntry.sourceId,
                        pendingDeleteEntry.occurrenceIndex
                      );
                      setPendingDeleteEntry(null);
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    Somente este lançamento
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteThisAndFuture(
                        pendingDeleteEntry.sourceId,
                        pendingDeleteEntry.occurrenceIndex,
                        pendingDeleteEntry.originalDate
                      );
                      setPendingDeleteEntry(null);
                    }}
                    className="min-h-[44px] w-full rounded-xl bg-[var(--type-saida)] px-4 text-xs font-semibold text-white hover:opacity-90"
                  >
                    Este e os próximos
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingDeleteEntry(null)}
                    className="min-h-[40px] w-full rounded-xl px-4 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    </div>
  );
};

