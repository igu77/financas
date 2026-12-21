import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { triggerHaptic } from '../native/haptics';

export interface AppSelectOption {
  value: string;
  label: string;
  description?: string;
  dotColor?: string;
  emoji?: string;
}

export interface AppSelectProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: AppSelectOption[];
  title?: string;
  placeholder?: string;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
  disabled?: boolean;
}

export const AppSelect: React.FC<AppSelectProps> = ({
  id,
  value,
  onChange,
  options,
  title,
  placeholder = 'Selecionar...',
  ariaLabel,
  compact = false,
  className = '',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const selectedOption = options.find((opt) => opt.value === value);
  const panelTitle = title || ariaLabel || 'Selecionar opção';

  const closePanel = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePanel(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, closePanel]);

  const handleTriggerClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (disabled) return;
    setOpen((prev) => !prev);
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleTriggerClick}
        className={`inline-flex w-full items-center justify-between gap-2 rounded-xl border bg-[var(--bg-surface)] text-left text-[var(--text-primary)] transition-colors outline-none focus-visible:border-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/20 disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'min-h-[44px] px-3 py-2 text-sm'
        } ${
          open
            ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/20'
            : 'border-[var(--border-strong)] hover:border-[var(--text-muted)]'
        } ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selectedOption?.dotColor && (
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
              style={{ backgroundColor: selectedOption.dotColor }}
              aria-hidden="true"
            />
          )}
          {selectedOption?.emoji && (
            <span
              className={`shrink-0 leading-none ${compact ? 'text-xs' : 'text-sm'}`}
              aria-hidden="true"
            >
              {selectedOption.emoji}
            </span>
          )}
          <span
            className={`truncate ${
              selectedOption ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
          }`}
          aria-hidden="true"
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] flex items-end justify-center md:items-center md:p-4"
            onClick={(e) => {
              e.stopPropagation();
              closePanel(true);
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div
              className="animate-fade-in absolute inset-0 bg-black/55 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={panelTitle}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              className="animate-sheet-up pb-safe relative z-10 flex w-full flex-col overflow-hidden rounded-t-[24px] border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl md:max-w-sm md:rounded-2xl md:border md:pb-0"
            >
              {/* Drag handle indicator (mobile) */}
              <div className="flex justify-center pt-2.5 pb-1 md:hidden">
                <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
              </div>

              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3">
                <h3 className="truncate text-[15px] font-bold text-[var(--text-primary)]">
                  {panelTitle}
                </h3>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closePanel(true);
                  }}
                  aria-label="Fechar seleção"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Options list */}
              <div
                role="listbox"
                aria-label={panelTitle}
                className="thin-scroll flex max-h-[65vh] flex-col gap-1 overflow-y-auto p-3"
              >
                {options.map((opt) => {
                  const selected = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic('light');
                        onChange(opt.value);
                        closePanel(true);
                      }}
                      className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                        selected
                          ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] text-[var(--text-primary)]'
                          : 'border-transparent bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        {opt.dotColor && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                            style={{ backgroundColor: opt.dotColor }}
                            aria-hidden="true"
                          />
                        )}
                        {opt.emoji && (
                          <span className="shrink-0 text-base leading-none" aria-hidden="true">
                            {opt.emoji}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {opt.label}
                          </div>
                          {opt.description && (
                            <div className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                              {opt.description}
                            </div>
                          )}
                        </div>
                      </div>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
