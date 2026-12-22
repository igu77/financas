import React from 'react';
import {
  Bot,
  ChevronRight,
  CreditCard,
  GitBranch,
  Percent,
  Repeat,
  Search,
  Settings,
  Sparkles,
  Target,
} from 'lucide-react';
import type { MenuModule } from '../types/finance';

interface MenuViewProps {
  onSelectModule: (m: MenuModule) => void;
  cardsCount: number;
  goalsCount: number;
  debtsCount: number;
  subscriptionsCount: number;
  scenariosCount: number;
  aiActive?: boolean;
}

export const MenuView: React.FC<MenuViewProps> = ({
  onSelectModule,
  cardsCount,
  goalsCount,
  debtsCount,
  subscriptionsCount,
  scenariosCount,
  aiActive = false,
}) => {
  const items: Array<{
    id: MenuModule;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accent?: string;
  }> = [
    {
      id: 'assistente',
      title: 'Assistente (Horizonte IA)',
      subtitle: aiActive
        ? 'Gemini ativo + motor local'
        : 'Motor local offline · perguntas e avisos',
      icon: <Bot className="h-5 w-5 text-[var(--accent-primary)]" />,
    },
    {
      id: 'cartoes',
      title: 'Cartões de crédito',
      subtitle: `${cardsCount} cartões · modo completo e simplificado`,
      icon: <CreditCard className="h-5 w-5 text-[var(--type-cartao)]" />,
    },
    {
      id: 'assinaturas',
      title: 'Assinaturas e recorrências',
      subtitle: `${subscriptionsCount} serviços recorrentes ativos`,
      icon: <Repeat className="h-5 w-5 text-[var(--type-saida)]" />,
    },
    {
      id: 'metas',
      title: 'Metas e reserva de emergência',
      subtitle: `${goalsCount} objetivos com alvo dinâmico`,
      icon: <Target className="h-5 w-5 text-[var(--type-entrada)]" />,
    },
    {
      id: 'dividas',
      title: 'Dívidas e amortização',
      subtitle: `${debtsCount} contratos com simulador de quitação`,
      icon: <Percent className="h-5 w-5 text-[var(--status-yellow)]" />,
    },
    {
      id: 'simulador',
      title: 'Simulador paralelo (“E se?”)',
      subtitle: `${scenariosCount} cenários isolados dos dados reais`,
      icon: <GitBranch className="h-5 w-5 text-[var(--accent-primary)]" />,
    },
    {
      id: 'retrospectiva',
      title: 'Retrospectiva anual',
      subtitle: 'Cards compartilháveis com modo privacidade',
      icon: <Sparkles className="h-5 w-5 text-[var(--type-diario)]" />,
    },
    {
      id: 'busca',
      title: 'Busca avançada e exportação',
      subtitle: 'Filtros rápidos · PDF, Excel (.xlsx) e CSV',
      icon: <Search className="h-5 w-5 text-[var(--text-primary)]" />,
    },
    {
      id: 'configuracoes',
      title: 'Configurações, tema e PWA',
      subtitle: 'Semáforo, diários, widgets e backup local',
      icon: <Settings className="h-5 w-5 text-[var(--text-secondary)]" />,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 pt-3 pb-28 md:px-6 md:pt-5 md:pb-12">
      <section className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-hairline)] px-4 py-3">
          <h2 className="text-[13px] font-medium lowercase text-[var(--text-secondary)]">
            módulos e ferramentas
          </h2>
        </div>

        <ul className="divide-y divide-[var(--border-hairline)]">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelectModule(item.id)}
                className="flex min-h-[62px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-subtle)]"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-subtle)]">
                    {item.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-semibold text-[var(--text-primary)]">
                      {item.title}
                    </p>
                    <p className="truncate text-[12px] text-[var(--text-secondary)]">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};
