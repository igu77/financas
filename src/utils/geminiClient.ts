import type { ChatMessage } from '../types/chat';
import { getCustomAiEndpoint, isValidCustomEndpoint } from '../data/aiSecrets';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-2.5-flash'
  | 'gemini-2.5-flash-lite';

export const DEFAULT_GEMINI_MODEL: GeminiModelId = 'gemini-4-hydrogen';

export interface AskGeminiParams {
  apiKey: string;
  model: GeminiModelId;
  userQuery: string;
  financialContext: string;
  history: ChatMessage[];
  privacyMode: boolean;
  displayName?: string;
}

export interface GeminiTestResult {
  ok: boolean;
  message: string;
  suggestedModel?: GeminiModelId;
}

const REQUEST_TIMEOUT_MS = 20_000;
const INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';

interface HttpCallResult {
  ok: boolean;
  status: number;
  data: unknown;
  apiErrorMessage?: string;
}

export function isAqStyleApiKey(apiKey: string): boolean {
  return apiKey.trim().startsWith('AQ.');
}

function shouldPreferInteractions(model: GeminiModelId, apiKey: string): boolean {
  return model === 'gemini-4-hydrogen' || isAqStyleApiKey(apiKey);
}

function resolveInteractionsUrl(): string {
  const custom = getCustomAiEndpoint();
  if (custom && isValidCustomEndpoint(custom)) {
    return custom;
  }
  return INTERACTIONS_URL;
}

function resolveGenerateContentUrl(model: GeminiModelId): string {
  const custom = getCustomAiEndpoint();
  if (custom && isValidCustomEndpoint(custom)) {
    return custom;
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;
}

function buildSystemInstruction(
  financialContext: string,
  privacyMode: boolean,
  displayName?: string
): string {
  const greetingName = displayName?.trim()
    ? `O usuário se chama ${displayName.trim()}. `
    : '';
  const privacyRule = privacyMode
    ? 'MODO PRIVACIDADE ATIVO: nunca mencione nem invente valores monetários em R$. Fale apenas em percentuais, datas, quantidades e status do semáforo.'
    : 'Use exclusivamente os valores reais fornecidos no contexto financeiro abaixo, sem inventar números.';

  return [
    `Você é o Horizonte IA, assistente financeiro pessoal do aplicativo Horizonte de Saldos. ${greetingName}Responda sempre em português do Brasil (pt-BR), de forma clara, objetiva, empática e direta (máximo de 3 parágrafos curtos ou lista simples).`,
    privacyRule,
    'Nunca use tabelas markdown complexas; prefira texto limpo e listas curtas com marcadores simples.',
    'Se o usuário pedir algo fora dos dados disponíveis no contexto, diga claramente o que falta cadastrar.',
    '',
    '=== CONTEXTO FINANCEIRO REAL DO USUÁRIO ===',
    financialContext,
  ].join('\n');
}

function buildInteractionsInput(params: AskGeminiParams): string {
  const sections: string[] = [
    buildSystemInstruction(
      params.financialContext,
      params.privacyMode,
      params.displayName
    ),
  ];

  const recentTurns = params.history
    .filter((m) => m.content.trim().length > 0)
    .slice(-6);

  if (recentTurns.length > 0) {
    sections.push('', '=== HISTÓRICO RECENTE DA CONVERSA ===');
    for (const turn of recentTurns) {
      const speaker = turn.role === 'assistant' ? 'Horizonte IA' : 'Usuário';
      sections.push(`${speaker}: ${turn.content.trim().slice(0, 1000)}`);
    }
  }

  sections.push('', '=== PERGUNTA ATUAL DO USUÁRIO ===', params.userQuery.trim());
  return sections.join('\n');
}

/**
 * Resilient text extractor supporting both:
 * - `/v1beta/interactions` (`outputs` array with `type: 'text'`, `.text`, or `.content.parts[].text`)
 * - `/v1beta/models/{model}:generateContent` (`candidates[0].content.parts[].text`)
 * - Fallback shapes (`output.text`, `text`)
 * Never throws on empty, null, or malformed responses.
 */
export function extractGeminiReplyText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const obj = data as Record<string, unknown>;

  // 1) Interactions API format (`outputs` array)
  if (Array.isArray(obj.outputs)) {
    const blocks: string[] = [];
    for (const rawItem of obj.outputs) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const item = rawItem as Record<string, unknown>;

      if (item.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
        blocks.push(item.text.trim());
        continue;
      }

      if (typeof item.text === 'string' && item.text.trim()) {
        blocks.push(item.text.trim());
        continue;
      }

      if (item.content && typeof item.content === 'object') {
        const contentObj = item.content as Record<string, unknown>;
        if (Array.isArray(contentObj.parts)) {
          const partText = contentObj.parts
            .map((p) =>
              p && typeof p === 'object' && typeof (p as Record<string, unknown>).text === 'string'
                ? ((p as Record<string, unknown>).text as string)
                : ''
            )
            .join('')
            .trim();
          if (partText) {
            blocks.push(partText);
            continue;
          }
        }
      }

      if (typeof item.content === 'string' && item.content.trim()) {
        blocks.push(item.content.trim());
      }
    }

    if (blocks.length > 0) {
      return blocks.join('\n').trim();
    }
  }

  // 2) Classic generateContent format (`candidates[0].content.parts[].text`)
  if (Array.isArray(obj.candidates) && obj.candidates.length > 0) {
    const firstCandidate = obj.candidates[0];
    if (firstCandidate && typeof firstCandidate === 'object') {
      const content = (firstCandidate as Record<string, unknown>).content;
      if (content && typeof content === 'object') {
        const parts = (content as Record<string, unknown>).parts;
        if (Array.isArray(parts)) {
          const text = parts
            .map((p) =>
              p && typeof p === 'object' && typeof (p as Record<string, unknown>).text === 'string'
                ? ((p as Record<string, unknown>).text as string)
                : ''
            )
            .join('')
            .trim();
          if (text) return text;
        }
      }
    }
  }

  // 3) Fallback: `data.output.text`
  if (obj.output && typeof obj.output === 'object') {
    const outputText = (obj.output as Record<string, unknown>).text;
    if (typeof outputText === 'string' && outputText.trim()) {
      return outputText.trim();
    }
  }

  // 4) Fallback: `data.text`
  if (typeof obj.text === 'string' && obj.text.trim()) {
    return obj.text.trim();
  }

  return '';
}

