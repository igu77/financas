import React, { useEffect, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import type {
  CreditCard,
  EntryStatus,
  EntryType,
  ExpandedEntry,
  RecurrenceFrequency,
  RecurrenceMode,
  TagItem,
} from '../types/finance';
import {
  formatDateBR,
  maskCurrencyInput,
  parseBRLInput,
} from '../utils/format';
import { entryTypeToBadgeKind, TagChevronSwatch, TypeBadge } from './TypeBadge';

const TYPE_OPTIONS: Array<{ type: EntryType; label: string }> = [
  { type: 'diario', label: 'Diário' },
  { type: 'saida', label: 'Saída' },
  { type: 'entrada', label: 'Entrada' },
  { type: 'economia', label: 'Economia' },
  { type: 'assinatura', label: 'Assinatura' },
  { type: 'cartao', label: 'Cartão' },
];

const FREQ_OPTIONS: Array<{ value: RecurrenceFrequency; label: string }> = [
  { value: 'unica', label: 'Não repete' },
  { value: 'semanal', label: 'Semanal' },
  { value: 'quinzenal', label: 'Quinzenal' },
  { value: 'mensal', label: 'Mensal' },
  { value: 'bimestral', label: 'Bimestral' },
  { value: 'anual', label: 'Anual' },
];

interface EntrySheetProps {
  open: boolean;
  onClose: () => void;
  defaultDate: string;
  defaultType?: EntryType;
  editingEntry?: ExpandedEntry | null;
  tags: TagItem[];
  cards: CreditCard[];
  cardMode: 'simplificado' | 'completo';
  onSaveNew: (payload: {
    type: EntryType;
    title: string;
    amount: number;
    date: string;
    status: EntryStatus;
    tagIds: string[];
    frequency: RecurrenceFrequency;
    recurrenceMode: RecurrenceMode;
    totalInstallments?: number;
    cardId?: string;
    notes?: string;
    isSimplifiedInvoice?: boolean;
  }) => void;
  onSaveEdit: (
    scope: 'single' | 'future',
    entry: ExpandedEntry,
    payload: {
      title: string;
      amount: number;
      date: string;
      status: EntryStatus;
      tagIds: string[];
      notes?: string;
      frequency: RecurrenceFrequency;
      recurrenceMode: RecurrenceMode;
      totalInstallments?: number;
      cardId?: string;
    }
  ) => void;
  onDelete: (scope: 'single' | 'future', entry: ExpandedEntry) => void;
  onAddCardPurchase?: (payload: {
    cardId: string;
    title: string;
    totalAmount: number;
    installments: number;
    purchaseDate: string;
    tagIds: string[];
    notes?: string;
  }) => void;
}

export const EntrySheet: React.FC<EntrySheetProps> = ({
  open,
  onClose,
  defaultDate,
  defaultType = 'diario',
  editingEntry,
  tags,
  cards,
  cardMode,
  onSaveNew,
  onSaveEdit,
  onDelete,
  onAddCardPurchase,
}) => {
  const [type, setType] = useState<EntryType>(defaultType);
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [status, setStatus] = useState<EntryStatus>('previsto');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('unica');
  const [recurrenceMode, setRecurrenceMode] = useState<RecurrenceMode>('unica');
  const [installments, setInstallments] = useState('2');
  const [cardId, setCardId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [pendingAction, setPendingAction] = useState<'edit' | 'delete' | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setPendingAction(null);
    if (editingEntry) {
      setType(editingEntry.type);
      setTitle(editingEntry.title.replace(/\s+\([^)]+\)$/, ''));
      setAmountStr(maskCurrencyInput(Math.round(Math.abs(editingEntry.amount) * 100).toString()));
      setDate(editingEntry.date);
      setStatus(editingEntry.status);
      setSelectedTagIds(editingEntry.tagIds);
      setFrequency(editingEntry.frequency);
      setRecurrenceMode(editingEntry.recurrenceMode);
      setInstallments(String(editingEntry.totalInstallments ?? 2));
      setCardId(editingEntry.cardId ?? '');
      setNotes(editingEntry.notes ?? '');
    } else {
      setType(defaultType);
      setTitle('');
      setAmountStr('');
      setDate(defaultDate);
      setStatus(defaultType === 'diario' ? 'pago' : 'previsto');
      setSelectedTagIds([]);
      setFrequency(defaultType === 'assinatura' ? 'mensal' : 'unica');
      setRecurrenceMode(defaultType === 'assinatura' ? 'continua' : 'unica');
      setInstallments('2');
      setCardId(defaultType === 'cartao' && cards[0] ? cards[0].id : '');
      setNotes('');
    }
  }, [open, editingEntry, defaultDate, defaultType, cards]);

  if (!open) return null;

  const isRecurringEdit =
    Boolean(editingEntry) &&
    editingEntry!.recurrenceMode !== 'unica' &&
    !editingEntry!.isCardGenerated;

  const handleToggleTag = (tid: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseBRLInput(amountStr);
    if (!title.trim()) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }
    if (numericAmount <= 0) {
      setError('Informe um valor maior que R$ 0,00.');
      return;
    }

    if (editingEntry) {
      if (isRecurringEdit) {
        setPendingAction('edit');
        return;
      }
      onSaveEdit('single', editingEntry, {
        title: title.trim(),
        amount: numericAmount,
        date,
        status,
        tagIds: selectedTagIds,
        notes: notes.trim() || undefined,
        frequency,
        recurrenceMode,
        totalInstallments:
          recurrenceMode === 'fixa' ? Math.max(1, Number.parseInt(installments, 10) || 1) : undefined,
        cardId: cardId || undefined,
      });
      onClose();
      return;
    }

    // New credit card purchase in completo mode
    if (type === 'cartao' && cardMode === 'completo' && cardId && onAddCardPurchase) {
      onAddCardPurchase({
        cardId,
        title: title.trim(),
        totalAmount: numericAmount,
        installments:
          recurrenceMode === 'fixa' ? Math.max(1, Number.parseInt(installments, 10) || 1) : 1,
        purchaseDate: date,
        tagIds: selectedTagIds,
        notes: notes.trim() || undefined,
      });
      onClose();
      return;
    }

    onSaveNew({
      type,
      title: title.trim(),
      amount: numericAmount,
      date,
      status,
      tagIds: selectedTagIds,
      frequency: recurrenceMode === 'unica' ? 'unica' : frequency === 'unica' ? 'mensal' : frequency,
      recurrenceMode,
      totalInstallments:
        recurrenceMode === 'fixa' ? Math.max(1, Number.parseInt(installments, 10) || 1) : undefined,
      cardId: type === 'assinatura' && cardId ? cardId : undefined,
      notes: notes.trim() || undefined,
      isSimplifiedInvoice: type === 'cartao' && (cardMode === 'simplificado' || !cardId),
    });
    onClose();
  };

  const confirmScopeEdit = (scope: 'single' | 'future') => {
    if (!editingEntry) return;
    const numericAmount = parseBRLInput(amountStr);
    onSaveEdit(scope, editingEntry, {
      title: title.trim(),
      amount: numericAmount,
      date,
      status,
      tagIds: selectedTagIds,
      notes: notes.trim() || undefined,
      frequency,
      recurrenceMode,
      totalInstallments:
        recurrenceMode === 'fixa' ? Math.max(1, Number.parseInt(installments, 10) || 1) : undefined,
      cardId: cardId || undefined,
    });
    setPendingAction(null);
    onClose();
  };

  const handleRequestDelete = () => {
    if (!editingEntry) return;
    if (isRecurringEdit) {
      setPendingAction('delete');
    } else {
      onDelete('single', editingEntry);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingEntry ? 'Editar lançamento' : 'Novo lançamento'}
        className="animate-sheet-up relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
      >
        {/* Drag handle on mobile */}
        <div className="flex justify-center pt-2.5 md:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <h2 className="text-[16px] font-bold text-[var(--text-primary)]">
            {editingEntry ? 'Editar lançamento' : 'Novo lançamento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scope selector when editing/deleting a recurring series */}
        {pendingAction && editingEntry ? (
          <div className="flex flex-col gap-4 p-6">
            <div className="flex items-center gap-3">
              <TypeBadge kind={entryTypeToBadgeKind(editingEntry.type, editingEntry.reconciliationDelta)} size="md" />
              <div>
                <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {pendingAction === 'edit' ? 'Aplicar alteração em:' : 'Excluir qual lançamento?'}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  “{editingEntry.title}” faz parte de uma série recorrente.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() =>
                  pendingAction === 'edit'
                    ? confirmScopeEdit('single')
                    : (onDelete('single', editingEntry), onClose())
                }
                className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <span>Somente este lançamento</span>
                <span className="text-xs font-normal text-[var(--text-secondary)]">
                  {formatDateBR(editingEntry.date)}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  pendingAction === 'edit'
                    ? confirmScopeEdit('future')
                    : (onDelete('future', editingEntry), onClose())
                }
                className="flex min-h-[48px] items-center justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3 text-left text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <span>Este e os próximos</span>
                <span className="text-xs font-normal text-[var(--text-secondary)]">
                  A partir de {formatDateBR(editingEntry.date)}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="mt-1 rounded-xl py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              Voltar
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="thin-scroll flex flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-4">
            {/* Type selector (disabled for reconciliation or card generated edit) */}
            {!editingEntry && (
              <div className="grid grid-cols-3 gap-1.5">
                {TYPE_OPTIONS.map((opt) => {
                  const active = type === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        setType(opt.type);
                        if (opt.type === 'diario') setStatus('pago');
                        if (opt.type === 'assinatura') {
                          setFrequency('mensal');
                          setRecurrenceMode('continua');
                        }
                        if (opt.type === 'cartao' && cards[0]) setCardId(cards[0].id);
                      }}
                      className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[12px] font-semibold transition-colors ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <TypeBadge kind={entryTypeToBadgeKind(opt.type)} size="xs" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Amount input (PT-BR mask) */}
            <div>
              <label htmlFor="entry-amount" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {type === 'cartao' && recurrenceMode === 'fixa' ? 'Valor total da compra (R$)' : 'Valor (R$)'}
              </label>
              <div className="flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5 focus-within:border-[var(--accent-primary)]">
                <span className="mr-2 text-lg font-bold text-[var(--text-secondary)]">R$</span>
                <input
                  id="entry-amount"
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={amountStr}
                  onChange={(e) => setAmountStr(maskCurrencyInput(e.target.value))}
                  autoFocus
                  className="w-full bg-transparent text-2xl font-bold tabular-nums text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label htmlFor="entry-title" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Descrição
              </label>
              <input
                id="entry-title"
                type="text"
                placeholder={
                  type === 'diario'
                    ? 'Ex.: Almoço, café, Uber...'
                    : type === 'entrada'
                      ? 'Ex.: Salário, freela, VA...'
                      : 'Ex.: Aluguel, internet, mercado...'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            {/* Date + Status */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="entry-date" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {type === 'cartao' && cardMode === 'completo' && cardId ? 'Data da compra' : 'Data'}
                </label>
                <input
                  id="entry-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div>
                <span className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Status</span>
                <div className="grid h-[44px] grid-cols-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
                  <button
                    type="button"
                    onClick={() => setStatus('pago')}
                    className={`rounded-lg text-xs font-semibold transition-colors ${
                      status === 'pago'
                        ? 'bg-[var(--bg-surface)] text-[var(--status-green)] shadow-sm'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {type === 'entrada' ? 'Recebido' : 'Pago'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('previsto')}
                    className={`rounded-lg text-xs font-semibold transition-colors ${
                      status === 'previsto'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Previsto
                  </button>
                </div>
              </div>
            </div>

            {/* Credit card picker (for card purchase or subscription, including subscription edit) */}
            {(type === 'assinatura' || (type === 'cartao' && !editingEntry)) && cards.length > 0 && (
              <div>
                <label htmlFor="entry-card" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {type === 'assinatura'
                    ? 'Cobrar em qual cartão? (opcional — sem dupla contagem)'
                    : 'Cartão de crédito'}
                </label>
                <select
                  id="entry-card"
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                >
                  <option value="">
                    {type === 'assinatura'
                      ? 'Débito direto na conta (saída fixa)'
                      : 'Lançar como fatura avulsa (modo simplificado)'}
                  </option>
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (fecha dia {c.closingDay}, vence dia {c.dueDay})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Periodicity selector when editing a subscription */}
            {editingEntry && type === 'assinatura' && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                <label htmlFor="entry-edit-freq" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Periodicidade da assinatura
                </label>
                <select
                  id="entry-edit-freq"
                  value={frequency === 'unica' ? 'mensal' : frequency}
                  onChange={(e) => {
                    setFrequency(e.target.value as RecurrenceFrequency);
                    if (recurrenceMode === 'unica') setRecurrenceMode('continua');
                  }}
                  className="min-h-[40px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
                >
                  {FREQ_OPTIONS.filter((f) => f.value !== 'unica').map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                  Alterações de periodicidade ou cartão aplicam-se ao escolher “Este e os próximos”.
                </p>
              </div>
            )}

            {/* Recurrence controls */}
            {!editingEntry && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                <span className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
                  {type === 'cartao' && cardId ? 'Parcelamento' : 'Repetição'}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRecurrenceMode('unica');
                      setFrequency('unica');
                    }}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                      recurrenceMode === 'unica'
                        ? 'bg-[var(--accent-cta)] text-[var(--text-inverse)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    {type === 'cartao' && cardId ? 'À vista' : 'Única'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRecurrenceMode('fixa');
                      if (frequency === 'unica') setFrequency('mensal');
                    }}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                      recurrenceMode === 'fixa'
                        ? 'bg-[var(--accent-cta)] text-[var(--text-inverse)]'
                        : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    Parcelada
                  </button>
                  {!(type === 'cartao' && cardId) && (
                    <button
                      type="button"
                      onClick={() => {
                        setRecurrenceMode('continua');
                        if (frequency === 'unica') setFrequency('mensal');
                      }}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                        recurrenceMode === 'continua'
                          ? 'bg-[var(--accent-cta)] text-[var(--text-inverse)]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)]'
                      }`}
                    >
                      Contínua
                    </button>
                  )}
                </div>

                {recurrenceMode !== 'unica' && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    {!(type === 'cartao' && cardId) && (
                      <div>
                        <label htmlFor="entry-freq" className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                          Periodicidade
                        </label>
                        <select
                          id="entry-freq"
                          value={frequency}
                          onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                          className="min-h-[38px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                        >
                          {FREQ_OPTIONS.filter((f) => f.value !== 'unica').map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {recurrenceMode === 'fixa' && (
                      <div>
                        <label htmlFor="entry-inst" className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                          Nº de parcelas
                        </label>
                        <input
                          id="entry-inst"
                          type="number"
                          min={2}
                          max={120}
                          value={installments}
                          onChange={(e) => setInstallments(e.target.value)}
                          className="min-h-[38px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs tabular-nums text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Tags picker */}
            {tags.length > 0 && (
              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                  Tags opcionais
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => {
                    const selected = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => handleToggleTag(tag.id)}
                        className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <TagChevronSwatch color={tag.color} className="h-3 w-3.5" />
                        <span>
                          {tag.emoji} {tag.name}
                        </span>
                        {selected && <Check className="h-3 w-3 text-[var(--accent-primary)]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Notes */}
            <div>
              <label htmlFor="entry-notes" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Observações (opcional)
              </label>
              <input
                id="entry-notes"
                type="text"
                placeholder="Detalhes adicionais..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            {error && (
              <p className="rounded-lg bg-[var(--status-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--status-danger-text)]">
                {error}
              </p>
            )}
            </div>

            {/* Pinned Footer Actions */}
            <div className="pb-safe flex shrink-0 items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-3">
              {editingEntry && (
                <button
                  type="button"
                  onClick={handleRequestDelete}
                  aria-label="Excluir lançamento"
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--type-saida)] transition-colors hover:bg-[var(--status-danger-bg)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                className="flex h-[46px] flex-1 items-center justify-center rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)] transition-opacity hover:opacity-90"
              >
                {editingEntry ? 'Salvar alterações' : 'Adicionar lançamento'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
