import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, CreditCard as CardIcon, Minus, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CardPurchase,
  CreditCard,
  FinanceEntry,
  FinanceState,
  RecurrenceMode,
  TagItem,
  WhatIfScenario,
} from '../../types/finance';
import {
  formatBRL,
  formatDateBR,
  formatMonthShort,
  generateId,
  maskCurrencyInput,
  parseBRLInput,
  parseISODate,
} from '../../utils/format';
import { computeMonthRange, tierLabel } from '../../utils/engine';
import { getTierCellStyle } from '../TypeBadge';

interface WhatIfModuleProps {
  realState: FinanceState;
  scenarios: WhatIfScenario[];
  cards: CreditCard[];
  tags: TagItem[];
  todayStr: string;
  privacy: boolean;
  onBack: () => void;
  onSaveScenario: (s: Omit<WhatIfScenario, 'id' | 'createdAt'>) => void;
  onDeleteScenario: (id: string) => void;
  onApplyScenario: (s: WhatIfScenario) => void;
}

const ENTRY_TYPE_LABELS: Record<'saida' | 'entrada' | 'economia', string> = {
  saida: 'Saída',
  entrada: 'Entrada',
  economia: 'Economia',
};

export const WhatIfModule: React.FC<WhatIfModuleProps> = ({
  realState,
  scenarios,
  cards,
  tags,
  todayStr,
  privacy,
  onBack,
  onSaveScenario,
  onDeleteScenario,
  onApplyScenario,
}) => {
  const [activeId, setActiveId] = useState<string>(scenarios[0]?.id ?? '');
  const prevScenarioCountRef = useRef(scenarios.length);

  // Auto-select newly saved scenario
  useEffect(() => {
    if (scenarios.length > prevScenarioCountRef.current) {
      const latest = scenarios[scenarios.length - 1];
      if (latest) setActiveId(latest.id);
    }
    prevScenarioCountRef.current = scenarios.length;
  }, [scenarios]);

  // Scenario metadata
  const [scenarioName, setScenarioName] = useState('');
  const [scenarioDesc, setScenarioDesc] = useState('');

  // Queued items
  const [draftEntries, setDraftEntries] = useState<FinanceEntry[]>([]);
  const [draftPurchases, setDraftPurchases] = useState<CardPurchase[]>([]);

  // Entry builder sub-form
  const [entryType, setEntryType] = useState<'saida' | 'entrada' | 'economia'>('saida');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryAmountStr, setEntryAmountStr] = useState('');
  const [entryRecurrence, setEntryRecurrence] = useState<RecurrenceMode>('fixa');
  const [entryInstallments, setEntryInstallments] = useState('12');
  const [entryStartDate, setEntryStartDate] = useState(todayStr);
  const [entryTagId, setEntryTagId] = useState('');

  // Card purchase builder sub-form
  const [purchaseCardId, setPurchaseCardId] = useState(cards[0]?.id ?? '');
  const [purchaseTitle, setPurchaseTitle] = useState('');
  const [purchaseAmountStr, setPurchaseAmountStr] = useState('');
  const [purchaseInstallments, setPurchaseInstallments] = useState('6');
  const [purchaseDate, setPurchaseDate] = useState(todayStr);
  const [purchaseTagId, setPurchaseTagId] = useState('');

  // Keep purchaseCardId valid if cards list changes
  useEffect(() => {
    if (cards.length > 0 && !cards.some((c) => c.id === purchaseCardId)) {
      setPurchaseCardId(cards[0].id);
    }
  }, [cards, purchaseCardId]);

  // Monthly daily estimate delta
  const [dailyDeltaSign, setDailyDeltaSign] = useState<1 | -1>(-1);
  const [dailyDeltaStr, setDailyDeltaStr] = useState('');

  const parsedDailyDeltaAbs = parseBRLInput(dailyDeltaStr);
  const signedDailyDelta =
    parsedDailyDeltaAbs > 0 ? Math.round(dailyDeltaSign * parsedDailyDeltaAbs * 100) / 100 : 0;
  const currentMonthlyDaily = realState.settings.monthlyDailyEstimate;
  const projectedMonthlyDaily = Math.max(0, Math.round((currentMonthlyDaily + signedDailyDelta) * 100) / 100);

  const activeScenario = scenarios.find((s) => s.id === activeId) ?? scenarios[0];

  const { year: startYear, month: startMonth } = parseISODate(todayStr);

  const realProjection = useMemo(
    () => computeMonthRange(realState, startYear, startMonth, 12, todayStr),
    [realState, startYear, startMonth, todayStr]
  );

  const simProjection = useMemo(() => {
    if (!activeScenario) return realProjection;
    const simulatedState: FinanceState = {
      ...realState,
      entries: [...realState.entries, ...activeScenario.entries],
      cardPurchases: [...realState.cardPurchases, ...activeScenario.cardPurchases],
      settings: {
        ...realState.settings,
        monthlyDailyEstimate: Math.max(
          0,
          realState.settings.monthlyDailyEstimate + activeScenario.monthlyDailyEstimateDelta
        ),
      },
    };
    return computeMonthRange(simulatedState, startYear, startMonth, 12, todayStr);
  }, [activeScenario, realState, startYear, startMonth, todayStr, realProjection]);

  const chartData = useMemo(
    () =>
      realProjection.map((m, i) => ({
        name: formatMonthShort(m.year, m.month),
        Real: m.closingBalance,
        Simulado: simProjection[i]?.closingBalance ?? m.closingBalance,
      })),
    [realProjection, simProjection]
  );

  const handleAddDraftEntry = () => {
    const val = parseBRLInput(entryAmountStr);
    if (!entryTitle.trim() || val <= 0) return;
    const inst = Math.max(2, Math.min(120, Number(entryInstallments) || 2));
    const newEntry: FinanceEntry = {
      id: generateId('sim'),
      type: entryType,
      title: `[E se?] ${entryTitle.trim()}`,
      amount: val,
      date: entryStartDate || todayStr,
      status: 'previsto',
      tagIds: entryTagId ? [entryTagId] : [],
      createdAt: todayStr,
      frequency: entryRecurrence === 'unica' ? 'unica' : 'mensal',
      recurrenceMode: entryRecurrence,
      totalInstallments: entryRecurrence === 'fixa' ? inst : undefined,
    };
    setDraftEntries((prev) => [...prev, newEntry]);
    setEntryTitle('');
    setEntryAmountStr('');
    setEntryTagId('');
  };

  const handleAddDraftPurchase = () => {
    const val = parseBRLInput(purchaseAmountStr);
    const cardId = purchaseCardId || cards[0]?.id;
    if (!cardId || !purchaseTitle.trim() || val <= 0) return;
    const inst = Math.max(1, Math.min(48, Number(purchaseInstallments) || 1));
    const newPurchase: CardPurchase = {
      id: generateId('simcp'),
      cardId,
      title: purchaseTitle.trim(),
      totalAmount: val,
      installments: inst,
      purchaseDate: purchaseDate || todayStr,
      tagIds: purchaseTagId ? [purchaseTagId] : [],
      createdAt: todayStr,
    };
    setDraftPurchases((prev) => [...prev, newPurchase]);
    setPurchaseTitle('');
    setPurchaseAmountStr('');
    setPurchaseTagId('');
  };

  const canSaveScenario =
    scenarioName.trim().length > 0 &&
    (draftEntries.length > 0 || draftPurchases.length > 0 || signedDailyDelta !== 0);

  const handleSaveScenario = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveScenario) return;

    const autoParts: string[] = [];
    if (draftEntries.length > 0) {
      autoParts.push(
        draftEntries.length === 1
          ? '1 lançamento'
          : `${draftEntries.length} lançamentos`
      );
    }
    if (draftPurchases.length > 0) {
      autoParts.push(
        draftPurchases.length === 1
          ? '1 compra no cartão'
          : `${draftPurchases.length} compras no cartão`
      );
    }
    if (signedDailyDelta !== 0) {
      autoParts.push(
        `diários ${signedDailyDelta > 0 ? '+' : '−'}${formatBRL(Math.abs(signedDailyDelta), false)}/mês`
      );
    }

    onSaveScenario({
      name: scenarioName.trim(),
      description: scenarioDesc.trim() || autoParts.join(' · '),
      entries: draftEntries,
      cardPurchases: draftPurchases,
      monthlyDailyEstimateDelta: signedDailyDelta,
    });

    setScenarioName('');
    setScenarioDesc('');
    setDraftEntries([]);
    setDraftPurchases([]);
    setDailyDeltaStr('');
  };

  const formatEntryRecurrence = (e: FinanceEntry) => {
    if (e.recurrenceMode === 'unica') return 'única';
    if (e.recurrenceMode === 'fixa') return `${e.totalInstallments ?? 1}x`;
    return 'contínua';
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <button type="button" onClick={onBack} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4" />
        menu
      </button>

      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Simulador paralelo (“E se?”)</h1>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Ambiente isolado dos seus dados reais. Combine lançamentos, compras no cartão e ajustes nos diários antes de aplicar.
        </p>
      </div>

      {/* Complete scenario builder */}
      <form
        onSubmit={handleSaveScenario}
        className="flex flex-col gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
      >
        {/* 1. Scenario Name & Description */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label className="text-xs text-[var(--text-secondary)]">
            Nome do cenário
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Ex.: Trocar de carro, nova renda, viagem..."
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              required
            />
          </label>
          <label className="text-xs text-[var(--text-secondary)]">
            Descrição (opcional)
            <input
              type="text"
              value={scenarioDesc}
              onChange={(e) => setScenarioDesc(e.target.value)}
              placeholder="Resumo automático se ficar em branco"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
            />
          </label>
        </div>

        {/* 2. Scenario Entries Builder */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-primary)]">
              Lançamentos do cenário ({draftEntries.length})
            </span>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Saídas, entradas ou economias
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <select
              aria-label="Tipo do lançamento simulado"
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as 'saida' | 'entrada' | 'economia')}
              className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] sm:col-span-2"
            >
              <option value="saida">Saída</option>
              <option value="entrada">Entrada</option>
              <option value="economia">Economia</option>
            </select>
            <input
              type="text"
              aria-label="Título do lançamento simulado"
              value={entryTitle}
              onChange={(e) => setEntryTitle(e.target.value)}
              placeholder="Descrição do lançamento"
              className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] sm:col-span-3"
            />
            <input
              type="text"
              inputMode="decimal"
              aria-label="Valor do lançamento simulado"
              value={entryAmountStr}
              onChange={(e) => setEntryAmountStr(maskCurrencyInput(e.target.value))}
              placeholder="R$ 0,00"
              className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs tabular-nums text-[var(--text-primary)] sm:col-span-2"
            />
            <select
              aria-label="Recorrência do lançamento simulado"
              value={entryRecurrence}
              onChange={(e) => setEntryRecurrence(e.target.value as RecurrenceMode)}
              className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] sm:col-span-2"
            >
              <option value="unica">Única</option>
              <option value="fixa">Parcelada (fixa)</option>
              <option value="continua">Contínua (mensal)</option>
            </select>
            {entryRecurrence === 'fixa' && (
              <input
                type="number"
                min={2}
                max={120}
                aria-label="Parcelas do lançamento simulado"
                value={entryInstallments}
                onChange={(e) => setEntryInstallments(e.target.value)}
                placeholder="Parcelas"
                className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs tabular-nums text-[var(--text-primary)] sm:col-span-1"
              />
            )}
            <input
              type="date"
              aria-label="Data de início do lançamento simulado"
              value={entryStartDate}
              onChange={(e) => setEntryStartDate(e.target.value)}
              className={`min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums text-[var(--text-primary)] ${
                entryRecurrence === 'fixa' ? 'sm:col-span-2' : 'sm:col-span-3'
              }`}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            {tags.length > 0 ? (
              <select
                aria-label="Tag do lançamento simulado"
                value={entryTagId}
                onChange={(e) => setEntryTagId(e.target.value)}
                className="min-h-[36px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-secondary)]"
              >
                <option value="">Sem tag</option>
                {tags.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.emoji} {t.name}
                  </option>
                ))}
              </select>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={handleAddDraftEntry}
              disabled={!entryTitle.trim() || parseBRLInput(entryAmountStr) <= 0}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar lançamento
            </button>
          </div>

          {draftEntries.length > 0 && (
            <ul className="mt-2.5 flex flex-col gap-1.5">
              {draftEntries.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {ENTRY_TYPE_LABELS[item.type as 'saida' | 'entrada' | 'economia'] ?? item.type}:{' '}
                      {item.title.replace(/^\[E se\?\]\s*/i, '')}
                    </span>
                    <span className="ml-2 text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {formatBRL(item.amount, false)} · {formatEntryRecurrence(item)} · a partir de {formatDateBR(item.date)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDraftEntries((prev) => prev.filter((e) => e.id !== item.id))}
                    aria-label={`Remover lançamento ${item.title.replace(/^\[E se\?\]\s*/i, '')}`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--type-saida)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 3. Simulated Card Purchases Builder (only when cards exist) */}
        {cards.length > 0 && (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                <CardIcon className="h-3.5 w-3.5 text-[var(--type-cartao)]" />
                Compras no cartão ({draftPurchases.length})
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Parcelas aplicadas no vencimento da fatura
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <select
                aria-label="Cartão da compra simulada"
                value={purchaseCardId}
                onChange={(e) => setPurchaseCardId(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] sm:col-span-3"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="Descrição da compra simulada"
                value={purchaseTitle}
                onChange={(e) => setPurchaseTitle(e.target.value)}
                placeholder="Ex.: Notebook, passagem..."
                className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] sm:col-span-3"
              />
              <input
                type="text"
                inputMode="decimal"
                aria-label="Valor total da compra simulada"
                value={purchaseAmountStr}
                onChange={(e) => setPurchaseAmountStr(maskCurrencyInput(e.target.value))}
                placeholder="Valor total"
                className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs tabular-nums text-[var(--text-primary)] sm:col-span-2"
              />
              <input
                type="number"
                min={1}
                max={48}
                aria-label="Parcelas da compra simulada"
                value={purchaseInstallments}
                onChange={(e) => setPurchaseInstallments(e.target.value)}
                placeholder="Parcelas"
                className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs tabular-nums text-[var(--text-primary)] sm:col-span-2"
              />
              <input
                type="date"
                aria-label="Data da compra simulada"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums text-[var(--text-primary)] sm:col-span-2"
              />
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              {tags.length > 0 ? (
                <select
                  aria-label="Tag da compra simulada"
                  value={purchaseTagId}
                  onChange={(e) => setPurchaseTagId(e.target.value)}
                  className="min-h-[36px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-secondary)]"
                >
                  <option value="">Sem tag</option>
                  {tags.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.emoji} {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={handleAddDraftPurchase}
                disabled={!purchaseTitle.trim() || parseBRLInput(purchaseAmountStr) <= 0}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar compra
              </button>
            </div>

            {draftPurchases.length > 0 && (
              <ul className="mt-2.5 flex flex-col gap-1.5">
                {draftPurchases.map((p) => {
                  const card = cards.find((c) => c.id === p.cardId);
                  return (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--text-primary)]">{p.title}</span>
                        <span className="ml-2 text-[11px] tabular-nums text-[var(--text-secondary)]">
                          {card?.name ?? 'Cartão'} · {p.installments}x de {formatBRL(p.totalAmount / p.installments, false)} ({formatBRL(p.totalAmount, false)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftPurchases((prev) => prev.filter((item) => item.id !== p.id))}
                        aria-label={`Remover compra ${p.title}`}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--type-saida)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* 4. Monthly Daily Estimate Delta */}
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--type-diario)]" />
              Ajuste na previsão mensal de Diários (opcional)
            </span>
            <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
              De <strong className="text-[var(--text-primary)]">{formatBRL(currentMonthlyDaily, privacy)}</strong> para{' '}
              <strong className="text-[var(--text-primary)]">{formatBRL(projectedMonthlyDaily, privacy)}</strong>/mês
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setDailyDeltaSign(-1)}
                aria-pressed={dailyDeltaSign === -1}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  dailyDeltaSign === -1
                    ? 'bg-[var(--status-green-bg)] text-[var(--status-green-text)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Minus className="h-3 w-3" />
                Reduzir
              </button>
              <button
                type="button"
                onClick={() => setDailyDeltaSign(1)}
                aria-pressed={dailyDeltaSign === 1}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  dailyDeltaSign === 1
                    ? 'bg-[var(--status-danger-bg)] text-[var(--type-saida)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Plus className="h-3 w-3" />
                Aumentar
              </button>
            </div>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Valor de ajuste mensal de diários"
              value={dailyDeltaStr}
              onChange={(e) => setDailyDeltaStr(maskCurrencyInput(e.target.value))}
              placeholder="R$ 0,00 / mês"
              className="min-h-[40px] w-44 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs tabular-nums text-[var(--text-primary)]"
            />
          </div>
        </div>

        {/* Submit Scenario */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-[var(--text-secondary)]">
            {canSaveScenario
              ? 'Pronto para simular e comparar com sua projeção real.'
              : 'Dê um nome e inclua ao menos 1 lançamento, compra no cartão ou ajuste de diários.'}
          </span>
          <button
            type="submit"
            disabled={!canSaveScenario}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-4 text-xs font-semibold text-[var(--text-inverse)] hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            Salvar cenário
          </button>
        </div>
      </form>

      {/* Scenarios list */}
      {scenarios.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-6 text-center text-sm text-[var(--text-secondary)]">
          Nenhum cenário criado ainda. Monte um cenário acima para comparar com sua projeção real.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {scenarios.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setActiveId(s.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                s.id === activeScenario?.id
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {activeScenario && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">{activeScenario.name}</h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{activeScenario.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDeleteScenario(activeScenario.id)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border-strong)] px-3 text-xs font-semibold text-[var(--type-saida)] hover:bg-[var(--status-danger-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Descartar
              </button>
              <button
                type="button"
                onClick={() => onApplyScenario(activeScenario)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[var(--type-entrada)] px-3 text-xs font-semibold text-white hover:opacity-90"
              >
                <Check className="h-3.5 w-3.5" />
                Aplicar aos dados reais
              </button>
            </div>
          </div>

          {/* Compact summary of all items included in the active scenario */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {activeScenario.entries.map((entry) => (
              <span
                key={entry.id}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] tabular-nums"
              >
                <span className="font-bold text-[var(--text-secondary)]">
                  {ENTRY_TYPE_LABELS[entry.type as 'saida' | 'entrada' | 'economia'] ?? entry.type}:
                </span>
                <span>{entry.title.replace(/^\[E se\?\]\s*/i, '')}</span>
                <span className="text-[var(--text-secondary)]">
                  · {formatBRL(entry.amount, privacy)} ({formatEntryRecurrence(entry)})
                </span>
              </span>
            ))}
            {activeScenario.cardPurchases.map((p) => {
              const card = cards.find((c) => c.id === p.cardId);
              return (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] tabular-nums"
                >
                  <CardIcon className="h-3 w-3 text-[var(--type-cartao)]" />
                  <span>{p.title}</span>
                  <span className="text-[var(--text-secondary)]">
                    · {card?.name ?? 'Cartão'} {p.installments}x ({formatBRL(p.totalAmount, privacy)})
                  </span>
                </span>
              );
            })}
            {activeScenario.monthlyDailyEstimateDelta !== 0 && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] tabular-nums">
                <SlidersHorizontal className="h-3 w-3 text-[var(--type-diario)]" />
                <span>
                  Diários:{' '}
                  {activeScenario.monthlyDailyEstimateDelta > 0 ? '+' : '−'}
                  {formatBRL(Math.abs(activeScenario.monthlyDailyEstimateDelta), privacy)}/mês
                </span>
              </span>
            )}
          </div>

          <div className="mt-4 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} width={58} />
                <ReferenceLine y={0} stroke="var(--status-danger)" strokeDasharray="4 4" />
                <Tooltip
                  formatter={(v) => formatBRL(Number(v ?? 0), privacy)}
                  contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: 12, fontSize: 12 }}
                />
                <Line type="monotone" dataKey="Real" stroke="var(--type-entrada)" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="Simulado" stroke="var(--accent-primary)" strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Traffic light impact comparison */}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {simProjection.slice(0, 6).map((m) => (
              <div
                key={m.key}
                className="rounded-xl p-2.5 text-left"
                style={getTierCellStyle(m.closingTier)}
              >
                <div className="text-[10px] font-semibold lowercase opacity-80">{formatMonthShort(m.year, m.month)}</div>
                <div className="mt-0.5 text-[12px] font-bold tabular-nums">{formatBRL(m.closingBalance, privacy)}</div>
                <div className="text-[9px] opacity-75">{tierLabel(m.closingTier)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
