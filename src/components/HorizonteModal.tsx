import React from 'react';
import { X } from 'lucide-react';
import type { MonthSummary, ThresholdSettings } from '../types/finance';
import { formatBRL, formatMonthShort } from '../utils/format';
import { tierLabel } from '../utils/engine';
import { getTierCellStyle } from './TypeBadge';

interface HorizonteModalProps {
  open: boolean;
  onClose: () => void;
  yearMonths: MonthSummary[];
  thresholds: ThresholdSettings;
  privacy: boolean;
  onUpdateThresholds: (patch: Partial<ThresholdSettings>) => void;
  onJumpToMonth: (year: number, month: number) => void;
}

export const HorizonteModal: React.FC<HorizonteModalProps> = ({
  open,
  onClose,
  yearMonths,
  thresholds,
  privacy,
  onUpdateThresholds,
  onJumpToMonth,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Horizonte de Saldos"
        className="animate-sheet-up relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-[16px] font-bold text-[var(--text-primary)]">Horizonte de Saldos</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Mapa rápido do saldo final projetado de cada mês
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar horizonte"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="thin-scroll flex-1 overflow-y-auto p-5">
          {/* 12-month mini heatmap grid */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {yearMonths.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  onJumpToMonth(m.year, m.month);
                  onClose();
                }}
                className="flex flex-col items-start rounded-xl p-3 text-left transition-transform hover:scale-[1.02]"
                style={getTierCellStyle(m.closingTier)}
              >
                <span className="text-[11px] font-semibold lowercase opacity-80">
                  {formatMonthShort(m.year, m.month)}
                </span>
                <span className="mt-1 text-[13px] font-bold tabular-nums">
                  {formatBRL(m.closingBalance, privacy)}
                </span>
                <span className="mt-0.5 text-[10px] font-medium opacity-75">
                  {tierLabel(m.closingTier)}
                </span>
              </button>
            ))}
          </div>

          {/* Threshold sliders / inputs */}
          <div className="mt-6 border-t border-[var(--border-hairline)] pt-4">
            <h3 className="mb-3 text-xs font-semibold text-[var(--text-secondary)]">
              Personalizar cortes do semáforo (R$)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-[var(--text-secondary)]">
                Vermelho intenso abaixo de
                <input
                  type="number"
                  step={100}
                  value={thresholds.dangerDeepLimit}
                  onChange={(e) =>
                    onUpdateThresholds({ dangerDeepLimit: Number(e.target.value) || 0 })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Negativo abaixo de
                <input
                  type="number"
                  step={100}
                  value={thresholds.yellowLimit}
                  onChange={(e) =>
                    onUpdateThresholds({ yellowLimit: Number(e.target.value) || 0 })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Verde confortável a partir de
                <input
                  type="number"
                  step={100}
                  value={thresholds.greenLimit}
                  onChange={(e) =>
                    onUpdateThresholds({ greenLimit: Number(e.target.value) || 0 })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>
              <label className="text-xs text-[var(--text-secondary)]">
                Verde excelente a partir de
                <input
                  type="number"
                  step={100}
                  value={thresholds.greenDeepLimit}
                  onChange={(e) =>
                    onUpdateThresholds({ greenDeepLimit: Number(e.target.value) || 0 })
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
