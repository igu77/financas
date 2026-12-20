import React from 'react';
import { Undo2, X } from 'lucide-react';
import type { ToastItem } from '../hooks/useFinanceStore';

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed bottom-20 left-0 right-0 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-auto md:right-6 md:items-end"
      role="status"
      aria-live="polite"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="animate-sheet-up pointer-events-auto flex max-w-sm items-center gap-3 rounded-xl bg-[var(--accent-cta)] px-4 py-3 text-sm font-medium text-[var(--text-inverse)] shadow-lg"
        >
          <span className="flex-1">{toast.message}</span>
          {toast.onUndo && (
            <button
              type="button"
              onClick={() => {
                toast.onUndo?.();
                onDismiss(toast.id);
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Desfazer
            </button>
          )}
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            aria-label="Fechar aviso"
            className="rounded-md p-0.5 opacity-70 transition-opacity hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
