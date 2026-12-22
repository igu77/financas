export type FloatingSide = 'left' | 'right';

export interface FloatingButtonPosition {
  side: FloatingSide;
  /** Vertical normalized position in [0, 1] between minY and maxY */
  yRatio: number;
}

export const DEFAULT_FLOATING_BUTTON_POSITION: FloatingButtonPosition = {
  side: 'right',
  yRatio: 0.66,
};

export function clampNumber(value: number, min: number, max: number): number {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  if (!Number.isFinite(value)) return low;
  if (value < low) return low;
  if (value > high) return high;
  return value;
}

export function computeVerticalBounds(
  viewportHeight: number,
  buttonSize: number,
  topSafe: number,
  bottomSafe: number
): { minY: number; maxY: number } {
  const safeHeight = Number.isFinite(viewportHeight) ? Math.max(0, viewportHeight) : 0;
  const safeSize = Number.isFinite(buttonSize) ? Math.max(0, buttonSize) : 0;
  const minY = Math.max(0, Number.isFinite(topSafe) ? topSafe : 0);
  const rawMaxY = safeHeight - (Number.isFinite(bottomSafe) ? bottomSafe : 0) - safeSize;
  const maxY = Math.max(minY, rawMaxY);
  return { minY, maxY };
}

export function yToRatio(y: number, minY: number, maxY: number): number {
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) {
    return 0.5;
  }
  const clamped = clampNumber(y, minY, maxY);
  return clampNumber((clamped - minY) / (maxY - minY), 0, 1);
}

export function ratioToY(ratio: number, minY: number, maxY: number): number {
  const safeMin = Number.isFinite(minY) ? minY : 0;
  const safeMax = Number.isFinite(maxY) ? Math.max(safeMin, maxY) : safeMin;
  const clampedRatio = clampNumber(ratio, 0, 1);
  return safeMin + clampedRatio * (safeMax - safeMin);
}

export function resolveSnapSide(centerX: number, viewportWidth: number): FloatingSide {
  const half = (Number.isFinite(viewportWidth) ? viewportWidth : 0) / 2;
  return centerX < half ? 'left' : 'right';
}

export function computeButtonX(
  side: FloatingSide,
  docked: boolean,
  viewportWidth: number,
  buttonSize: number,
  edgeMargin = 12
): number {
  const safeWidth = Number.isFinite(viewportWidth) ? Math.max(buttonSize, viewportWidth) : buttonSize;
  if (docked) {
    // 46% tucked outside the edge, 54% visible as a smooth clickable tab
    return side === 'right'
      ? Math.round(safeWidth - buttonSize * 0.54)
      : Math.round(-buttonSize * 0.46);
  }
  return side === 'right'
    ? Math.max(edgeMargin, safeWidth - buttonSize - edgeMargin)
    : edgeMargin;
}
