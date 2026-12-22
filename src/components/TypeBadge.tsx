import React from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, Layers, Repeat } from 'lucide-react';
import type { BalanceTier, EntryType, GridColumnKey, MobileColumnFilter } from '../types/finance';

export type BadgeKind =
  | 'entrada'
  | 'saida'
  | 'diario'
  | 'diario_prev'
  | 'economia'
  | 'cartao'
  | 'todas'
  | 'assinatura';

interface TypeBadgeProps {
  kind: BadgeKind;
  size?: 'xs' | 'sm' | 'md';
  muted?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-4 h-4 text-[9px]',
  sm: 'w-[18px] h-[18px] text-[10px]',
  md: 'w-6 h-6 text-xs',
};

/** Exact circular micro-badge matching the visual reference */
export const TypeBadge: React.FC<TypeBadgeProps> = ({ kind, size = 'sm', muted = false, className = '' }) => {
  const s = SIZE_CLASSES[size];
  const opacity = muted ? 'opacity-30' : 'opacity-100';
  const iconSize = size === 'md' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5';

  if (kind === 'todas') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white ${s} ${opacity} ${className}`}
      >
        <Layers className={iconSize} strokeWidth={2.5} />
      </span>
    );
  }
  if (kind === 'assinatura') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#6366F1] text-white ${s} ${opacity} ${className}`}
      >
        <Repeat className={iconSize} strokeWidth={2.6} />
      </span>
    );
  }
  if (kind === 'entrada') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--type-entrada)] text-white ${s} ${opacity} ${className}`}
      >
        <ArrowDownLeft className={iconSize} strokeWidth={2.8} />
      </span>
    );
  }
  if (kind === 'saida') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--type-saida)] text-white ${s} ${opacity} ${className}`}
      >
        <ArrowUpRight className={iconSize} strokeWidth={2.8} />
      </span>
    );
  }
  if (kind === 'diario') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--type-diario)] text-white font-bold leading-none ${s} ${opacity} ${className}`}
      >
        D
      </span>
    );
  }
  if (kind === 'diario_prev') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-[var(--type-diario)] text-[var(--type-diario)] font-bold leading-none bg-transparent ${s} ${opacity} ${className}`}
      >
        D
      </span>
    );
  }
  if (kind === 'economia') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--type-economia)] text-white font-bold leading-none ${s} ${opacity} ${className}`}
      >
        E
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--type-cartao)] text-white font-bold leading-none ${s} ${opacity} ${className}`}
    >
      C
    </span>
  );
};

export function columnToBadgeKind(col: GridColumnKey): BadgeKind {
  if (col === 'entradas') return 'entrada';
  if (col === 'saidas') return 'saida';
  if (col === 'diarios') return 'diario';
  if (col === 'economias') return 'economia';
  return 'cartao';
}

export function mobileColumnToBadgeKind(col: MobileColumnFilter): BadgeKind {
  if (col === 'todas') return 'todas';
  if (col === 'assinaturas') return 'assinatura';
  return columnToBadgeKind(col);
}

export function entryTypeToBadgeKind(type: EntryType, delta?: number): BadgeKind {
  if (type === 'entrada') return 'entrada';
  if (type === 'diario') return 'diario';
  if (type === 'economia') return 'economia';
  if (type === 'cartao') return 'cartao';
  if (type === 'conciliacao') return (delta ?? 0) >= 0 ? 'entrada' : 'saida';
  return 'saida';
}

/** Custom brand mark (clean horizon-wallet glyph in brand orange) */
export const BrandMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
    <rect x="2" y="5" width="24" height="19" rx="5" fill="#FF6B35" />
    <path d="M2 10.5H26" stroke="#FFFFFF" strokeWidth="2" strokeOpacity="0.45" />
    <rect x="6" y="14" width="5" height="3.5" rx="1" fill="#8FF7BD" />
    <rect x="12" y="14" width="5" height="3.5" rx="1" fill="#FBE9B7" />
    <rect x="18" y="14" width="4" height="3.5" rx="1" fill="#EA6D71" />
    <circle cx="8" cy="7.8" r="1.2" fill="#FFFFFF" />
  </svg>
);

