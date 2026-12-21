import React, { useRef, useState } from 'react';
import { CheckCircle2, Trash2 } from 'lucide-react';
import { triggerHaptic } from '../native/haptics';
import {
  computeSwipeOffset,
  detectSwipeAxis,
  resolveSwipeRelease,
  SWIPE_ACTION_THRESHOLD_PX,
  SWIPE_CLICK_SUPPRESS_PX,
  type SwipeAxis,
} from '../utils/swipe';

interface SwipeableEntryRowProps {
  canToggleStatus: boolean;
  canDelete: boolean;
  rightLabel: string;
  leftLabel?: string;
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  children: React.ReactNode;
}

export const SwipeableEntryRow: React.FC<SwipeableEntryRowProps> = ({
  canToggleStatus,
  canDelete,
  rightLabel,
  leftLabel = 'Excluir',
  onSwipeRight,
  onSwipeLeft,
  children,
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const axisRef = useRef<SwipeAxis>('undecided');
  const offsetRef = useRef(0);
  const crossedThresholdRef = useRef(false);
  const didDragRef = useRef(false);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  const swipingEnabled = canToggleStatus || canDelete;

  const scheduleClearClickSuppression = () => {
    if (suppressTimerRef.current !== null) {
      window.clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressTimerRef.current = null;
    }, 260);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!swipingEnabled || e.touches.length !== 1) return;
    const touch = e.touches[0];
    startXRef.current = touch.clientX;
    startYRef.current = touch.clientY;
    axisRef.current = 'undecided';
    offsetRef.current = 0;
    crossedThresholdRef.current = false;
    didDragRef.current = false;
    suppressClickRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!swipingEnabled || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - startXRef.current;
    const dy = touch.clientY - startYRef.current;

    if (axisRef.current === 'undecided') {
      const detected = detectSwipeAxis(dx, dy);
      if (detected === 'undecided') return;
      axisRef.current = detected;
      if (detected === 'vertical') return;
      setIsDragging(true);
    }

    if (axisRef.current !== 'horizontal') return;

    const nextOffset = computeSwipeOffset(dx, canToggleStatus, canDelete);
    if (Math.abs(dx) > SWIPE_CLICK_SUPPRESS_PX) {
      didDragRef.current = true;
    }

    const absOffset = Math.abs(nextOffset);
    if (absOffset >= SWIPE_ACTION_THRESHOLD_PX && !crossedThresholdRef.current) {
      crossedThresholdRef.current = true;
      triggerHaptic('medium');
    } else if (absOffset < SWIPE_ACTION_THRESHOLD_PX - 8) {
      crossedThresholdRef.current = false;
    }

    offsetRef.current = nextOffset;
    setOffsetX(nextOffset);
  };

  const finishGesture = (cancelled: boolean) => {
    if (!swipingEnabled) return;
    const finalOffset = offsetRef.current;
    const dragged = didDragRef.current;

    axisRef.current = 'undecided';
    offsetRef.current = 0;
    crossedThresholdRef.current = false;
    didDragRef.current = false;
    setIsDragging(false);
    setOffsetX(0);

    if (dragged) {
      suppressClickRef.current = true;
      scheduleClearClickSuppression();
    }

    if (cancelled) return;

    const action = resolveSwipeRelease(finalOffset, canToggleStatus, canDelete);
    if (action === 'right') {
      triggerHaptic('success');
      onSwipeRight?.();
    } else if (action === 'left') {
      triggerHaptic('warning');
      onSwipeLeft?.();
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
    }
  };

  const showRightBacking = canToggleStatus && offsetX > 0;
  const showLeftBacking = canDelete && offsetX < 0;
  const pastThreshold = Math.abs(offsetX) >= SWIPE_ACTION_THRESHOLD_PX;

  return (
    <div
      className="relative overflow-hidden rounded-xl"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => finishGesture(false)}
      onTouchCancel={() => finishGesture(true)}
      onClickCapture={handleClickCapture}
    >
      {/* Right-swipe action backdrop (mark Paid / Pending) */}
      {showRightBacking && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-start gap-2 rounded-xl px-4 transition-opacity"
          style={{
            backgroundColor: 'var(--status-green-bg)',
            color: 'var(--status-green-text)',
          }}
        >
          <CheckCircle2
            className={`h-5 w-5 shrink-0 transition-transform duration-150 ${
              pastThreshold ? 'scale-110' : 'scale-95 opacity-80'
            }`}
          />
          <span className="text-xs font-bold tracking-tight">{rightLabel}</span>
        </div>
      )}

      {/* Left-swipe action backdrop (delete) */}
      {showLeftBacking && (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-end gap-2 rounded-xl px-4 transition-opacity"
          style={{
            backgroundColor: 'var(--status-danger-bg)',
            color: 'var(--status-danger-text)',
          }}
        >
          <span className="text-xs font-bold tracking-tight">{leftLabel}</span>
          <Trash2
            className={`h-5 w-5 shrink-0 transition-transform duration-150 ${
              pastThreshold ? 'scale-110' : 'scale-95 opacity-80'
            }`}
          />
        </div>
      )}

      {/* Sliding foreground content */}
      <div
        className="relative z-10 bg-[var(--bg-surface)]"
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging ? 'none' : 'transform 180ms ease-out',
        }}
      >
        {children}
      </div>
    </div>
  );
};
