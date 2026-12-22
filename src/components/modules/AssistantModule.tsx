import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  History,
  MessageSquare,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ChatActionDraft, ChatMessage, ChatThread } from '../../types/chat';
import type { AppSettings, FinanceState } from '../../types/finance';
import { getGeminiApiKey } from '../../data/aiSecrets';
import { chatRepository } from '../../data/chatRepository';
import {
  answerLocally,
  buildFinancialContextSummary,
  buildProactiveAlerts,
} from '../../utils/assistantEngine';
import { askGeminiAssistant } from '../../utils/geminiClient';
import { formatBRL, formatDateBR, generateId } from '../../utils/format';
import { triggerHaptic } from '../../native/haptics';
import { BrandMark, TypeBadge, entryTypeToBadgeKind } from '../TypeBadge';

interface AssistantModuleProps {
  state: FinanceState;
  todayStr: string;
  onBack: () => void;
  onOpenSettings: () => void;
  onQuickAddEntry: (draft: ChatActionDraft) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onNotify?: (msg: string) => void;
}

const QUICK_SUGGESTIONS = [
  'Resumo do mês',
  'Contas vencendo',
  'Posso gastar R$ 200 hoje?',
  'Como estão meus orçamentos?',
];

function getGreetingByHour(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

function buildThreadTitle(firstMessage: string): string {
  const cleaned = firstMessage.trim().replace(/\s+/g, ' ');
  if (cleaned.length <= 42) return cleaned || 'Nova conversa';
  return `${cleaned.slice(0, 42)}…`;
}

function stripTextForSpeech(text: string): string {
  return text
    .replace(/[•*#_`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const AssistantModule: React.FC<AssistantModuleProps> = ({
  state,
  todayStr,
  onBack,
  onOpenSettings,
  onQuickAddEntry,
  onUpdateSettings,
  onNotify,
}) => {
  const [threads, setThreads] = useState<ChatThread[]>(() =>
    chatRepository.loadActiveThreads()
  );
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState('');
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const apiKey = getGeminiApiKey();
  const isGeminiConfigured = Boolean(state.settings.aiEnabled && apiKey);
  const activeModel = state.settings.aiModel ?? 'gemini-4-hydrogen';
  const replyMode = state.settings.aiReplyMode ?? 'texto';
  const privacy = state.settings.privacyMode;
  const displayName = state.settings.displayName?.trim() || '';

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? null,
    [threads, activeThreadId]
  );

  const messages = activeThread?.messages ?? [];

  const proactiveAlerts = useMemo(
    () => buildProactiveAlerts(state, todayStr),
    [state, todayStr]
  );

  const filteredThreads = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [threads, historyQuery]);

  const supportsSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
  }, []);

  const speakMessage = useCallback(
    (msgId: string, text: string) => {
      if (!supportsSpeech) return;
      if (speakingMessageId === msgId) {
        stopSpeech();
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(stripTextForSpeech(text));
      utterance.lang = 'pt-BR';
      utterance.rate = 1.03;
      utterance.onend = () => setSpeakingMessageId(null);
      utterance.onerror = () => setSpeakingMessageId(null);
      setSpeakingMessageId(msgId);
      window.speechSynthesis.speak(utterance);
    },
    [speakingMessageId, stopSpeech, supportsSpeech]
  );

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, [stopSpeech]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isThinking]);

  const handleStartNewChat = () => {
    triggerHaptic('light');
    stopSpeech();
    setActiveThreadId(null);
    setHistoryOpen(false);
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleSelectThread = (id: string) => {
    triggerHaptic('light');
    stopSpeech();
    setActiveThreadId(id);
    setHistoryOpen(false);
  };

  const handleDeleteThread = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic('medium');
    const updated = chatRepository.softDeleteThread(id);
    setThreads(updated);
    if (activeThreadId === id) {
      setActiveThreadId(null);
    }
    onNotify?.('Conversa removida do histórico');
  };

  const handleConfirmActionDraft = (msgId: string, draft: ChatActionDraft) => {
    if (!activeThread || draft.confirmed) return;
    triggerHaptic('success');
    onQuickAddEntry(draft);

    const nowIso = new Date().toISOString();
    const updatedThread: ChatThread = {
      ...activeThread,
      updatedAt: nowIso,
      messages: activeThread.messages.map((m) =>
        m.id === msgId && m.actionDraft
          ? { ...m, actionDraft: { ...m.actionDraft, confirmed: true } }
          : m
      ),
    };
    const nextThreads = chatRepository.upsertThread(updatedThread);
    setThreads(nextThreads);
  };

  const handleSend = async (rawOverride?: string) => {
    const text = (rawOverride ?? inputValue).trim();
    if (!text || isThinking) return;

    triggerHaptic('light');
    stopSpeech();
    setInputValue('');

    const nowIso = new Date().toISOString();
    const userMsg: ChatMessage = {
      id: generateId('msg'),
      role: 'user',
      content: text,
      createdAt: nowIso,
    };

    const priorMessages = activeThread?.messages ?? [];
    const baseThread: ChatThread = activeThread
      ? {
          ...activeThread,
          updatedAt: nowIso,
          messages: [...activeThread.messages, userMsg],
        }
      : {
          id: generateId('thr'),
          title: buildThreadTitle(text),
          createdAt: nowIso,
          updatedAt: nowIso,
          messages: [userMsg],
        };

    setThreads(chatRepository.upsertThread(baseThread));
    setActiveThreadId(baseThread.id);

    // Step 1: Always run deterministic Local Engine first
    const localResult = answerLocally(text, state, todayStr);

    // Step 2: Decide between Local Engine and Gemini
    const isOnline =
      typeof navigator === 'undefined' || navigator.onLine !== false;
    const canTryGemini =
      !localResult.actionDraft && isGeminiConfigured && isOnline;

    let assistantMsg: ChatMessage;

    if (canTryGemini) {
      setIsThinking(true);
      try {
        const financialContext = buildFinancialContextSummary(
          state,
          todayStr,
          text
        );
        const geminiRes = await askGeminiAssistant({
          apiKey,
          model: activeModel,
          userQuery: text,
          financialContext,
          history: priorMessages,
          privacyMode: privacy,
          displayName,
        });

        assistantMsg = {
          id: generateId('msg'),
          role: 'assistant',
          content: geminiRes.text,
          createdAt: new Date().toISOString(),
          source: 'gemini',
          highlights:
            localResult.confidence === 'high' ? localResult.highlights : undefined,
        };
      } catch (err) {
        const reason =
          err instanceof Error && err.message.includes('Chave')
            ? 'Chave inválida · fallback local'
            : 'Offline · fallback local';
        assistantMsg = {
          id: generateId('msg'),
          role: 'assistant',
          content: localResult.content,
          createdAt: new Date().toISOString(),
          source: 'local',
          fallbackReason: reason,
          highlights: localResult.highlights,
          actionDraft: localResult.actionDraft,
        };
      } finally {
        setIsThinking(false);
      }
    } else {
      const offlineFallback =
        !localResult.actionDraft && isGeminiConfigured && !isOnline
          ? 'Offline · fallback local'
          : undefined;
      assistantMsg = {
        id: generateId('msg'),
        role: 'assistant',
        content: localResult.content,
        createdAt: new Date().toISOString(),
        source: 'local',
        fallbackReason: offlineFallback,
        highlights: localResult.highlights,
        actionDraft: localResult.actionDraft,
      };
    }

    const finalThread: ChatThread = {
      ...baseThread,
      updatedAt: assistantMsg.createdAt,
      messages: [...baseThread.messages, assistantMsg],
    };

    setThreads(chatRepository.upsertThread(finalThread));

    if (replyMode === 'audio' && supportsSpeech) {
      speakMessage(assistantMsg.id, assistantMsg.content);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  const tagMap = useMemo(
    () => new Map(state.tags.map((t) => [t.id, t])),
    [state.tags]
  );

  const greetingTitle = `${getGreetingByHour()}${displayName ? `, ${displayName}` : ''}`;

  return (
    <div className="mx-auto flex h-[calc(100dvh-16px)] w-full max-w-3xl flex-col lg:h-[calc(100dvh-84px)]">
      {/* Top Bar */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              stopSpeech();
              onBack();
            }}
            aria-label="Voltar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                Horizonte IA
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                  isGeminiConfigured
                    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {isGeminiConfigured ? (
                  <>
                    <Sparkles className="h-2.5 w-2.5" />
                    Gemini
                  </>
                ) : (
                  'Offline · Local'
                )}
              </span>
            </div>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              {isGeminiConfigured
                ? activeModel === 'gemini-4-hydrogen'
                  ? 'Gemini 4 Hydrogen + motor local'
                  : activeModel === 'gemini-2.5-flash-lite'
                    ? 'Flash-Lite + motor local'
                    : 'Flash + motor local'
                : 'Consultas locais instantâneas'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setHistoryOpen(true);
            }}
            aria-label="Histórico de conversas"
            title="Histórico de conversas"
            className="flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            <History className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Histórico</span>
            {threads.length > 0 && (
              <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                {threads.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleStartNewChat}
            aria-label="Nova conversa"
            title="Nova conversa"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
          >
            <SquarePen className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Scrollable Thread / Empty State */}
      <div className="flex-1 overflow-y-auto px-3 py-4 sm:px-4">
        {messages.length === 0 ? (
          <div className="mx-auto flex max-w-xl flex-col items-center pt-4 pb-6">
            {/* Minimal Brand Avatar */}
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xs">
              <BrandMark className="h-7 w-7" />
            </div>

            <h2 className="mt-4 text-center text-xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              {greetingTitle}
            </h2>
            <p className="mt-1.5 max-w-md text-center text-sm text-[var(--text-secondary)]">
              Pergunte sobre seu saldo, contas vencendo, gastos por nome ou simule um gasto agora.
            </p>

            {/* Discreet Offline / Gemini Banner */}
            {!isGeminiConfigured && (
              <div className="mt-4 flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5">
                <div className="min-w-0 text-xs text-[var(--text-secondary)]">
                  Motor local ativo. Quer análises abertas com Gemini?
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    onOpenSettings();
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--accent-primary-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] transition hover:opacity-90"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Configurar
                </button>
              </div>
            )}

            {/* Proactive Alerts */}
            {proactiveAlerts.length > 0 && (
              <section className="mt-5 w-full space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Avisos do seu horizonte
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {proactiveAlerts.map((alert) => {
                    const isDanger = alert.tone === 'danger';
                    return (
                      <button
                        key={alert.id}
                        type="button"
                        onClick={() => void handleSend(alert.prompt)}
                        className="flex flex-col items-start gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-[var(--accent-primary)] active:scale-[0.99]"
                      >
                        <div className="flex w-full items-center gap-2">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                              isDanger
                                ? 'bg-red-500/12 text-[var(--type-saida)]'
                                : 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                            }`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                          </span>
                          <span className="line-clamp-1 text-xs font-semibold text-[var(--text-primary)]">
                            {alert.title}
                          </span>
                        </div>
                        <span className="line-clamp-2 pl-8 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {alert.detail}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Quick Suggestion Prompts */}
            <section className="mt-5 w-full space-y-2">
              <div className="px-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Sugestões rápidas
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {QUICK_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => void handleSend(suggestion)}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-left text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] active:scale-[0.99]"
                  >
                    <span>{suggestion}</span>
                    <ArrowUp className="h-3.5 w-3.5 shrink-0 rotate-45 text-[var(--text-muted)]" />
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col gap-3 pb-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              if (isUser) {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--accent-primary)] px-3.5 py-2.5 text-sm leading-relaxed text-white shadow-xs">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              const isSpeaking = speakingMessageId === msg.id;

              return (
                <div key={msg.id} className="flex justify-start">
                  <div className="w-full max-w-[92%] rounded-2xl rounded-bl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:max-w-[86%]">
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]">
                      {msg.content}
                    </p>

                    {/* Structured Highlights */}
                    {msg.highlights && msg.highlights.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {msg.highlights.map((item, idx) => {
                          const toneClass =
                            item.tone === 'positive'
                              ? 'text-[var(--type-entrada)]'
                              : item.tone === 'danger'
                                ? 'text-[var(--type-saida)]'
                                : item.tone === 'warning'
                                  ? 'text-[var(--accent-primary)]'
                                  : 'text-[var(--text-primary)]';
                          return (
                            <div
                              key={`${msg.id}_hl_${idx}`}
                              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-2"
                            >
                              <div className="text-[10px] font-medium text-[var(--text-muted)]">
                                {item.label}
                              </div>
                              <div
                                className={`mt-0.5 text-xs font-semibold tabular-nums ${toneClass}`}
                              >
                                {item.value}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Quick Entry Confirmation Card */}
                    {msg.actionDraft && (
                      <div className="mt-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <TypeBadge
                              kind={entryTypeToBadgeKind(msg.actionDraft.type)}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {msg.actionDraft.title}
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)]">
                                {formatDateBR(msg.actionDraft.date)} ·{' '}
                                {msg.actionDraft.status === 'pago'
                                  ? 'Pago'
                                  : 'Previsto'}
                              </div>
                            </div>
                          </div>
                          <div className="shrink-0 text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                            {formatBRL(msg.actionDraft.amount, privacy)}
                          </div>
                        </div>

                        {msg.actionDraft.tagIds.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {msg.actionDraft.tagIds.map((tagId) => {
                              const tag = tagMap.get(tagId);
                              if (!tag) return null;
                              return (
                                <span
                                  key={tagId}
                                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                                >
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: tag.color }}
                                  />
                                  {tag.name}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        <div className="mt-3">
                          {msg.actionDraft.confirmed ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-[var(--type-entrada)]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Salvo em Saldos
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleConfirmActionDraft(msg.id, msg.actionDraft!)
                              }
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-95 active:scale-[0.99] sm:w-auto"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Salvar em Saldos
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Message Footer: Source + Audio Playback */}
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2">
                      <span
                        className={`text-[10px] font-medium ${
                          msg.source === 'gemini'
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {msg.fallbackReason
                          ? msg.fallbackReason
                          : msg.source === 'gemini'
                            ? 'Gemini'
                            : 'Motor local'}
                      </span>

                      {supportsSpeech && (
                        <button
                          type="button"
                          onClick={() => speakMessage(msg.id, msg.content)}
                          aria-label={isSpeaking ? 'Parar leitura' : 'Ouvir resposta'}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                            isSpeaking
                              ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {isSpeaking ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5" />
                              Parar
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5" />
                              Ouvir
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {isThinking && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
                  <Sparkles className="h-3.5 w-3.5 animate-pulse text-[var(--accent-primary)]" />
                  Analisando seus dados com Gemini…
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Fixed Bottom Composer */}
      <footer className="shrink-0 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
        <div className="mx-auto max-w-2xl">
          {/* Segmented Reply Mode Toggle */}
          <div className="mb-2 flex items-center justify-center">
            <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  stopSpeech();
                  onUpdateSettings({ aiReplyMode: 'texto' });
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  replyMode === 'texto'
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-2xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <MessageSquare className="h-3 w-3" />
                Responder por texto
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  onUpdateSettings({ aiReplyMode: 'audio' });
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                  replyMode === 'audio'
                    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Volume2 className="h-3 w-3" />
                Responder por áudio
              </button>
            </div>
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="flex items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1.5 pr-1.5 pl-3.5 focus-within:border-[var(--accent-primary)]"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ex.: Gastos com mercado, saldo dia 25..."
              disabled={isThinking}
              className="min-w-0 flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isThinking}
              aria-label="Enviar mensagem"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-white transition hover:opacity-95 disabled:opacity-35"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-1.5 text-center text-[11px] text-[var(--text-muted)]">
            O assistente pode cometer erros. Confira os valores.
          </p>
        </div>
      </footer>

      {/* History Drawer / Modal */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={() => setHistoryOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Histórico de conversas"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80dvh] w-full max-w-md flex-col rounded-t-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl sm:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Histórico de conversas
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {threads.length} conversa{threads.length === 1 ? '' : 's'} salva{threads.length === 1 ? '' : 's'} neste dispositivo
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                aria-label="Fechar histórico"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-[var(--border-hairline)] px-4 py-2.5">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2">
                <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder="Buscar no histórico..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {filteredThreads.length === 0 ? (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  {threads.length === 0
                    ? 'Nenhuma conversa salva ainda.'
                    : 'Nenhuma conversa encontrada para essa busca.'}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredThreads.map((thread) => {
                    const isActive = thread.id === activeThreadId;
                    const lastMsg = thread.messages[thread.messages.length - 1];
                    return (
                      <div
                        key={thread.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectThread(thread.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectThread(thread.id);
                          }
                        }}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                          isActive
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {thread.title}
                          </div>
                          {lastMsg && (
                            <div className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                              {lastMsg.content}
                            </div>
                          )}
                          <div className="mt-1 text-[10px] text-[var(--text-muted)]">
                            {thread.messages.length} mensage{thread.messages.length === 1 ? 'm' : 'ns'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteThread(thread.id, e)}
                          aria-label={`Excluir conversa ${thread.title}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-red-500/10 hover:text-[var(--type-saida)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border-hairline)] p-3">
              <button
                type="button"
                onClick={handleStartNewChat}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:opacity-95"
              >
                <SquarePen className="h-3.5 w-3.5" />
                Iniciar nova conversa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
