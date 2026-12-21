import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  addDaysToISO,
  addMonthsToYM,
  formatDateBR,
  formatMonthFull,
  getDaysInMonth,
  getTodaySaoPaulo,
  getWeekdayUTC,
  parseISODate,
  toISODate,
} from '../utils/format';
import { triggerHaptic } from '../native/haptics';

export interface AppDatePickerProps {
  id?: string;
  value: string;
  onChange: (isoDate: string) => void;
  title?: string;
  placeholder?: string;
  ariaLabel?: string;
  todayStr?: string;
  allowClear?: boolean;
  compact?: boolean;
  className?: string;
  disabled?: boolean;
}

const WEEKDAY_HEADERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTH_LABELS_SHORT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const AppDatePicker: React.FC<AppDatePickerProps> = ({
  id,
  value,
  onChange,
  title,
  placeholder = 'Selecionar data',
  ariaLabel,
  todayStr,
  allowClear = false,
  compact = false,
  className = '',
  disabled = false,
}) => {
  const resolvedToday = useMemo(
    () => (todayStr && ISO_DATE_RE.test(todayStr) ? todayStr : getTodaySaoPaulo()),
    [todayStr]
  );

  const hasValidValue = ISO_DATE_RE.test(value);
  const initialParts = parseISODate(hasValidValue ? value : resolvedToday);

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [pickerMode, setPickerMode] = useState<'days' | 'months'>('days');
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const panelTitle = title || ariaLabel || 'Selecionar data';

  const closePanel = useCallback((restoreFocus = true) => {
    setOpen(false);
    setPickerMode('days');
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  // Synchronize calendar month/year whenever panel opens
  useEffect(() => {
    if (!open) return;
    const target = ISO_DATE_RE.test(value) ? value : resolvedToday;
    const parsed = parseISODate(target);
    setViewYear(parsed.year);
    setViewMonth(parsed.month);
    setPickerMode('days');
  }, [open, value, resolvedToday]);

  // Capture-phase Escape handler so parent modals stay open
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

  const handleSelectISO = (iso: string) => {
    triggerHaptic('light');
    onChange(iso);
    closePanel(true);
  };

  const handleStepPrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (pickerMode === 'months') {
      setViewYear((y) => y - 1);
      return;
    }
    const next = addMonthsToYM(viewYear, viewMonth, -1);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const handleStepNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (pickerMode === 'months') {
      setViewYear((y) => y + 1);
      return;
    }
    const next = addMonthsToYM(viewYear, viewMonth, 1);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const quickChips = useMemo(
    () => [
      { label: 'Ontem', iso: addDaysToISO(resolvedToday, -1) },
      { label: 'Hoje', iso: resolvedToday },
      { label: 'Amanhã', iso: addDaysToISO(resolvedToday, 1) },
    ],
    [resolvedToday]
  );

  const firstWeekday = getWeekdayUTC(viewYear, viewMonth, 1);
  const daysInMonth = getDaysInMonth(viewYear, viewMonth);
  const todayParts = parseISODate(resolvedToday);
  const selectedParts = hasValidValue ? parseISODate(value) : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleTriggerClick}
        className={`inline-flex w-full items-center justify-between gap-1.5 rounded-xl border bg-[var(--bg-surface)] text-left text-[var(--text-primary)] transition-colors outline-none focus-visible:border-[var(--accent-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/20 disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'min-h-[44px] px-3 py-2 text-sm'
        } ${
          open
            ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/20'
            : 'border-[var(--border-strong)] hover:border-[var(--text-muted)]'
        } ${className}`}
      >
        <span
          className={`min-w-0 truncate tabular-nums ${
            hasValidValue ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
          }`}
        >
          {hasValidValue ? formatDateBR(value) : placeholder}
        </span>
        <Calendar
          className={`shrink-0 transition-colors ${compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} ${
            open ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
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
              className="animate-sheet-up pb-safe relative z-10 flex w-full flex-col overflow-hidden rounded-t-[24px] border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl md:max-w-[340px] md:rounded-2xl md:border md:pb-0"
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
                  aria-label="Fechar calendário"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Calendar Content */}
              <div className="flex flex-col gap-3 p-4">
                {/* Quick shortcuts row */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {quickChips.map((chip) => {
                    const active = hasValidValue && value === chip.iso;
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectISO(chip.iso);
                        }}
                        className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}

                  {allowClear && hasValidValue && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectISO('');
                      }}
                      className="ml-auto min-h-[32px] rounded-lg px-2.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      Sem data
                    </button>
                  )}
                </div>

                {/* Month & Year Navigation Bar */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleStepPrev}
                    aria-label={pickerMode === 'months' ? 'Ano anterior' : 'Mês anterior'}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPickerMode((m) => (m === 'days' ? 'months' : 'days'));
                    }}
                    aria-label={
                      pickerMode === 'days'
                        ? 'Escolher mês e ano rapidamente'
                        : 'Voltar para os dias do mês'
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="tabular-nums">
                      {pickerMode === 'days' ? formatMonthFull(viewYear, viewMonth) : viewYear}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform duration-200 ${
                        pickerMode === 'months' ? 'rotate-180 text-[var(--accent-primary)]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={handleStepNext}
                    aria-label={pickerMode === 'months' ? 'Próximo ano' : 'Próximo mês'}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                {pickerMode === 'days' ? (
                  <div>
                    {/* Weekday Headers */}
                    <div className="mb-1 grid grid-cols-7 gap-1" aria-hidden="true">
                      {WEEKDAY_HEADERS.map((letter, idx) => (
                        <span
                          key={`${letter}-${idx}`}
                          className="py-1 text-center text-[11px] font-semibold text-[var(--text-muted)]"
                        >
                          {letter}
                        </span>
                      ))}
                    </div>

                    {/* Day Grid */}
                    <div className="grid grid-cols-7 gap-1">
                      {Array.from({ length: firstWeekday }).map((_, idx) => (
                        <span key={`pad-${idx}`} aria-hidden="true" />
                      ))}
                      {Array.from({ length: daysInMonth }, (_, idx) => {
                        const day = idx + 1;
                        const iso = toISODate(viewYear, viewMonth, day);
                        const isSelected = hasValidValue && value === iso;
                        const isToday = iso === resolvedToday;

                        return (
                          <button
                            key={iso}
                            type="button"
                            aria-label={formatDateBR(iso)}
                            aria-pressed={isSelected}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectISO(iso);
                            }}
                            className={`flex min-h-[40px] w-full items-center justify-center rounded-xl text-sm tabular-nums transition-colors ${
                              isSelected
                                ? 'bg-[var(--accent-primary)] font-bold text-white shadow-sm'
                                : isToday
                                  ? 'border border-[var(--accent-primary)]/50 bg-[var(--accent-primary-soft)] font-semibold text-[var(--accent-primary)]'
                                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] active:bg-[var(--bg-elevated)]'
                            }`}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* 12-Month Quick Picker */
                  <div className="grid grid-cols-3 gap-2 py-1">
                    {MONTH_LABELS_SHORT.map((label, idx) => {
                      const monthNum = idx + 1;
                      const isCurrentView = monthNum === viewMonth;
                      const isSelectedMonth =
                        selectedParts?.year === viewYear && selectedParts?.month === monthNum;
                      const isTodayMonth =
                        todayParts.year === viewYear && todayParts.month === monthNum;

                      return (
                        <button
                          key={label}
                          type="button"
                          aria-label={`${formatMonthFull(viewYear, monthNum)}`}
                          aria-pressed={isSelectedMonth}
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewMonth(monthNum);
                            setPickerMode('days');
                          }}
                          className={`min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                            isSelectedMonth
                              ? 'bg-[var(--accent-primary)] font-bold text-white shadow-sm'
                              : isCurrentView
                                ? 'border border-[var(--accent-primary)]/40 bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                                : isTodayMonth
                                  ? 'border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                                  : 'border border-transparent bg-[var(--bg-subtle)]/60 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
