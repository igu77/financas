import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  EyeOff,
  Moon,
  RotateCcw,
  Share2,
  Smartphone,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, FinanceState } from '../../types/finance';
import { formatBRL, maskCurrencyInput, parseBRLInput } from '../../utils/format';
import { buildWidgetSnapshot, tierLabel } from '../../utils/engine';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  isNativePlatform,
  saveNativeFile,
  shareNativeFile,
} from '../../native/widgetBridge';
import { getTierCellStyle } from '../TypeBadge';
import { AppDatePicker } from '../AppDatePicker';

interface SettingsModuleProps {
  state: FinanceState;
  todayStr: string;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetAll: () => void;
  onImportJSON: (json: string) => void;
}

type FeedbackKind = 'success' | 'neutral' | 'error';

async function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted WebViews
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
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

  // Negative initial balance sign state (kept even while magnitude is 0)
  const [isInitialNegative, setIsInitialNegative] = useState(settings.initialBalance < 0);
  useEffect(() => {
    if (settings.initialBalance < 0) setIsInitialNegative(true);
    else if (settings.initialBalance > 0) setIsInitialNegative(false);
  }, [settings.initialBalance]);

  // Backup feedback & modals
  const [backupFeedback, setBackupFeedback] = useState<{ kind: FeedbackKind; message: string } | null>(null);
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteJsonText, setPasteJsonText] = useState('');
  const [pasteError, setPasteError] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const nativePlatform = isNativePlatform();
  const canShareBackup =
    nativePlatform || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');

  const widgetSnap = useMemo(() => buildWidgetSnapshot(state, todayStr), [state, todayStr]);

  const setFeedback = (kind: FeedbackKind, message: string) => {
    setBackupFeedback({ kind, message });
  };

  const handleToggleInitialSign = () => {
    const nextNegative = !isInitialNegative;
    setIsInitialNegative(nextNegative);
    const magnitude = Math.abs(settings.initialBalance);
    onUpdateSettings({
      initialBalance: magnitude === 0 ? 0 : nextNegative ? -magnitude : magnitude,
    });
  };

  const handleInitialBalanceChange = (raw: string) => {
    let nextNegative = isInitialNegative;
    if (raw.includes('-')) {
      nextNegative = true;
      setIsInitialNegative(true);
    } else if (raw.includes('+')) {
      nextNegative = false;
      setIsInitialNegative(false);
    }
    const masked = maskCurrencyInput(raw);
    const magnitude = parseBRLInput(masked);
    onUpdateSettings({
      initialBalance: magnitude === 0 ? 0 : nextNegative ? -magnitude : magnitude,
    });
  };

  const handleExportBackup = async () => {
    const fileName = `horizonte-backup-${todayStr}.json`;
    const json = JSON.stringify(state, null, 2);

    if (nativePlatform) {
      try {
        const res = await saveNativeFile({
          fileName,
          mimeType: 'application/json',
          contentText: json,
        });
        if (res.cancelled) {
          setFeedback('neutral', 'Exportação cancelada.');
        } else if (res.saved) {
          setFeedback('success', `Backup salvo como ${res.fileName ?? fileName}.`);
        } else {
          setFeedback('error', 'Não foi possível salvar o arquivo de backup.');
        }
      } catch {
        setFeedback('error', 'Erro ao salvar backup no dispositivo. Tente copiar ou compartilhar.');
      }
      return;
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback('success', `Backup baixado (${fileName}).`);
  };

  const handleCopyBackup = async () => {
    const json = JSON.stringify(state, null, 2);
    const ok = await copyTextWithFallback(json);
    if (ok) {
      setCopiedRecently(true);
      setFeedback('success', 'Backup JSON copiado para a área de transferência.');
      window.setTimeout(() => setCopiedRecently(false), 2500);
    } else {
      setFeedback('error', 'Não foi possível copiar o backup automaticamente.');
    }
  };

  const handleShareBackup = async () => {
    const fileName = `horizonte-backup-${todayStr}.json`;
    const json = JSON.stringify(state, null, 2);

    if (nativePlatform) {
      try {
        const res = await shareNativeFile({
          fileName,
          mimeType: 'application/json',
          title: 'Compartilhar backup do Horizonte de Saldos',
          contentText: json,
        });
        if (res.shared) {
          setFeedback(
            'success',
            res.fallbackText
              ? 'Backup compartilhado como texto.'
              : 'Compartilhamento de backup aberto.'
          );
        }
      } catch {
        setFeedback('error', 'Não foi possível compartilhar o backup.');
      }
      return;
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([json], fileName, { type: 'application/json' });
        const navWithFiles = navigator as Navigator & {
          canShare?: (data?: ShareData) => boolean;
        };
        if (navWithFiles.canShare?.({ files: [file] })) {
          await navigator.share({
            title: 'Backup — Horizonte de Saldos',
            files: [file],
          });
        } else {
          await navigator.share({
            title: 'Backup — Horizonte de Saldos',
            text: json,
          });
        }
        setFeedback('success', 'Backup compartilhado.');
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setFeedback('error', 'Não foi possível compartilhar o backup pelo navegador.');
        }
      }
    }
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportJSON(String(reader.result));
        setFeedback('success', 'Backup restaurado com sucesso a partir do arquivo.');
      } catch {
        setFeedback('error', 'Arquivo de backup inválido. Use um JSON exportado pelo app.');
      }
    };
    reader.onerror = () => {
      setFeedback('error', 'Não foi possível ler o arquivo selecionado.');
    };
    reader.readAsText(file);
    inputEl.value = '';
  };

  const handleSubmitPasteRestore = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pasteJsonText.trim();
    if (!trimmed) {
      setPasteError('Cole o texto JSON do backup antes de restaurar.');
      return;
    }
    try {
      onImportJSON(trimmed);
      setPasteError('');
      setPasteJsonText('');
      setPasteModalOpen(false);
      setFeedback('success', 'Backup restaurado com sucesso a partir do JSON colado.');
    } catch {
      setPasteError('JSON inválido ou incompleto. Verifique se colou o backup completo exportado pelo app.');
    }
  };

  const handleConfirmReset = () => {
    onResetAll();
    setResetModalOpen(false);
    setFeedback('neutral', 'Todos os dados locais foram limpos.');
  };

  const initialBalanceDisplay = maskCurrencyInput(
    Math.round(Math.abs(settings.initialBalance) * 100).toString()
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-4 pb-28 md:px-6 md:pb-12">
      <button type="button" onClick={onBack} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
        <ArrowLeft className="h-4 w-4" />
        menu
      </button>

      <h1 className="text-xl font-bold text-[var(--text-primary)]">Configurações, PWA e Widgets</h1>

      {/* Theme */}
      <section className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Tema da interface</h2>
          <p className="text-xs text-[var(--text-secondary)]">Alterne entre Modo Claro e Modo Escuro grafite.</p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs font-semibold text-[var(--text-primary)]"
        >
          {settings.theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          {settings.theme === 'dark' ? 'Modo Claro' : 'Modo Escuro'}
        </button>
      </section>

      {/* Privacy Mode */}
      <section className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Modo privacidade</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Mascara valores em <span className="font-semibold">R$ •••••</span> em todas as telas do app.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onUpdateSettings({ privacyMode: !settings.privacyMode })}
          aria-label={settings.privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
          aria-pressed={settings.privacyMode}
          className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors ${
            settings.privacyMode
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
          }`}
        >
          {settings.privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {settings.privacyMode ? 'Valores ocultos' : 'Valores visíveis'}
        </button>
      </section>

      {/* Financial Base Parameters */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <h2 className="text-sm font-bold text-[var(--text-primary)]">Parâmetros base da projeção</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="text-xs text-[var(--text-secondary)]">
            <label htmlFor="settings-initial-balance" className="block">
              Saldo inicial em conta (R$)
            </label>
            <div className="mt-1 flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleInitialSign}
                aria-label={isInitialNegative ? 'Mudar saldo inicial para positivo' : 'Mudar saldo inicial para negativo'}
                aria-pressed={isInitialNegative}
                title={isInitialNegative ? 'Saldo inicial negativo (clique para positivo)' : 'Saldo inicial positivo (clique para negativo)'}
                className={`flex h-[42px] w-11 shrink-0 items-center justify-center rounded-xl border text-base font-bold transition-colors ${
                  isInitialNegative
                    ? 'border-[var(--type-saida)] bg-[var(--status-danger-bg)] text-[var(--type-saida)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--type-entrada)]'
                }`}
              >
                {isInitialNegative ? '−' : '+'}
              </button>
              <div
                className={`flex min-h-[42px] flex-1 items-center rounded-xl border bg-[var(--bg-surface)] px-3 transition-colors focus-within:border-[var(--accent-primary)] ${
                  isInitialNegative ? 'border-[var(--type-saida)]/60' : 'border-[var(--border-strong)]'
                }`}
              >
                <span
                  className={`mr-1.5 shrink-0 whitespace-nowrap text-xs font-bold ${
                    isInitialNegative ? 'text-[var(--type-saida)]' : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {isInitialNegative ? '-R$' : 'R$'}
                </span>
                <input
                  id="settings-initial-balance"
                  type="text"
                  inputMode="decimal"
                  value={initialBalanceDisplay}
                  placeholder="0,00"
                  onChange={(e) => handleInitialBalanceChange(e.target.value)}
                  className={`min-w-0 w-full bg-transparent text-sm font-semibold tabular-nums outline-none ${
                    isInitialNegative ? 'text-[var(--type-saida)]' : 'text-[var(--text-primary)]'
                  }`}
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="settings-initial-balance-date" className="mb-1 block text-xs text-[var(--text-secondary)]">
              Data de partida do saldo inicial
            </label>
            <AppDatePicker
              id="settings-initial-balance-date"
              value={settings.initialBalanceDate}
              onChange={(iso) => onUpdateSettings({ initialBalanceDate: iso })}
              todayStr={todayStr}
              title="Data do saldo inicial"
              ariaLabel="Data de partida do saldo inicial"
              className="min-h-[42px]"
            />
          </div>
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

        {!isInstalled && !isInstallable && isAndroid && !nativePlatform && (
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
            <strong className="text-[var(--text-primary)]">Pronto para widgets nativos:</strong> o app sincroniza automaticamente o snapshot em <code className="rounded bg-[var(--bg-elevated)] px-1">localStorage[&quot;horizonte_widget_snapshot&quot;]</code> e atualiza os 4 widgets Android nativos em tempo real.
          </div>
        </div>
      </section>

      {/* Backup & Reset */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Backup e dados locais</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Salve, copie ou compartilhe uma cópia dos seus dados e restaure quando precisar.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Download className="h-3.5 w-3.5" />
            Exportar backup JSON
          </button>

          <button
            type="button"
            onClick={() => void handleCopyBackup()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            {copiedRecently ? (
              <Check className="h-3.5 w-3.5 text-[var(--type-entrada)]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedRecently ? 'Copiado!' : 'Copiar backup (texto)'}
          </button>

          {canShareBackup && (
            <button
              type="button"
              onClick={() => void handleShareBackup()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Share2 className="h-3.5 w-3.5" />
              Compartilhar backup
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Upload className="h-3.5 w-3.5" />
            Restaurar backup (arquivo)
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json,text/plain"
            className="hidden"
            onChange={handleImportFile}
          />

          <button
            type="button"
            onClick={() => {
              setPasteError('');
              setPasteModalOpen(true);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Restaurar colando JSON
          </button>

          <button
            type="button"
            onClick={() => setResetModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-3.5 text-xs font-semibold text-[var(--type-saida)] hover:bg-[var(--status-danger-bg)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Limpar todos os dados
          </button>
        </div>

        {backupFeedback && (
          <p
            role="status"
            className={`rounded-xl px-3 py-2 text-xs font-medium ${
              backupFeedback.kind === 'error'
                ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
                : backupFeedback.kind === 'success'
                  ? 'bg-[var(--status-green-bg)] text-[var(--status-green-text)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {backupFeedback.message}
          </p>
        )}
      </section>

      {/* Modal: Restore by pasting JSON */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] md:items-center md:p-4">
          <div className="absolute inset-0" onClick={() => setPasteModalOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Restaurar backup colando JSON"
            className="animate-sheet-up relative z-10 flex w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <ClipboardPaste className="h-4 w-4 text-[var(--accent-primary)]" />
                <h3 className="text-[15px] font-bold text-[var(--text-primary)]">Restaurar colando JSON</h3>
              </div>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                aria-label="Fechar"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPasteRestore} className="flex flex-col gap-3.5 p-5">
              <label htmlFor="paste-json-area" className="text-xs text-[var(--text-secondary)]">
                Cole abaixo o texto JSON completo gerado em &quot;Copiar backup (texto)&quot; ou exportado pelo app:
              </label>
              <textarea
                id="paste-json-area"
                rows={7}
                value={pasteJsonText}
                onChange={(e) => {
                  setPasteJsonText(e.target.value);
                  if (pasteError) setPasteError('');
                }}
                placeholder='{"version": 1, "settings": {...}, "entries": [...]}'
                className="thin-scroll w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
              />

              {pasteError && (
                <p className="rounded-xl bg-[var(--status-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--status-danger-text)]">
                  {pasteError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPasteModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-[var(--border-strong)] px-4 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-[var(--accent-cta)] px-4 text-xs font-semibold text-[var(--text-inverse)] hover:opacity-90"
                >
                  Validar e restaurar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Reset All Data */}
      {resetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] md:items-center md:p-4">
          <div className="absolute inset-0" onClick={() => setResetModalOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar limpeza de dados"
            className="animate-sheet-up relative z-10 flex w-full max-w-md flex-col overflow-hidden rounded-t-[24px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl md:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <div className="flex items-center gap-2 text-[var(--type-saida)]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <h3 className="text-[15px] font-bold text-[var(--text-primary)]">Limpar todos os dados?</h3>
              </div>
              <button
                type="button"
                onClick={() => setResetModalOpen(false)}
                aria-label="Fechar"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col gap-3 p-5">
              <p className="text-sm text-[var(--text-primary)]">
                Esta ação apaga permanentemente todos os seus <strong>lançamentos, cartões, compras, tags, metas, dívidas, cenários e configurações locais</strong>.
              </p>
              <p className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                Recomendamos exportar ou copiar um backup JSON antes de continuar, caso queira recuperar seus dados depois.
              </p>

              <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[var(--border-strong)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="min-h-[44px] rounded-xl bg-[var(--type-saida)] px-4 text-xs font-semibold text-white hover:opacity-90"
                >
                  Sim, limpar tudo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
