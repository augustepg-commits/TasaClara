export type CurrencyCode = 'USD' | 'EUR' | 'USDT' | 'VES';

export type RateKey = 'usdBcv' | 'eurBcv' | 'usdtVes';

export type NumberFormatMode = 'es-VE' | 'en-US';

export type ActiveView = 'converter' | 'checkout' | 'split' | 'spread' | 'history';

export interface ExchangeRates {
  usdBcv: number;
  eurBcv: number;
  usdtVes: number;
  usdSource: string;
  eurSource: string;
  usdtSource: string;
  updatedAt: string;
  isManualOverride: {
    usdBcv: boolean;
    eurBcv: boolean;
    usdtVes: boolean;
  };
}

export interface ApiRatesResponse {
  usdBcv: number | null;
  eurBcv: number | null;
  usdtVes: number | null;
  usdSource: string | null;
  eurSource: string | null;
  usdtSource: string | null;
  updatedAt: string;
  live: boolean;
  message?: string;
}

export interface CalculationRecord {
  id: string;
  createdAt: string;
  type: 'conversion' | 'cobro' | 'division';
  concept: string;
  inputAmount: number;
  inputCurrency: CurrencyCode;
  rateKey: RateKey;
  rateUsed: number;
  totalVes: number;
  totalUsdBcv: number;
  totalEurBcv: number;
  totalUsdt: number;
  ivaApplied: boolean;
  igtfApplied: boolean;
  details?: string;
}

export interface PagoMovilInfo {
  bank: string;
  idNumber: string;
  phone: string;
}

export interface TicketItem {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  currency: CurrencyCode;
}