function extractApiErrorMessage(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const obj = data as Record<string, unknown>;
  if (obj.error && typeof obj.error === 'object') {
    const msg = (obj.error as Record<string, unknown>).message;
    if (typeof msg === 'string' && msg.trim()) {
      return msg.trim().slice(0, 220);
    }
  }
  if (typeof obj.message === 'string' && obj.message.trim()) {
    return obj.message.trim().slice(0, 220);
  }
  return undefined;
}

function formatHttpError(status: number, apiErrorMessage?: string): string {
  const detail = apiErrorMessage ? ` Detalhe: ${apiErrorMessage}` : '';
  if (status === 401 || status === 403) {
    return `HTTP ${status}: chave da API do Gemini sem permissão ou inválida.${detail}`;
  }
  if (status === 400) {
    return `HTTP 400: requisição ou chave rejeitada pela API do Gemini.${detail}`;
  }
  if (status === 404) {
    return `HTTP 404: modelo ou endpoint não encontrado para esta chave.${detail}`;
  }
  if (status === 429) {
    return `HTTP 429: limite de requisições atingido. Aguarde alguns instantes.${detail}`;
  }
  if (status >= 500) {
    return `HTTP ${status}: serviço do Gemini temporariamente instável.${detail}`;
  }
  return `HTTP ${status}: erro ao consultar o Gemini.${detail}`;
}

async function postJsonWithApiKeyHeader(
  url: string,
  apiKey: string,
  body: Record<string, unknown>
): Promise<HttpCallResult> {
  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    let data: unknown = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }

    return {
      ok: response.ok,
      status: response.status,
      data,
      apiErrorMessage: response.ok ? undefined : extractApiErrorMessage(data),
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Tempo limite esgotado ao conectar com o Gemini.');
    }
    throw err instanceof Error ? err : new Error('Falha de rede ao consultar o Gemini.');
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

async function callInteractions(
  apiKey: string,
  model: GeminiModelId,
  input: string
): Promise<HttpCallResult> {
  return postJsonWithApiKeyHeader(resolveInteractionsUrl(), apiKey, {
    model,
    input,
  });
}

async function callGenerateContent(
  apiKey: string,
  model: GeminiModelId,
  payload: Record<string, unknown>
): Promise<HttpCallResult> {
  return postJsonWithApiKeyHeader(resolveGenerateContentUrl(model), apiKey, payload);
}

