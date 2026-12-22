import type { EntryStatus, EntryType } from './finance';

export interface ChatActionDraft {
  kind: 'add_entry';
  type: EntryType;
  title: string;
  amount: number;
  date: string; // YYYY-MM-DD
  status: EntryStatus;
  tagIds: string[];
  confirmed?: boolean;
}

export interface ChatHighlight {
  label: string;
  value: string;
  tone?: 'neutral' | 'positive' | 'danger' | 'warning';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string; // ISO timestamp
  source?: 'local' | 'gemini';
  fallbackReason?: string;
  actionDraft?: ChatActionDraft;
  highlights?: ChatHighlight[];
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  deletedAt?: string; // Soft-delete tombstone for future multi-device cloud sync
  messages: ChatMessage[];
}
