import React from 'react';
import {
  Bot,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Menu as MenuIcon,
  Plus,
  Table2,
  Tags,
} from 'lucide-react';
import type { AppTab, BalanceTier } from '../types/finance';
import { formatMonthShort, parseISODate } from '../utils/format';
import { triggerHaptic } from '../native/haptics';
import { BrandMark, HorizonGridIcon, TodayCalendarIcon } from './TypeBadge';

interface DesktopSidebarProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onOpenAdd: () => void;
  onGoToday: () => void;
  onOpenHorizon: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  todayStr: string;
  horizonTiers: BalanceTier[];
}

/** Compact left sidebar matching desktop screenshot 4 */
export const DesktopSidebar: React.FC<DesktopSidebarProps> = ({
  activeTab,
  onChangeTab,
  onOpenAdd,
  onGoToday,
  onOpenHorizon,
  collapsed,
  onToggleCollapse,
  todayStr,
  horizonTiers,
}) => {
  const { day: todayDay } = parseISODate(todayStr);

  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'saldos', label: 'saldos', icon: <Table2 className="h-[18px] w-[18px]" /> },
    { id: 'totais', label: 'totais', icon: <Calculator className="h-[18px] w-[18px]" /> },
    { id: 'tags', label: 'tags', icon: <Tags className="h-[18px] w-[18px]" /> },
    { id: 'menu', label: 'menu', icon: <MenuIcon className="h-[18px] w-[18px]" /> },
  ];

  return (
    <aside
      className={`no-print hidden shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-[width] duration-200 md:flex ${
        collapsed ? 'w-[68px]' : 'w-[186px]'
      }`}
    >
      {/* Brand */}
      <button
        type="button"
        onClick={() => onChangeTab('saldos')}
        className={`flex h-16 items-center gap-2.5 border-b border-[var(--border-hairline)] px-4 text-left ${
          collapsed ? 'justify-center px-0' : ''
        }`}
        aria-label="Horizonte de Saldos"
      >
        <BrandMark className="h-7 w-7 shrink-0" />
        {!collapsed && (
          <span className="truncate text-[14px] font-bold tracking-tight text-[var(--text-primary)]">
            horizonte
          </span>
        )}
      </button>

      {/* Main Nav */}
      <nav className="flex flex-col gap-0.5 py-3" aria-label="Navegação principal">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              title={item.label}
              className={`relative flex h-11 items-center gap-3 px-4 text-[13.5px] lowercase transition-colors ${
                collapsed ? 'justify-center px-0' : ''
              } ${
                active
                  ? 'font-semibold text-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
                  : 'font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-[var(--accent-primary)]"
                />
              )}
              {item.icon}
              {!collapsed && <span className="whitespace-nowrap">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="mx-3 border-t border-[var(--border-hairline)]" />

      {/* + adicionar primary action */}
      <div className="p-3">
        <button
          type="button"
          onClick={onOpenAdd}
          aria-label="Adicionar lançamento"
          className={`flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--accent-cta)] text-[13px] font-semibold lowercase text-[var(--text-inverse)] transition-colors hover:bg-[var(--accent-cta-hover)] ${
            collapsed ? 'px-0' : 'px-3'
          }`}
        >
          <Plus className="h-4 w-4 shrink-0" strokeWidth={2.8} />
          {!collapsed && <span className="whitespace-nowrap">adicionar</span>}
        </button>
      </div>

      <div className="mx-3 border-t border-[var(--border-hairline)]" />

      {/* Quick shortcuts: ir pra hoje & horizonte */}
      <div className="flex flex-col gap-1 py-3">
        <button
          type="button"
          onClick={onGoToday}
          title="Ir para hoje"
          className={`flex h-10 items-center gap-3 px-4 text-[13px] font-medium lowercase text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <TodayCalendarIcon day={todayDay} size="sm" />
          {!collapsed && <span className="whitespace-nowrap">ir pra hoje</span>}
        </button>

        <button
          type="button"
          onClick={onOpenHorizon}
          title="Horizonte de Saldos"
          className={`flex h-10 items-center gap-3 px-4 text-[13px] font-medium lowercase text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] ${
            collapsed ? 'justify-center px-0' : ''
          }`}
        >
          <HorizonGridIcon tiers={horizonTiers} size="sm" />
          {!collapsed && <span className="whitespace-nowrap">horizonte</span>}
        </button>
      </div>

      {/* Collapse toggle */}
      <div className="mt-auto border-t border-[var(--border-hairline)] p-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
          className="flex h-9 w-full items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
};

interface MobileHeaderProps {
  year: number;
  month: number;
  todayStr: string;
  horizonTiers: BalanceTier[];
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onGoToday: () => void;
  onOpenAssistant: () => void;
  showAssistantButton?: boolean;
  onOpenHorizon: () => void;
  onOpenMonthPicker: () => void;
}

