import { useState } from 'react';
import { ArrowLeftRight, Check, Copy, Pencil, RotateCcw, X } from 'lucide-react';
import { ExchangeRates, NumberFormatMode, RateKey } from '../types/rates';
import {
  formatNumber,
  formatPercent,
  formatRate,
  formatUpdatedLabel,
  parseAmount,
} from '../utils/format';

interface RatesBarProps {
  rates: ExchangeRates;
  formatMode: NumberFormatMode;
  lastError: string | null;
  onUpdateRate: (key: RateKey, value: number) => void;
  onResetOverrides: () => void;
  onNotify: (msg: string) => void;
}

interface RateConfig {
  key: RateKey;
  label: string;
  pair: string;
  symbol: string;
  accentText: string;
  focusBorder: string;
  source: string;
}

interface QuickEntry {
  raw: string;
  side: 'fx' | 'ves';
}

export function RatesBar({
  rates,
  formatMode,
  lastError,
  onUpdateRate,
  onResetOverrides,
  onNotify,
}: RatesBarProps) {
  const [editingKey, setEditingKey] = useState<RateKey | null>(null);
  const [draftValue, setDraftValue] = useState('');
  const [copiedKey, setCopiedKey] = useState<RateKey | null>(null);
  const [quickEntries, setQuickEntries] = useState<Record<RateKey, QuickEntry>>({
    usdBcv: { raw: '', side: 'fx' },
    eurBcv: { raw: '', side: 'fx' },
    usdtVes: { raw: '', side: 'fx' },
  });

  const configs: RateConfig[] = [
    {
      key: 'usdBcv',
      label: 'Dólar BCV',
      pair: 'Bs. / USD',
      symbol: '$',
      accentText: 'text-[#0F6B4D]',
      focusBorder: 'focus:border-[#0F6B4D]',
      source: rates.usdSource,
    },
    {
      key: 'eurBcv',
      label: 'Euro BCV',
      pair: 'Bs. / EUR',
      symbol: '€',
      accentText: 'text-[#1D4E7A]',
      focusBorder: 'focus:border-[#1D4E7A]',
      source: rates.eurSource,
    },
    {
      key: 'usdtVes',
      label: 'USDT / Par',
      pair: 'Bs. / USDT',
      symbol: '₮',
      accentText: 'text-[#9A5B13]',
      focusBorder: 'focus:border-[#9A5B13]',
      source: rates.usdtSource,
    },
  ];

  const hasAnyOverride =
    rates.isManualOverride.usdBcv ||
    rates.isManualOverride.eurBcv ||
    rates.isManualOverride.usdtVes;

  const startEdit = (key: RateKey) => {
    setEditingKey(key);
    setDraftValue(rates[key].toFixed(2).replace('.', formatMode === 'es-VE' ? ',' : '.'));
  };

  const commitEdit = (key: RateKey) => {
    const numeric = parseAmount(draftValue);
    if (numeric > 0) {
      onUpdateRate(key, numeric);
      onNotify(`Tasa ${configs.find((c) => c.key === key)?.label} actualizada.`);
    }
    setEditingKey(null);
  };

  const cancelEdit = () => {
    setEditingKey(null);
    setDraftValue('');
  };

  const handleQuickChange = (key: RateKey, side: 'fx' | 'ves', raw: string) => {
    setQuickEntries((prev) => ({
      ...prev,
      [key]: { raw, side },
    }));
  };

  const handleCopyQuick = async (cfg: RateConfig, rate: number) => {
    const entry = quickEntries[cfg.key];
    const hasInput = entry.raw.trim() !== '';
    const numeric = hasInput ? parseAmount(entry.raw) : 0;
    if (numeric <= 0 || rate <= 0) {
      onNotify('Escribe un monto para copiar el resultado.');
      return;
    }

    const resultValue = entry.side === 'fx' ? numeric * rate : numeric / rate;
    const text = formatNumber(resultValue, 2, formatMode);
    const label = entry.side === 'fx' ? 'Bs.' : cfg.symbol === '₮' ? 'USDT' : cfg.symbol;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(cfg.key);
      onNotify(`Copiado: ${entry.side === 'fx' ? `${label} ${text}` : `${text} ${label}`}`);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === cfg.key ? null : prev));
      }, 1600);
    } catch {
      onNotify('No se pudo copiar al portapapeles.');
    }
  };

  return (
    <section
      aria-label="Tasas de referencia activas"
      className="bg-white border border-[#DDE2DF] rounded-xl overflow-hidden"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#DDE2DF]">
        {configs.map((cfg) => {
          const value = rates[cfg.key];
          const isEditing = editingKey === cfg.key;
          const isOverride = rates.isManualOverride[cfg.key];
          const spreadPct =
            cfg.key !== 'usdBcv' && rates.usdBcv > 0
              ? ((value - rates.usdBcv) / rates.usdBcv) * 100
              : null;

          const entry = quickEntries[cfg.key];
          const hasInput = entry.raw.trim() !== '';
          const parsedInput = hasInput ? parseAmount(entry.raw) : 0;

          const fxDisplay =
            entry.side === 'fx'
              ? entry.raw
              : hasInput && value > 0
                ? formatNumber(parsedInput / value, 2, formatMode)
                : '';

          const vesDisplay =
            entry.side === 'ves'
              ? entry.raw
              : hasInput
                ? formatNumber(parsedInput * value, 2, formatMode)
                : '';

          const placeholderVes = formatNumber(10 * value, 2, formatMode);

          return (
            <div key={cfg.key} className="px-5 py-4 flex flex-col justify-between gap-2.5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-[#50605A] min-w-0">
                    <span className={`font-semibold ${cfg.accentText}`}>{cfg.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{cfg.pair}</span>
                  </div>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => startEdit(cfg.key)}
                      aria-label={`Editar tasa ${cfg.label}`}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#50605A] hover:text-[#111B18] hover:bg-[#EFF2F0] rounded transition-colors duration-150 cursor-pointer shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                  )}
                </div>

                {isEditing ? (
                  <div className="flex items-center gap-2 pt-0.5">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-[#6E7E78]">
                        Bs.
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draftValue}
                        onChange={(e) => setDraftValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit(cfg.key);
                          if (e.key === 'Escape') cancelEdit();
                        }}
                        autoFocus
                        aria-label={`Nuevo valor para ${cfg.label}`}
                        className="w-full pl-10 pr-3 py-2 min-h-[40px] text-lg font-mono font-semibold tabular-nums bg-[#F6F7F6] border border-[#0F6B4D] rounded-lg text-[#111B18] focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => commitEdit(cfg.key)}
                      aria-label="Guardar tasa"
                      className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#0F6B4D] text-white hover:bg-[#0B523B] cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      aria-label="Cancelar edición"
                      className="p-2.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-[#EFF2F0] text-[#50605A] hover:text-[#111B18] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-baseline justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => startEdit(cfg.key)}
                      title="Clic para ajustar esta tasa manualmente"
                      className="text-2xl font-mono font-semibold tabular-nums text-[#111B18] hover:text-[#0F6B4D] transition-colors duration-150 text-left cursor-pointer"
                    >
                      {formatRate(value, formatMode)}
                    </button>
                    {spreadPct !== null ? (
                      <span className="text-xs font-mono tabular-nums text-[#50605A] whitespace-nowrap">
                        {formatPercent(spreadPct, formatMode)} vs BCV
                      </span>
                    ) : (
                      <span className="text-xs text-[#6E7E78] whitespace-nowrap">
                        Referencia oficial
                      </span>
                    )}
                  </div>
                )}

                <div className="text-xs text-[#6E7E78] flex items-center gap-1.5 truncate">
                  <span className="truncate">{cfg.source}</span>
                  {isOverride && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#9A5B13] font-medium shrink-0">Manual</span>
                    </>
                  )}
                </div>
              </div>

              {/* Quick inline bidirectional converter */}
              <div className="pt-2.5 border-t border-[#EFF2F0]">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono font-medium text-[#6E7E78] pointer-events-none">
                      {cfg.symbol}
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={fxDisplay}
                      onChange={(e) => handleQuickChange(cfg.key, 'fx', e.target.value)}
                      onFocus={(e) => e.currentTarget.select()}
                      placeholder="10"
                      aria-label={`Monto rápido en ${cfg.label}`}
                      className={`w-full pl-6 pr-2 py-1.5 min-h-[38px] text-sm font-mono font-medium tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-md text-[#111B18] placeholder:text-[#9BA6A1] focus:bg-white focus:outline-none transition-colors ${cfg.focusBorder}`}
                    />
                  </div>

                  <ArrowLeftRight
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[#9BA6A1] shrink-0"
                  />

                  <div className="relative flex-[1.4] min-w-0">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono font-medium text-[#6E7E78] pointer-events-none">
                      Bs.
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={vesDisplay}
                      onChange={(e) => handleQuickChange(cfg.key, 'ves', e.target.value)}
                      onFocus={(e) => e.currentTarget.select()}
                      placeholder={placeholderVes}
                      aria-label={`Equivalente en bolívares a ${cfg.label}`}
                      className={`w-full pl-8 pr-2 py-1.5 min-h-[38px] text-sm font-mono font-medium tabular-nums bg-[#F6F7F6] border border-[#DDE2DF] rounded-md text-[#111B18] placeholder:text-[#9BA6A1] focus:bg-white focus:outline-none transition-colors ${cfg.focusBorder}`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyQuick(cfg, value)}
                    aria-label={`Copiar resultado rápido de ${cfg.label}`}
                    title="Copiar resultado"
                    className="p-2 min-w-[36px] min-h-[38px] flex items-center justify-center rounded-md text-[#50605A] hover:text-[#111B18] hover:bg-[#EFF2F0] transition-colors cursor-pointer shrink-0"
                  >
                    {copiedKey === cfg.key ? (
                      <Check className="w-3.5 h-3.5 text-[#0F6B4D]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="px-5 py-2.5 bg-[#F6F7F6] border-t border-[#DDE2DF] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-[#50605A]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Actualización: {formatUpdatedLabel(rates.updatedAt)}</span>
          {lastError && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#9A5B13]">{lastError}</span>
            </>
          )}
        </div>
        {hasAnyOverride && (
          <button
            type="button"
            onClick={onResetOverrides}
            className="inline-flex items-center gap-1.5 font-medium text-[#0F6B4D] hover:underline cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Usar tasas en línea</span>
          </button>
        )}
      </div>
    </section>
  );
}
