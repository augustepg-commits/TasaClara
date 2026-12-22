import {
  CalculationRecord,
  ExchangeRates,
  NumberFormatMode,
  PagoMovilInfo,
  TicketItem,
} from '../types/rates';

const STORAGE_KEYS = {
  rates: 'tasaclara_rates_v1',
  history: 'tasaclara_history_v1',
  formatMode: 'tasaclara_format_v1',
  ticket: 'tasaclara_ticket_v1',
  pagoMovil: 'tasaclara_pagomovil_v1',
};

export const DEFAULT_RATES: ExchangeRates = {
  usdBcv: 51.84,
  eurBcv: 54.42,
  usdtVes: 58.6,
  usdSource: 'Referencia editable',
  eurSource: 'Referencia editable',
  usdtSource: 'Referencia editable',
  updatedAt: new Date().toISOString(),
  isManualOverride: {
    usdBcv: false,
    eurBcv: false,
    usdtVes: false,
  },
};

export function loadRates(): ExchangeRates {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.rates);
    if (!raw) return DEFAULT_RATES;
    const parsed = JSON.parse(raw) as Partial<ExchangeRates>;
    return {
      usdBcv: typeof parsed.usdBcv === 'number' && parsed.usdBcv > 0 ? parsed.usdBcv : DEFAULT_RATES.usdBcv,
      eurBcv: typeof parsed.eurBcv === 'number' && parsed.eurBcv > 0 ? parsed.eurBcv : DEFAULT_RATES.eurBcv,
      usdtVes: typeof parsed.usdtVes === 'number' && parsed.usdtVes > 0 ? parsed.usdtVes : DEFAULT_RATES.usdtVes,
      usdSource: parsed.usdSource || DEFAULT_RATES.usdSource,
      eurSource: parsed.eurSource || DEFAULT_RATES.eurSource,
      usdtSource: parsed.usdtSource || DEFAULT_RATES.usdtSource,
      updatedAt: parsed.updatedAt || DEFAULT_RATES.updatedAt,
      isManualOverride: {
        usdBcv: Boolean(parsed.isManualOverride?.usdBcv),
        eurBcv: Boolean(parsed.isManualOverride?.eurBcv),
        usdtVes: Boolean(parsed.isManualOverride?.usdtVes),
      },
    };
  } catch {
    return DEFAULT_RATES;
  }
}

export function saveRates(rates: ExchangeRates): void {
  try {
    localStorage.setItem(STORAGE_KEYS.rates, JSON.stringify(rates));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHistory(): CalculationRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(records: CalculationRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(records.slice(0, 200)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadFormatMode(): NumberFormatMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.formatMode);
    return raw === 'en-US' ? 'en-US' : 'es-VE';
  } catch {
    return 'es-VE';
  }
}

export function saveFormatMode(mode: NumberFormatMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.formatMode, mode);
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTicket(): TicketItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ticket);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTicket(items: TicketItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ticket, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPagoMovil(): PagoMovilInfo {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.pagoMovil);
    if (!raw) return { bank: '', idNumber: '', phone: '' };
    const parsed = JSON.parse(raw) as Partial<PagoMovilInfo>;
    return {
      bank: typeof parsed.bank === 'string' ? parsed.bank : '',
      idNumber: typeof parsed.idNumber === 'string' ? parsed.idNumber : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
    };
  } catch {
    return { bank: '', idNumber: '', phone: '' };
  }
}

export function savePagoMovil(info: PagoMovilInfo): void {
  try {
    localStorage.setItem(STORAGE_KEYS.pagoMovil, JSON.stringify(info));
  } catch {
    // Ignore storage quota errors
  }
}
