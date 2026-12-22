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
        <div className="lg:col-span-5 bg-white border border-[#DCE3EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#0F172A]">
              Conversor de operaciones
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Calcula al instante en bolívares a tasa BCV, euro oficial y par USDT/Bs.
            </p>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[#475569]">
              Moneda de entrada
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-[#EEF2F6] rounded-lg">
              {CURRENCIES.map((item) => {
                const active = currency === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setCurrency(item.code)}
                    className={`py-2 min-h-[40px] text-sm font-medium rounded-md transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-[#475569] hover:text-[#0F172A]'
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
              className="block text-xs font-medium text-[#475569]"
            >
              Monto en {getCurrencyLabel(currency)}
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-mono font-medium text-[#64748B] pointer-events-none">
                {CURRENCIES.find((c) => c.code === currency)?.symbol}
              </span>
              <input
                id="converter-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0,00"
                className={`w-full pr-4 py-3.5 min-h-[56px] text-3xl font-mono font-semibold tabular-nums bg-[#F5F7FA] border border-[#DCE3EC] rounded-lg text-[#0F172A] focus:bg-white focus:border-[#155EEF] focus:outline-none transition-colors ${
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
                  className="px-3 py-1.5 min-h-[34px] text-xs font-mono font-medium tabular-nums bg-[#F5F7FA] hover:bg-[#EEF2F6] border border-[#DCE3EC] text-[#0F172A] rounded-md transition-colors cursor-pointer"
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
                  className="px-3 py-1.5 min-h-[34px] text-xs font-medium text-[#475569] hover:text-[#0F172A] cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="converter-concept"
              className="block text-xs font-medium text-[#475569]"
            >
              Concepto o referencia (opcional)
            </label>
            <input
              id="converter-concept"
              type="text"
              value={concept}
              onChange={(e) => setConcept(e.target.value)}
              placeholder="Ej. Venta mostrador, factura 104, abono..."
              className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-[#DCE3EC] rounded-lg text-[#0F172A] placeholder:text-[#64748B] focus:border-[#155EEF] focus:outline-none"
            />
          </div>

          <div className="pt-1 border-t border-[#DCE3EC] flex flex-wrap items-center gap-x-6 gap-y-3">
            <label className="inline-flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={applyIva}
                onChange={(e) => setApplyIva(e.target.checked)}
                className="w-4 h-4 accent-[#155EEF] rounded"
              />
              <span>Sumar IVA (16%)</span>
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm text-[#0F172A] cursor-pointer select-none min-h-[36px]">
              <input
                type="checkbox"
                checked={applyIgtf}
                onChange={(e) => setApplyIgtf(e.target.checked)}
                className="w-4 h-4 accent-[#155EEF] rounded"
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
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#155EEF] hover:bg-[#0E46B8] rounded-lg transition-colors cursor-pointer"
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
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#0F172A] bg-[#F5F7FA] hover:bg-[#EEF2F6] border border-[#DCE3EC] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-4 h-4" />
              <span>Guardar</span>
            </button>
          </div>
        </div>

        {/* Right: Simultaneous Equivalents Ledger */}
        <div className="lg:col-span-7 bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Equivalentes simultáneos
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                {currency === 'VES'
                  ? `Montos divisas para ${formatBs(totalAmount, formatMode)}`
                  : `Total calculado sobre ${formatCurrency(totalAmount, currency, formatMode)}`}
              </p>
            </div>
            {totalAmount > 0 && (
              <button
                type="button"
                onClick={() => onGoToCheckout(totalAmount, currency)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#155EEF] hover:underline cursor-pointer whitespace-nowrap"
              >
                <span>Pasar a cobro y vuelto</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {(applyIva || applyIgtf) && (
            <div className="px-5 sm:px-6 py-3 bg-[#F5F7FA] border-b border-[#DCE3EC] flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-[#475569]">
              <span>Base: {formatCurrency(baseAmount, currency, formatMode)}</span>
              {applyIva && (
                <span>IVA 16%: +{formatCurrency(ivaAmount, currency, formatMode)}</span>
              )}
              {applyIgtf && (
                <span>IGTF 3%: +{formatCurrency(igtfAmount, currency, formatMode)}</span>
              )}
              <span className="text-[#0F172A] font-semibold">
                Total: {formatCurrency(totalAmount, currency, formatMode)}
              </span>
            </div>
          )}

          {currency === 'VES' ? (
            <div className="divide-y divide-[#DCE3EC]">
              {[
                {
                  id: 'ves-usd',
                  label: 'Dólares a BCV USD',
                  rateNote: `Tasa ${formatRate(rates.usdBcv, formatMode)} Bs.`,
                  valueText: `$${formatNumber(conversions.usdEquiv, 2, formatMode)}`,
                  rawCopy: formatNumber(conversions.usdEquiv, 2, formatMode),
                  accent: 'text-[#155EEF]',
                  sub: 'Referencia oficial para facturación y puntos de venta',
                },
                {
                  id: 'ves-eur',
                  label: 'Euros a BCV EUR',
                  rateNote: `Tasa ${formatRate(rates.eurBcv, formatMode)} Bs.`,
                  valueText: `€${formatNumber(conversions.eurEquiv, 2, formatMode)}`,
                  rawCopy: formatNumber(conversions.eurEquiv, 2, formatMode),
                  accent: 'text-[#1E3A8A]',
                  sub: 'Para operaciones referenciadas al euro oficial',
                },
                {
                  id: 'ves-usdt',
                  label: 'Equivalente en USDT',
                  rateNote: `Tasa ${formatRate(rates.usdtVes, formatMode)} Bs.`,
                  valueText: `${formatNumber(conversions.usdtEquiv, 2, formatMode)} USDT`,
                  rawCopy: formatNumber(conversions.usdtEquiv, 2, formatMode),
                  accent: 'text-[#B86500]',
                  sub: 'Poder de compra real en el par USDT/bolívares',
                },
              ].map((row) => (
                <div
                  key={row.id}
                  className="px-5 sm:px-6 py-5 flex items-center justify-between gap-4 hover:bg-[#F5F7FA]/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={`text-sm font-semibold ${row.accent}`}>{row.label}</span>
                      <span className="text-xs font-mono tabular-nums text-[#64748B]">
                        {row.rateNote}
                      </span>
                    </div>
                    <p className="text-xs text-[#475569] mt-1">{row.sub}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-2xl sm:text-[26px] font-mono font-semibold tabular-nums text-[#0F172A]">
                      {row.valueText}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(row.rawCopy, row.id, 'Monto copiado.')}
                      aria-label={`Copiar ${row.label}`}
                      className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#EEF2F6] transition-colors cursor-pointer"
                    >
                      {copiedId === row.id ? (
                        <Check className="w-4 h-4 text-[#155EEF]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#DCE3EC]">
              {[
                {
                  id: 'fx-usd',
                  label: 'Tasa BCV USD',
                  rateNote: `${formatRate(rates.usdBcv, formatMode)} Bs./$`,
                  ves: conversions.vesFromUsd,
                  accent: 'text-[#155EEF]',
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
                  accent: 'text-[#1E3A8A]',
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
                  accent: 'text-[#B86500]',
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
                    row.isMatched ? 'bg-[#EBF2FE]/35' : 'hover:bg-[#F5F7FA]/60'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={`text-sm font-semibold ${row.accent}`}>{row.label}</span>
                      <span aria-hidden="true" className="text-[#DCE3EC]">
                        ·
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#475569]">
                        {row.rateNote}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-1 font-mono tabular-nums">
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
                    <span className="text-2xl sm:text-[26px] font-mono font-semibold tabular-nums text-[#0F172A]">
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
                      className="p-2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] hover:bg-[#EEF2F6] transition-colors cursor-pointer"
                    >
                      {copiedId === row.id ? (
                        <Check className="w-4 h-4 text-[#155EEF]" />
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
            <div className="px-5 sm:px-6 py-4 bg-[#F5F7FA] border-t border-[#DCE3EC] grid grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-[#64748B]">En USD BCV</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                  ${formatNumber(conversions.usdEquiv, 2, formatMode)}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">En EUR BCV</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                  €{formatNumber(conversions.eurEquiv, 2, formatMode)}
                </div>
              </div>
              <div>
                <div className="text-[#64748B]">En USDT real</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                  {formatNumber(conversions.usdtEquiv, 2, formatMode)} USDT
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reference Table */}
      <section className="bg-white border border-[#DCE3EC] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#DCE3EC] flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Tabla rápida de montos frecuentes
          </h2>
          <span className="text-xs text-[#475569]">
            Haz clic en cualquier fila para cargarla en el conversor
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F5F7FA] text-[#475569] text-xs font-medium border-b border-[#DCE3EC]">
                <th className="py-2.5 px-5 text-left">Monto base</th>
                <th className="py-2.5 px-5 text-right">Bs. a BCV USD</th>
                <th className="py-2.5 px-5 text-right">Bs. a BCV EUR</th>
                <th className="py-2.5 px-5 text-right">Bs. a USDT / Par</th>
                <th className="py-2.5 px-5 text-right hidden sm:table-cell">
                  Dif. USDT vs BCV
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3EC]">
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
                    className="hover:bg-[#EBF2FE]/40 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-5 font-mono font-semibold tabular-nums text-[#0F172A]">
                      ${amt}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#0F172A]">
                      {formatBs(usdBs, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#1E3A8A]">
                      {formatBs(eurBs, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#B86500]">
                      {formatBs(usdtBs, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#475569] hidden sm:table-cell">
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