/** Mobile top bar matching screenshots 1, 2, 3 with balanced shortcuts */
export const MobileHeader: React.FC<MobileHeaderProps> = ({
  year,
  month,
  todayStr,
  horizonTiers,
  privacyMode,
  onTogglePrivacy,
  onPrevMonth,
  onNextMonth,
  onGoToday,
  onOpenAssistant,
  showAssistantButton = false,
  onOpenHorizon,
  onOpenMonthPicker,
}) => {
  const { day: todayDay } = parseISODate(todayStr);

  return (
    <header className="no-print pt-safe px-safe sticky top-0 z-30 flex min-h-[calc(56px+env(safe-area-inset-top,0px))] items-center justify-between gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2 backdrop-blur-md md:hidden">
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onGoToday}
          aria-label="Ir para hoje"
          className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors active:bg-[var(--bg-subtle)]"
        >
          <TodayCalendarIcon day={todayDay} size="md" />
        </button>
        {showAssistantButton && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onOpenAssistant();
            }}
            aria-label="Abrir Horizonte IA"
            title="Horizonte IA"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--accent-primary)] transition-colors active:bg-[var(--bg-subtle)]"
          >
            <Bot className="h-[19px] w-[19px]" />
          </button>
        )}
      </div>

      <div className="flex min-w-0 items-center justify-center gap-0.5">
        <button
          type="button"
          onClick={onPrevMonth}
          aria-label="Mês anterior"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-primary)] active:bg-[var(--bg-subtle)]"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onOpenMonthPicker}
          className="min-w-[74px] whitespace-nowrap rounded-lg px-1.5 py-1.5 text-center text-[16.5px] font-bold lowercase tracking-tight text-[var(--text-primary)] active:bg-[var(--bg-subtle)]"
        >
          {formatMonthShort(year, month)}
        </button>
        <button
          type="button"
          onClick={onNextMonth}
          aria-label="Próximo mês"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-primary)] active:bg-[var(--bg-subtle)]"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onTogglePrivacy}
          aria-label={privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
          aria-pressed={privacyMode}
          className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors active:bg-[var(--bg-subtle)] ${
            privacyMode
              ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
              : 'text-[var(--text-secondary)]'
          }`}
        >
          {privacyMode ? <EyeOff className="h-[19px] w-[19px]" /> : <Eye className="h-[19px] w-[19px]" />}
        </button>
        <button
          type="button"
          onClick={onOpenHorizon}
          aria-label="Abrir Horizonte de Saldos"
          className="flex h-10 w-10 items-center justify-center rounded-xl transition-colors active:bg-[var(--bg-subtle)]"
        >
          <HorizonGridIcon tiers={horizonTiers} size="md" />
        </button>
      </div>
    </header>
  );
};

interface MobileBottomNavProps {
  activeTab: AppTab;
  onChangeTab: (tab: AppTab) => void;
  onOpenAdd: () => void;
}

/** Fixed 5-slot mobile bottom navigation with elevated central + FAB matching screenshots 1-3 */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onChangeTab,
  onOpenAdd,
}) => {
  const TabButton = ({
    id,
    label,
    icon,
  }: {
    id: AppTab;
    label: string;
    icon: React.ReactNode;
  }) => {
    const active = activeTab === id;
    return (
      <button
        type="button"
        onClick={() => {
          if (id !== activeTab) triggerHaptic('light');
          onChangeTab(id);
        }}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={`relative flex h-full flex-col items-center justify-center gap-0.5 transition-colors ${
          active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-primary)]'
        }`}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute top-0 right-2 left-2 h-[2px] rounded-b-full bg-[var(--accent-primary)]"
          />
        )}
        {icon}
        <span className="text-[11px] font-medium lowercase leading-tight">{label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Menu inferior"
      className="no-print pb-safe px-safe fixed right-0 bottom-0 left-0 z-40 h-[calc(62px+env(safe-area-inset-bottom,0px))] border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md md:hidden"
    >
      <div className="grid h-[62px] grid-cols-5 items-center px-1">
        <TabButton id="saldos" label="saldos" icon={<Table2 className="h-[21px] w-[21px]" />} />
        <TabButton id="totais" label="totais" icon={<Calculator className="h-[21px] w-[21px]" />} />

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('medium');
              onOpenAdd();
            }}
            aria-label="Novo lançamento rápido"
            className="flex h-[50px] w-[50px] -translate-y-1.5 items-center justify-center rounded-full bg-[var(--accent-cta)] text-[var(--text-inverse)] shadow-md transition-transform active:scale-95"
          >
            <Plus className="h-6 w-6" strokeWidth={2.5} />
          </button>
        </div>

        <TabButton id="tags" label="tags" icon={<Tags className="h-[21px] w-[21px]" />} />
        <TabButton id="menu" label="menu" icon={<MenuIcon className="h-[21px] w-[21px]" />} />
      </div>
    </nav>
  );
};
