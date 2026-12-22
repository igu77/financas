import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { triggerHaptic } from '../native/haptics';
import {
  clampNumber,
  computeButtonX,
  computeVerticalBounds,
  DEFAULT_FLOATING_BUTTON_POSITION,
  ratioToY,
  resolveSnapSide,
  yToRatio,
  type FloatingButtonPosition,
} from '../utils/floatingButton';

const STORAGE_KEY = 'horizonte_assistant_fab_pos_v1';
const BUTTON_SIZE = 52;
const EDGE_MARGIN = 12;
const DRAG_THRESHOLD_PX = 8;
const AUTO_DOCK_DELAY_MS = 2800;

export interface FloatingAssistantButtonProps {
  visible: boolean;
  onOpen: () => void;
  hasAlert?: boolean;
  aiActive?: boolean;
}

function loadSavedPosition(): FloatingButtonPosition {
  if (typeof window === 'undefined') return DEFAULT_FLOATING_BUTTON_POSITION;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_FLOATING_BUTTON_POSITION;
    const parsed = JSON.parse(raw) as Partial<FloatingButtonPosition>;
    const side = parsed.side === 'left' || parsed.side === 'right' ? parsed.side : 'right';
    const yRatio =
      typeof parsed.yRatio === 'number' && Number.isFinite(parsed.yRatio)
        ? clampNumber(parsed.yRatio, 0, 1)
        : DEFAULT_FLOATING_BUTTON_POSITION.yRatio;
    return { side, yRatio };
  } catch {
    return DEFAULT_FLOATING_BUTTON_POSITION;
  }
}

function savePosition(pos: FloatingButtonPosition): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
  } catch {
    // Ignore storage write restrictions
  }
}

function readViewport(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 390, height: 844 };
  return {
    width: Math.max(240, window.innerWidth),
    height: Math.max(320, window.innerHeight),
  };
}

