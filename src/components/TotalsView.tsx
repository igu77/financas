import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
  ReferenceLine,
} from 'recharts';
import { ChevronRight, CreditCard as CardIcon, X } from 'lucide-react';
import type {
  CreditCard,
  ExpandedEntry,
  MonthSummary,
} from '../types/finance';
import { formatBRL, formatDateBR, formatMonthShort, formatPercent } from '../utils/format';
import { entryTypeToBadgeKind, TypeBadge } from './TypeBadge';

export type CalcDrilldownKey = 'performance' | 'economizado' | 'custo' | 'diario';

interface TotalsViewProps {
  currentMonth: MonthSummary;
  multiMonthSeries: MonthSummary[];
  cards: CreditCard[];
  idealSavingsPercent: number;
  privacy: boolean;
  initialDrilldown?: CalcDrilldownKey | null;
  onClearInitialDrilldown?: () => void;
  onEditEntry: (entry: ExpandedEntry) => void;
  onOpenCardsModule: () => void;
}

export const TotalsView: React.FC<TotalsViewProps> = ({
  currentMonth,
  multiMonthSeries,
  cards,
  idealSavingsPercent,
  privacy,
  initialDrilldown = null,
  onClearInitialDrilldown,
  onEditEntry,
  onOpenCardsModule,
}) => {
  const [drilldown, setDrilldown] = useState<CalcDrilldownKey | null>(initialDrilldown);
  const { calculations, totals } = currentMonth;

  React.useEffect(() => {
    if (initialDrilldown) setDrilldown(initialDrilldown);
  }, [initialDrilldown]);

  const closeDrilldown = () => {
    setDrilldown(null);
    onClearInitialDrilldown?.();
  };

  // All expanded entries inside currentMonth
  const monthEntries = useMemo(
    () => currentMonth.days.flatMap((d) => d.entries),
    [currentMonth]
  );

  // Drilldown items filtered by calculation formula
  const drilldownItems = useMemo(() => {
    if (!drilldown) return [];
    if (drilldown === 'performance') return monthEntries;
    if (drilldown === 'economizado') return monthEntries.filter((e) => e.effectiveColumn === 'economias');
    if (drilldown === 'custo') {
      return monthEntries.filter(
        (e) =>
          e.effectiveColumn === 'saidas' ||
          e.effectiveColumn === 'cartao' ||
          e.effectiveColumn === 'diarios'
      );
    }
    return monthEntries.filter((e) => e.effectiveColumn === 'diarios');
  }, [drilldown, monthEntries]);

  const barChartData = useMemo(
    () =>
      multiMonthSeries.map((m) => ({
        name: formatMonthShort(m.year, m.month),
        Entradas: m.totals.entradas,
        Saídas: Math.round((m.totals.saidas + m.totals.cartao + m.totals.diariosConsiderado) * 100) / 100,
        Economias: m.totals.economias,
        Saldo: m.closingBalance,
      })),
    [multiMonthSeries]
  );

  const savingsRatioClamped = Math.max(
    0,
    Math.min(100, idealSavingsPercent > 0 ? (calculations.economizadoPercent / idealSavingsPercent) * 100 : 0)
  );

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-3 pt-3 pb-28 md:px-6 md:pt-5 md:pb-12">
      {/* === 4 Core Monthly Calculations (matching screenshot 2) === */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-hairline)] px-4 py-3">
          <h2 className="text-[13px] font-medium lowercase text-[var(--text-secondary)]">
            cálculos do mês
          </h2>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {/* Performance */}
          <button
            type="button"
            onClick={() => setDrilldown('performance')}
            className="flex min-h-[76px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <div className="min-w-0">
              <div className="text-[15px] font-bold lowercase text-[var(--text-primary)]">
                performance
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <TypeBadge kind="entrada" size="xs" />
                <span>−</span>
                <TypeBadge kind="saida" size="xs" />
                <span>−</span>
                <TypeBadge kind="diario" size="xs" />
                <span>−</span>
                <TypeBadge kind="economia" size="xs" />
                <span>−</span>
                <TypeBadge kind="cartao" size="xs" />
                <span>−</span>
                <TypeBadge kind="diario_prev" size="xs" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="text-right">
                <div
                  className={`text-[15px] font-bold tabular-nums ${
                    calculations.performance < 0
                      ? 'text-[var(--type-saida)]'
                      : calculations.performance > 0
                        ? 'text-[var(--type-entrada)]'
                        : 'text-[var(--text-primary)]'
                  }`}
                >
                  {formatBRL(calculations.performance, privacy)}
                </div>
                <div className="mt-0.5 text-[12px] lowercase text-[var(--text-secondary)]">
                  {calculations.performanceStatus}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </button>

          {/* Economizado */}
          <button
            type="button"
            onClick={() => setDrilldown('economizado')}
            className="flex min-h-[76px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <div className="min-w-0">
              <div className="text-[15px] font-bold lowercase text-[var(--text-primary)]">
                economizado
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <TypeBadge kind="economia" size="xs" />
                <div className="h-2.5 w-24 overflow-hidden rounded-full border border-[var(--type-economia)] bg-[var(--bg-surface)] p-[1px]">
                  <div
                    className="h-full rounded-full bg-[var(--type-economia)] transition-transform"
                    style={{ width: `${savingsRatioClamped}%` }}
                  />
                </div>
                <TypeBadge kind="entrada" size="xs" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="text-right">
                <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
                  {formatPercent(calculations.economizadoPercent)}
                </div>
                <div className="mt-0.5 text-[12px] lowercase text-[var(--text-secondary)]">
                  {calculations.economizadoStatus}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </button>

          {/* Custo de vida */}
          <button
            type="button"
            onClick={() => setDrilldown('custo')}
            className="flex min-h-[76px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <div className="min-w-0">
              <div className="text-[15px] font-bold lowercase text-[var(--text-primary)]">
                custo de vida
              </div>
              <div className="mt-1.5 flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <TypeBadge kind="saida" size="xs" />
                <span>+</span>
                <TypeBadge kind="diario" size="xs" />
                <span>+</span>
                <TypeBadge kind="cartao" size="xs" />
                <span>+</span>
                <TypeBadge kind="diario_prev" size="xs" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="text-right">
                <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
                  {formatBRL(calculations.custoDeVida, privacy)}
                </div>
                <div className="mt-0.5 text-[12px] lowercase text-[var(--text-secondary)]">
                  {calculations.custoDeVidaStatus}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </button>

          {/* Diário médio */}
          <button
            type="button"
            onClick={() => setDrilldown('diario')}
            className="flex min-h-[76px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <div className="min-w-0">
              <div className="text-[15px] font-bold lowercase text-[var(--text-primary)]">
                diário médio
              </div>
              <div className="mt-1.5 flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] tabular-nums">
                <TypeBadge kind="diario" size="xs" />
                <span>/ {calculations.diarioDiasContados || currentMonth.daysInMonth} dias</span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div className="text-right">
                <div className="text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
                  {formatBRL(calculations.diarioMedio, privacy)}
                </div>
                <div className="mt-0.5 flex items-center justify-end gap-1 text-[12px] tabular-nums text-[var(--text-secondary)]">
                  <TypeBadge kind="diario_prev" size="xs" />
                  <span>{formatBRL(calculations.diarioCotaDiaria, privacy)}</span>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
            </div>
          </button>
        </div>
      </section>

      {/* === Movimentações do Mês === */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-hairline)] px-4 py-3">
          <h2 className="text-[13px] font-medium lowercase text-[var(--text-secondary)]">
            movimentações do mês
          </h2>
        </div>

        <ul className="divide-y divide-[var(--border-hairline)] text-[14px]">
          <li className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <TypeBadge kind="entrada" size="sm" />
              <span className="font-semibold lowercase text-[var(--text-primary)]">entradas</span>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              {formatBRL(totals.entradas, privacy)}
            </span>
          </li>
          <li className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <TypeBadge kind="saida" size="sm" />
              <span className="font-semibold lowercase text-[var(--text-primary)]">saídas</span>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              {formatBRL(totals.saidas, privacy)}
            </span>
          </li>
          <li className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <TypeBadge kind="diario" size="sm" />
              <span className="font-semibold lowercase text-[var(--text-primary)]">diários (realizado + previsto)</span>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              {formatBRL(totals.diariosConsiderado, privacy)}
            </span>
          </li>
          <li className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <TypeBadge kind="economia" size="sm" />
              <span className="font-semibold lowercase text-[var(--text-primary)]">economias</span>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              {formatBRL(totals.economias, privacy)}
            </span>
          </li>
          <li className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-2.5">
              <TypeBadge kind="cartao" size="sm" />
              <span className="font-semibold lowercase text-[var(--text-primary)]">cartão de crédito</span>
            </div>
            <span className="font-semibold tabular-nums text-[var(--text-primary)]">
              {formatBRL(totals.cartao, privacy)}
            </span>
          </li>
        </ul>
      </section>

      {/* === Charts === */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <h3 className="mb-3 text-[13px] font-medium lowercase text-[var(--text-secondary)]">
            entradas × despesas × economias
          </h3>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} width={52} />
                <Tooltip
                  formatter={(v) => formatBRL(Number(v ?? 0), privacy)}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="Entradas" fill="var(--type-entrada)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Saídas" fill="var(--type-saida)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Economias" fill="var(--type-economia)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <h3 className="mb-3 text-[13px] font-medium lowercase text-[var(--text-secondary)]">
            evolução do saldo projetado
          </h3>
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={barChartData}>
                <defs>
                  <linearGradient id="saldoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--type-entrada)" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="var(--type-entrada)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-secondary)' }} axisLine={false} tickLine={false} width={52} />
                <ReferenceLine y={0} stroke="var(--status-danger)" strokeDasharray="4 4" />
                <Tooltip
                  formatter={(v) => formatBRL(Number(v ?? 0), privacy)}
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Saldo"
                  stroke="var(--type-entrada)"
                  strokeWidth={2.5}
                  fill="url(#saldoGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* === Consolidated multi-month table + Credit Card tracking === */}
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
          <h2 className="text-[13px] font-medium lowercase text-[var(--text-secondary)]">
            consolidado mês a mês
          </h2>
          <button
            type="button"
            onClick={onOpenCardsModule}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
          >
            <CardIcon className="h-3.5 w-3.5" />
            gerenciar cartões
          </button>
        </div>
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[660px] border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11.5px] font-semibold lowercase text-[var(--text-secondary)]">
                <th className="px-4 py-2.5">mês</th>
                <th className="px-3 py-2.5 text-right">entradas</th>
                <th className="px-3 py-2.5 text-right">saídas</th>
                <th className="px-3 py-2.5 text-right">cartão</th>
                <th className="px-3 py-2.5 text-right">economias</th>
                <th className="px-3 py-2.5 text-right">performance</th>
                <th className="px-4 py-2.5 text-right">saldo final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {multiMonthSeries.map((m) => (
                <tr key={m.key} className="hover:bg-[var(--bg-subtle)]">
                  <td className="px-4 py-2.5 font-semibold lowercase text-[var(--text-primary)]">
                    {formatMonthShort(m.year, m.month)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--type-entrada)]">
                    {formatBRL(m.totals.entradas, privacy)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-primary)]">
                    {formatBRL(m.totals.saidas, privacy)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--type-cartao)]">
                    {formatBRL(m.totals.cartao, privacy)}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-[var(--type-economia)]">
                    {formatBRL(m.totals.economias, privacy)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold tabular-nums ${
                      m.calculations.performance < 0
                        ? 'text-[var(--type-saida)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatBRL(m.calculations.performance, privacy)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[var(--text-primary)]">
                    {formatBRL(m.closingBalance, privacy)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Credit cards breakdown month-by-month */}
      {cards.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="border-b border-[var(--border-hairline)] px-4 py-3">
            <h2 className="text-[13px] font-medium lowercase text-[var(--text-secondary)]">
              faturas de cartão por mês
            </h2>
          </div>
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[460px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11.5px] font-semibold lowercase text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">mês</th>
                  {cards.map((c) => (
                    <th key={c.id} className="px-3 py-2.5 text-right">
                      {c.name}
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-right">total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {multiMonthSeries.map((m) => (
                  <tr key={m.key} className="hover:bg-[var(--bg-subtle)]">
                    <td className="px-4 py-2.5 font-semibold lowercase text-[var(--text-primary)]">
                      {formatMonthShort(m.year, m.month)}
                    </td>
                    {cards.map((c) => (
                      <td key={c.id} className="px-3 py-2.5 text-right tabular-nums text-[var(--text-primary)]">
                        {formatBRL(m.cardTotalsById[c.id] ?? 0, privacy)}
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-[var(--type-cartao)]">
                      {formatBRL(m.totals.cartao, privacy)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* === Drill-down Modal for the 4 Calculations === */}
      {drilldown && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4">
          <div className="absolute inset-0" onClick={closeDrilldown} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Detalhamento de ${drilldown}`}
            className="animate-sheet-up relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <h3 className="text-[16px] font-bold lowercase text-[var(--text-primary)]">
                {drilldown === 'performance' && 'detalhamento · performance'}
                {drilldown === 'economizado' && 'detalhamento · economizado'}
                {drilldown === 'custo' && 'detalhamento · custo de vida'}
                {drilldown === 'diario' && 'detalhamento · diário médio'}
              </h3>
              <button
                type="button"
                onClick={closeDrilldown}
                aria-label="Fechar detalhamento"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-3 text-xs text-[var(--text-secondary)]">
              {drilldown === 'performance' && (
                <div className="flex items-center justify-between">
                  <span>Entradas − Saídas − Cartão − Economias − Diários</span>
                  <strong className="text-sm tabular-nums text-[var(--text-primary)]">
                    {formatBRL(calculations.performance, privacy)}
                  </strong>
                </div>
              )}
              {drilldown === 'economizado' && (
                <div className="flex items-center justify-between">
                  <span>{formatBRL(totals.economias, privacy)} de {formatBRL(totals.entradas, privacy)}</span>
                  <strong className="text-sm tabular-nums text-[var(--text-primary)]">
                    {formatPercent(calculations.economizadoPercent)}
                  </strong>
                </div>
              )}
              {drilldown === 'custo' && (
                <div className="flex items-center justify-between">
                  <span>Saídas + Cartão + Diários (realizado + previsto)</span>
                  <strong className="text-sm tabular-nums text-[var(--text-primary)]">
                    {formatBRL(calculations.custoDeVida, privacy)}
                  </strong>
                </div>
              )}
              {drilldown === 'diario' && (
                <div className="flex items-center justify-between">
                  <span>
                    Realizado {formatBRL(totals.diariosRealizado, privacy)} ÷{' '}
                    {calculations.diarioDiasContados || 0} dias
                  </span>
                  <strong className="text-sm tabular-nums text-[var(--text-primary)]">
                    {formatBRL(calculations.diarioMedio, privacy)}/dia
                  </strong>
                </div>
              )}
            </div>

            <div className="thin-scroll flex-1 overflow-y-auto px-4 py-2">
              {drilldownItems.length === 0 ? (
                <p className="py-10 text-center text-sm text-[var(--text-secondary)]">
                  Nenhum lançamento real compõe este cálculo ainda.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {drilldownItems.map((item) => (
                    <li key={item.instanceId}>
                      <button
                        type="button"
                        onClick={() => {
                          closeDrilldown();
                          onEditEntry(item);
                        }}
                        className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TypeBadge kind={entryTypeToBadgeKind(item.type, item.reconciliationDelta)} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)]">
                              {formatDateBR(item.date)} · {item.status === 'pago' ? 'Pago' : 'Previsto'}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                          {formatBRL(Math.abs(item.amount), privacy)}
                        </span>
                      </button>
                    </li>
                  ))}
                  {(drilldown === 'performance' || drilldown === 'custo') &&
                    totals.diariosProjetadoRestante > 0 && (
                      <li className="flex items-center justify-between gap-3 py-3 text-[var(--text-secondary)]">
                        <div className="flex items-center gap-2.5">
                          <TypeBadge kind="diario_prev" size="sm" />
                          <span className="text-sm">Cota diária prevista restante no mês</span>
                        </div>
                        <span className="text-sm font-semibold tabular-nums">
                          {formatBRL(totals.diariosProjetadoRestante, privacy)}
                        </span>
                      </li>
                    )}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
