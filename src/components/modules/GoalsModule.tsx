import React, { useState } from 'react';
import { ArrowLeft, Minus, Pencil, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import type { FinanceEntry, GoalItem } from '../../types/finance';
import { formatBRL, formatDateBR, maskCurrencyInput, parseBRLInput } from '../../utils/format';
import { AppSelect } from '../AppSelect';
import { AppDatePicker } from '../AppDatePicker';

const GOAL_COLORS = ['#2563EB', '#10B981', '#F97316', '#7C3AED', '#EC4899', '#0EA5E9'];

interface GoalsModuleProps {
  goals: GoalItem[];
  monthlyCostOfLiving: number;
  emergencyFundMonths: number;
  todayStr: string;
  privacy: boolean;
  onBack: () => void;
  onUpdateEmergencyMonths: (months: number) => void;
  onAddGoal: (g: Omit<GoalItem, 'id' | 'createdAt'>) => void;
  onUpdateGoal: (id: string, patch: Partial<GoalItem>) => void;
  onDeleteGoal: (id: string) => void;
  onAddEntry: (entry: Omit<FinanceEntry, 'id' | 'createdAt'>) => void;
}

export const GoalsModule: React.FC<GoalsModuleProps> = ({
  goals,
  monthlyCostOfLiving,
  emergencyFundMonths,
  todayStr,
  privacy,
  onBack,
  onUpdateEmergencyMonths,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onAddEntry,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalItem | null>(null);

  // Movement (Aporte / Resgate) modal
  const [movementGoal, setMovementGoal] = useState<GoalItem | null>(null);
  const [movementMode, setMovementMode] = useState<'aporte' | 'resgate'>('aporte');
  const [movementAmountStr, setMovementAmountStr] = useState('');
  const [movementDate, setMovementDate] = useState(todayStr);
  const [syncCashFlow, setSyncCashFlow] = useState(false);

  // Create / Edit goal form
  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🎯');
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [targetStr, setTargetStr] = useState('');
  const [currentStr, setCurrentStr] = useState('');
  const [targetDate, setTargetDate] = useState('2027-12-01');
  const [isEmergencyFund, setIsEmergencyFund] = useState(false);

  const computedEmergencyTarget = Math.max(0, Math.round(monthlyCostOfLiving * emergencyFundMonths * 100) / 100);
  const totalSaved = goals.reduce((acc, g) => acc + g.currentAmount, 0);

  const openNewGoalModal = () => {
    setEditingGoal(null);
    setTitle('');
    setEmoji('🎯');
    setColor(GOAL_COLORS[0]);
    setTargetStr('');
    setCurrentStr('');
    setTargetDate('2027-12-01');
    setIsEmergencyFund(false);
    setModalOpen(true);
  };

  const openEditGoalModal = (g: GoalItem) => {
    setEditingGoal(g);
    setTitle(g.title);
    setEmoji(g.emoji || '🎯');
    setColor(g.color || GOAL_COLORS[0]);
    setTargetStr(g.targetAmount > 0 ? maskCurrencyInput(Math.round(g.targetAmount * 100).toString()) : '');
    setCurrentStr(g.currentAmount > 0 ? maskCurrencyInput(Math.round(g.currentAmount * 100).toString()) : '');
    setTargetDate(g.targetDate ?? '');
    setIsEmergencyFund(Boolean(g.isEmergencyFund));
    setModalOpen(true);
  };

  const closeGoalModal = () => {
    setModalOpen(false);
    setEditingGoal(null);
  };

  const openMovementModal = (g: GoalItem, mode: 'aporte' | 'resgate') => {
    setMovementGoal(g);
    setMovementMode(mode);
    setMovementAmountStr('');
    setMovementDate(todayStr);
    setSyncCashFlow(false);
  };

  const closeMovementModal = () => {
    setMovementGoal(null);
    setMovementAmountStr('');
    setSyncCashFlow(false);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const currentAmount = parseBRLInput(currentStr);
    const manualTarget = parseBRLInput(targetStr);

    if (!isEmergencyFund && manualTarget <= 0) return;

    const effectiveTargetAmount = isEmergencyFund ? computedEmergencyTarget : manualTarget;

    if (editingGoal) {
      onUpdateGoal(editingGoal.id, {
        title: title.trim(),
        emoji: emoji.trim() || '🎯',
        color,
        currentAmount,
        targetAmount: effectiveTargetAmount,
        targetDate: targetDate || undefined,
        isEmergencyFund,
      });
      closeGoalModal();
      return;
    }

    onAddGoal({
      title: title.trim(),
      emoji: emoji.trim() || '🎯',
      color,
      currentAmount,
      targetAmount: effectiveTargetAmount,
      targetDate: targetDate || undefined,
      isEmergencyFund,
    });
    setTitle('');
    setTargetStr('');
    setCurrentStr('');
    setIsEmergencyFund(false);
    closeGoalModal();
  };

  const handleConfirmMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementGoal) return;
    const rawVal = parseBRLInput(movementAmountStr);
    if (rawVal <= 0) return;

    if (movementMode === 'aporte') {
      const nextAmount = Math.round((movementGoal.currentAmount + rawVal) * 100) / 100;
      onUpdateGoal(movementGoal.id, { currentAmount: nextAmount });
      if (syncCashFlow) {
        onAddEntry({
          type: 'economia',
          title: `Aporte: ${movementGoal.title}`,
          amount: rawVal,
          date: movementDate || todayStr,
          status: 'pago',
          frequency: 'unica',
          recurrenceMode: 'unica',
          tagIds: [],
        });
      }
      closeMovementModal();
      return;
    }

    const actualWithdraw = Math.min(rawVal, movementGoal.currentAmount);
    if (actualWithdraw <= 0) return;
    const nextAmount = Math.max(0, Math.round((movementGoal.currentAmount - actualWithdraw) * 100) / 100);
    onUpdateGoal(movementGoal.id, { currentAmount: nextAmount });
    if (syncCashFlow) {
      onAddEntry({
        type: 'entrada',
        title: `Resgate: ${movementGoal.title}`,
        amount: actualWithdraw,
        date: movementDate || todayStr,
        status: 'pago',
        frequency: 'unica',
        recurrenceMode: 'unica',
        tagIds: [],
      });
    }
    closeMovementModal();
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          menu
        </button>

        <button
          type="button"
          onClick={openNewGoalModal}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-3.5 text-xs font-semibold text-[var(--text-inverse)]"
        >
          <Plus className="h-3.5 w-3.5" />
          Nova meta
        </button>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">Metas e reserva de emergência</h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Patrimônio separado do saldo livre: <strong className="tabular-nums text-[var(--text-primary)]">{formatBRL(totalSaved, privacy)}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-secondary)]">
          <label htmlFor="emergency-fund-months">Reserva ideal:</label>
          <div className="w-[116px]">
            <AppSelect
              id="emergency-fund-months"
              value={String(emergencyFundMonths)}
              onChange={(val) => onUpdateEmergencyMonths(Number(val))}
              compact
              title="Meses de reserva ideal"
              ariaLabel="Meses de reserva ideal"
              options={[3, 6, 9, 12].map((m) => ({
                value: String(m),
                label: `${m} meses`,
                description:
                  monthlyCostOfLiving > 0
                    ? `${m} × custo de vida · ${formatBRL(monthlyCostOfLiving * m, privacy)}`
                    : `${m} × custo de vida`,
              }))}
            />
          </div>
          <span>de custo de vida</span>
        </div>
      </div>

      {goals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-8 text-center">
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            Nenhuma meta cadastrada ainda.
          </p>
          <button
            type="button"
            onClick={openNewGoalModal}
            className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-4 text-xs font-semibold text-[var(--text-inverse)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Criar primeira meta
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {goals.map((g) => {
            const effectiveTarget = g.isEmergencyFund ? computedEmergencyTarget : g.targetAmount;
            const pct = effectiveTarget > 0 ? Math.min(100, (g.currentAmount / effectiveTarget) * 100) : 0;
            const remaining = Math.max(0, effectiveTarget - g.currentAmount);

            return (
              <div
                key={g.id}
                className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-xl">
                      {g.emoji}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="truncate text-[15px] font-bold text-[var(--text-primary)]">{g.title}</h2>
                        {g.isEmergencyFund && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--status-green-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--status-green-text)]">
                            <ShieldCheck className="h-3 w-3" />
                            Reserva
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {g.isEmergencyFund
                          ? `Baseado em ${emergencyFundMonths}× custo de vida (${formatBRL(monthlyCostOfLiving, privacy)}/mês)`
                          : g.targetDate
                            ? `Alvo: ${formatDateBR(g.targetDate)}`
                            : 'Sem prazo fixo'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditGoalModal(g)}
                      aria-label={`Editar meta ${g.title}`}
                      title="Editar meta"
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(g.id)}
                      aria-label={`Excluir meta ${g.title}`}
                      title="Excluir meta"
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--type-saida)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                    {formatBRL(g.currentAmount, privacy)}
                  </span>
                  <span className="text-xs tabular-nums text-[var(--text-secondary)]">
                    de {formatBRL(effectiveTarget, privacy)} ({pct.toFixed(1).replace('.', ',')}%)
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: g.color }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                    {remaining > 0 ? `Faltam ${formatBRL(remaining, privacy)}` : 'Objetivo alcançado!'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={g.currentAmount <= 0}
                      onClick={() => openMovementModal(g, 'resgate')}
                      aria-label={`Resgatar de ${g.title}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-3 w-3" />
                      Resgatar
                    </button>
                    <button
                      type="button"
                      onClick={() => openMovementModal(g, 'aporte')}
                      aria-label={`Aportar em ${g.title}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      <Plus className="h-3 w-3" />
                      Aportar
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4">
          <div className="absolute inset-0" onClick={closeGoalModal} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingGoal ? 'Editar meta' : 'Nova meta'}
            className="animate-sheet-up relative z-10 max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {editingGoal ? 'Editar meta' : 'Criar nova meta'}
              </h3>
              <button type="button" onClick={closeGoalModal} aria-label="Fechar">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveGoal} className="flex flex-col gap-3">
              <div className="grid grid-cols-[64px_1fr] gap-2">
                <input
                  type="text"
                  aria-label="Emoji da meta"
                  value={emoji}
                  onChange={(e) => setEmoji(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-center text-lg"
                />
                <input
                  type="text"
                  aria-label="Nome do objetivo"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Nome do objetivo"
                  className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
                  required
                />
              </div>

              <div>
                <span className="text-xs text-[var(--text-secondary)]">Cor da barra</span>
                <div className="mt-1.5 flex items-center gap-2">
                  {GOAL_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Cor ${c}`}
                      aria-pressed={color === c}
                      className={`h-7 w-7 rounded-full transition-transform ${
                        color === c ? 'scale-110 ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2.5 text-xs font-medium text-[var(--text-primary)]">
                <span>Definir como Reserva de Emergência</span>
                <input
                  type="checkbox"
                  checked={isEmergencyFund}
                  onChange={(e) => setIsEmergencyFund(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>

              {!isEmergencyFund ? (
                <label className="text-xs text-[var(--text-secondary)]">
                  Valor desejado (R$)
                  <input
                    type="text"
                    inputMode="decimal"
                    value={targetStr}
                    onChange={(e) => setTargetStr(maskCurrencyInput(e.target.value))}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                    required
                  />
                </label>
              ) : (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2.5">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    Alvo dinâmico ({emergencyFundMonths}× custo de vida)
                  </span>
                  <p className="mt-0.5 text-sm font-bold tabular-nums text-[var(--text-primary)]">
                    {formatBRL(computedEmergencyTarget, false)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                    Atualizado automaticamente conforme seu custo de vida mensal. Qualquer outra meta marcada como reserva será desmarcada.
                  </p>
                </div>
              )}

              <label className="text-xs text-[var(--text-secondary)]">
                Já guardado (R$)
                <input
                  type="text"
                  inputMode="decimal"
                  value={currentStr}
                  onChange={(e) => setCurrentStr(maskCurrencyInput(e.target.value))}
                  placeholder="0,00"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>

              <div>
                <label htmlFor="goal-target-date" className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Data desejada
                </label>
                <AppDatePicker
                  id="goal-target-date"
                  value={targetDate}
                  onChange={setTargetDate}
                  todayStr={todayStr}
                  title="Data desejada"
                  ariaLabel="Data desejada"
                  placeholder="Sem prazo"
                  allowClear
                  className="min-h-[42px]"
                />
              </div>

              <button
                type="submit"
                className="mt-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]"
              >
                {editingGoal ? 'Salvar alterações' : 'Salvar meta'}
              </button>
            </form>
          </div>
        </div>
      )}

      {movementGoal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4">
          <div className="absolute inset-0" onClick={closeMovementModal} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={movementMode === 'aporte' ? 'Registrar aporte' : 'Registrar resgate'}
            className="animate-sheet-up relative z-10 w-full max-w-sm rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="truncate text-base font-bold text-[var(--text-primary)]">
                {movementGoal.emoji} {movementGoal.title}
              </h3>
              <button type="button" onClick={closeMovementModal} aria-label="Fechar" className="p-1 text-[var(--text-secondary)]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                onClick={() => setMovementMode('aporte')}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors ${
                  movementMode === 'aporte'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                + Aporte
              </button>
              <button
                type="button"
                disabled={movementGoal.currentAmount <= 0}
                onClick={() => setMovementMode('resgate')}
                className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 ${
                  movementMode === 'resgate'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                − Resgate
              </button>
            </div>

            <form onSubmit={handleConfirmMovement} className="mt-3 flex flex-col gap-3">
              <label className="text-xs text-[var(--text-secondary)]">
                {movementMode === 'aporte' ? 'Valor do aporte (R$)' : 'Valor do resgate (R$)'}
                <input
                  type="text"
                  inputMode="decimal"
                  value={movementAmountStr}
                  onChange={(e) => setMovementAmountStr(maskCurrencyInput(e.target.value))}
                  placeholder="R$ 0,00"
                  autoFocus
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-lg font-bold tabular-nums text-[var(--text-primary)]"
                  required
                />
                {movementMode === 'resgate' && (
                  <span className="mt-1 block text-[11px] tabular-nums text-[var(--text-muted)]">
                    Disponível na meta: {formatBRL(movementGoal.currentAmount, privacy)}
                  </span>
                )}
              </label>

              <div>
                <label htmlFor="goal-movement-date" className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Data da movimentação
                </label>
                <AppDatePicker
                  id="goal-movement-date"
                  value={movementDate}
                  onChange={setMovementDate}
                  todayStr={todayStr}
                  title="Data da movimentação"
                  ariaLabel="Data da movimentação"
                  className="min-h-[42px]"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={syncCashFlow}
                  onChange={(e) => setSyncCashFlow(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                />
                <span className="text-xs text-[var(--text-primary)]">
                  <strong className="font-semibold">Lançar também no fluxo de caixa</strong>
                  <span className="mt-0.5 block text-[11px] font-normal text-[var(--text-secondary)]">
                    {movementMode === 'aporte'
                      ? `Cria uma Economia ("Aporte: ${movementGoal.title}") na data escolhida.`
                      : `Cria uma Entrada ("Resgate: ${movementGoal.title}") na data escolhida.`}
                  </span>
                </span>
              </label>

              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]"
              >
                {movementMode === 'aporte' ? 'Confirmar aporte' : 'Confirmar resgate'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
