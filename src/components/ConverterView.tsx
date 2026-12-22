import { useMemo, useState } from 'react';
import { ArrowRight, BookmarkPlus, Check, Copy } from 'lucide-react';
import {
  CalculationRecord,
  CurrencyCode,
  ExchangeRates,
  NumberFormatMode,
  RateKey,
} from '../types/rates';
import {
  formatBs,
  formatCurrency,
  formatNumber,
  formatPercent,
  formatRate,
  getCurrencyLabel,
  parseAmount,
} from '../utils/format';

interface ConverterViewProps {
  rates: ExchangeRates;
  formatMode: NumberFormatMode;
  onSaveRecord: (record: CalculationRecord) => void;
  onNotify: (msg: string) => void;
  onGoToCheckout: (amount: number, currency: CurrencyCode) => void;
}

const CURRENCIES: Array<{ code: CurrencyCode; short: string; symbol: string }> = [
  { code: 'USD', short: 'USD', symbol: '$' },
  { code: 'EUR', short: 'EUR', symbol: '€' },
  { code: 'USDT', short: 'USDT', symbol: 'USDT' },
  { code: 'VES', short: 'Bs.', symbol: 'Bs.' },
];

const QUICK_AMOUNTS_FX = [5, 10, 20, 50, 100];
const QUICK_AMOUNTS_VES = [100, 500, 1000, 2500, 5000];
const TABLE_REFERENCES = [1, 5, 10, 20, 50, 100, 200];

