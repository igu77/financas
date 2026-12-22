/**
 * Isolated device-local secret storage for Horizonte IA.
 *
 * Security invariant:
 * - Stored strictly in its own localStorage key (`horizonte_ai_secrets_v1`).
 * - NEVER attached to FinanceState, JSON backups, exports, or CloudSyncBundle.
 * - Never reads bundled environment variables so no API key is embedded in web/APK builds.
 */

const AI_SECRETS_STORAGE_KEY = 'horizonte_ai_secrets_v1';

interface StoredAiSecrets {
  geminiApiKey?: string;
  customEndpoint?: string;
}

function readSecrets(): StoredAiSecrets {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(AI_SECRETS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const obj = parsed as Record<string, unknown>;
    return {
      geminiApiKey: typeof obj.geminiApiKey === 'string' ? obj.geminiApiKey.trim() : undefined,
      customEndpoint: typeof obj.customEndpoint === 'string' ? obj.customEndpoint.trim() : undefined,
    };
  } catch {
    return {};
  }
}

function writeSecrets(next: StoredAiSecrets): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const cleaned: StoredAiSecrets = {};
    if (next.geminiApiKey && next.geminiApiKey.trim()) {
      cleaned.geminiApiKey = next.geminiApiKey.trim();
    }
    if (next.customEndpoint && next.customEndpoint.trim()) {
      cleaned.customEndpoint = next.customEndpoint.trim();
    }
    if (!cleaned.geminiApiKey && !cleaned.customEndpoint) {
      window.localStorage.removeItem(AI_SECRETS_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(AI_SECRETS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota errors
  }
}

export function getGeminiApiKey(): string {
  return readSecrets().geminiApiKey ?? '';
}

export function hasGeminiApiKey(): boolean {
  return getGeminiApiKey().length > 0;
}

export function setGeminiApiKey(key: string): void {
  const current = readSecrets();
  writeSecrets({
    ...current,
    geminiApiKey: key.trim(),
  });
}

export function clearGeminiApiKey(): void {
  const current = readSecrets();
  writeSecrets({
    ...current,
    geminiApiKey: undefined,
  });
}

export function isValidCustomEndpoint(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getCustomAiEndpoint(): string {
  const endpoint = readSecrets().customEndpoint ?? '';
  return endpoint && isValidCustomEndpoint(endpoint) ? endpoint : '';
}

export function setCustomAiEndpoint(url: string): boolean {
  const trimmed = url.trim();
  if (!isValidCustomEndpoint(trimmed)) {
    return false;
  }
  const current = readSecrets();
  writeSecrets({
    ...current,
    customEndpoint: trimmed || undefined,
  });
  return true;
}
