import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, CreditCard as CardIcon, Pencil, Plus, Trash2, X } from 'lucide-react';
import type {
  CardMode,
  CardPurchase,
  CreditCard,
  FinanceEntry,
  MonthSummary,
  TagItem,
} from '../../types/finance';
import { formatBRL, formatDateBR, maskCurrencyInput, parseBRLInput } from '../../utils/format';
import { computeCardUsedLimit, isValidISODate } from '../../utils/engine';
import { AppSelect } from '../AppSelect';
import { AppDatePicker } from '../AppDatePicker';
import { TagChevronSwatch } from '../TypeBadge';

interface CardsModuleProps {
  cards: CreditCard[];
  purchases: CardPurchase[];
  entries: FinanceEntry[];
  tags: TagItem[];
  cardMode: CardMode;
  currentMonth: MonthSummary;
  todayStr: string;
  privacy: boolean;
  onBack: () => void;
  onChangeCardMode: (mode: CardMode) => void;
  onAddCard: (card: Omit<CreditCard, 'id'>) => void;
  onUpdateCard: (id: string, patch: Partial<CreditCard>) => void;
  onDeleteCard: (id: string) => void;
  onAddPurchase: (p: Omit<CardPurchase, 'id' | 'createdAt'>) => void;
  onUpdatePurchase: (
    id: string,
    patch: Partial<
      Pick<
        CardPurchase,
        'cardId' | 'title' | 'totalAmount' | 'installments' | 'purchaseDate' | 'tagIds' | 'notes'
      >
    >
  ) => void;
  onDeletePurchase: (id: string) => void;
  initialEditPurchaseId?: string | null;
  onClearInitialEditPurchase?: () => void;
  onEditSubscription?: (entry: FinanceEntry) => void;
}

const CARD_COLORS = ['#7C3AED', '#F97316', '#0EA5E9', '#10B981', '#EC4899', '#1E2022'];