export function ConverterView({
  rates,
  formatMode,
  onSaveRecord,
  onNotify,
  onGoToCheckout,
}: ConverterViewProps) {
  const [amountInput, setAmountInput] = useState('25');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [concept, setConcept] = useState('');
  const [applyIva, setApplyIva] = useState(false);
  const [applyIgtf, setApplyIgtf] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const baseAmount = useMemo(() => parseAmount(amountInput), [amountInput]);
  const ivaAmount = applyIva ? baseAmount * 0.16 : 0;
  const subtotalWithIva = baseAmount + ivaAmount;
  const igtfAmount = applyIgtf ? subtotalWithIva * 0.03 : 0;
  const totalAmount = subtotalWithIva + igtfAmount;

  const conversions = useMemo(() => {
    const asUsdBcvVes = totalAmount * rates.usdBcv;
    const asEurBcvVes = totalAmount * rates.eurBcv;
    const asUsdtVes = totalAmount * rates.usdtVes;

    if (currency === 'VES') {
      return {
        vesFromUsd: totalAmount,
        vesFromEur: totalAmount,
        vesFromUsdt: totalAmount,
        usdEquiv: rates.usdBcv > 0 ? totalAmount / rates.usdBcv : 0,
        eurEquiv: rates.eurBcv > 0 ? totalAmount / rates.eurBcv : 0,
        usdtEquiv: rates.usdtVes > 0 ? totalAmount / rates.usdtVes : 0,
      };
    }

    // Primary reference in bolívares based on active currency
    const activeVes =
      currency === 'USD'
        ? asUsdBcvVes
        : currency === 'EUR'
          ? asEurBcvVes
          : asUsdtVes;

    return {
      vesFromUsd: asUsdBcvVes,
      vesFromEur: asEurBcvVes,
      vesFromUsdt: asUsdtVes,
      usdEquiv: rates.usdBcv > 0 ? activeVes / rates.usdBcv : 0,
      eurEquiv: rates.eurBcv > 0 ? activeVes / rates.eurBcv : 0,
      usdtEquiv: rates.usdtVes > 0 ? activeVes / rates.usdtVes : 0,
    };
  }, [currency, rates, totalAmount]);

  const primaryVes =
    currency === 'VES'
      ? totalAmount
      : currency === 'USD'
        ? conversions.vesFromUsd
        : currency === 'EUR'
          ? conversions.vesFromEur
          : conversions.vesFromUsdt;

  const activeRateKey: RateKey =
    currency === 'EUR' ? 'eurBcv' : currency === 'USDT' ? 'usdtVes' : 'usdBcv';

  const copyText = async (text: string, id: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify(message);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      onNotify('No se pudo copiar al portapapeles.');
    }
  };

  const buildSummaryMessage = () => {
    const title = concept.trim() ? `*${concept.trim()}*\n` : '';
    const taxLines: string[] = [];
    if (applyIva) taxLines.push(`IVA (16%): ${formatCurrency(ivaAmount, currency, formatMode)}`);
    if (applyIgtf) taxLines.push(`IGTF (3%): ${formatCurrency(igtfAmount, currency, formatMode)}`);
    const taxBlock = taxLines.length > 0 ? `\n${taxLines.join('\n')}` : '';

    if (currency === 'VES') {
      return `${title}Monto: ${formatBs(totalAmount, formatMode)}${taxBlock}\n• A tasa BCV USD (${formatRate(rates.usdBcv, formatMode)}): $${formatNumber(conversions.usdEquiv, 2, formatMode)}\n• A tasa BCV EUR (${formatRate(rates.eurBcv, formatMode)}): €${formatNumber(conversions.eurEquiv, 2, formatMode)}\n• A tasa USDT (${formatRate(rates.usdtVes, formatMode)}): ${formatNumber(conversions.usdtEquiv, 2, formatMode)} USDT`;
    }

    return `${title}Monto: ${formatCurrency(totalAmount, currency, formatMode)}${taxBlock}\n• BCV USD (${formatRate(rates.usdBcv, formatMode)}): ${formatBs(conversions.vesFromUsd, formatMode)}\n• BCV EUR (${formatRate(rates.eurBcv, formatMode)}): ${formatBs(conversions.vesFromEur, formatMode)}\n• USDT / Par (${formatRate(rates.usdtVes, formatMode)}): ${formatBs(conversions.vesFromUsdt, formatMode)}`;
  };

  const handleSave = () => {
    if (totalAmount <= 0) {
      onNotify('Ingresa un monto mayor a cero para guardar.');
      return;
    }
    const rateUsed =
      activeRateKey === 'eurBcv'
        ? rates.eurBcv
        : activeRateKey === 'usdtVes'
          ? rates.usdtVes
          : rates.usdBcv;

    const record: CalculationRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      type: 'conversion',
      concept: concept.trim() || `Conversión ${currency}`,
      inputAmount: totalAmount,
      inputCurrency: currency,
      rateKey: activeRateKey,
      rateUsed,
      totalVes: primaryVes,
      totalUsdBcv: rates.usdBcv > 0 ? primaryVes / rates.usdBcv : 0,
      totalEurBcv: rates.eurBcv > 0 ? primaryVes / rates.eurBcv : 0,
      totalUsdt: rates.usdtVes > 0 ? primaryVes / rates.usdtVes : 0,
      ivaApplied: applyIva,
      igtfApplied: applyIgtf,
    };
    onSaveRecord(record);
    onNotify('Operación guardada en el historial.');
  };

  const quickAmounts = currency === 'VES' ? QUICK_AMOUNTS_VES : QUICK_AMOUNTS_FX;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input Control Panel */}
        <div className="lg:col-span-5 bg-white border border-[#DDE2DF] rounded-xl p-5 sm:p-6 space-y-5">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#111B18]">
              Conversor de operaciones
            </h1>
            <p className="mt-1 text-sm text-[#50605A]">
              Calcula al instante en bolívares a tasa BCV, euro oficial y par USDT/Bs.
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#50605A]">
              Moneda de entrada
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#EFF2F0] rounded-lg">
              {CURRENCIES.map((item) => {
                const active = currency === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setCurrency(item.code)}
                    className={`py-2 min-h-[40px] text-sm font-medium rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#111B18] shadow-xs'
                        : 'text-[#50605A] hover:text-[#111B18]'
                    }`}
                  >
                    {item.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="converter-amount"
              className="block text-xs font-medium text-[#50605A]"
            >
              Monto en {getCurrencyLabel(currency)}
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-mono font-medium text-[#6E7E78] pointer-events-none">
                {CURRENCIES.find((c) => c.code === currency)?.symbol}
              </span>
              <input
                id="converter-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0,00"
                className={`w-full pr-4 py-3.5 min-h-[56px] text-3xl font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none transition-colors ${
                  currency === 'USDT' ? 'pl-16' : currency === 'VES' ? 'pl-14' : 'pl-10'
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {quickAmounts.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountInput(String(preset))}
                  className="px-3 py-1.5 min-h-[34px] text-xs font-mono font-medium tabular-nums bg-[#F6F7F6] hover:bg-[#EFF2F0] border border-[#DDE2DF] text-[#111B18] rounded-md transition-colors cursor-pointer"
                >
                  {currency === 'VES'
                    ? `Bs. ${formatNumber(preset, 0, formatMode)}`
                    : currency === 'EUR'
                      ? `€${preset}`
                      : currency === 'USDT'
                        ? `${preset} USDT`
                        : `$${preset}`}
                </button>
              ))}
              {amountInput !== '' && (
                <button
                  type="button"
                  onClick={() => setAmountInput('')}
                  className="px-3 py-1.5 min-h-[34px] text-xs font-medium text-[#50605A] hover:text-[#111B18] cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="converter-concept"
              className="block text-xs font-medium text-[#50605A]"
            >
              Concepto o referencia (opcional)
            </label>
            <input
              id="converter-concept"
              type="text"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder="Ej. Venta mostrador, factura 104, abono..."
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-[#DDE2DF] rounded-lg text-[#111B18] placeholder:text-[#6E7E78] focus:border-[#0F6B4D] focus:outline-none"
            />
          </div>

          <div className="pt-1 border-t border-[#DDE2DF] flex flex-wrap items-center gap-x-6 gap-y-3">
            <label className="inline-flex items-center gap-2.5 text-sm text-[#111B18] cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={applyIva}
                onChange={(e) => setApplyIva(e.target.checked)}
                className="w-4 h-4 accent-[#0F6B4D] rounded"
              />
              <span>Sumar IVA (16%)</span>
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm text-[#111B18] cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={applyIgtf}
                onChange={(e) => setApplyIgtf(e.target.checked)}
                className="w-4 h-4 accent-[#0F6B4D] rounded"
              />
              <span>Sumar IGTF (3%)</span>
            </label>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() =>
                void copyText(buildSummaryMessage(), 'summary', 'Resumen copiado para WhatsApp.')
              }
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#0F6B4D] hover:bg-[#0B523B] rounded-lg transition-colors cursor-pointer"
            >
              {copiedId === 'summary' ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>Copiar resumen</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#111B18] bg-[#F6F7F6] hover:bg-[#EFF2F0] border border-[#DDE2DF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>Guardar</span>
            </button>
          </div>
        </div>

        {/* Right: Simultaneous Equivalents Ledger */}
        <div className="lg:col-span-7 bg-white border border-[#DDE2DF] rounded-xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#DDE2DF] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111B18]">
                Equivalentes simultáneos
              </h2>
              <p className="text-xs text-[#50605A] mt-0.5">
                {currency === 'VES'
                  ? `Montos divisas para ${formatBs(totalAmount, formatMode)}`
                  : `Total calculado sobre ${formatCurrency(totalAmount, currency, formatMode)}`}
              </p>
            </div>
            {totalAmount > 0 && (
              <button
                type="button"
                onClick={() => onGoToCheckout(totalAmount, currency)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F6B4D] hover:underline cursor-pointer whitespace-nowrap"
              >
                <span>Pasar a cobro y vuelto</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {(applyIva || applyIgtf) && (
            <div className="px-5 sm:px-6 py-3 bg-[#F6F7F6] border-b border-[#DDE2DF] flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-[#50605A]">
              <span>Base: {formatCurrency(baseAmount, currency, formatMode)}</span>
              {applyIva && (
                <span>IVA 16%: +{formatCurrency(ivaAmount, currency, formatMode)}</span>
              )}
              {applyIgtf && (
                <span>IGTF 3%: +{formatCurrency(igtfAmount, currency, formatMode)}</span>
              )}
              <span className="text-[#111B18] font-semibold">
                Total: {formatCurrency(totalAmount, currency, formatMode)}
              </span>
            </div>
          )}

          {currency === 'VES' ? (
            <div className="divide-y divide-[#DDE2DF]">
              {[
                {
                  id: 'ves-usd',
                  label: 'Dólares a BCV USD',
                  rateNote: `Tasa ${formatRate(rates.usdBcv, formatMode)} Bs.`,
                  valueText: `$${formatNumber(conversions.usdEquiv, 2, formatMode)}`,
                  rawCopy: formatNumber(conversions.usdEquiv, 2, formatMode),
                  accent: 'text-[#0F6B4D]',
                  sub: 'Referencia oficial para facturación y puntos de venta',
                },
                {
                  id: 'ves-eur',
                  label: 'Euros a BCV EUR',
                  rateNote: `Tasa ${formatRate(rates.eurBcv, formatMode)} Bs.`,
                  valueText: `€${formatNumber(conversions.eurEquiv, 2, formatMode)}`,
                  rawCopy: formatNumber(conversions.eurEquiv, 2, formatMode),
                  accent: 'text-[#1D4E7A]',
                  sub: 'Para operaciones referenciadas al euro oficial',
                },
                {
                  id: 'ves-usdt',
                  label: 'Equivalente en USDT',
                  rateNote: `Tasa ${formatRate(rates.usdtVes, formatMode)} Bs.`,
                  valueText: `${formatNumber(conversions.usdtEquiv, 2, formatMode)} USDT`,
                  rawCopy: formatNumber(conversions.usdtEquiv, 2, formatMode),
                  accent: 'text-[#9A5B13]',
                  sub: 'Poder de compra real en el par USDT/bolívares',
                },
              ].map((row) => (
                <div
                  key={row.id}
                  className="px-5 sm:px-6 py-5 flex items-center justify-between gap-4 hover:bg-[#F6F7F6]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={`text-sm font-semibold ${row.accent}`}>{row.label}</span>
                      <span className="text-xs font-mono tabular-nums text-[#6E7E78]">
                        {row.rateNote}
                      </span>
                    </div>
                    <p className="text-xs text-[#50605A] mt-1">{row.sub}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-2xl sm:text-[26px] font-mono font-semibold tabular-nums text-[#111B18]">
                      {row.valueText}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(row.rawCopy, row.id, 'Monto copiado.')}
                      aria-label={`Copiar ${row.label}`}
                      className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#50605A] hover:text-[#111B18] hover:bg-[#EFF2F0] transition-colors cursor-pointer"
                    >
                      {copiedId === row.id ? (
                        <Check className="w-4 h-4 text-[#0F6B4D]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#DDE2DF]">
              {[
                {
                  id: 'fx-usd',
                  label: 'Tasa BCV USD',
                  rateNote: `${formatRate(rates.usdBcv, formatMode)} Bs./$`,
                  ves: conversions.vesFromUsd,
                  accent: 'text-[#0F6B4D]',
                  isMatched: currency === 'USD',
                  diffNote:
                    currency === 'USD'
                      ? 'Cálculo oficial BCV'
                      : `Equivale a ${formatNumber(conversions.vesFromUsd / rates.usdBcv, 2, formatMode)} $ BCV`,
                },
                {
                  id: 'fx-eur',
                  label: 'Tasa BCV EUR',
                  rateNote: `${formatRate(rates.eurBcv, formatMode)} Bs./€`,
                  ves: conversions.vesFromEur,
                  accent: 'text-[#1D4E7A]',
                  isMatched: currency === 'EUR',
                  diffNote:
                    rates.usdBcv > 0
                      ? `${formatPercent(((rates.eurBcv - rates.usdBcv) / rates.usdBcv) * 100, formatMode)} vs BCV USD`
                      : '',
                },
                {
                  id: 'fx-usdt',
                  label: 'Par USDT / Bs.',
                  rateNote: `${formatRate(rates.usdtVes, formatMode)} Bs./USDT`,
                  ves: conversions.vesFromUsdt,
                  accent: 'text-[#9A5B13]',
                  isMatched: currency === 'USDT',
                  diffNote:
                    rates.usdBcv > 0
                      ? `${formatPercent(((rates.usdtVes - rates.usdBcv) / rates.usdBcv) * 100, formatMode)} vs BCV USD`
                      : '',
                },
              ].map((row) => (
                <div
                  key={row.id}
                  className={`px-5 sm:px-6 py-5 flex items-center justify-between gap-4 transition-colors ${
                    row.isMatched ? 'bg-[#E9F3EF]/35' : 'hover:bg-[#F6F7F6]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={`text-sm font-semibold ${row.accent}`}>{row.label}</span>
                      <span aria-hidden="true" className="text-[#DDE2DF]">
                        ·
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#50605A]">
                        {row.rateNote}
                      </span>
                    </div>
                    <p className="text-xs text-[#6E7E78] mt-1 font-mono tabular-nums">
                      {row.diffNote}
                      {!row.isMatched && (
                        <>
                          {' '}
                          · Dif:{' '}
                          {formatBs(
                            row.ves -
                              (currency === 'USD'
                                ? conversions.vesFromUsd
                                : currency === 'EUR'
                                  ? conversions.vesFromEur
                                  : conversions.vesFromUsdt),
                            formatMode
                          )}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-2xl sm:text-[26px] font-mono font-semibold tabular-nums text-[#111B18]">
                      {formatBs(row.ves, formatMode)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void copyText(
                          formatNumber(row.ves, 2, formatMode),
                          row.id,
                          'Monto en Bs. copiado.'
                        )
                      }
                      aria-label={`Copiar monto en bolívares a ${row.label}`}
                      className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#50605A] hover:text-[#111B18] hover:bg-[#EFF2F0] transition-colors cursor-pointer"
                    >
                      {copiedId === row.id ? (
                        <Check className="w-4 h-4 text-[#0F6B4D]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Cross-currency quick note when entering FX */}
          {currency !== 'VES' && (
            <div className="px-5 sm:px-6 py-4 bg-[#F6F7F6] border-t border-[#DDE2DF] grid grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-[#6E7E78]">En USD BCV</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#111B18]">
                  ${formatNumber(conversions.usdEquiv, 2, formatMode)}
                </div>
              </div>
              <div>
                <div className="text-[#6E7E78]">En EUR BCV</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#111B18]">
                  €{formatNumber(conversions.eurEquiv, 2, formatMode)}
                </div>
              </div>
              <div>
                <div className="text-[#6E7E78]">En USDT real</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#111B18]">
                  {formatNumber(conversions.usdtEquiv, 2, formatMode)} USDT
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reference Table */}
      <section className="bg-white border border-[#DDE2DF] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#DDE2DF] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#111B18]">
            Tabla rápida de montos frecuentes
          </h2>
          <span className="text-xs text-[#50605A]">
            Haz clic en cualquier fila para cargarla en el conversor
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F7F6] text-[#50605A] text-xs font-medium border-b border-[#DDE2DF]">
                <th className="py-2.5 px-5 text-left">Monto base</th>
                <th className="py-2.5 px-5 text-right">Bs. a BCV USD</th>
                <th className="py-2.5 px-5 text-right">Bs. a BCV EUR</th>
                <th className="py-2.5 px-5 text-right">Bs. a USDT / Par</th>
                <th className="py-2.5 px-5 text-right hidden sm:table-cell">
                  Dif. USDT vs BCV
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE2DF]">
              {TABLE_REFERENCES.map((amt) => {
                const usdBs = amt * rates.usdBcv;
                const eurBs = amt * rates.eurBcv;
                const usdtBs = amt * rates.usdtVes;
                const diff = usdtBs - usdBs;
                return (
                  <tr
                    key={amt}
                    onClick={() => {
                      setCurrency('USD');
                      setAmountInput(String(amt));
                    }}
                    className="hover:bg-[#E9F3EF]/40 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-5 font-mono font-semibold tabular-nums text-[#111B18]">
                      ${amt}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#111B18]">
                      {formatBs(usdBs, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#1D4E7A]">
                      {formatBs(eurBs, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#9A5B13]">
                      {formatBs(usdtBs, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#50605A] hidden sm:table-cell">
                      {diff >= 0 ? '+' : ''}
                      {formatBs(diff, formatMode)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
