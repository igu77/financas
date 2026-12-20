import React, { useState } from 'react';
import { ArrowLeft, Plus, Trash2, X } from 'lucide-react';
import type { GoalItem } from '../../types/finance';
import { formatBRL, formatDateBR, maskCurrencyInput, parseBRLInput } from '../../utils/format';

interface GoalsModuleProps {
  goals: GoalItem[];
  monthlyCostOfLiving: number;
  emergencyFundMonths: number;
  privacy: boolean;
  onBack: () => void;
  onUpdateEmergencyMonths: (months: number) => void;
  onAddGoal: (g: Omit<GoalItem, 'id' | 'createdAt'>) => void;
  onUpdateGoal: (id: string, patch: Partial<GoalItem>) => void;
  onDeleteGoal: (id: string) => void;
}

export const GoalsModule: React.FC<GoalsModuleProps> = ({
  goals,
  monthlyCostOfLiving,
  emergencyFundMonths,
  privacy,
  onBack,
  onUpdateEmergencyMonths,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [depositGoal, setDepositGoal] = useState<GoalItem | null>(null);
  const [depositStr, setDepositStr] = useState('');

  const [title, setTitle] = useState('');
  const [emoji, setEmoji] = useState('🎯');
  const [targetStr, setTargetStr] = useState('');
  const [currentStr, setCurrentStr] = useState('');
  const [targetDate, setTargetDate] = useState('2027-12-01');

  const computedEmergencyTarget = Math.max(0, monthlyCostOfLiving * emergencyFundMonths);
  const totalSaved = goals.reduce((acc, g) => acc + g.currentAmount, 0);

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseBRLInput(targetStr);
    if (!title.trim() || target <= 0) return;
    onAddGoal({
      title: title.trim(),
      emoji: emoji.trim() || '🎯',
      color: '#2563EB',
      currentAmount: parseBRLInput(currentStr),
      targetAmount: target,
      targetDate: targetDate || undefined,
    });
    setTitle('');
    setTargetStr('');
    setCurrentStr('');
    setModalOpen(false);
  };

  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositGoal) return;
    const val = parseBRLInput(depositStr);
    if (val <= 0) return;
    onUpdateGoal(depositGoal.id, { currentAmount: depositGoal.currentAmount + val });
    setDepositStr('');
    setDepositGoal(null);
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
          onClick={() => setModalOpen(true)}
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

        <label className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <span>Reserva ideal:</span>
          <select
            value={emergencyFundMonths}
            onChange={(e) => onUpdateEmergencyMonths(Number(e.target.value))}
            className="font-bold text-[var(--text-primary)] bg-transparent outline-none"
          >
            {[3, 6, 9, 12].map((m) => (
              <option key={m} value={m}>{m} meses</option>
            ))}
          </select>
          <span>de custo de vida</span>
        </label>
      </div>

      {goals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-8 text-center">
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            Nenhuma meta cadastrada ainda.
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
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
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-xl">
                    {g.emoji}
                  </span>
                  <div>
                    <h2 className="text-[15px] font-bold text-[var(--text-primary)]">{g.title}</h2>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {g.isEmergencyFund
                        ? `Baseado em ${emergencyFundMonths}× custo de vida (${formatBRL(monthlyCostOfLiving, privacy)}/mês)`
                        : g.targetDate
                          ? `Alvo: ${formatDateBR(g.targetDate)}`
                          : 'Sem prazo fixo'}
                    </p>
                  </div>
                </div>
                {!g.isEmergencyFund && (
                  <button
                    type="button"
                    onClick={() => onDeleteGoal(g.id)}
                    aria-label={`Excluir meta ${g.title}`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--type-saida)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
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

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                  {remaining > 0 ? `Faltam ${formatBRL(remaining, privacy)}` : 'Objetivo alcançado!'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDepositGoal(g);
                    setDepositStr('');
                  }}
                  className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  + Aportar
                </button>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4">
          <div className="absolute inset-0" onClick={() => setModalOpen(false)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Nova meta" className="animate-sheet-up relative z-10 w-full max-w-sm rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">Criar nova meta</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Fechar"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreateGoal} className="flex flex-col gap-3">
              <div className="grid grid-cols-[64px_1fr] gap-2">
                <input type="text" value={emoji} onChange={(e) => setEmoji(e.target.value)} className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-center text-lg" />
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nome do objetivo" className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]" required />
              </div>
              <label className="text-xs text-[var(--text-secondary)]">
                Valor desejado (R$)
                <input type="text" inputMode="decimal" value={targetStr} onChange={(e) => setTargetStr(maskCurrencyInput(e.target.value))} className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" required />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Já guardado (R$)
                <input type="text" inputMode="decimal" value={currentStr} onChange={(e) => setCurrentStr(maskCurrencyInput(e.target.value))} placeholder="0,00" className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Data desejada
                <input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" />
              </label>
              <button type="submit" className="mt-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]">Salvar meta</button>
            </form>
          </div>
        </div>
      )}

      {depositGoal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 md:items-center md:p-4">
          <div className="absolute inset-0" onClick={() => setDepositGoal(null)} aria-hidden="true" />
          <div role="dialog" aria-modal="true" aria-label="Registrar aporte" className="animate-sheet-up relative z-10 w-full max-w-xs rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-xl md:rounded-2xl">
            <h3 className="text-base font-bold text-[var(--text-primary)]">Aportar em {depositGoal.emoji} {depositGoal.title}</h3>
            <form onSubmit={handleDeposit} className="mt-3 flex flex-col gap-3">
              <input type="text" inputMode="decimal" value={depositStr} onChange={(e) => setDepositStr(maskCurrencyInput(e.target.value))} placeholder="R$ 0,00" autoFocus className="min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-lg font-bold tabular-nums text-[var(--text-primary)]" />
              <button type="submit" className="min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)]">Confirmar aporte</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
