import { useMemo, useState } from 'react';
import { ExchangeRates, NumberFormatMode } from '../types/rates';
import { formatBs, formatNumber, formatPercent, formatRate, parseAmount } from '../utils/format';

interface SpreadViewProps {
  rates: ExchangeRates;
  formatMode: NumberFormatMode;
}

const COMPARE_TIERS = [10, 25, 50, 100, 250, 500, 1000];

export function SpreadView({ rates, formatMode }: SpreadViewProps) {
  const [targetMode, setTargetMode] = useState<'protect-usdt' | 'from-bcv'>('protect-usdt');
  const [inputAmount, setInputAmount] = useState('100');

  const amount = useMemo(() => parseAmount(inputAmount), [inputAmount]);

  const metrics = useMemo(() => {
    const usdtSpreadPct =
      rates.usdBcv > 0 ? ((rates.usdtVes - rates.usdBcv) / rates.usdBcv) * 100 : 0;
    const eurSpreadPct =
      rates.usdBcv > 0 ? ((rates.eurBcv - rates.usdBcv) / rates.usdBcv) * 100 : 0;
    const diff100Ves = (rates.usdtVes - rates.usdBcv) * 100;
    const replacementFactor = rates.usdBcv > 0 ? rates.usdtVes / rates.usdBcv : 1;

    return {
      usdtSpreadPct,
      eurSpreadPct,
      diff100Ves,
      replacementFactor,
    };
  }, [rates]);

  const calculation = useMemo(() => {
    if (targetMode === 'protect-usdt') {
      const requiredVes = amount * rates.usdtVes;
      const equivalentBcvUsd = rates.usdBcv > 0 ? requiredVes / rates.usdBcv : 0;
      const equivalentBcvEur = rates.eurBcv > 0 ? requiredVes / rates.eurBcv : 0;
      const nominalLossIfChargedBcv = amount * (rates.usdtVes - rates.usdBcv);
      return {
        requiredVes,
        equivalentBcvUsd,
        equivalentBcvEur,
        nominalLossIfChargedBcv,
      };
    }

    const receivedVes = amount * rates.usdBcv;
    const buyableUsdt = rates.usdtVes > 0 ? receivedVes / rates.usdtVes : 0;
    const shortfallUsdt = amount - buyableUsdt;
    return {
      receivedVes,
      buyableUsdt,
      shortfallUsdt,
      shortfallPct: amount > 0 ? (shortfallUsdt / amount) * 100 : 0,
    };
  }, [amount, rates, targetMode]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#111B18]">
          Comparador y brecha cambiaria
        </h1>
        <p className="mt-1 text-sm text-[#50605A]">
          Evalúa la diferencia entre las tasas oficiales del BCV y el par USDT/Bs. para proteger tu reposición.
        </p>
      </div>

      {/* KPI Summary Strip */}
      <div className="bg-white border border-[#DDE2DF] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#DDE2DF]">
        <div className="p-5">
          <div className="text-xs font-medium text-[#50605A]">Brecha USDT vs BCV</div>
          <div className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-[#9A5B13]">
            {formatPercent(metrics.usdtSpreadPct, formatMode)}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-[#6E7E78]">
            {formatBs(rates.usdtVes - rates.usdBcv, formatMode)} por unidad
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#50605A]">Brecha EUR vs BCV USD</div>
          <div className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-[#1D4E7A]">
            {formatPercent(metrics.eurSpreadPct, formatMode)}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-[#6E7E78]">
            {formatBs(rates.eurBcv - rates.usdBcv, formatMode)} por unidad
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#50605A]">Diferencia por cada $100</div>
          <div className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-[#111B18]">
            {formatBs(metrics.diff100Ves, formatMode)}
          </div>
          <div className="mt-1 text-xs text-[#6E7E78]">USDT menos BCV USD</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#50605A]">Factor de reposición</div>
          <div className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-[#111B18]">
            {formatNumber(metrics.replacementFactor, 2, formatMode)}x
          </div>
          <div className="mt-1 text-xs text-[#6E7E78]">USD BCV necesarios por 1 USDT</div>
        </div>
      </div>

      {/* Replacement Margin Calculator */}
      <div className="bg-white border border-[#DDE2DF] rounded-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#DDE2DF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#111B18]">
              Calculadora de reposición real
            </h2>
            <p className="text-xs text-[#50605A] mt-0.5">
              Estima cuánto debes cobrar en BCV o cuántos USDT compras realmente al cobrar en bolívares
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#EFF2F0] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setTargetMode('protect-usdt')}
              className={`px-3 py-2 min-h-[36px] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                targetMode === 'protect-usdt'
                  ? 'bg-white text-[#111B18] shadow-xs'
                  : 'text-[#50605A] hover:text-[#111B18]'
              }`}
            >
              Proteger monto USDT
            </button>
            <button
              type="button"
              onClick={() => setTargetMode('from-bcv')}
              className={`px-3 py-2 min-h-[36px] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                targetMode === 'from-bcv'
                  ? 'bg-white text-[#111B18] shadow-xs'
                  : 'text-[#50605A] hover:text-[#111B18]'
              }`}
            >
              Desde cobro BCV
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 space-y-2">
            <label htmlFor="spread-amount" className="block text-xs font-medium text-[#50605A]">
              {targetMode === 'protect-usdt'
                ? 'Costo o ingreso meta en USDT'
                : 'Monto facturado en USD a tasa BCV'}
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-mono text-[#6E7E78]">
                {targetMode === 'protect-usdt' ? 'USDT' : '$'}
              </span>
              <input
                id="spread-amount"
                type="text"
                inputMode="decimal"
                value={inputAmount}
                onChange={(e) => setInputAmount(e.target.value)}
                className={`w-full pr-4 py-3 min-h-[54px] text-2xl font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg text-[#111B18] focus:bg-white focus:border-[#0F6B4D] focus:outline-none ${
                  targetMode === 'protect-usdt' ? 'pl-16' : 'pl-10'
                }`}
              />
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[50, 100, 200, 500, 1000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setInputAmount(String(val))}
                  className="px-3 py-1.5 text-xs font-mono tabular-nums bg-[#F6F7F6] hover:bg-[#EFF2F0] border border-[#DDE2DF] rounded-md text-[#111B18] cursor-pointer"
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            {targetMode === 'protect-usdt' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 lg:pt-0 lg:pl-6 lg:border-l lg:border-[#DDE2DF]">
                <div>
                  <div className="text-xs text-[#50605A]">Debes recibir en Bs.</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#111B18]">
                    {formatBs(calculation.requiredVes ?? 0, formatMode)}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7E78] font-mono tabular-nums">
                    A {formatRate(rates.usdtVes, formatMode)} Bs./USDT
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#50605A]">Precio equiv. BCV USD</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#0F6B4D]">
                    ${formatNumber(calculation.equivalentBcvUsd ?? 0, 2, formatMode)}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7E78] font-mono tabular-nums">
                    A {formatRate(rates.usdBcv, formatMode)} Bs./$
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#50605A]">Precio equiv. BCV EUR</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#1D4E7A]">
                    €{formatNumber(calculation.equivalentBcvEur ?? 0, 2, formatMode)}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7E78] font-mono tabular-nums">
                    A {formatRate(rates.eurBcv, formatMode)} Bs./€
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 lg:pt-0 lg:pl-6 lg:border-l lg:border-[#DDE2DF]">
                <div>
                  <div className="text-xs text-[#50605A]">Bolívares que recibes</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#111B18]">
                    {formatBs(calculation.receivedVes ?? 0, formatMode)}
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7E78]">Cobrado a BCV USD</div>
                </div>
                <div>
                  <div className="text-xs text-[#50605A]">USDT reales que compras</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#9A5B13]">
                    {formatNumber(calculation.buyableUsdt ?? 0, 2, formatMode)} USDT
                  </div>
                  <div className="mt-0.5 text-xs text-[#6E7E78]">
                    Al par {formatRate(rates.usdtVes, formatMode)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#50605A]">Diferencia de poder</div>
                  <div className="mt-1 text-xl font-mono font-semibold tabular-nums text-[#B42318]">
                    -{formatNumber(Math.max(0, calculation.shortfallUsdt ?? 0), 2, formatMode)} USDT
                  </div>
                  <div className="mt-0.5 text-xs font-mono tabular-nums text-[#6E7E78]">
                    {formatNumber(Math.max(0, calculation.shortfallPct ?? 0), 2, formatMode)}% menos
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tier Comparison Table */}
      <section className="bg-white border border-[#DDE2DF] rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[#DDE2DF]">
          <h2 className="text-base font-semibold text-[#111B18]">
            Comparativa de brecha por monto
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F7F6] text-[#50605A] text-xs font-medium border-b border-[#DDE2DF]">
                <th className="py-2.5 px-5 text-left">Referencia ($)</th>
                <th className="py-2.5 px-5 text-right">Cobro BCV USD</th>
                <th className="py-2.5 px-5 text-right">Cobro BCV EUR</th>
                <th className="py-2.5 px-5 text-right">Costo USDT</th>
                <th className="py-2.5 px-5 text-right">Brecha (Bs.)</th>
                <th className="py-2.5 px-5 text-right hidden sm:table-cell">
                  USD BCV p/ igualar USDT
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE2DF]">
              {COMPARE_TIERS.map((tier) => {
                const bcvVes = tier * rates.usdBcv;
                const eurVes = tier * rates.eurBcv;
                const usdtVes = tier * rates.usdtVes;
                const gapVes = usdtVes - bcvVes;
                const neededBcvUsd = rates.usdBcv > 0 ? usdtVes / rates.usdBcv : 0;
                return (
                  <tr key={tier} className="hover:bg-[#F6F7F6]/60 transition-colors">
                    <td className="py-2.5 px-5 font-mono font-semibold tabular-nums text-[#111B18]">
                      ${formatNumber(tier, 0, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#111B18]">
                      {formatBs(bcvVes, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#1D4E7A]">
                      {formatBs(eurVes, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#9A5B13]">
                      {formatBs(usdtVes, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#50605A]">
                      {gapVes >= 0 ? '+' : ''}
                      {formatBs(gapVes, formatMode)}
                    </td>
                    <td className="py-2.5 px-5 text-right font-mono font-semibold tabular-nums text-[#0F6B4D] hidden sm:table-cell">
                      ${formatNumber(neededBcvUsd, 2, formatMode)}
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
