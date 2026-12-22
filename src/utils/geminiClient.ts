import type { ChatMessage } from '../types/chat';
import { getCustomAiEndpoint, isValidCustomEndpoint } from '../data/aiSecrets';

export type GeminiModelId = 'gemini-2.5-flash' | 'gemini-2.5-flash-lite';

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
}

const REQUEST_TIMEOUT_MS = 20_000;

function buildEndpointUrl(model: GeminiModelId, apiKey: string): string {
  const custom = getCustomAiEndpoint();
  if (custom && isValidCustomEndpoint(custom)) {
    return custom;
  }
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;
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
    : 'Use os valores em reais exatamente conforme o contexto financeiro abaixo, sem inventar números.';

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

function extractGeminiText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const obj = data as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const parts = obj.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
}

function mapHttpError(status: number): string {
  if (status === 400 || status === 401 || status === 403) {
    return 'Chave da API do Gemini inválida ou sem permissão.';
  }
  if (status === 404) {
    return 'Modelo Gemini indisponível para esta chave. Tente alternar o modelo nas Configurações.';
  }
  if (status === 429) {
    return 'Limite de requisições da API do Gemini atingido. Aguarde alguns instantes.';
  }
  if (status >= 500) {
    return 'Serviço do Gemini temporariamente instável.';
  }
  return `Erro ao consultar Gemini (HTTP ${status}).`;
}

export async function askGeminiAssistant(params: AskGeminiParams): Promise<{ text: string }> {
  const { apiKey, model, userQuery, financialContext, history, privacyMode, displayName } = params;
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Chave da API do Gemini não configurada.');
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const recentTurns = history
      .filter((m) => m.content.trim().length > 0)
      .slice(-6)
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content.slice(0, 1200) }],
      }));

    const payload = {
      systemInstruction: {
        parts: [
          {
            text: buildSystemInstruction(financialContext, privacyMode, displayName),
          },
        ],
      },
      contents: [
        ...recentTurns,
        {
          role: 'user',
          parts: [{ text: userQuery.trim() }],
        },
      ],
      generationConfig: {
        temperature: 0.35,
        maxOutputTokens: 650,
      },
    };

    const url = buildEndpointUrl(model, trimmedKey);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(mapHttpError(response.status));
    }

    const json = (await response.json()) as unknown;
    const text = extractGeminiText(json);
    if (!text) {
      throw new Error('O Gemini retornou uma resposta vazia.');
    }

    return { text };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Tempo limite esgotado ao conectar com o Gemini.');
    }
    throw err instanceof Error ? err : new Error('Falha de rede ao consultar o Gemini.');
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export async function testGeminiConnection(
  apiKey: string,
  model: GeminiModelId
): Promise<GeminiTestResult> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, message: 'Informe uma chave da API do Gemini antes de testar.' };
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = buildEndpointUrl(model, trimmedKey);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: 'Responda apenas OK.' }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 16,
          temperature: 0,
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return { ok: false, message: mapHttpError(response.status) };
    }

    const json = (await response.json()) as unknown;
    const text = extractGeminiText(json);
    if (!text) {
      return { ok: false, message: 'Conexão estabelecida, mas sem texto retornado.' };
    }

    return {
      ok: true,
      message: `Conexão com ${model} validada com sucesso.`,
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, message: 'Tempo limite esgotado. Verifique sua conexão.' };
    }
    return {
      ok: false,
      message: 'Não foi possível alcançar a API do Gemini. Verifique sua internet.',
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
