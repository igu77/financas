import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { hexToHsv, hsvToHex, hueToHex, normalizeHexColor, type HSVColor } from '../utils/color';
import { triggerHaptic } from '../native/haptics';

export interface AppColorPickerProps {
  open: boolean;
  value: string;
  onChange: (hex: string) => void;
  onClose: () => void;
  title?: string;
}

export const AppColorPicker: React.FC<AppColorPickerProps> = ({
  open,
  value,
  onChange,
  onClose,
  title = 'Escolher cor',
}) => {
  const [hsv, setHsv] = useState<HSVColor>(() => hexToHsv(normalizeHexColor(value)));
  const svAreaRef = useRef<HTMLDivElement | null>(null);
  const hueBarRef = useRef<HTMLDivElement | null>(null);
  const draggingSvRef = useRef(false);
  const draggingHueRef = useRef(false);

  // Sync draft HSV whenever the picker opens
  useEffect(() => {
    if (!open) return;
    setHsv(hexToHsv(normalizeHexColor(value)));
  }, [open, value]);

  // Capture-phase Escape handler so parent modals remain open
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [open, onClose]);

  const updateSvFromClientPoint = useCallback((clientX: number, clientY: number) => {
    const el = svAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const s = Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100));
    const v = Math.min(100, Math.max(0, (1 - (clientY - rect.top) / rect.height) * 100));
    setHsv((prev) => ({ ...prev, s, v }));
  }, []);

  const updateHueFromClientPoint = useCallback((clientX: number) => {
    const el = hueBarRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;

    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const h = ratio >= 1 ? 359.9 : ratio * 360;
    setHsv((prev) => ({ ...prev, h }));
  }, []);

  const handleSvPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    draggingSvRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    updateSvFromClientPoint(e.clientX, e.clientY);
  };

  const handleSvPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSvRef.current) return;
    e.stopPropagation();
    updateSvFromClientPoint(e.clientX, e.clientY);
  };

  const handleSvPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSvRef.current) return;
    e.stopPropagation();
    draggingSvRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture was already released
    }
  };

  const handleHuePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    draggingHueRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture errors
    }
    updateHueFromClientPoint(e.clientX);
  };

  const handleHuePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingHueRef.current) return;
    e.stopPropagation();
    updateHueFromClientPoint(e.clientX);
  };

  const handleHuePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingHueRef.current) return;
    e.stopPropagation();
    draggingHueRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture was already released
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const draftHex = hsvToHex(hsv.h, hsv.s, hsv.v);
  const pureHueHex = hueToHex(hsv.h);
  const hueRatio = Math.min(1, Math.max(0, hsv.h / 360));

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center md:items-center md:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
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
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className="animate-sheet-up pb-safe relative z-10 flex w-full flex-col overflow-hidden rounded-t-[24px] border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl md:max-w-[340px] md:rounded-2xl md:border md:pb-5"
      >
        {/* Drag handle indicator (mobile) */}
        <div className="-mt-2.5 mb-3 flex justify-center md:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Header */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="truncate text-[16px] font-bold text-[var(--text-primary)]">{title}</h3>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Fechar seletor de cor"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 2D Saturation × Brightness Area */}
        <div
          ref={svAreaRef}
          role="slider"
          aria-label="Ajustar saturação e brilho"
          aria-valuetext={`${Math.round(hsv.s)}% saturação, ${Math.round(hsv.v)}% brilho`}
          tabIndex={0}
          onPointerDown={handleSvPointerDown}
          onPointerMove={handleSvPointerMove}
          onPointerUp={handleSvPointerUp}
          onPointerCancel={handleSvPointerUp}
          className="relative h-48 w-full cursor-crosshair overflow-hidden rounded-2xl touch-none select-none ring-1 ring-black/10 dark:ring-white/10"
          style={{ backgroundColor: pureHueHex }}
        >
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: 'linear-gradient(to right, #FFFFFF, rgba(255, 255, 255, 0))' }}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{ background: 'linear-gradient(to bottom, rgba(0, 0, 0, 0), #000000)' }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
            style={{
              left: `${hsv.s}%`,
              top: `${100 - hsv.v}%`,
              backgroundColor: draftHex,
            }}
          />
        </div>

        {/* Hue Spectrum Slider */}
        <div className="mt-4">
          <div
            ref={hueBarRef}
            role="slider"
            aria-label="Ajustar matiz"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(hsv.h)}
            tabIndex={0}
            onPointerDown={handleHuePointerDown}
            onPointerMove={handleHuePointerMove}
            onPointerUp={handleHuePointerUp}
            onPointerCancel={handleHuePointerUp}
            className="relative h-6 w-full cursor-pointer rounded-full touch-none select-none ring-1 ring-black/10 dark:ring-white/10"
            style={{
              background:
                'linear-gradient(to right, #FF0000 0%, #FFFF00 17%, #00FF00 33%, #00FFFF 50%, #0000FF 67%, #FF00FF 83%, #FF0000 100%)',
            }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
              style={{
                left: `calc(14px + (100% - 28px) * ${hueRatio})`,
                backgroundColor: pureHueHex,
              }}
            />
          </div>
        </div>

        {/* Clean Footer (color preview dot + Cancel / Apply, no hex or color name) */}
        <div className="mt-5 flex items-center justify-between gap-3">
          <span
            aria-label="Cor selecionada"
            className="h-9 w-9 shrink-0 rounded-full ring-2 ring-[var(--border-strong)] shadow-xs"
            style={{ backgroundColor: draftHex }}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic('light');
                onChange(draftHex);
                onClose();
              }}
              className="min-h-[40px] rounded-xl bg-[var(--accent-cta)] px-5 text-sm font-semibold text-[var(--text-inverse)] shadow-xs transition-opacity hover:opacity-90 active:scale-[0.98]"
            >
              Aplicar
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
