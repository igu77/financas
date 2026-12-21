import React, { useMemo, useState } from 'react';
import { ArrowLeft, CalendarPlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import type { DebtItem, FinanceEntry } from '../../types/finance';
import {
  addMonthsToYM,
  formatBRL,
  getDaysInMonth,
  maskCurrencyInput,
  parseBRLInput,
  parseISODate,
  toISODate,
} from '../../utils/format';
import { simulateDebtAmortization } from '../../utils/engine';

interface DebtsModuleProps {
  debts: DebtItem[];
  todayStr: string;
  privacy: boolean;
  onBack: () => void;
  onAddDebt: (d: Omit<DebtItem, 'id' | 'createdAt'>) => void;
  onUpdateDebt: (
    id: string,
    patch: Partial<
      Pick<
        DebtItem,
        | 'name'
        | 'balance'
        | 'monthlyInterestRate'
        | 'remainingMonths'
        | 'monthlyPayment'
        | 'dueDay'
        | 'system'
        | 'notes'
      >
    >
  ) => void;
  onDeleteDebt: (id: string) => void;
  onAddEntry: (entry: Omit<FinanceEntry, 'id' | 'createdAt'>) => void;
}

function computeNextDueDate(todayStr: string, dueDay: number): string {
  const { year, month, day } = parseISODate(todayStr);
  const clampedDay = Math.max(1, Math.min(28, dueDay || 15));
  const currentMonthDay = Math.min(clampedDay, getDaysInMonth(year, month));
  if (day <= currentMonthDay) {
    return toISODate(year, month, currentMonthDay);
  }
  const next = addMonthsToYM(year, month, 1);
  return toISODate(next.year, next.month, Math.min(clampedDay, getDaysInMonth(next.year, next.month)));
}

export const DebtsModule: React.FC<DebtsModuleProps> = ({
  debts,
  todayStr,
  privacy,
  onBack,
  onAddDebt,
  onUpdateDebt,
  onDeleteDebt,
  onAddEntry,
}) => {
  const [selectedId, setSelectedId] = useState<string>(debts[0]?.id ?? '');
  const [extraMonthly, setExtraMonthly] = useState(300);
  const [lumpSum, setLumpSum] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);

  // Add / Edit debt form
  const [name, setName] = useState('');
  const [balanceStr, setBalanceStr] = useState('');
  const [rate, setRate] = useState('1.5');
  const [months, setMonths] = useState('24');
  const [paymentStr, setPaymentStr] = useState('');
  const [dueDay, setDueDay] = useState('15');
  const [system, setSystem] = useState<'PRICE' | 'SAC'>('PRICE');
  const [notes, setNotes] = useState('');

  const selectedDebt = debts.find((d) => d.id === selectedId) ?? debts[0];
  const maxLumpSum = selectedDebt ? Math.max(1000, Math.round(selectedDebt.balance)) : 1000;
  const effectiveLumpSum = Math.min(lumpSum, maxLumpSum);

  const sim = useMemo(
    () => (selectedDebt ? simulateDebtAmortization(selectedDebt, extraMonthly, effectiveLumpSum) : null),
    [selectedDebt, extraMonthly, effectiveLumpSum]
  );

  // Estimated installment helper in modal
  const estimatedPayment = useMemo(() => {
    const bal = parseBRLInput(balanceStr);
    const n = Math.max(1, Number(months) || 0);
    const r = Math.max(0, Number(rate.replace(',', '.')) || 0) / 100;
    if (bal <= 0 || n <= 0) return 0;
    if (system === 'SAC') {
      return Math.round((bal / n + bal * r) * 100) / 100;
    }
    if (r === 0) return Math.round((bal / n) * 100) / 100;
    const factor = Math.pow(1 + r, n);
    const pmt = (bal * (r * factor)) / (factor - 1);
    return Number.isFinite(pmt) ? Math.round(pmt * 100) / 100 : Math.round((bal / n) * 100) / 100;
  }, [balanceStr, months, rate, system]);

  const openNewDebtModal = () => {
    setEditingDebt(null);
    setName('');
    setBalanceStr('');
    setRate('1.5');
    setMonths('24');
    setPaymentStr('');
    setDueDay('15');
    setSystem('PRICE');
    setNotes('');
    setModalOpen(true);
  };

  const openEditDebtModal = (d: DebtItem) => {
    setEditingDebt(d);
    setName(d.name);
    setBalanceStr(d.balance > 0 ? maskCurrencyInput(Math.round(d.balance * 100).toString()) : '');
    setRate(String(d.monthlyInterestRate));
    setMonths(String(d.remainingMonths));
    setPaymentStr(d.monthlyPayment > 0 ? maskCurrencyInput(Math.round(d.monthlyPayment * 100).toString()) : '');
    setDueDay(String(d.dueDay || 15));
    setSystem(d.system === 'SAC' ? 'SAC' : 'PRICE');
    setNotes(d.notes ?? '');
    setModalOpen(true);
  };

  const closeDebtModal = () => {
    setModalOpen(false);
    setEditingDebt(null);
  };

  const handleSaveDebt = (e: React.FormEvent) => {
    e.preventDefault();
    const balance = parseBRLInput(balanceStr);
    const payment = parseBRLInput(paymentStr);
    if (!name.trim() || balance <= 0) return;

    const remainingMonths = Math.max(1, Number(months) || 12);
    const monthlyInterestRate = Math.max(0, Number(rate.replace(',', '.')) || 0);
    const monthlyPayment = payment > 0 ? payment : estimatedPayment > 0 ? estimatedPayment : balance / remainingMonths;
    const clampedDueDay = Math.max(1, Math.min(28, Number(dueDay) || 15));
    const trimmedNotes = notes.trim() || undefined;

    if (editingDebt) {
      onUpdateDebt(editingDebt.id, {
        name: name.trim(),
        balance,
        monthlyInterestRate,
        remainingMonths,
        monthlyPayment,
        dueDay: clampedDueDay,
        system,
        notes: trimmedNotes,
      });
      setSelectedId(editingDebt.id);
      closeDebtModal();
      return;
    }

    onAddDebt({
      name: name.trim(),
      balance,
      monthlyInterestRate,
      remainingMonths,
      monthlyPayment,
      dueDay: clampedDueDay,
      system,
      notes: trimmedNotes,
    });
    setName('');
    setBalanceStr('');
    setPaymentStr('');
    setDueDay('15');
    setSystem('PRICE');
    setNotes('');
    closeDebtModal();
  };

  const handleProjectInstallments = () => {
    if (!selectedDebt) return;
    const startDate = computeNextDueDate(todayStr, selectedDebt.dueDay || 15);
    onAddEntry({
      type: 'saida',
      title: `Parcela · ${selectedDebt.name}`,
      amount: selectedDebt.monthlyPayment,
      date: startDate,
      status: 'previsto',
      frequency: 'mensal',
      recurrenceMode: 'fixa',
      totalInstallments: selectedDebt.remainingMonths,
      tagIds: [],
    });
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-4 w-4" />
          menu
        </button>
        <button type="button" onClick={openNewDebtModal} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-3.5 text-xs font-semibold text-[var(--text-inverse)]">
          <Plus className="h-3.5 w-3.5" />
          Nova dívida
        </button>
      </div>

      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Dívidas e amortização</h1>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
          Simule aportes extras ou quitação antecipada nos sistemas PRICE ou SAC para calcular juros economizados e meses reduzidos.
        </p>
      </div>

      {debts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-8 text-center">
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            Nenhuma dívida cadastrada.
          </p>
          <button
            type="button"
            onClick={openNewDebtModal}
            className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-4 text-xs font-semibold text-[var(--text-inverse)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Cadastrar dívida
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {debts.map((d) => {
            const active = d.id === selectedDebt?.id;
            const debtSystem = d.system === 'SAC' ? 'SAC' : 'PRICE';
            return (
              <div
                key={d.id}
                role="button"
                tabIndex={0}
                aria-label={`Selecionar dívida ${d.name}`}
                onClick={() => setSelectedId(d.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(d.id);
                  }
                }}
                aria-pressed={active}
                className={`flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-4 text-left transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-[var(--text-primary)]">{d.name}</span>
                    <span className="shrink-0 rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[var(--text-secondary)]">
                      {debtSystem}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditDebtModal(d);
                      }}
                      aria-label={`Editar dívida ${d.name}`}
                      title="Editar dívida"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteDebt(d.id);
                      }}
                      aria-label={`Remover ${d.name}`}
                      title="Remover dívida"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--type-saida)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {formatBRL(d.balance, privacy)}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {d.monthlyInterestRate.toFixed(2).replace('.', ',')}% a.m. · {d.remainingMonths} parcelas de {formatBRL(d.monthlyPayment, privacy)} · vence dia {d.dueDay || 15}
                </p>
                {d.notes && (
                  <p className="truncate text-[11px] text-[var(--text-muted)]">{d.notes}</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {selectedDebt && sim && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Simulador de amortização · {selectedDebt.name}
                </h2>
                <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[var(--text-secondary)]">
                  {selectedDebt.system === 'SAC' ? 'SAC' : 'PRICE'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Vence dia {selectedDebt.dueDay || 15} ·{' '}
                {selectedDebt.system === 'SAC'
                  ? 'Amortização mensal constante (parcelas decrescentes)'
                  : 'Sistema de parcelas fixas'}
              </p>
            </div>

            <button
              type="button"
              onClick={handleProjectInstallments}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Projetar parcelas no caixa
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-xs text-[var(--text-secondary)]">
              Extra mensal (R$): <strong className="tabular-nums text-[var(--text-primary)]">{formatBRL(extraMonthly, privacy)}</strong>
              <input
                type="range"
                min={0}
                max={2000}
                step={50}
                value={extraMonthly}
                onChange={(e) => setExtraMonthly(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--accent-primary)]"
              />
            </label>
            <label className="text-xs text-[var(--text-secondary)]">
              Amortização única hoje (R$): <strong className="tabular-nums text-[var(--text-primary)]">{formatBRL(effectiveLumpSum, privacy)}</strong>
              <input
                type="range"
                min={0}
                max={maxLumpSum}
                step={250}
                value={effectiveLumpSum}
                onChange={(e) => setLumpSum(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--accent-primary)]"
              />
            </label>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl bg-[var(--status-green-bg)] p-3 text-[var(--status-green-text)]">
              <span className="text-[11px] font-medium">Juros economizados</span>
              <p className="mt-0.5 text-lg font-bold tabular-nums">{formatBRL(sim.interestSaved, privacy)}</p>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
              <span className="text-[11px] text-[var(--text-secondary)]">Meses reduzidos</span>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--text-primary)]">{sim.monthsSaved} meses</p>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
              <span className="text-[11px] text-[var(--text-secondary)]">Prazo original</span>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--text-primary)]">{sim.originalMonths}m</p>
            </div>
            <div className="rounded-xl bg-[var(--bg-subtle)] p-3">
              <span className="text-[11px] text-[var(--text-secondary)]">Novo prazo</span>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--type-entrada)]">{sim.newMonths}m</p>
            </div>
          </div>

          <div className="mt-5 h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sim.schedule}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} width={56} />
                <Tooltip
                  formatter={(v) => formatBRL(Number(v ?? 0), privacy)}
                  labelFormatter={(l) => `Mês ${l}`}
                  contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', borderRadius: 12, fontSize: 12 }}
                />
                <Line type="monotone" dataKey="originalBalance" name="Plano original" stroke="var(--text-muted)" strokeWidth={2} dot={false} strokeDasharray="4 4" />
                <Line type="monotone" dataKey="acceleratedBalance" name="Com amortização" stroke="var(--type-entrada)" strokeWidth={2.5} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4">
          <div className="absolute inset-0" onClick={closeDebtModal} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingDebt ? 'Editar dívida' : 'Nova dívida'}
            className="animate-sheet-up relative z-10 max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {editingDebt ? 'Editar dívida' : 'Cadastrar dívida'}
              </h3>
              <button type="button" onClick={closeDebtModal} aria-label="Fechar">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDebt} className="flex flex-col gap-3">
              <input
                type="text"
                aria-label="Nome da dívida"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome (ex.: Financiamento)"
                className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                required
              />

              <div>
                <span className="text-xs text-[var(--text-secondary)]">Sistema de amortização</span>
                <div className="mt-1 grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1">
                  <button
                    type="button"
                    onClick={() => setSystem('PRICE')}
                    aria-pressed={system === 'PRICE'}
                    className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                      system === 'PRICE'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    PRICE (fixa)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSystem('SAC')}
                    aria-pressed={system === 'SAC'}
                    className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                      system === 'SAC'
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    SAC (decrescente)
                  </button>
                </div>
              </div>

              <label className="text-xs text-[var(--text-secondary)]">
                Saldo devedor (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={balanceStr}
                  onChange={(e) => setBalanceStr(maskCurrencyInput(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                  required
                />
              </label>

              <div className="grid grid-cols-3 gap-2">
                <label className="text-xs text-[var(--text-secondary)]">
                  Juros (% a.m.)
                  <input
                    type="text"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Meses
                  <input
                    type="number"
                    min={1}
                    max={360}
                    value={months}
                    onChange={(e) => setMonths(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm tabular-nums text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-xs text-[var(--text-secondary)]">
                  Dia vencimento
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm tabular-nums text-[var(--text-primary)]"
                  />
                </label>
              </div>

              <label className="text-xs text-[var(--text-secondary)]">
                {system === 'SAC' ? '1ª parcela atual (R$)' : 'Parcela atual (R$)'}
                <input
                  type="text"
                  inputMode="decimal"
                  value={paymentStr}
                  onChange={(e) => setPaymentStr(maskCurrencyInput(e.target.value))}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>

              {estimatedPayment > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-[11px]">
                  <span className="text-[var(--text-secondary)]">
                    {system === 'SAC' ? '1ª parcela estimada (SAC): ' : 'Parcela estimada (PRICE): '}
                    <strong className="tabular-nums text-[var(--text-primary)]">
                      {formatBRL(estimatedPayment, false)}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPaymentStr(maskCurrencyInput(Math.round(estimatedPayment * 100).toString()))
                    }
                    className="shrink-0 font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    Usar valor estimado
                  </button>
                </div>
              )}

              <label className="text-xs text-[var(--text-secondary)]">
                Observações (opcional)
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: Banco, contrato, taxa CET..."
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                />
              </label>
              <button
                type="submit"
                className="mt-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]"
              >
                {editingDebt ? 'Salvar alterações' : 'Salvar'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
