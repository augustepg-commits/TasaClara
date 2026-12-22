import { CurrencyCode, ExchangeRates, NumberFormatMode, RateKey } from '../types/rates';

/**
 * Parses numeric text accepting both Venezuelan (1.234,56) and US (1,234.56) formats.
 */
export function parseAmount(raw: string): number {
  const cleaned = raw.trim().replace(/[^\d.,-]/g, '');
  if (!cleaned) return 0;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let normalized = cleaned;
  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // 1.234,56 -> 1234.56
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // 1,234.56 -> 1234.56
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastComma > -1) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 4) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (lastDot > -1) {
    const parts = cleaned.split('.');
    // If multiple dots like 1.000.000 treat as thousands separators
    if (parts.length > 2) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function formatNumber(
  value: number,
  decimals = 2,
  mode: NumberFormatMode = 'es-VE'
): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(mode === 'es-VE' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatBs(value: number, mode: NumberFormatMode = 'es-VE'): string {
  return `Bs. ${formatNumber(value, 2, mode)}`;
}

export function formatCurrency(
  value: number,
  currency: CurrencyCode,
  mode: NumberFormatMode = 'es-VE'
): string {
  switch (currency) {
    case 'VES':
      return formatBs(value, mode);
    case 'EUR':
      return `€${formatNumber(value, 2, mode)}`;
    case 'USDT':
      return `${formatNumber(value, 2, mode)} USDT`;
    case 'USD':
    default:
      return `$${formatNumber(value, 2, mode)}`;
  }
}

export function formatRate(value: number, mode: NumberFormatMode = 'es-VE'): string {
  // Show up to 4 decimals if the 3rd/4th decimal is non-zero, otherwise 2
  const hasExtraDecimals = Math.abs(Math.round(value * 100) - value * 100) > 0.001;
  return formatNumber(value, hasExtraDecimals ? 4 : 2, mode);
}

export function formatPercent(value: number, mode: NumberFormatMode = 'es-VE'): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${formatNumber(value, 2, mode)}%`;
}

export function formatShortTime(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return '—';
  }
}

export function formatUpdatedLabel(iso: string): string {
  try {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Sin fecha';
    return new Intl.DateTimeFormat('es-VE', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return 'Sin fecha';
  }
}

export function getRateLabel(key: RateKey): string {
  switch (key) {
    case 'usdBcv':
      return 'BCV USD';
    case 'eurBcv':
      return 'BCV EUR';
    case 'usdtVes':
      return 'USDT / Bs.';
  }
}

export function getCurrencyLabel(currency: CurrencyCode): string {
  switch (currency) {
    case 'USD':
      return 'Dólares ($)';
    case 'EUR':
      return 'Euros (€)';
    case 'USDT':
      return 'USDT';
    case 'VES':
      return 'Bolívares (Bs.)';
  }
}

export function getRateForCurrency(currency: CurrencyCode, rates: ExchangeRates): number {
  switch (currency) {
    case 'USD':
      return rates.usdBcv;
    case 'EUR':
      return rates.eurBcv;
    case 'USDT':
      return rates.usdtVes;
    case 'VES':
      return 1;
  }
}

export function toVes(amount: number, currency: CurrencyCode, rates: ExchangeRates): number {
  return amount * getRateForCurrency(currency, rates);
}

export function fromVes(ves: number, targetCurrency: CurrencyCode, rates: ExchangeRates): number {
  const rate = getRateForCurrency(targetCurrency, rates);
  return rate > 0 ? ves / rate : 0;
}

export function csvEscape(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
