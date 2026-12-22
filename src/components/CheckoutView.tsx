import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Plus, Receipt, Trash2 } from 'lucide-react';
import {
  CalculationRecord,
  CurrencyCode,
  ExchangeRates,
  NumberFormatMode,
  RateKey,
  TicketItem,
} from '../types/rates';
import {
  formatBs,
  formatCurrency,
  formatNumber,
  formatRate,
  getRateLabel,
  parseAmount,
} from '../utils/format';
import { loadTicket, saveTicket } from '../utils/storage';

interface CheckoutViewProps {
  rates: ExchangeRates;
  formatMode: NumberFormatMode;
  initialTotal?: { amount: number; currency: CurrencyCode; nonce: number } | null;
  onSaveRecord: (record: CalculationRecord) => void;
  onNotify: (msg: string) => void;
}

export function CheckoutView({
  rates,
  formatMode,
  initialTotal,
  onSaveRecord,
  onNotify,
}: CheckoutViewProps) {
  const [mode, setMode] = useState<'direct' | 'ticket'>('direct');
  const [directAmount, setDirectAmount] = useState('37,50');
  const [directCurrency, setDirectCurrency] = useState<CurrencyCode>('USD');
  const [billingRate, setBillingRate] = useState<RateKey>('usdBcv');
  const [concept, setConcept] = useState('');
  const [applyIva, setApplyIva] = useState(false);
  const [applyIgtf, setApplyIgtf] = useState(false);

  // Ticket items persisted in localStorage
  const [items, setItems] = useState<TicketItem[]>(() => loadTicket());
  const [newItemName, setNewItemName] = useState('');
  const [newItemQty, setNewItemQty] = useState('1');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCurrency, setNewItemCurrency] = useState<CurrencyCode>('USD');

  // Mixed payments received
  const [payUsd, setPayUsd] = useState('20');
  const [payEur, setPayEur] = useState('');
  const [payVes, setPayVes] = useState('');
  const [payUsdt, setPayUsdt] = useState('');

  // Split change helper
  const [changeCashUsd, setChangeCashUsd] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    saveTicket(items);
  }, [items]);

  useEffect(() => {
    if (!initialTotal) return;
    setMode('direct');
    setDirectAmount(String(initialTotal.amount).replace('.', formatMode === 'es-VE' ? ',' : '.'));
    setDirectCurrency(initialTotal.currency);
    if (initialTotal.currency === 'EUR') setBillingRate('eurBcv');
    else if (initialTotal.currency === 'USDT') setBillingRate('usdtVes');
    else setBillingRate('usdBcv');
  }, [initialTotal, formatMode]);

  const activeRateValue =
    billingRate === 'eurBcv'
      ? rates.eurBcv
      : billingRate === 'usdtVes'
        ? rates.usdtVes
        : rates.usdBcv;

  const baseVes = useMemo(() => {
    if (mode === 'ticket') {
      return items.reduce((sum, item) => {
        const lineTotal = item.qty * item.unitPrice;
        if (item.currency === 'VES') return sum + lineTotal;
        if (item.currency === 'EUR') return sum + lineTotal * rates.eurBcv;
        if (item.currency === 'USDT') return sum + lineTotal * rates.usdtVes;
        return sum + lineTotal * rates.usdBcv;
      }, 0);
    }

    const amt = parseAmount(directAmount);
    if (directCurrency === 'VES') return amt;
    if (directCurrency === 'EUR') return amt * rates.eurBcv;
    if (directCurrency === 'USDT') return amt * rates.usdtVes;
    return amt * rates.usdBcv;
  }, [directAmount, directCurrency, items, mode, rates]);

  const ivaVes = applyIva ? baseVes * 0.16 : 0;
  const subtotalWithIvaVes = baseVes + ivaVes;
  const igtfVes = applyIgtf ? subtotalWithIvaVes * 0.03 : 0;
  const totalDueVes = subtotalWithIvaVes + igtfVes;

  // Payments received converted to Bs. using each currency's active rate
  const receivedBreakdown = useMemo(() => {
    const usdVal = parseAmount(payUsd);
    const eurVal = parseAmount(payEur);
    const vesVal = parseAmount(payVes);
    const usdtVal = parseAmount(payUsdt);

    const usdInVes = usdVal * rates.usdBcv;
    const eurInVes = eurVal * rates.eurBcv;
    const usdtInVes = usdtVal * rates.usdtVes;
    const totalReceivedVes = usdInVes + eurInVes + vesVal + usdtInVes;

    return {
      usdVal,
      eurVal,
      vesVal,
      usdtVal,
      usdInVes,
      eurInVes,
      usdtInVes,
      totalReceivedVes,
    };
  }, [payEur, payUsd, payUsdt, payVes, rates]);

  const deltaVes = receivedBreakdown.totalReceivedVes - totalDueVes;
  const isSettled = Math.abs(deltaVes) < 0.05 && totalDueVes > 0;
  const isOverpaid = deltaVes >= 0.05;
  const remainingVes = Math.max(0, -deltaVes);
  const changeTotalVes = Math.max(0, deltaVes);

  const changeCashUsdVal = parseAmount(changeCashUsd);
  const changeCashUsdInVes = changeCashUsdVal * rates.usdBcv;
  const changeRemainderVes = Math.max(0, changeTotalVes - changeCashUsdInVes);

  const handleAddItem = () => {
    const qty = Math.max(1, parseAmount(newItemQty) || 1);
    const unitPrice = parseAmount(newItemPrice);
    if (unitPrice <= 0) {
      onNotify('Ingresa un precio válido para agregar el artículo.');
      return;
    }
    const next: TicketItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newItemName.trim() || `Artículo ${items.length + 1}`,
      qty,
      unitPrice,
      currency: newItemCurrency,
    };
    setItems((prev) => [...prev, next]);
    setNewItemName('');
    setNewItemQty('1');
    setNewItemPrice('');
  };

  const handleClearPayments = () => {
    setPayUsd('');
    setPayEur('');
    setPayVes('');
    setPayUsdt('');
    setChangeCashUsd('');
  };

  const handleFillExactPagoMovil = () => {
    if (remainingVes <= 0) return;
    const nextVes = receivedBreakdown.vesVal + remainingVes;
    setPayVes(nextVes.toFixed(2).replace('.', formatMode === 'es-VE' ? ',' : '.'));
  };

  const buildReceiptText = () => {
    const lines: string[] = [];
    lines.push(concept.trim() ? `*Cobro: ${concept.trim()}*` : '*Resumen de cobro*');
    if (mode === 'ticket' && items.length > 0) {
      items.forEach((it) => {
        lines.push(
          `• ${it.qty}x ${it.name}: ${formatCurrency(it.qty * it.unitPrice, it.currency, formatMode)}`
        );
      });
    }
    lines.push(
      `Total (${getRateLabel(billingRate)} ${formatRate(activeRateValue, formatMode)}): ${formatBs(totalDueVes, formatMode)} / $${formatNumber(totalDueVes / rates.usdBcv, 2, formatMode)}`
    );
    if (receivedBreakdown.totalReceivedVes > 0) {
      const parts: string[] = [];
      if (receivedBreakdown.usdVal > 0)
        parts.push(`$${formatNumber(receivedBreakdown.usdVal, 2, formatMode)} efec.`);
      if (receivedBreakdown.eurVal > 0)
        parts.push(`€${formatNumber(receivedBreakdown.eurVal, 2, formatMode)} efec.`);
      if (receivedBreakdown.vesVal > 0)
        parts.push(`${formatBs(receivedBreakdown.vesVal, formatMode)}`);
      if (receivedBreakdown.usdtVal > 0)
        parts.push(`${formatNumber(receivedBreakdown.usdtVal, 2, formatMode)} USDT`);
      lines.push(`Recibido: ${parts.join(' + ')}`);
    }
    if (remainingVes >= 0.05) {
      lines.push(
        `Falta por pagar: ${formatBs(remainingVes, formatMode)} ($${formatNumber(remainingVes / rates.usdBcv, 2, formatMode)})`
      );
    } else if (isOverpaid) {
      lines.push(
        `Vuelto total: ${formatBs(changeTotalVes, formatMode)} ($${formatNumber(changeTotalVes / rates.usdBcv, 2, formatMode)})`
      );
      if (changeCashUsdVal > 0) {
        lines.push(
          `Desglose vuelto: $${formatNumber(changeCashUsdVal, 2, formatMode)} efec. + ${formatBs(changeRemainderVes, formatMode)} Pago Móvil`
        );
      }
    } else if (isSettled) {
      lines.push('Estado: Pago exacto');
    }
    return lines.join('\n');
  };

  const handleCopyReceipt = async () => {
    try {
      await navigator.clipboard.writeText(buildReceiptText());
      setCopied(true);
      onNotify('Recibo copiado para WhatsApp.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('No se pudo copiar al portapapeles.');
    }
  };

  const handleSaveSale = () => {
    if (totalDueVes <= 0) {
      onNotify('Ingresa un monto de venta mayor a cero.');
      return;
    }

    const parts: string[] = [];
    if (receivedBreakdown.usdVal > 0) parts.push(`$${formatNumber(receivedBreakdown.usdVal, 2, formatMode)}`);
    if (receivedBreakdown.eurVal > 0) parts.push(`€${formatNumber(receivedBreakdown.eurVal, 2, formatMode)}`);
    if (receivedBreakdown.vesVal > 0) parts.push(`${formatBs(receivedBreakdown.vesVal, formatMode)}`);
    if (receivedBreakdown.usdtVal > 0)
      parts.push(`${formatNumber(receivedBreakdown.usdtVal, 2, formatMode)} USDT`);

    const record: CalculationRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: new Date().toISOString(),
      type: 'cobro',
      concept:
        concept.trim() ||
        (mode === 'ticket' && items.length > 0
          ? `${items.length} artículo${items.length === 1 ? '' : 's'}`
          : 'Cobro mixto'),
      inputAmount: activeRateValue > 0 ? totalDueVes / activeRateValue : totalDueVes,
      inputCurrency:
        billingRate === 'eurBcv' ? 'EUR' : billingRate === 'usdtVes' ? 'USDT' : 'USD',
      rateKey: billingRate,
      rateUsed: activeRateValue,
      totalVes: totalDueVes,
      totalUsdBcv: rates.usdBcv > 0 ? totalDueVes / rates.usdBcv : 0,
      totalEurBcv: rates.eurBcv > 0 ? totalDueVes / rates.eurBcv : 0,
      totalUsdt: rates.usdtVes > 0 ? totalDueVes / rates.usdtVes : 0,
      ivaApplied: applyIva,
      igtfApplied: applyIgtf,
      details: parts.length > 0 ? `Pago: ${parts.join(' + ')}` : undefined,
    };
    onSaveRecord(record);
    onNotify('Cobro registrado en el historial del día.');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Bill / Ticket */}
      <div className="lg:col-span-6 bg-white border border-[#DDE2DF] rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#111B18]">
              Cobro y vuelto mixto
            </h1>
            <p className="mt-1 text-sm text-[#50605A]">
              Combina dólares, euros, USDT y Pago Móvil para calcular restante o vuelto exacto.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#EFF2F0] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                mode === 'direct'
                  ? 'bg-white text-[#111B18] shadow-xs'
                  : 'text-[#50605A] hover:text-[#111B18]'
              }`}
            >
              Monto total
            </button>
            <button
              type="button"
              onClick={() => setMode('ticket')}
              className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                mode === 'ticket'
                  ? 'bg-white text-[#111B18] shadow-xs'
                  : 'text-[#50605A] hover:text-[#111B18]'
              }`}
            >
              Por artículos ({items.length})
            </button>
          </div>
        </div>

        {mode === 'direct' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label
                htmlFor="checkout-direct"
                className="block text-xs font-medium text-[#50605A]"
              >
                Total de la cuenta
              </label>
              <input
                id="checkout-direct"
                type="text"
                inputMode="decimal"
                value={directAmount}
                onChange={(e) => setDirectAmount(e.target.value)}
                placeholder="0,00"
                className="w-full px-4 py-3 min-h-[50px] text-2xl font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="checkout-currency"
                className="block text-xs font-medium text-[#50605A]"
              >
                Expresado en
              </label>
              <select
                id="checkout-currency"
                value={directCurrency}
                onChange={(e) => setDirectCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-3 min-h-[50px] text-sm font-medium bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="USDT">USDT</option>
                <option value="VES">Bolívares (Bs.)</option>
              </select>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-12 gap-2">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Producto o servicio"
                className="col-span-12 sm:col-span-5 px-3 py-2 min-h-[40px] text-sm bg-white border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
              />
              <input
                type="text"
                inputMode="numeric"
                value={newItemQty}
                onChange={(e) => setNewItemQty(e.target.value)}
                placeholder="Cant."
                aria-label="Cantidad"
                className="col-span-3 sm:col-span-2 px-2.5 py-2 min-h-[40px] text-sm font-mono tabular-nums text-center bg-white border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
              />
              <input
                type="text"
                inputMode="decimal"
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddItem();
                }}
                placeholder="Precio"
                aria-label="Precio unitario"
                className="col-span-5 sm:col-span-3 px-2.5 py-2 min-h-[40px] text-sm font-mono tabular-nums bg-white border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
              />
              <select
                value={newItemCurrency}
                onChange={(e) => setNewItemCurrency(e.target.value as CurrencyCode)}
                aria-label="Moneda del artículo"
                className="col-span-4 sm:col-span-2 px-2 py-2 min-h-[40px] text-xs font-medium bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg focus:border-[#0F6B4D] focus:outline-none"
              >
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="USDT">USDT</option>
                <option value="VES">Bs.</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleAddItem}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 min-h-[40px] text-sm font-medium text-[#0F6B4D] bg-[#E9F3EF] hover:bg-[#dcebe4] rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar al ticket</span>
            </button>

            {items.length === 0 ? (
              <p className="text-xs text-[#6E7E78] py-4 text-center border border-dashed border-[#DDE2DF] rounded-lg">
                Sin artículos todavía. Agrega productos en USD, EUR, USDT o Bs.
              </p>
            ) : (
              <div className="border border-[#DDE2DF] rounded-lg overflow-hidden divide-y divide-[#DDE2DF]">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#111B18] truncate">{item.name}</div>
                      <div className="text-xs font-mono tabular-nums text-[#6E7E78]">
                        {item.qty} × {formatCurrency(item.unitPrice, item.currency, formatMode)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-medium tabular-nums text-[#111B18]">
                        {formatCurrency(item.qty * item.unitPrice, item.currency, formatMode)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((i) => i.id !== item.id))}
                        aria-label={`Eliminar ${item.name}`}
                        className="p-1.5 text-[#6E7E78] hover:text-[#B42318] rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="px-3.5 py-2 bg-[#F6F7F6] flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setItems([])}
                    className="text-xs font-medium text-[#50605A] hover:text-[#B42318] cursor-pointer"
                  >
                    Vaciar ticket
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <span className="block text-xs font-medium text-[#50605A]">
            Tasa de referencia para el registro
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFF2F0] rounded-lg">
            {(['usdBcv', 'eurBcv', 'usdtVes'] as RateKey[]).map((k) => {
              const active = billingRate === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setBillingRate(k)}
                  className={`py-2 min-h-[38px] text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#111B18] shadow-xs'
                      : 'text-[#50605A] hover:text-[#111B18]'
                  }`}
                >
                  {getRateLabel(k)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="checkout-concept" className="block text-xs font-medium text-[#50605A]">
            Nota o cliente (opcional)
          </label>
          <input
            id="checkout-concept"
            type="text"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            placeholder="Ej. Cliente caja 1, pedido delivery..."
            className="w-full px-3.5 py-2.5 min-h-[42px] text-sm bg-white border border-[#DDE2DF] rounded-lg text-[#111B18] placeholder:text-[#6E7E78] focus:border-[#0F6B4D] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 border-t border-[#DDE2DF]">
          <label className="inline-flex items-center gap-2 text-sm text-[#111B18] cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={applyIva}
              onChange={(e) => setApplyIva(e.target.checked)}
              className="w-4 h-4 accent-[#0F6B4D] rounded"
            />
            <span>IVA (16%)</span>
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-[#111B18] cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={applyIgtf}
              onChange={(e) => setApplyIgtf(e.target.checked)}
              className="w-4 h-4 accent-[#0F6B4D] rounded"
            />
            <span>IGTF (3%)</span>
          </label>
        </div>

        {/* Computed Bill Total */}
        <div className="pt-4 border-t border-[#DDE2DF] space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium text-[#50605A]">Total a cobrar en Bs.</span>
            <span className="text-2xl font-mono font-semibold tabular-nums text-[#111B18]">
              {formatBs(totalDueVes, formatMode)}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 text-xs font-mono tabular-nums text-[#50605A]">
            <div>
              <span className="text-[#6E7E78]">BCV USD: </span>
              <span className="font-semibold text-[#111B18]">
                ${formatNumber(rates.usdBcv > 0 ? totalDueVes / rates.usdBcv : 0, 2, formatMode)}
              </span>
            </div>
            <div>
              <span className="text-[#6E7E78]">BCV EUR: </span>
              <span className="font-semibold text-[#111B18]">
                €{formatNumber(rates.eurBcv > 0 ? totalDueVes / rates.eurBcv : 0, 2, formatMode)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[#6E7E78]">USDT: </span>
              <span className="font-semibold text-[#111B18]">
                {formatNumber(rates.usdtVes > 0 ? totalDueVes / rates.usdtVes : 0, 2, formatMode)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Mixed Payment & Change Calculator */}
      <div className="lg:col-span-6 space-y-6">
        <div className="bg-white border border-[#DDE2DF] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#111B18]">
                Pago recibido del cliente
              </h2>
              <p className="text-xs text-[#50605A] mt-0.5">
                Deja en cero o vacío los métodos que no se usen
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearPayments}
              className="text-xs font-medium text-[#50605A] hover:text-[#111B18] cursor-pointer whitespace-nowrap"
            >
              Limpiar pagos
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="pay-usd" className="block text-xs font-medium text-[#50605A]">
                Efectivo USD ($)
              </label>
              <input
                id="pay-usd"
                type="text"
                inputMode="decimal"
                value={payUsd}
                onChange={(e) => setPayUsd(e.target.value)}
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-lg font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              />
              {receivedBreakdown.usdVal > 0 && (
                <div className="text-xs font-mono tabular-nums text-[#6E7E78]">
                  = {formatBs(receivedBreakdown.usdInVes, formatMode)}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pay-eur" className="block text-xs font-medium text-[#50605A]">
                Efectivo EUR (€)
              </label>
              <input
                id="pay-eur"
                type="text"
                inputMode="decimal"
                value={payEur}
                onChange={(e) => setPayEur(e.target.value)}
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-lg font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#1D4E7A] focus:outline-none"
              />
              {receivedBreakdown.eurVal > 0 && (
                <div className="text-xs font-mono tabular-nums text-[#6E7E78]">
                  = {formatBs(receivedBreakdown.eurInVes, formatMode)}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="pay-ves" className="block text-xs font-medium text-[#50605A]">
                  Pago Móvil / Punto (Bs.)
                </label>
                {remainingVes > 0.05 && (
                  <button
                    type="button"
                    onClick={handleFillExactPagoMovil}
                    className="text-xs font-medium text-[#0F6B4D] hover:underline cursor-pointer"
                  >
                    Completar
                  </button>
                )}
              </div>
              <input
                id="pay-ves"
                type="text"
                inputMode="decimal"
                value={payVes}
                onChange={(e) => setPayVes(e.target.value)}
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-lg font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pay-usdt" className="block text-xs font-medium text-[#50605A]">
                USDT (Binance Pay)
              </label>
              <input
                id="pay-usdt"
                type="text"
                inputMode="decimal"
                value={payUsdt}
                onChange={(e) => setPayUsdt(e.target.value)}
                placeholder="0,00"
                className="w-full px-3.5 py-2.5 min-h-[44px] text-lg font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#9A5B13] focus:outline-none"
              />
              {receivedBreakdown.usdtVal > 0 && (
                <div className="text-xs font-mono tabular-nums text-[#6E7E78]">
                  = {formatBs(receivedBreakdown.usdtInVes, formatMode)}
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[#DDE2DF] flex items-center justify-between text-sm">
            <span className="text-[#50605A]">Total recibido equivalente</span>
            <span className="font-mono font-semibold tabular-nums text-[#111B18]">
              {formatBs(receivedBreakdown.totalReceivedVes, formatMode)}
            </span>
          </div>
        </div>

        {/* Result Balance Card */}
        <div
          className={`border rounded-xl p-5 sm:p-6 space-y-4 ${
            isSettled
              ? 'bg-[#E9F3EF] border-[#0F6B4D]/30'
              : isOverpaid
                ? 'bg-[#EDF3F8] border-[#1D4E7A]/30'
                : 'bg-white border-[#DDE2DF]'
          }`}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[#50605A]">
                {totalDueVes <= 0
                  ? 'Ingresa un total para calcular'
                  : isSettled
                    ? 'Cuenta saldada (pago exacto)'
                    : isOverpaid
                      ? 'Vuelto a entregar al cliente'
                      : 'Falta por pagar'}
              </div>
              <div className="mt-1 text-3xl font-mono font-semibold tabular-nums text-[#111B18]">
                {isSettled
                  ? formatBs(0, formatMode)
                  : isOverpaid
                    ? formatBs(changeTotalVes, formatMode)
                    : formatBs(remainingVes, formatMode)}
              </div>
            </div>
          </div>

          {!isSettled && totalDueVes > 0 && (
            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-black/10 text-xs">
              <div>
                <div className="text-[#50605A]">En USD BCV</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#111B18]">
                  $
                  {formatNumber(
                    rates.usdBcv > 0
                      ? (isOverpaid ? changeTotalVes : remainingVes) / rates.usdBcv
                      : 0,
                    2,
                    formatMode
                  )}
                </div>
              </div>
              <div>
                <div className="text-[#50605A]">En EUR BCV</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#111B18]">
                  €
                  {formatNumber(
                    rates.eurBcv > 0
                      ? (isOverpaid ? changeTotalVes : remainingVes) / rates.eurBcv
                      : 0,
                    2,
                    formatMode
                  )}
                </div>
              </div>
              <div>
                <div className="text-[#50605A]">En USDT</div>
                <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#111B18]">
                  {formatNumber(
                    rates.usdtVes > 0
                      ? (isOverpaid ? changeTotalVes : remainingVes) / rates.usdtVes
                      : 0,
                    2,
                    formatMode
                  )}{' '}
                  USDT
                </div>
              </div>
            </div>
          )}

          {/* Smart Split Change Helper */}
          {isOverpaid && (
            <div className="pt-3 border-t border-[#1D4E7A]/20 space-y-2.5">
              <div className="text-xs font-medium text-[#1D4E7A]">
                Vuelto mixto: ¿Entregas una parte en billetes USD y el resto por Pago Móvil?
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-[#50605A]">Efectivo $:</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={changeCashUsd}
                    onChange={(e) => setChangeCashUsd(e.target.value)}
                    placeholder="0"
                    className="w-24 px-3 py-1.5 min-h-[38px] text-sm font-mono font-semibold tabular-nums bg-white border border-[#DDE2DF] rounded-lg focus:border-[#1D4E7A] focus:outline-none"
                  />
                </div>
                <div className="text-sm text-[#111B18]">
                  Restante por Pago Móvil:{' '}
                  <strong className="font-mono tabular-nums">
                    {formatBs(changeRemainderVes, formatMode)}
                  </strong>
                </div>
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyReceipt()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-white bg-[#0F6B4D] hover:bg-[#0B523B] rounded-lg transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>Copiar recibo</span>
            </button>
            <button
              type="button"
              onClick={handleSaveSale}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-medium text-[#111B18] bg-white hover:bg-[#EFF2F0] border border-[#DDE2DF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-4 h-4" />
              <span>Registrar cobro</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
