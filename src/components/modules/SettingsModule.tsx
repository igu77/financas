import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Moon,
  RotateCcw,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import type { AppSettings, FinanceState } from '../../types/finance';
import { formatBRL, maskCurrencyInput, parseBRLInput } from '../../utils/format';
import { buildWidgetSnapshot, tierLabel } from '../../utils/engine';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { getTierCellStyle } from '../TypeBadge';

interface SettingsModuleProps {
  state: FinanceState;
  todayStr: string;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetAll: () => void;
  onImportJSON: (json: string) => void;
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({
  state,
  todayStr,
  onBack,
  onUpdateSettings,
  onResetAll,
  onImportJSON,
}) => {
  const { settings } = state;
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const widgetSnap = useMemo(() => buildWidgetSnapshot(state, todayStr), [state, todayStr]);

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `horizonte-backup-${todayStr}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        setImportError('');
        onImportJSON(String(reader.result));
      } catch {
        setImportError('Arquivo de backup inválido. Use um JSON exportado pelo app.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <button type="button" onClick={onBack} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4" />
        menu
      </button>

      <h1 className="text-xl font-bold text-[var(--text-primary)]">Configurações, PWA e Widgets</h1>

      {/* Theme */}
      <section className="flex items-center justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Tema da interface</h2>
          <p className="text-xs text-[var(--text-secondary)]">Alterne entre Modo Claro e Modo Escuro grafite.</p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--text-primary)]"
        >
          {settings.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          {settings.theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
        </button>
      </section>

      {/* Financial Base Parameters */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">Parâmetros base da projeção</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs text-[var(--text-secondary)]">
            Saldo inicial em conta (R$)
            <input
              type="text"
              inputMode="decimal"
              value={maskCurrencyInput(Math.round(Math.abs(settings.initialBalance) * 100).toString())}
              onChange={(e) => onUpdateSettings({ initialBalance: parseBRLInput(e.target.value) })}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-semibold tabular-nums text-[var(--text-primary)]"
            />
          </label>
          <label className="text-xs text-[var(--text-secondary)]">
            Data de partida do saldo inicial
            <input
              type="date"
              value={settings.initialBalanceDate}
              onChange={(e) => onUpdateSettings({ initialBalanceDate: e.target.value })}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums text-[var(--text-primary)]"
            />
          </label>
          <label className="text-xs text-[var(--text-secondary)]">
            Previsão mensal de Diários (R$)
            <input
              type="text"
              inputMode="decimal"
              value={maskCurrencyInput(Math.round(settings.monthlyDailyEstimate * 100).toString())}
              onChange={(e) => onUpdateSettings({ monthlyDailyEstimate: parseBRLInput(e.target.value) })}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-semibold tabular-nums text-[var(--text-primary)]"
            />
          </label>
          <label className="text-xs text-[var(--text-secondary)]">
            Meta ideal de economia (% das entradas)
            <input
              type="number"
              min={1}
              max={90}
              value={settings.idealSavingsPercent}
              onChange={(e) => onUpdateSettings({ idealSavingsPercent: Number(e.target.value) || 20 })}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm font-semibold tabular-nums text-[var(--text-primary)]"
            />
          </label>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-3">
          <h3 className="mb-2.5 text-xs font-semibold text-[var(--text-secondary)]">Cortes do semáforo (R$)</h3>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <label className="text-[11px] text-[var(--text-secondary)]">
              Vermelho forte &lt;
              <input
                type="number"
                value={settings.thresholds.dangerDeepLimit}
                onChange={(e) =>
                  onUpdateSettings({
                    thresholds: { ...settings.thresholds, dangerDeepLimit: Number(e.target.value) || 0 },
                  })
                }
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums text-[var(--text-primary)]"
              />
            </label>
            <label className="text-[11px] text-[var(--text-secondary)]">
              Negativo &lt;
              <input
                type="number"
                value={settings.thresholds.yellowLimit}
                onChange={(e) =>
                  onUpdateSettings({
                    thresholds: { ...settings.thresholds, yellowLimit: Number(e.target.value) || 0 },
                  })
                }
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums text-[var(--text-primary)]"
              />
            </label>
            <label className="text-[11px] text-[var(--text-secondary)]">
              Verde ≥
              <input
                type="number"
                value={settings.thresholds.greenLimit}
                onChange={(e) =>
                  onUpdateSettings({
                    thresholds: { ...settings.thresholds, greenLimit: Number(e.target.value) || 0 },
                  })
                }
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums text-[var(--text-primary)]"
              />
            </label>
            <label className="text-[11px] text-[var(--text-secondary)]">
              Verde forte ≥
              <input
                type="number"
                value={settings.thresholds.greenDeepLimit}
                onChange={(e) =>
                  onUpdateSettings({
                    thresholds: { ...settings.thresholds, greenDeepLimit: Number(e.target.value) || 0 },
                  })
                }
                className="mt-1 min-h-[38px] w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-xs tabular-nums text-[var(--text-primary)]"
              />
            </label>
          </div>
        </div>
      </section>

      {/* PWA Install + Widget Preview */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Aplicativo instalável (PWA) e Widgets</h2>
          </div>

          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Instalar / Criar atalho
            </button>
          )}
          {!isInstalled && !isInstallable && isIOS && (
            <button
              type="button"
              onClick={() => setShowIOSGuide((v) => !v)}
              className="rounded-xl border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
            >
              Instalar no iPhone
            </button>
          )}
        </div>

        {!isInstalled && !isInstallable && isAndroid && (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
            No Chrome (Galaxy S24 FE), toque nos <strong>3 pontinhos (⋮)</strong> → <strong>&quot;Adicionar à tela inicial&quot;</strong> → <strong>&quot;Instalar&quot;</strong>.
          </p>
        )}

        {showIOSGuide && (
          <p className="rounded-xl bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
            No Safari, toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.
          </p>
        )}

        {/* Compact Resumo Rápido card (mirroring the native widget payload) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl p-4" style={getTierCellStyle(widgetSnap.tierHoje)}>
            <span className="text-[11px] font-semibold opacity-80">Resumo rápido · Widget de hoje</span>
            <p className="mt-1 text-2xl font-extrabold tabular-nums">
              {formatBRL(widgetSnap.saldoHoje, settings.privacyMode)}
            </p>
            <p className="mt-1 text-[11px] opacity-85">
              Status: {tierLabel(widgetSnap.tierHoje)} · Diário hoje {formatBRL(widgetSnap.diarioHojeGasto, settings.privacyMode)} / {formatBRL(widgetSnap.diarioCotaDia, settings.privacyMode)}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">Pronto para widgets nativos:</strong> o PWA inclui <em>App Shortcuts</em> (Lançar, Hoje, Totais) e sincroniza o payload compacto em <code className="rounded bg-[var(--bg-elevated)] px-1">localStorage[&quot;horizonte_widget_snapshot&quot;]</code> pronto para ponte Capacitor, iOS WidgetKit ou Android AppWidgets.
          </div>
        </div>
      </section>

      {/* Backup & Reset */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">Backup e dados locais</h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar backup JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Upload className="h-3.5 w-3.5" />
            Restaurar backup
          </button>
          <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleImportFile} />
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-3.5 text-xs font-semibold text-[var(--type-saida)] hover:bg-[var(--status-danger-bg)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar todos os dados
          </button>
        </div>
        {importError && <p className="text-xs text-[var(--type-saida)]">{importError}</p>}
      </section>
    </div>
  );
};