export const CardsModule: React.FC<CardsModuleProps> = ({
  cards,
  purchases,
  entries,
  tags,
  cardMode,
  currentMonth,
  todayStr,
  privacy,
  onBack,
  onChangeCardMode,
  onAddCard,
  onUpdateCard,
  onDeleteCard,
  onAddPurchase,
  onUpdatePurchase,
  onDeletePurchase,
  initialEditPurchaseId,
  onClearInitialEditPurchase,
  onEditSubscription,
}) => {
  const [showCardModal, setShowCardModal] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<CardPurchase | null>(null);

  // Card form
  const [cardName, setCardName] = useState('');
  const [closingDay, setClosingDay] = useState('25');
  const [dueDay, setDueDay] = useState('5');
  const [limitStr, setLimitStr] = useState('5.000,00');
  const [cardColor, setCardColor] = useState(CARD_COLORS[0]);
  const [cardActive, setCardActive] = useState(true);

  // Purchase form
  const [pCardId, setPCardId] = useState(cards[0]?.id ?? '');
  const [pTitle, setPTitle] = useState('');
  const [pAmountStr, setPAmountStr] = useState('');
  const [pInstallments, setPInstallments] = useState('1');
  const [pDate, setPDate] = useState(todayStr);
  const [pTagIds, setPTagIds] = useState<string[]>([]);
  const [pNotes, setPNotes] = useState('');

  const subscriptions = entries.filter((e) => e.type === 'assinatura' && e.cardId);

  const openNewCardModal = () => {
    setEditingCard(null);
    setCardName('');
    setClosingDay('25');
    setDueDay('5');
    setLimitStr('5.000,00');
    setCardColor(CARD_COLORS[0]);
    setCardActive(true);
    setShowCardModal(true);
  };

  const openEditCardModal = (card: CreditCard) => {
    setEditingCard(card);
    setCardName(card.name);
    setClosingDay(String(card.closingDay));
    setDueDay(String(card.dueDay));
    setLimitStr(maskCurrencyInput(Math.round(card.limit * 100).toString()));
    setCardColor(card.color || CARD_COLORS[0]);
    setCardActive(card.active);
    setShowCardModal(true);
  };

  const closeCardModal = () => {
    setShowCardModal(false);
    setEditingCard(null);
  };

  const openNewPurchaseModal = () => {
    setEditingPurchase(null);
    setPCardId(cards[0]?.id ?? '');
    setPTitle('');
    setPAmountStr('');
    setPInstallments('1');
    setPDate(todayStr);
    setPTagIds([]);
    setPNotes('');
    setShowPurchaseModal(true);
  };

  const openEditPurchaseModal = (p: CardPurchase) => {
    setEditingPurchase(p);
    setPCardId(p.cardId || cards[0]?.id || '');
    setPTitle(p.title);
    setPAmountStr(maskCurrencyInput(Math.round(p.totalAmount * 100).toString()));
    setPInstallments(String(p.installments));
    setPDate(isValidISODate(p.purchaseDate) ? p.purchaseDate : todayStr);
    setPTagIds([...p.tagIds]);
    setPNotes(p.notes ?? '');
    setShowPurchaseModal(true);
  };

  const togglePurchaseTag = (tid: string) => {
    setPTagIds((prev) => (prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]));
  };

  const closePurchaseModal = () => {
    setShowPurchaseModal(false);
    setEditingPurchase(null);
  };

  useEffect(() => {
    if (!initialEditPurchaseId) return;
    const found = purchases.find((p) => p.id === initialEditPurchaseId);
    if (found) {
      openEditPurchaseModal(found);
    }
    onClearInitialEditPurchase?.();
  }, [initialEditPurchaseId, purchases, onClearInitialEditPurchase]);

  const handleSaveCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName.trim()) return;
    const payload: Omit<CreditCard, 'id'> = {
      name: cardName.trim(),
      color: cardColor,
      closingDay: Math.max(1, Math.min(28, Number(closingDay) || 25)),
      dueDay: Math.max(1, Math.min(28, Number(dueDay) || 5)),
      limit: Math.max(100, parseBRLInput(limitStr)),
      active: cardActive,
    };
    if (editingCard) {
      onUpdateCard(editingCard.id, payload);
    } else {
      onAddCard(payload);
    }
    setCardName('');
    closeCardModal();
  };

  const handleSavePurchase = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseBRLInput(pAmountStr);
    const resolvedCardId = pCardId || editingPurchase?.cardId || '';
    if (!pTitle.trim() || amount <= 0 || !resolvedCardId) return;
    const safePurchaseDate = isValidISODate(pDate)
      ? pDate
      : editingPurchase && isValidISODate(editingPurchase.purchaseDate)
        ? editingPurchase.purchaseDate
        : todayStr;
    const payload = {
      cardId: resolvedCardId,
      title: pTitle.trim(),
      totalAmount: amount,
      installments: Math.max(1, Math.min(48, Number(pInstallments) || 1)),
      purchaseDate: safePurchaseDate,
      tagIds: pTagIds,
      notes: pNotes.trim() || undefined,
    };
    if (editingPurchase) {
      onUpdatePurchase(editingPurchase.id, payload);
    } else {
      onAddPurchase(payload);
    }
    setPTitle('');
    setPAmountStr('');
    setPInstallments('1');
    setPTagIds([]);
    setPNotes('');
    closePurchaseModal();
  };

  const previewAmount = parseBRLInput(pAmountStr);
  const previewInstallments = Math.max(1, Math.min(48, Number(pInstallments) || 1));

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          menu
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openNewCardModal}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Cartão
          </button>
          {cards.length > 0 && (
            <button
              type="button"
              onClick={openNewPurchaseModal}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-3 text-xs font-semibold text-[var(--text-inverse)] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              Compra
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">Cartões de crédito</h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Compras parceladas e assinaturas debitam automaticamente apenas na data de vencimento da fatura.
          </p>
        </div>

        {/* Mode switch: completo vs simplificado */}
        <div className="flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1 text-xs">
          <button
            type="button"
            onClick={() => onChangeCardMode('completo')}
            className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
              cardMode === 'completo'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Modo completo
          </button>
          <button
            type="button"
            onClick={() => onChangeCardMode('simplificado')}
            className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
              cardMode === 'simplificado'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            Simplificado
          </button>
        </div>
      </div>

      {cardMode === 'simplificado' && (
        <div className="rounded-xl border border-[var(--sim-border)] bg-[var(--sim-bg)] px-4 py-3 text-xs text-[var(--sim-text)]">
          No <strong>Modo simplificado</strong>, apenas faturas lançadas manualmente (tipo “Cartão / Fatura”) entram na projeção, sem dupla contagem com compras individuais.
        </div>
      )}

      {/* Cards Grid */}
      {cards.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-8 text-center">
          <CardIcon className="mx-auto mb-2 h-7 w-7 text-[var(--text-muted)]" />
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            Nenhum cartão cadastrado ainda.
          </p>
          <button
            type="button"
            onClick={openNewCardModal}
            className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-4 text-xs font-semibold text-[var(--text-inverse)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar cartão
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {cards.map((card) => {
          const used = computeCardUsedLimit(card.id, purchases, cards, todayStr);
          const pct = card.limit > 0 ? Math.min(100, Math.round((used / card.limit) * 100)) : 0;
          const invoiceThisMonth = currentMonth.cardTotalsById[card.id] ?? 0;

          return (
            <div
              key={card.id}
              className={`flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 ${
                card.active ? '' : 'opacity-70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ backgroundColor: card.color }}
                  >
                    <CardIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-[15px] font-bold text-[var(--text-primary)]">{card.name}</h2>
                      {!card.active && (
                        <span className="shrink-0 rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                          Inativo
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Fecha dia {card.closingDay} · Vence dia {card.dueDay}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditCardModal(card)}
                    aria-label={`Editar cartão ${card.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCard(card.id)}
                    aria-label={`Remover cartão ${card.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--type-saida)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-end justify-between border-t border-[var(--border-hairline)] pt-3">
                <div>
                  <span className="text-[11px] text-[var(--text-secondary)]">Fatura neste mês</span>
                  <p className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                    {formatBRL(invoiceThisMonth, privacy)}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-[11px] text-[var(--text-secondary)]">Limite comprometido</span>
                  <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatBRL(used, privacy)} / {formatBRL(card.limit, privacy)}
                  </p>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: pct > 85 ? 'var(--type-saida)' : card.color }}
                />
              </div>
              <div className="text-right text-[11px] text-[var(--text-secondary)] tabular-nums">
                {pct}% do limite em aberto · disponível {formatBRL(Math.max(0, card.limit - used), privacy)}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Purchases list */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-hairline)] px-4 py-3">
          <h3 className="text-[13px] font-semibold lowercase text-[var(--text-secondary)]">
            compras cadastradas ({purchases.length})
          </h3>
        </div>
        {purchases.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
            Nenhuma compra parcelada ou à vista registrada.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)]">
            {purchases.map((p) => {
              const card = cards.find((c) => c.id === p.cardId);
              const perInstallment = p.totalAmount / Math.max(1, p.installments);
              return (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[var(--bg-subtle)]/60"
                >
                  <button
                    type="button"
                    onClick={() => openEditPurchaseModal(p)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-semibold text-[var(--text-primary)]">{p.title}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {card?.name ?? 'Cartão'} · {formatDateBR(p.purchaseDate)} ·{' '}
                      {p.installments > 1
                        ? `${p.installments}x de ${formatBRL(perInstallment, privacy)}`
                        : 'à vista'}
                    </p>
                    {p.notes && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">{p.notes}</p>
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="mr-1 text-sm font-bold tabular-nums text-[var(--text-primary)]">
                      {formatBRL(p.totalAmount, privacy)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditPurchaseModal(p)}
                      aria-label={`Editar compra ${p.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePurchase(p.id)}
                      aria-label={`Excluir compra ${p.title}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--type-saida)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Linked subscriptions */}
      {subscriptions.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="border-b border-[var(--border-hairline)] px-4 py-3">
            <h3 className="text-[13px] font-semibold lowercase text-[var(--text-secondary)]">
              assinaturas vinculadas aos cartões (sem dupla contagem)
            </h3>
          </div>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {subscriptions.map((sub) => {
              const card = cards.find((c) => c.id === sub.cardId);
              return (
                <li
                  key={sub.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-[var(--bg-subtle)]/60"
                >
                  {onEditSubscription ? (
                    <button
                      type="button"
                      onClick={() => onEditSubscription(sub)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-semibold text-[var(--text-primary)]">{sub.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {card?.name ?? 'Cartão'} · {sub.frequency}
                      </p>
                    </button>
                  ) : (
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-[var(--text-primary)]">{sub.title}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {card?.name ?? 'Cartão'} · {sub.frequency}
                      </p>
                    </div>
                  )}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                      {formatBRL(sub.amount, privacy)}
                    </span>
                    {onEditSubscription && (
                      <button
                        type="button"
                        onClick={() => onEditSubscription(sub)}
                        aria-label={`Editar assinatura ${sub.title}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Modal: New / Edit Card */}
      {showCardModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4">
          <div className="absolute inset-0" onClick={closeCardModal} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingCard ? 'Editar cartão' : 'Novo cartão de crédito'}
            className="animate-sheet-up relative z-10 w-full max-w-sm rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {editingCard ? 'Editar cartão' : 'Novo cartão de crédito'}
              </h3>
              <button type="button" onClick={closeCardModal} aria-label="Fechar" className="p-1 text-[var(--text-secondary)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCard} className="flex flex-col gap-3">
              <label className="text-xs text-[var(--text-secondary)]">
                Nome do cartão
                <input type="text" value={cardName} onChange={(e) => setCardName(e.target.value)} placeholder="Ex.: Nubank, Itaú..." className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]" required />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-xs text-[var(--text-secondary)]">
                  Dia fechamento
                  <input type="number" min={1} max={28} value={closingDay} onChange={(e) => setClosingDay(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" />
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Dia vencimento
                  <input type="number" min={1} max={28} value={dueDay} onChange={(e) => setDueDay(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" />
                </label>
              </div>
              <label className="text-xs text-[var(--text-secondary)]">
                Limite total (R$)
                <input type="text" inputMode="decimal" value={limitStr} onChange={(e) => setLimitStr(maskCurrencyInput(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" />
              </label>
              <div className="flex gap-2">
                {CARD_COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setCardColor(c)} aria-label={`Cor ${c}`} className={`h-8 w-8 rounded-full border-2 ${cardColor === c ? 'border-[var(--text-primary)] scale-110' : 'border-transparent'}`} style={{ backgroundColor: c }} />
                ))}
              </div>
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                <span>Cartão ativo</span>
                <input
                  type="checkbox"
                  checked={cardActive}
                  onChange={(e) => setCardActive(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
              <button type="submit" className="mt-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]">
                {editingCard ? 'Salvar alterações' : 'Salvar cartão'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: New / Edit Card Purchase */}
      {showPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4">
          <div className="absolute inset-0" onClick={closePurchaseModal} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingPurchase ? 'Editar compra no cartão' : 'Nova compra no cartão'}
            className="animate-sheet-up relative z-10 w-full max-w-sm rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {editingPurchase ? 'Editar compra no cartão' : 'Nova compra no cartão'}
              </h3>
              <button type="button" onClick={closePurchaseModal} aria-label="Fechar" className="p-1 text-[var(--text-secondary)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePurchase} className="flex flex-col gap-3">
              <div>
                <label htmlFor="purchase-card" className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Cartão
                </label>
                <AppSelect
                  id="purchase-card"
                  value={pCardId}
                  onChange={setPCardId}
                  title="Cartão de crédito"
                  ariaLabel="Cartão de crédito"
                  options={cards.map((c) => ({
                    value: c.id,
                    label: c.name,
                    description: `Fecha dia ${c.closingDay} · Vence dia ${c.dueDay}`,
                    dotColor: c.color,
                  }))}
                />
              </div>
              <label className="text-xs text-[var(--text-secondary)]">
                Descrição
                <input type="text" value={pTitle} onChange={(e) => setPTitle(e.target.value)} placeholder="Ex.: Celular, passagem..." className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]" required />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-xs text-[var(--text-secondary)]">
                  Valor total (R$)
                  <input type="text" inputMode="decimal" value={pAmountStr} onChange={(e) => setPAmountStr(maskCurrencyInput(e.target.value))} placeholder="0,00" className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" required />
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Parcelas
                  <input type="number" min={1} max={48} value={pInstallments} onChange={(e) => setPInstallments(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" />
                </label>
              </div>
              {previewInstallments > 1 && previewAmount > 0 && (
                <p className="rounded-lg bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                  Prévia: <strong className="text-[var(--text-primary)]">{previewInstallments}x de {formatBRL(previewAmount / previewInstallments, false)}</strong>
                </p>
              )}
              <div>
                <label htmlFor="purchase-date" className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Data da compra
                </label>
                <AppDatePicker
                  id="purchase-date"
                  value={pDate}
                  onChange={setPDate}
                  todayStr={todayStr}
                  title="Data da compra"
                  ariaLabel="Data da compra"
                  compact
                  className="min-h-[42px]"
                />
              </div>
              <div>
                <span className="mb-1.5 block text-xs text-[var(--text-secondary)]">
                  Tags (opcional)
                </span>
                {tags.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">Nenhuma tag cadastrada ainda.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {tags.map((t) => {
                      const active = pTagIds.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => togglePurchaseTag(t.id)}
                          aria-pressed={active}
                          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          <TagChevronSwatch color={t.color} className="h-3 w-3.5" />
                          <span>{t.name}</span>
                          {active && <Check className="h-3 w-3 text-[var(--accent-primary)]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <label className="text-xs text-[var(--text-secondary)]">
                Observações (opcional)
                <input
                  type="text"
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  placeholder="Loja, comprovante ou detalhe..."
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)]"
                />
              </label>
              <button type="submit" className="mt-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]">
                {editingPurchase ? 'Salvar alterações' : 'Lançar compra'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
