import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FinanceState } from '../../types/finance';
import { formatBRL, formatPercent, parseISODate } from '../../utils/format';
import { buildWrappedForYear } from '../../utils/engine';
import { downloadWrappedCardPNG } from '../../utils/export';
import { AppSelect } from '../AppSelect';

interface Wrapped2026ModuleProps {
  state: FinanceState;
  todayStr: string;
  onBack: () => void;
}

export const Wrapped2026Module: React.FC<Wrapped2026ModuleProps> = ({
  state,
  todayStr,
  onBack,
}) => {
  const currentYear = parseISODate(todayStr).year;
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [slide, setSlide] = useState(0);
  const [hideValues, setHideValues] = useState(state.settings.privacyMode);

  useEffect(() => {
    setHideValues(state.settings.privacyMode);
  }, [state.settings.privacyMode]);

  const availableYears = useMemo(() => {
    const yearSet = new Set<number>([currentYear - 1, currentYear, currentYear + 1, selectedYear]);
    for (const e of state.entries) {
      const y = parseISODate(e.date).year;
      if (Number.isFinite(y) && y >= 2000 && y <= 2100) yearSet.add(y);
    }
    for (const p of state.cardPurchases) {
      const y = parseISODate(p.purchaseDate).year;
      if (Number.isFinite(y) && y >= 2000 && y <= 2100) yearSet.add(y);
    }
    return Array.from(yearSet).sort((a, b) => a - b);
  }, [state.entries, state.cardPurchases, currentYear, selectedYear]);

  const data = useMemo(
    () => buildWrappedForYear(state, selectedYear, todayStr),
    [state, selectedYear, todayStr]
  );

  const shortYear = String(selectedYear).slice(2);

  const slides = [
    {
      kicker: '1 de 5 · Visão do ano',
      title: `Seu ${selectedYear} em números`,
      render: () => (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl bg-white/10 p-5">
            <span className="text-xs uppercase tracking-wider text-orange-200/80">
              Volume total movimentado
            </span>
            <p className="mt-1 text-4xl font-extrabold tabular-nums text-white">
              {hideValues ? `${data.greenMonthsCount}/12 meses no verde` : formatBRL(data.totalMovimentado)}
            </p>
            <p className="mt-1 text-xs text-white/70">
              {hideValues
                ? 'Modo privacidade ativo: valores em R$ ocultos.'
                : `Entradas de ${formatBRL(data.totalEntradas)} ao longo do ano.`}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/10 p-4">
              <span className="text-[11px] text-white/70">Meses no verde</span>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#8FF7BD]">
                {data.greenMonthsCount} de 12
              </p>
            </div>
            <div className="rounded-xl bg-white/10 p-4">
              <span className="text-[11px] text-white/70">Taxa de economia</span>
              <p className="mt-1 text-2xl font-bold tabular-nums text-[#8FF7BD]">
                {formatPercent(data.savingsRate)}
              </p>
            </div>
          </div>
        </div>
      ),
    },
    {
      kicker: '2 de 5 · Performance',
      title: `Seu melhor mês foi ${data.bestMonth.label}/${shortYear}`,
      render: () => (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-[#8FF7BD]/30 bg-[#8FF7BD]/15 p-5">
            <span className="text-xs text-[#8FF7BD]">Melhor Performance</span>
            <p className="mt-1 text-4xl font-extrabold tabular-nums text-white">
              {hideValues ? `${data.bestMonth.label}/${selectedYear}` : formatBRL(data.bestMonth.performance)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-5">
            <span className="text-xs text-white/70">Mês mais apertado</span>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[#F6C4C6]">
              {data.worstMonth.label}/{shortYear} · {hideValues ? 'Equilíbrio em ajuste' : formatBRL(data.worstMonth.performance)}
            </p>
          </div>
        </div>
      ),
    },
    {
      kicker: '3 de 5 · Economias e cartões',
      title: 'O que construiu seu futuro',
      render: () => (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-white/10 p-5">
            <span className="text-xs text-[#8FF7BD]">Total economizado em {selectedYear}</span>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-white">
              {hideValues ? formatPercent(data.savingsRate) + ' da renda' : formatBRL(data.totalEconomizado)}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-5">
            <span className="text-xs text-orange-200">Diário médio anual</span>
            <p className="mt-1 text-3xl font-extrabold tabular-nums text-white">
              {hideValues ? 'Ritmo estável' : `${formatBRL(data.annualDiarioMedio)}/dia`}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-4">
            <span className="text-[11px] text-white/70">Maior fatura de cartão</span>
            <p className="mt-1 text-lg font-bold tabular-nums text-white">
              {data.highestInvoice.label}/{shortYear} · {hideValues ? 'Oculto' : formatBRL(data.highestInvoice.value)}
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-4">
            <span className="text-[11px] text-white/70">Menor fatura de cartão</span>
            <p className="mt-1 text-lg font-bold tabular-nums text-white">
              {data.lowestInvoice.label}/{shortYear} · {hideValues ? 'Oculto' : formatBRL(data.lowestInvoice.value)}
            </p>
          </div>
        </div>
      ),
    },
    {
      kicker: '4 de 5 · Principais tags',
      title: 'Para onde foi o seu foco',
      render: () => (
        <div className="flex flex-col gap-2.5">
          {data.topTags.length === 0 ? (
            <div className="rounded-xl bg-white/10 px-4 py-8 text-center text-sm text-white/75">
              Nenhuma tag com lançamentos registrados em {selectedYear}.
            </div>
          ) : (
            data.topTags.map((t, i) => (
              <div key={t.id} className="flex items-center justify-between rounded-xl bg-white/10 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold tabular-nums text-orange-300">#{i + 1}</span>
                  <span className="text-base font-semibold text-white">
                    {t.emoji} {t.name}
                  </span>
                </div>
                <div className="text-right tabular-nums">
                  <span className="text-sm font-bold text-[#8FF7BD]">
                    {hideValues ? `${t.share.toFixed(1).replace('.', ',')}%` : formatBRL(t.total)}
                  </span>
                  {!hideValues && (
                    <p className="text-[11px] text-white/60">{t.share.toFixed(1).replace('.', ',')}%</p>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      ),
    },
    {
      kicker: '5 de 5 · Jan a Dez',
      title: `Evolução mensal de ${selectedYear}`,
      render: () => (
        <div className="h-[240px] w-full rounded-2xl bg-white/5 p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.monthlySeries}>
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#D1D5DB' }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip
                formatter={(v) => (hideValues ? '•••' : formatBRL(Number(v ?? 0)))}
                contentStyle={{ backgroundColor: '#1E2022', borderColor: '#374151', borderRadius: 12, color: '#fff', fontSize: 12 }}
              />
              <Bar dataKey="entradas" name="Entradas" fill="#8FF7BD" radius={[4, 4, 0, 0]} />
              <Bar dataKey="despesas" name="Despesas" fill="#EA6D71" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ),
    },
  ];

  const current = slides[slide];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <ArrowLeft className="h-4 w-4" />
          menu
        </button>

        {/* Multi-year selector */}
        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5">
          <button
            type="button"
            onClick={() => setSelectedYear((y) => Math.max(2000, y - 1))}
            aria-label="Ano anterior da retrospectiva"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="w-[84px]">
            <AppSelect
              value={String(selectedYear)}
              onChange={(val) => setSelectedYear(Number(val))}
              compact
              title="Ano da retrospectiva"
              ariaLabel="Ano da retrospectiva"
              className="min-h-[32px] border-0 bg-transparent px-1.5 py-1 font-bold tabular-nums hover:border-transparent focus-visible:ring-1"
              options={availableYears.map((y) => ({
                value: String(y),
                label: String(y),
                description: y === currentYear ? 'Ano atual' : undefined,
              }))}
            />
          </div>
          <button
            type="button"
            onClick={() => setSelectedYear((y) => Math.min(2100, y + 1))}
            aria-label="Próximo ano da retrospectiva"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHideValues((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
          >
            {hideValues ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            {hideValues ? 'Mostrar R$' : 'Ocultar R$'}
          </button>

          <button
            type="button"
            onClick={() => downloadWrappedCardPNG(data, hideValues)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:opacity-90"
          >
            <Download className="h-4 w-4" />
            Baixar imagem
          </button>
        </div>
      </div>

      {/* Wrapped card deck */}
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1E2022] via-[#262120] to-[#3A2218] p-6 text-white shadow-xl sm:p-8">
        {/* Progress segments */}
        <div className="mb-6 grid grid-cols-5 gap-1.5">
          {slides.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSlide(i)}
              aria-label={`Ir para card ${i + 1}`}
              className={`h-1.5 rounded-full transition-colors ${i <= slide ? 'bg-[#FF6B35]' : 'bg-white/20'}`}
            />
          ))}
        </div>

        <p className="text-xs font-medium text-[#FF9F7A]">{current.kicker}</p>
        <h1 className="mt-1 mb-6 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {current.title}
        </h1>

        <div className="min-h-[250px]">{current.render()}</div>

        <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-white/10 px-3.5 text-xs font-semibold text-white disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </button>
          <span className="text-xs tabular-nums text-white/60">
            {slide + 1} / {slides.length}
          </span>
          <button
            type="button"
            disabled={slide === slides.length - 1}
            onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#FF6B35] px-3.5 text-xs font-semibold text-white disabled:opacity-40"
          >
            Próximo
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