export async function askGeminiAssistant(params: AskGeminiParams): Promise<{ text: string }> {
  const trimmedKey = params.apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Chave da API do Gemini não configurada.');
  }

  const interactionsInput = buildInteractionsInput(params);

  if (shouldPreferInteractions(params.model, trimmedKey)) {
    let result = await callInteractions(trimmedKey, params.model, interactionsInput);

    // If AQ.* key was paired with an older model that returned 400/404, retry with gemini-4-hydrogen
    if (
      !result.ok &&
      (result.status === 400 || result.status === 404) &&
      params.model !== DEFAULT_GEMINI_MODEL
    ) {
      const retry = await callInteractions(trimmedKey, DEFAULT_GEMINI_MODEL, interactionsInput);
      if (retry.ok) {
        result = retry;
      }
    }

    if (!result.ok) {
      throw new Error(formatHttpError(result.status, result.apiErrorMessage));
    }

    const text = extractGeminiReplyText(result.data);
    if (!text) {
      throw new Error('O Gemini retornou uma resposta vazia.');
    }
    return { text };
  }

  // Classic AIza key with gemini-2.5-*: try :generateContent first, fall back to /v1beta/interactions on 400/404
  const recentTurns = params.history
    .filter((m) => m.content.trim().length > 0)
    .slice(-6)
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content.slice(0, 1200) }],
    }));

  const generatePayload: Record<string, unknown> = {
    systemInstruction: {
      parts: [
        {
          text: buildSystemInstruction(
            params.financialContext,
            params.privacyMode,
            params.displayName
          ),
        },
      ],
    },
    contents: [
      ...recentTurns,
      {
        role: 'user',
        parts: [{ text: params.userQuery.trim() }],
      },
    ],
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 650,
    },
  };

  let result = await callGenerateContent(trimmedKey, params.model, generatePayload);

  if (!result.ok && (result.status === 400 || result.status === 404)) {
    const fallbackResult = await callInteractions(trimmedKey, params.model, interactionsInput);
    if (fallbackResult.ok) {
      result = fallbackResult;
    } else if (params.model !== DEFAULT_GEMINI_MODEL && (fallbackResult.status === 400 || fallbackResult.status === 404)) {
      const hydrogenFallback = await callInteractions(
        trimmedKey,
        DEFAULT_GEMINI_MODEL,
        interactionsInput
      );
      if (hydrogenFallback.ok) {
        result = hydrogenFallback;
      }
    }
  }

  if (!result.ok) {
    throw new Error(formatHttpError(result.status, result.apiErrorMessage));
  }

  const text = extractGeminiReplyText(result.data);
  if (!text) {
    throw new Error('O Gemini retornou uma resposta vazia.');
  }

  return { text };
}

export async function testGeminiConnection(
  apiKey: string,
  model: GeminiModelId
): Promise<GeminiTestResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, message: 'Informe uma chave da API do Gemini antes de testar.' };
  }

  const testPrompt = 'Responda apenas: OK';

  try {
    let result: HttpCallResult;

    if (shouldPreferInteractions(model, trimmedKey)) {
      result = await callInteractions(trimmedKey, model, testPrompt);
    } else {
      result = await callGenerateContent(trimmedKey, model, {
        contents: [
          {
            role: 'user',
            parts: [{ text: testPrompt }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 16,
          temperature: 0,
        },
      });

      // Fallback to /v1beta/interactions for the same model on 400/404
      if (!result.ok && (result.status === 400 || result.status === 404)) {
        const interactionsRetry = await callInteractions(trimmedKey, model, testPrompt);
        if (interactionsRetry.ok) {
          result = interactionsRetry;
        }
      }
    }

    // If selected model failed with 400/404 and wasn't gemini-4-hydrogen, auto-test gemini-4-hydrogen
    if (
      !result.ok &&
      (result.status === 400 || result.status === 404) &&
      model !== DEFAULT_GEMINI_MODEL
    ) {
      const hydrogenRetry = await callInteractions(trimmedKey, DEFAULT_GEMINI_MODEL, testPrompt);
      if (hydrogenRetry.ok) {
        const replyText = extractGeminiReplyText(hydrogenRetry.data);
        if (replyText) {
          return {
            ok: true,
            suggestedModel: DEFAULT_GEMINI_MODEL,
            message: `Conexão validada com ${DEFAULT_GEMINI_MODEL}. Modelo ajustado automaticamente para compatibilidade com sua chave.`,
          };
        }
      }
    }

    if (!result.ok) {
      return {
        ok: false,
        message: formatHttpError(result.status, result.apiErrorMessage),
      };
    }

    const replyText = extractGeminiReplyText(result.data);
    if (!replyText) {
      return {
        ok: false,
        message: 'Conexão estabelecida, mas a resposta veio sem texto.',
      };
    }

    return {
      ok: true,
      message: `Conexão com ${model} validada com sucesso.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : 'Não foi possível alcançar a API do Gemini. Verifique sua internet.',
    };
  }
}
