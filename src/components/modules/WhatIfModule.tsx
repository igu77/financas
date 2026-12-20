import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Plus, Trash2 } from 'lucide-react';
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
import type { FinanceState, WhatIfScenario } from '../../types/finance';
import {
  formatBRL,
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
  todayStr: string;
  privacy: boolean;
  onBack: () => void;
  onSaveScenario: (s: Omit<WhatIfScenario, 'id' | 'createdAt'>) => void;
  onDeleteScenario: (id: string) => void;
  onApplyScenario: (s: WhatIfScenario) => void;
}

export const WhatIfModule: React.FC<WhatIfModuleProps> = ({
  realState,
  scenarios,
  todayStr,
  privacy,
  onBack,
  onSaveScenario,
  onDeleteScenario,
  onApplyScenario,
}) => {
  const [activeId, setActiveId] = useState<string>(scenarios[0]?.id ?? '');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<'saida' | 'entrada'>('saida');
  const [newAmountStr, setNewAmountStr] = useState('');
  const [newInstallments, setNewInstallments] = useState('12');
  const [newStartDate, setNewStartDate] = useState(todayStr);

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

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseBRLInput(newAmountStr);
    if (!newName.trim() || val <= 0) return;
    const inst = Math.max(1, Number(newInstallments) || 1);
    onSaveScenario({
      name: newName.trim(),
      description: `${newType === 'entrada' ? 'Entrada' : 'Despesa'} de ${formatBRL(val)} em ${inst}x a partir de ${newStartDate}`,
      monthlyDailyEstimateDelta: 0,
      cardPurchases: [],
      entries: [
        {
          id: generateId('sim'),
          type: newType,
          title: `[E se?] ${newName.trim()}`,
          amount: val,
          date: newStartDate,
          status: 'previsto',
          tagIds: [],
          createdAt: todayStr,
          frequency: inst > 1 ? 'mensal' : 'unica',
          recurrenceMode: inst > 1 ? 'fixa' : 'unica',
          totalInstallments: inst > 1 ? inst : undefined,
        },
      ],
    });
    setNewName('');
    setNewAmountStr('');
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
          Ambiente isolado dos seus dados reais. Compare cenários futuros e aplique somente se fizer sentido.
        </p>
      </div>

      {/* Create scenario form */}
      <form onSubmit={handleQuickCreate} className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:grid-cols-6">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Ex.: Financiar carro, nova renda..."
          className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] sm:col-span-2"
          required
        />
        <select value={newType} onChange={(e) => setNewType(e.target.value as 'saida' | 'entrada')} className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-sm text-[var(--text-primary)]">
          <option value="saida">Saída</option>
          <option value="entrada">Entrada</option>
        </select>
        <input type="text" inputMode="decimal" value={newAmountStr} onChange={(e) => setNewAmountStr(maskCurrencyInput(e.target.value))} placeholder="Valor/mês" className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" required />
        <input type="number" min={1} max={120} value={newInstallments} onChange={(e) => setNewInstallments(e.target.value)} placeholder="Parcelas" className="min-h-[42px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]" />
        <button type="submit" className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[var(--accent-cta)] text-xs font-semibold text-[var(--text-inverse)]">
          <Plus className="h-4 w-4" />
          Simular
        </button>
        <div className="sm:col-span-6">
          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            Começando em:
            <input type="date" value={newStartDate} onChange={(e) => setNewStartDate(e.target.value)} className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-xs tabular-nums text-[var(--text-primary)]" />
          </label>
        </div>
      </form>

      {/* Scenarios list */}
      {scenarios.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-5 py-6 text-center text-sm text-[var(--text-secondary)]">
          Nenhum cenário criado ainda. Use o formulário acima para simular uma entrada ou despesa futura.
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
