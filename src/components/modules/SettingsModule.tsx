import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellOff,
  Bot,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Moon,
  RefreshCw,
  RotateCcw,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Vibrate,
  X,
} from 'lucide-react';
import type { AppSettings, FinanceState, NotificationSettings } from '../../types/finance';
import { formatBRL, maskCurrencyInput, pad2, parseBRLInput } from '../../utils/format';
import { buildWidgetSnapshot, tierLabel } from '../../utils/engine';
import {
  buildNotificationSchedule,
  normalizeNotificationSettings,
} from '../../utils/notifications';
import {
  checkForAppUpdate,
  formatFileSizeMB,
  formatReleaseDateBR,
  getAppVersionInfo,
  getReleasesPageUrl,
  type UpdateCheckResult,
} from '../../utils/appVersion';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  checkNativeNotificationPermission,
  isNativePlatform,
  requestNativeNotificationPermission,
  saveNativeFile,
  sendNativeTestNotification,
  shareNativeFile,
  type NativeNotificationPermissionResult,
} from '../../native/widgetBridge';
import { setHapticsEnabled, triggerHaptic } from '../../native/haptics';
import {
  clearGeminiApiKey,
  getGeminiApiKey,
  setGeminiApiKey,
} from '../../data/aiSecrets';
import { chatRepository } from '../../data/chatRepository';
import {
  DEFAULT_GEMINI_MODEL,
  isAqStyleApiKey,
  testGeminiConnection,
  type GeminiModelId,
} from '../../utils/geminiClient';
import { getTierCellStyle } from '../TypeBadge';
import { AppDatePicker } from '../AppDatePicker';
import { AppSelect, type AppSelectOption } from '../AppSelect';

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

  // Horizonte IA settings (device-local API key, never stored in FinanceState)
  const [geminiKeyInput, setGeminiKeyInput] = useState<string>(() => getGeminiApiKey());
  const [savedKeyPresent, setSavedKeyPresent] = useState<boolean>(() => getGeminiApiKey().length > 0);
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{ kind: FeedbackKind; message: string } | null>(null);

  const aiModelOptions = useMemo<AppSelectOption[]>(
    () => [
      {
        value: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen — recomendado',
        description: 'Compatível com chaves novas (AQ.) do AI Studio',
      },
      { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash — equilibrado' },
      { value: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite — mais rápido' },
    ],
    []
  );

  const resolvedAiModel: GeminiModelId =
    settings.aiModel === 'gemini-2.5-flash' ||
    settings.aiModel === 'gemini-2.5-flash-lite' ||
    settings.aiModel === 'gemini-4-hydrogen'
      ? settings.aiModel
      : DEFAULT_GEMINI_MODEL;

  const handleGeminiKeyInputChange = (rawValue: string) => {
    setGeminiKeyInput(rawValue);
    if (isAqStyleApiKey(rawValue) && resolvedAiModel !== 'gemini-4-hydrogen') {
      onUpdateSettings({ aiModel: 'gemini-4-hydrogen' });
    }
  };

  const handleSaveGeminiKey = () => {
    const trimmed = geminiKeyInput.trim();
    if (!trimmed) {
      setAiFeedback({ kind: 'error', message: 'Digite ou cole sua chave da API do Gemini antes de salvar.' });
      return;
    }
    setGeminiKeyInput(trimmed);
    setGeminiApiKey(trimmed);
    setSavedKeyPresent(true);
    let switchedModel = false;
    if (isAqStyleApiKey(trimmed) && resolvedAiModel !== 'gemini-4-hydrogen') {
      onUpdateSettings({ aiModel: 'gemini-4-hydrogen' });
      switchedModel = true;
    }
    triggerHaptic('success');
    setAiFeedback({
      kind: 'success',
      message: switchedModel
        ? 'Chave AQ. salva neste dispositivo e modelo ajustado para Gemini 4 Hydrogen. Ela nunca é incluída no backup JSON.'
        : 'Chave salva somente neste dispositivo. Ela nunca é incluída no backup JSON.',
    });
  };

  const handleRemoveGeminiKey = () => {
    clearGeminiApiKey();
    setGeminiKeyInput('');
    setSavedKeyPresent(false);
    triggerHaptic('medium');
    setAiFeedback({
      kind: 'neutral',
      message: 'Chave removida deste dispositivo. O Horizonte IA continuará funcionando no modo local offline.',
    });
  };

  const handleTestGeminiKey = async () => {
    if (testingGemini) return;
    const keyToTest = geminiKeyInput.trim() || getGeminiApiKey();
    if (!keyToTest) {
      setAiFeedback({ kind: 'error', message: 'Informe uma chave da API do Gemini para testar.' });
      return;
    }
    setGeminiKeyInput(keyToTest);
    setTestingGemini(true);
    setAiFeedback(null);
    try {
      const effectiveModel: GeminiModelId =
        isAqStyleApiKey(keyToTest) && resolvedAiModel !== 'gemini-4-hydrogen'
          ? 'gemini-4-hydrogen'
          : resolvedAiModel;
      if (effectiveModel !== resolvedAiModel) {
        onUpdateSettings({ aiModel: effectiveModel });
      }

      const result = await testGeminiConnection(keyToTest, effectiveModel);
      if (result.ok) {
        triggerHaptic('success');
        if (result.suggestedModel && result.suggestedModel !== effectiveModel) {
          onUpdateSettings({ aiModel: result.suggestedModel });
        }
        if (keyToTest !== getGeminiApiKey()) {
          setGeminiApiKey(keyToTest);
          setSavedKeyPresent(true);
        }
        setAiFeedback({ kind: 'success', message: result.message });
      } else {
        setAiFeedback({ kind: 'error', message: result.message });
      }
    } finally {
      setTestingGemini(false);
    }
  };

  // App version & GitHub Releases update check (public API, zero PAT)
  const versionInfo = useMemo(() => getAppVersionInfo(), []);
  const releasesPageUrl = useMemo(
    () => getReleasesPageUrl(versionInfo.githubRepo),
    [versionInfo.githubRepo]
  );
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  const handleCheckUpdates = async () => {
    if (checkingUpdate) return;
    triggerHaptic('light');
    setCheckingUpdate(true);
    try {
      const result = await checkForAppUpdate(versionInfo);
      setUpdateResult(result);
      if (result.status === 'update-available' || result.status === 'up-to-date') {
        triggerHaptic('success');
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  // Smart notifications state & options
  const notif = useMemo(
    () => normalizeNotificationSettings(settings.notifications),
    [settings.notifications]
  );
  const [notifPerm, setNotifPerm] = useState<NativeNotificationPermissionResult | null>(null);
  const [notifFeedback, setNotifFeedback] = useState<{ kind: FeedbackKind; message: string } | null>(null);

  useEffect(() => {
    if (!nativePlatform) return;
    let active = true;
    void checkNativeNotificationPermission().then((res) => {
      if (active) setNotifPerm(res);
    });
    return () => {
      active = false;
    };
  }, [nativePlatform]);

  const upcomingNotifications = useMemo(
    () => buildNotificationSchedule(state, todayStr),
    [state, todayStr]
  );

  const billDaysOptions = useMemo<AppSelectOption[]>(
    () => [
      { value: '0', label: 'No dia do vencimento' },
      { value: '1', label: '1 dia antes' },
      { value: '2', label: '2 dias antes' },
    ],
    []
  );

  const morningHourOptions = useMemo<AppSelectOption[]>(
    () =>
      [6, 7, 8, 9, 10, 11, 12].map((h) => ({
        value: String(h),
        label: `${pad2(h)}:00`,
      })),
    []
  );

  const eveningHourOptions = useMemo<AppSelectOption[]>(
    () =>
      [17, 18, 19, 20, 21, 22, 23].map((h) => ({
        value: String(h),
        label: `${pad2(h)}:00`,
      })),
    []
  );

  const updateNotifications = (patch: Partial<NotificationSettings>) => {
    onUpdateSettings({
      notifications: {
        ...notif,
        ...patch,
      },
    });
  };

  const handleToggleNotificationsMaster = async () => {
    setNotifFeedback(null);
    if (notif.enabled) {
      updateNotifications({ enabled: false });
      return;
    }

    if (nativePlatform) {
      const perm = await requestNativeNotificationPermission();
      setNotifPerm(perm);
      if (!perm.granted) {
        setNotifFeedback({
          kind: 'error',
          message:
            'Permissão de notificações negada no Android. Ative nas configurações do sistema para receber alertas.',
        });
        return;
      }
    }

    updateNotifications({ enabled: true });
    setNotifFeedback({
      kind: 'success',
      message: nativePlatform
        ? 'Notificações inteligentes ativadas e agendadas no aparelho.'
        : 'Preferências ativadas! Os alertas locais serão disparados automaticamente no app Android.',
    });
  };

  const handleRequestNativePermission = async () => {
    const perm = await requestNativeNotificationPermission();
    setNotifPerm(perm);
    if (perm.granted) {
      setNotifFeedback({ kind: 'success', message: 'Permissão de notificações concedida.' });
    } else {
      setNotifFeedback({
        kind: 'error',
        message: 'Permissão ainda desativada. Habilite em Configurações do Android → Apps → Horizonte de Saldos.',
      });
    }
  };

  const handleSendTestNotification = async () => {
    const res = await sendNativeTestNotification();
    if (res.sent) {
      setNotifFeedback({
        kind: 'success',
        message: 'Notificação de teste enviada! Toque nela na barra superior para testar o atalho.',
      });
    } else {
      setNotifFeedback({
        kind: 'error',
        message: 'Não foi possível enviar o teste. Verifique a permissão de notificações do Android.',
      });
    }
  };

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

  const buildBackupJSON = (): string => {
    const chatThreads = chatRepository.exportThreads();
    const payload = {
      ...state,
      updatedAt: state.updatedAt ?? new Date().toISOString(),
      ...(chatThreads.length > 0 ? { chatThreads } : {}),
    };
    return JSON.stringify(payload, null, 2);
  };

  const handleExportBackup = async () => {
    const fileName = `horizonte-backup-${todayStr}.json`;
    const json = buildBackupJSON();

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
          triggerHaptic('success');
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
    triggerHaptic('success');
    setFeedback('success', `Backup baixado (${fileName}).`);
  };

  const handleCopyBackup = async () => {
    const json = buildBackupJSON();
    const ok = await copyTextWithFallback(json);
    if (ok) {
      triggerHaptic('success');
      setCopiedRecently(true);
      setFeedback('success', 'Backup JSON copiado para a área de transferência.');
      window.setTimeout(() => setCopiedRecently(false), 2500);
    } else {
      setFeedback('error', 'Não foi possível copiar o backup automaticamente.');
    }
  };

  const handleShareBackup = async () => {
    const fileName = `horizonte-backup-${todayStr}.json`;
    const json = buildBackupJSON();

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
    triggerHaptic('warning');
    onResetAll();
    setResetModalOpen(false);
    setFeedback('neutral', 'Todos os dados locais foram limpos.');
  };

  const hapticsEnabled = settings.hapticsEnabled ?? true;

  const handleToggleHaptics = () => {
    const next = !hapticsEnabled;
    onUpdateSettings({ hapticsEnabled: next });
    if (next) {
      setHapticsEnabled(true);
      triggerHaptic('light');
    } else {
      setHapticsEnabled(false);
    }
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

      {/* Haptic Feedback */}
      <section className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Resposta tátil (vibração)</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Vibração sutil ao navegar, selecionar datas e arrastar lançamentos no Android.
          </p>
        </div>
        <button
          type="button"
          onClick={handleToggleHaptics}
          aria-label={hapticsEnabled ? 'Desativar resposta tátil' : 'Ativar resposta tátil'}
          aria-pressed={hapticsEnabled}
          className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors ${
            hapticsEnabled
              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
          }`}
        >
          <Vibrate className="h-4 w-4" />
          {hapticsEnabled ? 'Ativada' : 'Desativada'}
        </button>
      </section>

      {/* Smart Local Notifications */}
      <section className="flex flex-col gap-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {notif.enabled ? (
                <Bell className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              ) : (
                <BellOff className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              )}
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Notificações inteligentes</h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Lembretes locais de vencimentos, check-in do Diário e alertas do semáforo de saldo — sem internet ou servidor.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleToggleNotificationsMaster()}
            aria-label={notif.enabled ? 'Desativar notificações inteligentes' : 'Ativar notificações inteligentes'}
            aria-pressed={notif.enabled}
            className={`inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-xl border px-4 text-xs font-semibold transition-colors ${
              notif.enabled
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
            }`}
          >
            {notif.enabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            {notif.enabled ? 'Ativadas' : 'Desativadas'}
          </button>
        </div>

        {nativePlatform && notifPerm && !notifPerm.granted && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-yellow-text)]/30 bg-[var(--status-yellow-bg)] px-3 py-2.5 text-xs text-[var(--status-yellow-text)]">
            <span>Permissão de notificações do Android pendente para disparar lembretes.</span>
            <button
              type="button"
              onClick={() => void handleRequestNativePermission()}
              className="min-h-[34px] rounded-lg bg-[var(--accent-cta)] px-3 text-xs font-semibold text-[var(--text-inverse)]"
            >
              Permitir no Android
            </button>
          </div>
        )}

        {notif.enabled && (
          <div className="flex flex-col gap-3 border-t border-[var(--border-hairline)] pt-3">
            {/* 1. Bill & Invoice Reminders */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">Contas e faturas a vencer</h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Avisa sobre saídas, assinaturas e faturas ainda previstas. Toque na notificação para abrir o dia.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notif.billReminders}
                  aria-label="Alternar lembrete de contas e faturas"
                  onClick={() => updateNotifications({ billReminders: !notif.billReminders })}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    notif.billReminders ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      notif.billReminders ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {notif.billReminders && (
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="notif-bill-days" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                      Antecedência do aviso
                    </label>
                    <AppSelect
                      id="notif-bill-days"
                      value={String(notif.billDaysBefore)}
                      onChange={(val) => {
                        const parsed = Number(val);
                        updateNotifications({
                          billDaysBefore: parsed === 0 || parsed === 2 ? parsed : 1,
                        });
                      }}
                      options={billDaysOptions}
                      title="Antecedência do aviso"
                      ariaLabel="Antecedência do aviso de contas"
                      className="min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="notif-morning-hour" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                      Horário da manhã
                    </label>
                    <AppSelect
                      id="notif-morning-hour"
                      value={String(notif.morningHour)}
                      onChange={(val) => updateNotifications({ morningHour: Number(val) || 9 })}
                      options={morningHourOptions}
                      title="Horário da manhã"
                      ariaLabel="Horário dos lembretes da manhã"
                      className="min-h-[40px]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 2. Daily Check-in */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">Check-in diário de gastos</h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Lembrete noturno caso você ainda não tenha lançado gastos no Diário hoje. Abre direto o formulário de Diário.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notif.dailyCheckIn}
                  aria-label="Alternar check-in diário de gastos"
                  onClick={() => updateNotifications({ dailyCheckIn: !notif.dailyCheckIn })}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    notif.dailyCheckIn ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      notif.dailyCheckIn ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {notif.dailyCheckIn && (
                <div className="mt-3 max-w-[220px]">
                  <label htmlFor="notif-evening-hour" className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                    Horário do check-in
                  </label>
                  <AppSelect
                    id="notif-evening-hour"
                    value={String(notif.eveningHour)}
                    onChange={(val) => updateNotifications({ eveningHour: Number(val) || 20 })}
                    options={eveningHourOptions}
                    title="Horário do check-in"
                    ariaLabel="Horário do check-in diário"
                    className="min-h-[40px]"
                  />
                </div>
              )}
            </div>

            {/* 3. Traffic-Light Balance Alert */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">Alerta do semáforo de saldo</h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Avisa na véspera (às {pad2(notif.morningHour)}:00) quando o saldo projetado entra em Atenção, Negativo ou Crítico.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notif.trafficLightAlert}
                  aria-label="Alternar alerta do semáforo de saldo"
                  onClick={() => updateNotifications({ trafficLightAlert: !notif.trafficLightAlert })}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    notif.trafficLightAlert ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      notif.trafficLightAlert ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Summary & Native Test Action */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-[var(--text-secondary)]">
              <div className="flex flex-col gap-0.5">
                <span className="font-semibold text-[var(--text-primary)]">
                  {upcomingNotifications.length > 0
                    ? `${upcomingNotifications.length} ${upcomingNotifications.length === 1 ? 'alerta programado' : 'alertas programados'} para os próximos 14 dias`
                    : 'Nenhum alerta previsto nos próximos 14 dias'}
                </span>
                {settings.privacyMode && (
                  <span>Modo privacidade ativo: os valores em R$ ficam ocultos no texto das notificações.</span>
                )}
                {!nativePlatform && (
                  <span>Preferências salvas no backup local; os alertas disparam automaticamente no app Android instalado.</span>
                )}
              </div>

              {nativePlatform && (
                <button
                  type="button"
                  onClick={() => void handleSendTestNotification()}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Send className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  Testar notificação
                </button>
              )}
            </div>
          </div>
        )}

        {notifFeedback && (
          <p
            role="status"
            className={`rounded-xl px-3 py-2 text-xs font-medium ${
              notifFeedback.kind === 'error'
                ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
                : notifFeedback.kind === 'success'
                  ? 'bg-[var(--status-green-bg)] text-[var(--status-green-text)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {notifFeedback.message}
          </p>
        )}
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

      {/* Assistente (Horizonte IA) */}
      <section className="flex flex-col gap-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                Assistente (Horizonte IA)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Motor local offline sempre ativo. Opcionalmente conecte sua chave da API do Gemini para respostas abertas.
            </p>
          </div>
          <span
            className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold ${
              settings.aiEnabled && savedKeyPresent
                ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            {settings.aiEnabled && savedKeyPresent ? 'Gemini ativo' : 'Offline · Local'}
          </span>
        </div>

        {/* Display Name */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="ai-display-name"
            className="text-xs font-semibold text-[var(--text-primary)]"
          >
            Seu nome na saudação
          </label>
          <input
            id="ai-display-name"
            type="text"
            value={settings.displayName ?? ''}
            onChange={(e) =>
              onUpdateSettings({ displayName: e.target.value })
            }
            placeholder="Ex.: Renato"
            maxLength={40}
            className="min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent-primary)]"
          />
        </div>

        {/* Toggle Gemini */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Ativar respostas com Gemini
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Quando sem internet ou sem chave, cai automaticamente no motor local.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(settings.aiEnabled)}
            aria-label="Ativar respostas com Gemini"
            onClick={() => {
              triggerHaptic('light');
              onUpdateSettings({ aiEnabled: !settings.aiEnabled });
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              settings.aiEnabled ? 'bg-[var(--accent-primary)]' : 'bg-[var(--border-strong)]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                settings.aiEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {/* Toggle Floating Assistant Button */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              Botão flutuante na tela
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Arrastável nas bordas e se recolhe ao navegar
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.floatingAssistantButton ?? true}
            aria-label="Botão flutuante na tela"
            onClick={() => {
              const current = settings.floatingAssistantButton ?? true;
              triggerHaptic('light');
              onUpdateSettings({ floatingAssistantButton: !current });
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              (settings.floatingAssistantButton ?? true)
                ? 'bg-[var(--accent-primary)]'
                : 'bg-[var(--border-strong)]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                (settings.floatingAssistantButton ?? true)
                  ? 'translate-x-5.5'
                  : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {/* Gemini Model Selector */}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Modelo do Gemini
          </span>
          <AppSelect
            value={resolvedAiModel}
            options={aiModelOptions}
            onChange={(val) =>
              onUpdateSettings({
                aiModel:
                  val === 'gemini-2.5-flash' ||
                  val === 'gemini-2.5-flash-lite' ||
                  val === 'gemini-4-hydrogen'
                    ? val
                    : 'gemini-4-hydrogen',
              })
            }
            ariaLabel="Modelo do Gemini"
          />
        </div>

        {/* Gemini API Key (isolated local storage) */}
        <div className="flex flex-col gap-2">
          <label
            htmlFor="ai-gemini-key"
            className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            <KeyRound className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            Chave da API do Gemini
          </label>
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] pr-1.5 pl-3 focus-within:border-[var(--accent-primary)]">
            <input
              id="ai-gemini-key"
              type={showGeminiKey ? 'text' : 'password'}
              value={geminiKeyInput}
              onChange={(e) => handleGeminiKeyInputChange(e.target.value)}
              placeholder="Cole sua chave AQ.... ou AIza..."
              autoComplete="off"
              spellCheck={false}
              className="min-h-[42px] min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowGeminiKey((v) => !v)}
              aria-label={showGeminiKey ? 'Ocultar chave' : 'Mostrar chave'}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
            >
              {showGeminiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Salva apenas neste dispositivo. Nunca é exportada no backup JSON.
          </p>

          <div className="flex flex-wrap gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleSaveGeminiKey}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white transition hover:opacity-95"
            >
              <Check className="h-3.5 w-3.5" />
              Salvar chave
            </button>
            <button
              type="button"
              onClick={() => void handleTestGeminiKey()}
              disabled={testingGemini}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-subtle)] disabled:opacity-60"
            >
              <Sparkles className={`h-3.5 w-3.5 ${testingGemini ? 'animate-pulse text-[var(--accent-primary)]' : ''}`} />
              {testingGemini ? 'Testando...' : 'Testar conexão'}
            </button>
            {savedKeyPresent && (
              <button
                type="button"
                onClick={handleRemoveGeminiKey}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--type-saida)] hover:bg-[var(--status-danger-bg)]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover
              </button>
            )}
          </div>

          {aiFeedback && (
            <p
              role="status"
              className={`rounded-xl px-3 py-2 text-xs font-medium ${
                aiFeedback.kind === 'error'
                  ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
                  : aiFeedback.kind === 'success'
                    ? 'bg-[var(--status-green-bg)] text-[var(--status-green-text)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {aiFeedback.message}
            </p>
          )}
        </div>
      </section>

      {/* Backup & Reset */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Backup e dados locais</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Salve, copie ou compartilhe uma cópia dos seus dados (incluindo conversas do Horizonte IA, sem a chave de API) e restaure quando precisar.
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

      {/* Version & Updates (discreet footer card) */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Info className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Versão e atualizações</h2>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                v{versionInfo.version}
              </span>
              {versionInfo.versionCode !== null ? (
                <span className="tabular-nums"> (build {versionInfo.versionCode})</span>
              ) : versionInfo.isDevBuild ? (
                <span> · build local</span>
              ) : null}
              <span> · {nativePlatform ? 'Android' : 'Web / PWA'}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCheckUpdates()}
            disabled={checkingUpdate}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            {checkingUpdate ? 'Verificando...' : 'Verificar atualizações'}
          </button>
        </div>

        {updateResult?.status === 'update-available' && (
          <div
            role="status"
            className="flex flex-col gap-2.5 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary-soft)] p-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Nova versão disponível: <span className="tabular-nums">v{updateResult.release.version}</span>
              </p>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {[
                  formatReleaseDateBR(updateResult.release.publishedAt),
                  formatFileSizeMB(updateResult.release.apkSizeBytes),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <a
                href={updateResult.release.apkDownloadUrl ?? updateResult.release.releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--accent-cta)] px-3.5 text-xs font-semibold text-[var(--text-inverse)] hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                {updateResult.release.apkDownloadUrl
                  ? `Baixar APK (v${updateResult.release.version})`
                  : 'Abrir atualização'}
              </a>
              <a
                href={updateResult.release.releaseUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Notas da versão
              </a>
            </div>

            <p className="text-[11px] text-[var(--text-secondary)]">
              A instalação do APK assinado atualiza o app mantendo seus dados locais preservados.
            </p>
          </div>
        )}

        {updateResult?.status === 'up-to-date' && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--status-green-bg)] px-3 py-2 text-xs font-medium text-[var(--status-green-text)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0" />
              Você já está na versão mais recente (v{updateResult.release.version}).
            </span>
            <a
              href={updateResult.release.releaseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
            >
              Ver no GitHub
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        {updateResult?.status === 'no-release' && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]"
          >
            <span>Nenhuma release pública publicada ainda para este repositório.</span>
            {updateResult.releasesUrl && (
              <a
                href={updateResult.releasesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] underline underline-offset-2"
              >
                Abrir Releases
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {updateResult?.status === 'unconfigured' && (
          <p
            role="status"
            className="rounded-xl bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]"
          >
            Build local (v{versionInfo.version}). A verificação automática pelo GitHub Releases é ativada nos builds gerados pelo CI.
          </p>
        )}

        {updateResult?.status === 'error' && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--status-danger-bg)] px-3 py-2 text-xs font-medium text-[var(--status-danger-text)]"
          >
            <span>{updateResult.message}</span>
            {updateResult.releasesUrl && (
              <a
                href={updateResult.releasesUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 font-semibold underline underline-offset-2"
              >
                GitHub Releases
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        )}

        {!updateResult && releasesPageUrl && (
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-secondary)]">
            <span>Atualizações publicadas automaticamente via GitHub Releases.</span>
            <a
              href={releasesPageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--text-primary)] hover:underline"
            >
              Ver releases
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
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
