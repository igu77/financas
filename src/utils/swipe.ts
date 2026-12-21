export const SWIPE_AXIS_LOCK_PX = 10;
export const SWIPE_CLICK_SUPPRESS_PX = 8;
export const SWIPE_ACTION_THRESHOLD_PX = 68;
export const SWIPE_MAX_OFFSET_PX = 96;

export type SwipeAxis = 'undecided' | 'horizontal' | 'vertical';
export type SwipeReleaseAction = 'none' | 'right' | 'left';

/**
 * Decides gesture axis once finger travels at least `SWIPE_AXIS_LOCK_PX`.
 * Vertical movement wins whenever |dy| > |dx| so vertical scrolling is never blocked.
 */
export function detectSwipeAxis(dx: number, dy: number): SwipeAxis {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < SWIPE_AXIS_LOCK_PX && absY < SWIPE_AXIS_LOCK_PX) {
    return 'undecided';
  }
  return absY > absX ? 'vertical' : 'horizontal';
}

/**
 * Computes damped horizontal offset clamped to [-96, +96] respecting enabled directions.
 */
export function computeSwipeOffset(
  rawDx: number,
  canSwipeRight: boolean,
  canSwipeLeft: boolean
): number {
  if (rawDx > 0 && !canSwipeRight) return 0;
  if (rawDx < 0 && !canSwipeLeft) return 0;

  const abs = Math.abs(rawDx);
  const sign = rawDx >= 0 ? 1 : -1;
  const damped =
    abs <= SWIPE_ACTION_THRESHOLD_PX
      ? abs
      : SWIPE_ACTION_THRESHOLD_PX + (abs - SWIPE_ACTION_THRESHOLD_PX) * 0.45;
  return sign * Math.min(SWIPE_MAX_OFFSET_PX, Math.round(damped * 10) / 10);
}

/**
 * Resolves which swipe action (if any) should fire on touch release.
 */
export function resolveSwipeRelease(
  offsetX: number,
  canSwipeRight: boolean,
  canSwipeLeft: boolean
): SwipeReleaseAction {
  if (canSwipeRight && offsetX >= SWIPE_ACTION_THRESHOLD_PX) return 'right';
  if (canSwipeLeft && offsetX <= -SWIPE_ACTION_THRESHOLD_PX) return 'left';
  return 'none';
}