/** Calendar icon showing the actual current day number (matches reference header) */
export const TodayCalendarIcon: React.FC<{ day: number; size?: 'sm' | 'md' }> = ({
  day,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';
  return (
    <span
      className={`inline-flex flex-col overflow-hidden rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-subtle)] ${dim}`}
      aria-hidden="true"
    >
      <span className="h-[7px] w-full bg-[#F97316]" />
      <span className="flex flex-1 items-center justify-center text-[11px] font-bold leading-none text-[var(--text-primary)] tabular-nums">
        {day}
      </span>
    </span>
  );
};

/** Dynamic 3x3 Horizonte de Saldos mini traffic-light grid icon */
export const HorizonGridIcon: React.FC<{ tiers?: BalanceTier[]; size?: 'sm' | 'md' }> = ({
  tiers,
  size = 'md',
}) => {
  const defaultColors = [
    'var(--status-green-deep-bg)',
    'var(--status-green-bg)',
    'var(--status-yellow-bg)',
    'var(--status-green-bg)',
    'var(--status-danger-deep-bg)',
    'var(--status-green-deep-bg)',
    'var(--status-yellow-bg)',
    'var(--status-green-deep-bg)',
    'var(--status-green-bg)',
  ];
  const colorFor = (tier: BalanceTier): string => {
    switch (tier) {
      case 'danger_deep':
        return 'var(--status-danger-deep-bg)';
      case 'danger':
        return 'var(--status-danger-bg)';
      case 'yellow':
        return 'var(--status-yellow-bg)';
      case 'green':
        return 'var(--status-green-bg)';
      case 'green_deep':
        return 'var(--status-green-deep-bg)';
    }
  };
  const cells = Array.from({ length: 9 }, (_, i) =>
    tiers && tiers[i] ? colorFor(tiers[i]) : defaultColors[i]
  );
  const dim = size === 'sm' ? 'w-5 h-5 gap-[2px]' : 'w-[26px] h-[26px] gap-[2px]';
  return (
    <span className={`grid grid-cols-3 grid-rows-3 rounded-[4px] ${dim}`} aria-hidden="true">
      {cells.map((bg, i) => (
        <span key={i} className="rounded-[2px]" style={{ backgroundColor: bg }} />
      ))}
    </span>
  );
};

/** Pastel pentagon/chevron tag swatch matching screenshot 3 */
export const TagChevronSwatch: React.FC<{ color: string; className?: string }> = ({
  color,
  className = 'w-4 h-3.5',
}) => (
  <svg viewBox="0 0 18 14" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
    <path d="M1 2.5C1 1.67 1.67 1 2.5 1H12.2L17 7L12.2 13H2.5C1.67 13 1 12.33 1 11.5V2.5Z" fill={color} />
  </svg>
);

/** Green triangle corner checkmark for past days (matches screenshot 1) */
export const PastDayCheckTriangle: React.FC = () => (
  <span className="pointer-events-none absolute top-0 right-0 h-4 w-4 overflow-hidden" aria-hidden="true">
    <span
      className="absolute top-0 right-0 h-0 w-0"
      style={{
        borderTop: '16px solid var(--check-corner)',
        borderLeft: '16px solid transparent',
      }}
    />
    <Check className="absolute top-[1px] right-[1px] h-[8px] w-[8px] text-white" strokeWidth={3.5} />
  </span>
);

export function getTierCellStyle(tier: BalanceTier): React.CSSProperties {
  switch (tier) {
    case 'danger_deep':
      return {
        backgroundColor: 'var(--status-danger-deep-bg)',
        color: 'var(--status-danger-deep-text)',
      };
    case 'danger':
      return {
        backgroundColor: 'var(--status-danger-bg)',
        color: 'var(--status-danger-text)',
      };
    case 'yellow':
      return {
        backgroundColor: 'var(--status-yellow-bg)',
        color: 'var(--status-yellow-text)',
      };
    case 'green':
      return {
        backgroundColor: 'var(--status-green-bg)',
        color: 'var(--status-green-text)',
      };
    case 'green_deep':
      return {
        backgroundColor: 'var(--status-green-deep-bg)',
        color: 'var(--status-green-deep-text)',
      };
  }
}