export const FloatingAssistantButton: React.FC<FloatingAssistantButtonProps> = ({
  visible,
  onOpen,
  hasAlert = false,
  aiActive = false,
}) => {
  const [viewport, setViewport] = useState(readViewport);
  const [position, setPosition] = useState<FloatingButtonPosition>(loadSavedPosition);
  const [docked, setDocked] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(null);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const dockTimerRef = useRef<number | null>(null);
  const isDraggingRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const pointerStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    hasMoved: boolean;
  } | null>(null);

  const bounds = useMemo(() => {
    const isMobile = viewport.width < 768;
    return computeVerticalBounds(
      viewport.height,
      BUTTON_SIZE,
      72,
      isMobile ? 104 : 32
    );
  }, [viewport.height, viewport.width]);

  const restingX = useMemo(
    () => computeButtonX(position.side, docked, viewport.width, BUTTON_SIZE, EDGE_MARGIN),
    [position.side, docked, viewport.width]
  );

  const restingY = useMemo(
    () => Math.round(ratioToY(position.yRatio, bounds.minY, bounds.maxY)),
    [position.yRatio, bounds.minY, bounds.maxY]
  );

  const clearDockTimer = useCallback(() => {
    if (dockTimerRef.current !== null) {
      window.clearTimeout(dockTimerRef.current);
      dockTimerRef.current = null;
    }
  }, []);

  const scheduleAutoDock = useCallback(() => {
    clearDockTimer();
    dockTimerRef.current = window.setTimeout(() => {
      if (!isDraggingRef.current) {
        setDocked(true);
      }
    }, AUTO_DOCK_DELAY_MS);
  }, [clearDockTimer]);

  // Keep coordinates proportional on viewport resize / orientation change
  useEffect(() => {
    const handleResize = () => {
      setViewport(readViewport());
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Auto-dock lifecycle: start timer when visible, dock immediately on outside interaction or scroll
  useEffect(() => {
    if (!visible) {
      clearDockTimer();
      isDraggingRef.current = false;
      pointerStateRef.current = null;
      setIsDragging(false);
      setDragCoords(null);
      return;
    }

    setDocked(false);
    scheduleAutoDock();

    const handleOutsidePointerDown = (event: PointerEvent) => {
      if (isDraggingRef.current) return;
      const target = event.target as Node | null;
      if (buttonRef.current && target && buttonRef.current.contains(target)) {
        return;
      }
      clearDockTimer();
      setDocked(true);
    };

    const handleScroll = () => {
      if (isDraggingRef.current) return;
      clearDockTimer();
      setDocked(true);
    };

    window.addEventListener('pointerdown', handleOutsidePointerDown, {
      passive: true,
      capture: true,
    });
    window.addEventListener('scroll', handleScroll, {
      passive: true,
      capture: true,
    });

    return () => {
      clearDockTimer();
      window.removeEventListener('pointerdown', handleOutsidePointerDown, {
        capture: true,
      });
      window.removeEventListener('scroll', handleScroll, {
        capture: true,
      });
    };
  }, [visible, clearDockTimer, scheduleAutoDock]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    clearDockTimer();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
    pointerStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: restingX,
      originY: restingY,
      hasMoved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const p = pointerStateRef.current;
    if (!p || p.pointerId !== e.pointerId) return;

    const dx = e.clientX - p.startX;
    const dy = e.clientY - p.startY;

    if (!p.hasMoved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      p.hasMoved = true;
      isDraggingRef.current = true;
      setDocked(false);
      setIsDragging(true);
    }

    const nextX = clampNumber(p.originX + dx, 4, viewport.width - BUTTON_SIZE - 4);
    const nextY = clampNumber(p.originY + dy, bounds.minY, bounds.maxY);
    setDragCoords({ x: nextX, y: nextY });
  };

  const finishPointerInteraction = (
    e: React.PointerEvent<HTMLButtonElement>,
    cancelled: boolean
  ) => {
    const p = pointerStateRef.current;
    if (!p || p.pointerId !== e.pointerId) return;
    pointerStateRef.current = null;

    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    suppressNextClickRef.current = true;
    window.setTimeout(() => {
      suppressNextClickRef.current = false;
    }, 320);

    if (p.hasMoved) {
      const dx = e.clientX - p.startX;
      const dy = e.clientY - p.startY;
      const finalX = clampNumber(p.originX + dx, 4, viewport.width - BUTTON_SIZE - 4);
      const finalY = clampNumber(p.originY + dy, bounds.minY, bounds.maxY);

      const nextPos: FloatingButtonPosition = {
        side: resolveSnapSide(finalX + BUTTON_SIZE / 2, viewport.width),
        yRatio: yToRatio(finalY, bounds.minY, bounds.maxY),
      };

      isDraggingRef.current = false;
      setIsDragging(false);
      setDragCoords(null);
      setPosition(nextPos);
      savePosition(nextPos);
      setDocked(false);
      triggerHaptic('light');
      scheduleAutoDock();
      return;
    }

    isDraggingRef.current = false;
    setIsDragging(false);
    setDragCoords(null);

    if (!cancelled) {
      triggerHaptic('medium');
      onOpen();
    } else {
      scheduleAutoDock();
    }
  };

  const handleClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    triggerHaptic('medium');
    onOpen();
  };

  if (!visible) return null;

  const renderX = isDragging && dragCoords ? dragCoords.x : restingX;
  const renderY = isDragging && dragCoords ? dragCoords.y : restingY;

  const shapeClass =
    docked && !isDragging
      ? position.side === 'right'
        ? 'rounded-l-2xl rounded-r-md opacity-80 hover:opacity-100 shadow-md shadow-[#FF6B35]/25'
        : 'rounded-r-2xl rounded-l-md opacity-80 hover:opacity-100 shadow-md shadow-[#FF6B35]/25'
      : isDragging
        ? 'rounded-[18px] opacity-100 shadow-xl shadow-[#FF6B35]/40'
        : 'rounded-[18px] opacity-100 shadow-lg shadow-[#FF6B35]/30 hover:brightness-105';

  const iconShiftClass =
    docked && !isDragging
      ? position.side === 'right'
        ? '-translate-x-[10px] scale-[0.86]'
        : 'translate-x-[10px] scale-[0.86]'
      : 'translate-x-0 scale-100';

  const transformValue = isDragging
    ? `translate3d(${renderX}px, ${renderY}px, 0) scale(1.05)`
    : `translate3d(${renderX}px, ${renderY}px, 0)`;

  return (
    <button
      ref={buttonRef}
      type="button"
      data-testid="floating-assistant-button"
      data-side={position.side}
      data-docked={docked && !isDragging ? 'true' : 'false'}
      aria-label="Abrir Horizonte IA"
      title={aiActive ? 'Horizonte IA · Gemini ativo' : 'Horizonte IA'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointerInteraction(e, false)}
      onPointerCancel={(e) => finishPointerInteraction(e, true)}
      onClick={handleClick}
      style={{
        transform: transformValue,
        transition: isDragging
          ? 'none'
          : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease, border-radius 220ms ease',
      }}
      className={`no-print fixed top-0 left-0 z-[35] flex h-[52px] w-[52px] touch-none select-none items-center justify-center border border-white/25 bg-gradient-to-br from-[#FF7A45] to-[#FF5A1F] text-white outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      } ${shapeClass}`}
    >
      {/* Authorial minimalist chat bubble + 4-point sparkle icon */}
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`h-[25px] w-[25px] transition-transform duration-200 ${iconShiftClass}`}
      >
        <path
          d="M5.75 4.75h12.5A2.75 2.75 0 0 1 21 7.5v7.25a2.75 2.75 0 0 1-2.75 2.75h-6.1l-3.6 2.65a.65.65 0 0 1-1.03-.52V17.5H5.75A2.75 2.75 0 0 1 3 14.75V7.5a2.75 2.75 0 0 1 2.75-2.75Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path
          d="M12 7.55l.88 2.27 2.27.88-2.27.88L12 13.85l-.88-2.27-2.27-.88 2.27-.88L12 7.55Z"
          fill="currentColor"
        />
      </svg>

      {/* Discreet proactive alert dot (only when expanded and not dragging) */}
      {hasAlert && !docked && !isDragging && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-white ring-2 ring-[#FF5A1F]"
        />
      )}
    </button>
  );
};
