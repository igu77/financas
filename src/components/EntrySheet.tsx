import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import type {
  CardPurchase,
  CreditCard,
  EntryStatus,
  EntryType,
  ExpandedEntry,
  FinanceEntry,
  RecurrenceFrequency,
  RecurrenceMode,
  TagItem,
} from '../types/finance';
import {
  formatBRL,
  formatDateBR,
  maskCurrencyInput,
  parseBRLInput,
} from '../utils/format';
import { isValidISODate } from '../utils/engine';
import {
  buildSmartSuggestions,
  filterAutocompleteSuggestions,
  formatCompactChipBRL,
  selectFrequentChips,
  type SmartSuggestionPattern,
} from '../utils/smartHelpers';
import { entryTypeToBadgeKind, TagChevronSwatch, TypeBadge } from './TypeBadge';
import { AppSelect, type AppSelectOption } from './AppSelect';
import { AppDatePicker } from './AppDatePicker';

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
  todayStr?: string;
  defaultType?: EntryType;
  editingEntry?: ExpandedEntry | null;
  tags: TagItem[];
  cards: CreditCard[];
  cardMode: 'simplificado' | 'completo';
  historyEntries?: FinanceEntry[];
  historyPurchases?: CardPurchase[];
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
      date?: string;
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
  todayStr,
  defaultType = 'diario',
  editingEntry,
  tags,
  cards,
  cardMode,
  historyEntries = [],
  historyPurchases = [],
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
  const [titleFocused, setTitleFocused] = useState(false);
  const [appliedSuggestionKey, setAppliedSuggestionKey] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const lastInitKeyRef = useRef('');
  const initialDateRef = useRef(defaultDate);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastInitKeyRef.current = '';
      return;
    }

    const initKey = editingEntry
      ? `edit:${editingEntry.instanceId}:${editingEntry.date}:${editingEntry.billingDate ?? ''}`
      : `new:${defaultDate}:${defaultType}`;

    if (wasOpenRef.current && lastInitKeyRef.current === initKey) {
      return;
    }

    wasOpenRef.current = true;
    lastInitKeyRef.current = initKey;

    setError('');
    setPendingAction(null);
    setTitleFocused(false);
    setAppliedSuggestionKey(null);
    if (editingEntry) {
      setType(editingEntry.type);
      const linkedCard = editingEntry.cardId
        ? cards.find((c) => c.id === editingEntry.cardId)
        : undefined;
      let cleanTitle = editingEntry.title;
      if (linkedCard && cleanTitle.endsWith(` (${linkedCard.name})`)) {
        cleanTitle = cleanTitle.slice(0, -(` (${linkedCard.name})`).length);
      } else if (editingEntry.type === 'assinatura' && editingEntry.cardId) {
        cleanTitle = cleanTitle.replace(/\s+\([^)]+\)$/, '');
      }
      setTitle(cleanTitle);
      setAmountStr(maskCurrencyInput(Math.round(Math.abs(editingEntry.amount) * 100).toString()));
      const initialEditDate = isValidISODate(editingEntry.billingDate)
        ? editingEntry.billingDate
        : isValidISODate(editingEntry.date)
          ? editingEntry.date
          : isValidISODate(editingEntry.originalDate)
            ? editingEntry.originalDate
            : defaultDate;
      initialDateRef.current = initialEditDate;
      setDate(initialEditDate);
      setStatus(editingEntry.status);
      setSelectedTagIds([...editingEntry.tagIds]);
      setFrequency(editingEntry.frequency);
      setRecurrenceMode(editingEntry.recurrenceMode);
      setInstallments(String(editingEntry.totalInstallments ?? 2));
      setCardId(editingEntry.cardId ?? '');
      setNotes(editingEntry.notes ?? '');
    } else {
      initialDateRef.current = defaultDate;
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

  const tagsById = useMemo(() => {
    const map = new Map<string, TagItem>();
    for (const t of tags) map.set(t.id, t);
    return map;
  }, [tags]);

  const smartPatterns = useMemo(() => {
    if (!open || editingEntry) return [];
    const validTagIds = new Set(tags.map((t) => t.id));
    return buildSmartSuggestions(historyEntries, historyPurchases, cards, validTagIds);
  }, [open, editingEntry, historyEntries, historyPurchases, cards, tags]);

  const frequentChips = useMemo(
    () => (editingEntry ? [] : selectFrequentChips(smartPatterns, type, 6)),
    [editingEntry, smartPatterns, type]
  );

  const autocompleteSuggestions = useMemo(
    () =>
      editingEntry
        ? []
        : filterAutocompleteSuggestions(smartPatterns, title, appliedSuggestionKey, 4),
    [editingEntry, smartPatterns, title, appliedSuggestionKey]
  );

  const selectedBudgetedTags = useMemo(
    () =>
      tags.filter(
        (t) =>
          selectedTagIds.includes(t.id) &&
          typeof t.monthlyBudget === 'number' &&
          t.monthlyBudget > 0
      ),
    [tags, selectedTagIds]
  );

  if (!open) return null;

  const getTypeLabel = (entryType: EntryType): string =>
    TYPE_OPTIONS.find((opt) => opt.type === entryType)?.label ?? entryType;

  const applyTypeDefaults = (nextType: EntryType, nextCardId?: string) => {
    setType(nextType);
    if (nextType === 'diario') {
      setStatus('pago');
      setFrequency('unica');
      setRecurrenceMode('unica');
    } else if (nextType === 'assinatura') {
      setFrequency('mensal');
      setRecurrenceMode('continua');
    } else {
      setFrequency('unica');
      setRecurrenceMode('unica');
    }
    if (nextCardId) {
      setCardId(nextCardId);
    } else if (nextType === 'cartao' && cards[0]) {
      setCardId(cards[0].id);
    } else {
      setCardId('');
    }
  };

  const handleApplyFrequentChip = (item: SmartSuggestionPattern) => {
    applyTypeDefaults(item.type, item.cardId);
    setTitle(item.title);
    if (item.lastAmount > 0) {
      setAmountStr(maskCurrencyInput(Math.round(item.lastAmount * 100).toString()));
    }
    setSelectedTagIds(item.tagIds);
    setAppliedSuggestionKey(item.key);
    setTitleFocused(false);
    setError('');
  };

  const handleApplyAutocomplete = (item: SmartSuggestionPattern) => {
    applyTypeDefaults(item.type, item.cardId);
    setTitle(item.title);
    if (parseBRLInput(amountStr) <= 0 && item.lastAmount > 0) {
      setAmountStr(maskCurrencyInput(Math.round(item.lastAmount * 100).toString()));
    }
    setSelectedTagIds(item.tagIds);
    setAppliedSuggestionKey(item.key);
    setTitleFocused(false);
    setError('');
  };

  const isRecurringEdit =
    Boolean(editingEntry) &&
    editingEntry!.recurrenceMode !== 'unica' &&
    !editingEntry!.isCardGenerated;

  const cardOptions: AppSelectOption[] = [
    type === 'assinatura'
      ? {
          value: '',
          label: 'Débito direto na conta',
          description: 'Saída fixa no fluxo de caixa',
        }
      : {
          value: '',
          label: 'Fatura avulsa',
          description: 'Modo simplificado',
        },
    ...cards.map((c) => ({
      value: c.id,
      label: c.name,
      description: `Fecha dia ${c.closingDay} · Vence dia ${c.dueDay}`,
      dotColor: c.color,
    })),
  ];

  const periodicityOptions: AppSelectOption[] = FREQ_OPTIONS.filter(
    (f) => f.value !== 'unica'
  ).map((f) => ({
    value: f.value,
    label: f.label,
  }));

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

    const safeDate = isValidISODate(date) ? date : initialDateRef.current;

    if (editingEntry) {
      if (isRecurringEdit) {
        setPendingAction('edit');
        return;
      }
      const dateChanged = safeDate !== initialDateRef.current;
      onSaveEdit('single', editingEntry, {
        title: title.trim(),
        amount: numericAmount,
        date: dateChanged ? safeDate : undefined,
        status,
        tagIds: selectedTagIds,
        notes: notes.trim() || undefined,
        frequency,
        recurrenceMode,
        totalInstallments:
          recurrenceMode === 'fixa' ? Math.max(1, Number.parseInt(installments, 10) || 1) : undefined,
        cardId: editingEntry.type === 'assinatura' ? cardId || undefined : editingEntry.cardId,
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
        purchaseDate: safeDate,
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
      date: safeDate,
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
    const safeDate = isValidISODate(date) ? date : initialDateRef.current;
    const dateChanged = safeDate !== initialDateRef.current;
    onSaveEdit(scope, editingEntry, {
      title: title.trim(),
      amount: numericAmount,
      date: dateChanged ? safeDate : undefined,
      status,
      tagIds: selectedTagIds,
      notes: notes.trim() || undefined,
      frequency,
      recurrenceMode,
      totalInstallments:
        recurrenceMode === 'fixa' ? Math.max(1, Number.parseInt(installments, 10) || 1) : undefined,
      cardId: editingEntry.type === 'assinatura' ? cardId || undefined : editingEntry.cardId,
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

            {/* Frequent / Quick suggestions strip (only when creating a new entry) */}
            {!editingEntry && frequentChips.length > 0 && (
              <div>
                <span className="mb-1.5 block text-[11px] font-medium text-[var(--text-muted)]">
                  Rápidos / Frequentes
                </span>
                <div
                  className="thin-scroll flex items-center gap-1.5 overflow-x-auto pb-1"
                  role="group"
                  aria-label="Lançamentos rápidos e frequentes"
                >
                  {frequentChips.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleApplyFrequentChip(item)}
                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary-soft)]"
                    >
                      <TypeBadge kind={entryTypeToBadgeKind(item.type)} size="xs" />
                      <span className="max-w-[130px] truncate font-semibold">{item.title}</span>
                      <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                        · {formatCompactChipBRL(item.lastAmount)}
                      </span>
                    </button>
                  ))}
                </div>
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

            {/* Description with smart autocomplete */}
            <div className="relative">
              <label htmlFor="entry-title" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Descrição
              </label>
              <input
                id="entry-title"
                type="text"
                autoComplete="off"
                placeholder={
                  type === 'diario'
                    ? 'Ex.: Almoço, café, Uber...'
                    : type === 'entrada'
                      ? 'Ex.: Salário, freela, VA...'
                      : 'Ex.: Aluguel, internet, mercado...'
                }
                value={title}
                onFocus={() => setTitleFocused(true)}
                onBlur={() => setTitleFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && titleFocused && autocompleteSuggestions.length > 0) {
                    e.stopPropagation();
                    setTitleFocused(false);
                  }
                }}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setTitle(nextVal);
                  setTitleFocused(true);
                  if (appliedSuggestionKey && nextVal.trim().toLowerCase() !== appliedSuggestionKey) {
                    setAppliedSuggestionKey(null);
                  }
                }}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
              />

              {!editingEntry && titleFocused && autocompleteSuggestions.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Sugestões de lançamento"
                  onMouseDown={(e) => e.preventDefault()}
                  className="animate-fade-in absolute top-full right-0 left-0 z-20 mt-1 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg"
                >
                  <ul className="divide-y divide-[var(--border-hairline)]">
                    {autocompleteSuggestions.map((s) => {
                      const matchedTags = s.tagIds
                        .map((tid) => tagsById.get(tid))
                        .filter((t): t is TagItem => Boolean(t));
                      return (
                        <li key={s.key}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => handleApplyAutocomplete(s)}
                            className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <TypeBadge kind={entryTypeToBadgeKind(s.type)} size="xs" />
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                                  {s.title}
                                </p>
                                <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                  <span>{getTypeLabel(s.type)}</span>
                                  {matchedTags.length > 0 && (
                                    <span>
                                      {' · '}
                                      {matchedTags.map((t) => `${t.emoji} ${t.name}`).join(', ')}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>
                            <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                              {formatBRL(s.lastAmount)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>

            {/* Date + Status */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="entry-date" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {type === 'cartao' && cardMode === 'completo' && cardId
                    ? 'Data da compra'
                    : type === 'assinatura' && cardId
                      ? 'Data da cobrança'
                      : 'Data'}
                </label>
                <AppDatePicker
                  id="entry-date"
                  value={date}
                  onChange={setDate}
                  todayStr={todayStr}
                  title={
                    type === 'cartao' && cardMode === 'completo' && cardId
                      ? 'Data da compra'
                      : type === 'assinatura' && cardId
                        ? 'Data da cobrança'
                        : 'Data do lançamento'
                  }
                  ariaLabel={
                    type === 'cartao' && cardMode === 'completo' && cardId
                      ? 'Data da compra'
                      : type === 'assinatura' && cardId
                        ? 'Data da cobrança'
                        : 'Data do lançamento'
                  }
                />
                {editingEntry?.billingDate && editingEntry.billingDate !== editingEntry.date && (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    Fatura em {formatDateBR(editingEntry.date)}
                  </p>
                )}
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
                <AppSelect
                  id="entry-card"
                  value={cardId}
                  onChange={setCardId}
                  options={cardOptions}
                  title={type === 'assinatura' ? 'Forma de cobrança' : 'Cartão de crédito'}
                  ariaLabel={type === 'assinatura' ? 'Forma de cobrança' : 'Cartão de crédito'}
                />
              </div>
            )}

            {/* Periodicity selector when editing a subscription */}
            {editingEntry && type === 'assinatura' && (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
                <label htmlFor="entry-edit-freq" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Periodicidade da assinatura
                </label>
                <AppSelect
                  id="entry-edit-freq"
                  value={frequency === 'unica' ? 'mensal' : frequency}
                  onChange={(val) => {
                    setFrequency(val as RecurrenceFrequency);
                    if (recurrenceMode === 'unica') setRecurrenceMode('continua');
                  }}
                  options={periodicityOptions}
                  title="Periodicidade"
                  ariaLabel="Periodicidade da assinatura"
                  compact
                />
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
                        <AppSelect
                          id="entry-freq"
                          value={frequency === 'unica' ? 'mensal' : frequency}
                          onChange={(val) => setFrequency(val as RecurrenceFrequency)}
                          options={periodicityOptions}
                          title="Periodicidade"
                          ariaLabel="Periodicidade"
                          compact
                        />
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
                {selectedBudgetedTags.length > 0 && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-secondary)]">
                    {selectedBudgetedTags.map((tag) => (
                      <span key={tag.id} className="tabular-nums">
                        {tag.emoji} {tag.name} · teto{' '}
                        <strong className="font-semibold text-[var(--text-primary)]">
                          {formatBRL(tag.monthlyBudget!)}/mês
                        </strong>
                      </span>
                    ))}
                  </p>
                )}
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
