import React, { useEffect, useState } from 'react';
import { Scale, X } from 'lucide-react';
import { formatBRL, maskCurrencyInput, parseBRLInput } from '../utils/format';

interface ReconcileModalProps {
  open: boolean;
  onClose: () => void;
  currentProjected: number;
  todayStr: string;
  onConfirm: (bankBalance: number, currentProjected: number, dateStr: string, note?: string) => void;
}

export const ReconcileModal: React.FC<ReconcileModalProps> = ({
  open,
  onClose,
  currentProjected,
  todayStr,
  onConfirm,
}) => {
  const [bankStr, setBankStr] = useState('');
  const [negative, setNegative] = useState(false);
  const [note, setNote] = useState('Ajuste de conciliação');

  useEffect(() => {
    if (!open) return;
    setNegative(currentProjected < 0);
    setBankStr(maskCurrencyInput(Math.round(Math.abs(currentProjected) * 100).toString()));
    setNote('Ajuste de conciliação');
  }, [open, currentProjected]);

  if (!open) return null;

  const bankVal = parseBRLInput(bankStr) * (negative ? -1 : 1);
  const diff = Math.round((bankVal - currentProjected) * 100) / 100;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] md:items-center md:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ajustar saldo ao banco"
        className="animate-sheet-up relative z-10 w-full max-w-md overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-[16px] font-bold text-[var(--text-primary)]">Ajustar ao banco</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(bankVal, currentProjected, todayStr, note);
            onClose();
          }}
          className="flex flex-col gap-4 p-5"
        >
          <div className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] px-4 py-3 text-sm">
            <span className="text-[var(--text-secondary)]">Saldo hoje no app</span>
            <span className="font-bold tabular-nums text-[var(--text-primary)]">
              {formatBRL(currentProjected)}
            </span>
          </div>

          <div>
            <label htmlFor="bank-bal" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Saldo real na sua conta bancária
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNegative((v) => !v)}
                className={`h-[48px] w-12 shrink-0 rounded-xl border text-lg font-bold ${
                  negative
                    ? 'border-[var(--type-saida)] bg-[var(--status-danger-bg)] text-[var(--type-saida)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
                aria-label="Alternar sinal negativo"
              >
                {negative ? '−' : '+'}
              </button>
              <div className="flex flex-1 items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
                <span className="mr-2 font-bold text-[var(--text-secondary)]">R$</span>
                <input
                  id="bank-bal"
                  type="text"
                  inputMode="decimal"
                  value={bankStr}
                  onChange={(e) => setBankStr(maskCurrencyInput(e.target.value))}
                  className="w-full bg-transparent text-xl font-bold tabular-nums text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl px-4 py-3 text-sm ${
              Math.abs(diff) < 0.01
                ? 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                : diff > 0
                  ? 'bg-[var(--status-green-bg)] text-[var(--status-green-text)]'
                  : 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
            }`}
          >
            {Math.abs(diff) < 0.01 ? (
              <span>Os saldos já estão alinhados!</span>
            ) : (
              <span>
                Será criado um lançamento rastreável de{' '}
                <strong className="tabular-nums">
                  {diff > 0 ? '+' : '−'} {formatBRL(Math.abs(diff))}
                </strong>
                .
              </span>
            )}
          </div>

          <div>
            <label htmlFor="rec-note" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Identificação do ajuste
            </label>
            <input
              id="rec-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
            />
          </div>

          <button
            type="submit"
            className="min-h-[46px] rounded-xl bg-[var(--accent-cta)] text-sm font-semibold text-[var(--text-inverse)] hover:opacity-90"
          >
            Criar ajuste de conciliação
          </button>
        </form>
      </div>
    </div>
  );
};
