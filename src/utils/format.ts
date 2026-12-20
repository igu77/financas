const MONTH_NAMES_FULL = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const MONTH_NAMES_SHORT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlNoSymbolFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBRL(value: number, privacy = false): string {
  if (privacy) return 'R$ •••••';
  const normalized = Math.abs(value) < 0.005 ? 0 : value;
  return brlFormatter.format(normalized).replace(/\u00A0/g, ' ');
}

export function formatBRLNumberOnly(value: number, privacy = false): string {
  if (privacy) return '•••••';
  const normalized = Math.abs(value) < 0.005 ? 0 : value;
  return brlNoSymbolFormatter.format(normalized);
}

export function formatPercent(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(2).replace('.', ',')}%`;
}

/** Parse PT-BR formatted currency string (e.g. "1.234,56" or "R$ 45,90" or "45.90") into number */
export function parseBRLInput(raw: string): number {
  const cleaned = raw.replace(/[R$\s]/g, '').trim();
  if (!cleaned) return 0;
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  let normalized = cleaned;
  if (hasComma && hasDot) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (hasComma) {
    normalized = cleaned.replace(',', '.');
  }
  const num = Number.parseFloat(normalized);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

/** Mask user keystrokes directly into PT-BR centavos format (e.g. "1234" -> "12,34") */
export function maskCurrencyInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  const cents = Number.parseInt(digits, 10);
  const value = cents / 100;
  return brlNoSymbolFormatter.format(value);
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toISODate(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseISODate(dateStr: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateStr.split('-').map((p) => Number.parseInt(p, 10));
  return { year: y || 2026, month: m || 1, day: d || 1 };
}

export function getMonthKey(year: number, month: number): string {
  return `${year}-${pad2(month)}`;
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function getWeekdayUTC(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getWeekdayShort(weekday: number): string {
  return WEEKDAY_SHORT[weekday] ?? '';
}

export function formatMonthFull(year: number, month: number): string {
  return `${MONTH_NAMES_FULL[(month - 1) % 12]}/${year}`;
}

export function formatMonthShort(year: number, month: number): string {
  return `${MONTH_NAMES_SHORT[(month - 1) % 12]}/${String(year).slice(2)}`;
}

export function formatMonthShortYearFull(year: number, month: number): string {
  return `${MONTH_NAMES_SHORT[(month - 1) % 12]}/${year}`;
}

export function formatDayMonth(dateStr: string): string {
  const { day, month } = parseISODate(dateStr);
  return `${pad2(day)}/${pad2(month)}`;
}

export function formatDateBR(dateStr: string): string {
  const { year, month, day } = parseISODate(dateStr);
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

export function addMonthsToYM(
  year: number,
  month: number,
  delta: number
): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  return {
    year: Math.floor(total / 12),
    month: (((total % 12) + 12) % 12) + 1,
  };
}

export function addDaysToISO(dateStr: string, delta: number): string {
  const { year, month, day } = parseISODate(dateStr);
  const dt = new Date(Date.UTC(year, month - 1, day + delta));
  return toISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Add months keeping day clamped to month end (e.g. Jan 31 + 1m -> Feb 28/29) */
export function addMonthsClamped(dateStr: string, deltaMonths: number): string {
  const { year, month, day } = parseISODate(dateStr);
  const next = addMonthsToYM(year, month, deltaMonths);
  const maxDay = getDaysInMonth(next.year, next.month);
  return toISODate(next.year, next.month, Math.min(day, maxDay));
}

export function compareYM(y1: number, m1: number, y2: number, m2: number): number {
  return y1 * 12 + m1 - (y2 * 12 + m2);
}

/** Returns current date YYYY-MM-DD in America/Sao_Paulo timezone */
export function getTodaySaoPaulo(): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const formatted = formatter.format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback below
  }
  const now = new Date();
  return toISODate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function getFrequencyLabel(frequency: string, mode: string, idx?: number, total?: number): string {
  if (mode === 'fixa' && total && total > 1 && idx) {
    return `${idx}/${total}`;
  }
  switch (frequency) {
    case 'semanal':
      return 'Semanal';
    case 'quinzenal':
      return 'Quinzenal';
    case 'mensal':
      return 'Mensal';
    case 'bimestral':
      return 'Bimestral';
    case 'anual':
      return 'Anual';
    default:
      return 'Único';
  }
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
