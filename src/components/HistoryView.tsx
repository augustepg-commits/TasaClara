import { useMemo, useState } from 'react';
import { Copy, Download, Search, Trash2 } from 'lucide-react';
import { CalculationRecord, NumberFormatMode } from '../types/rates';
import {
  csvEscape,
  formatBs,
  formatCurrency,
  formatNumber,
  formatRate,
  formatShortTime,
  getRateLabel,
} from '../utils/format';

interface HistoryViewProps {
  records: CalculationRecord[];
  formatMode: NumberFormatMode;
  onDeleteRecord: (id: string) => void;
  onClearAll: () => void;
  onGoToConverter: () => void;
  onNotify: (msg: string) => void;
}

type FilterMode = 'all' | 'conversion' | 'cobro' | 'division';

export function HistoryView({
  records,
  formatMode,
  onDeleteRecord,
  onClearAll,
  onGoToConverter,
  onNotify,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (filter !== 'all' && rec.type !== filter) return false;
      if (!q) return true;
      return (
        rec.concept.toLowerCase().includes(q) ||
        (rec.details || '').toLowerCase().includes(q) ||
        getRateLabel(rec.rateKey).toLowerCase().includes(q)
      );
    });
  }, [filter, query, records]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, r) => ({
        count: acc.count + 1,
        ves: acc.ves + r.totalVes,
        usdBcv: acc.usdBcv + r.totalUsdBcv,
        usdt: acc.usdt + r.totalUsdt,
      }),
      { count: 0, ves: 0, usdBcv: 0, usdt: 0 }
    );
  }, [filtered]);

  const handleCopySummary = async () => {
    if (filtered.length === 0) return;
    const today = new Intl.DateTimeFormat('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date());
    const text = [
      `*Cierre de operaciones (${today})*`,
      `Operaciones: ${totals.count}`,
      `Total en Bs.: ${formatBs(totals.ves, formatMode)}`,
      `Equivalente BCV USD: $${formatNumber(totals.usdBcv, 2, formatMode)}`,
      `Equivalente USDT: ${formatNumber(totals.usdt, 2, formatMode)} USDT`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      onNotify('Cierre del día copiado para WhatsApp.');
    } catch {
      onNotify('No se pudo copiar al portapapeles.');
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const header = [
      'Fecha',
      'Tipo',
      'Concepto',
      'Monto Entrada',
      'Moneda',
      'Tasa Aplicada',
      'Valor Tasa',
      'Total Bs',
      'Total USD BCV',
      'Total EUR BCV',
      'Total USDT',
      'Detalles',
    ];
    const rows = filtered.map((r) => [
      r.createdAt,
      r.type === 'cobro' ? 'Cobro' : r.type === 'division' ? 'División' : 'Conversión',
      r.concept,
      r.inputAmount.toFixed(2),
      r.inputCurrency,
      getRateLabel(r.rateKey),
      r.rateUsed.toFixed(2),
      r.totalVes.toFixed(2),
      r.totalUsdBcv.toFixed(2),
      r.totalEurBcv.toFixed(2),
      r.totalUsdt.toFixed(2),
      r.details || '',
    ]);

    const csv = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tasaclara-operaciones-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onNotify('Archivo CSV descargado.');
  };

  if (records.length === 0) {
    return (
      <div className="bg-white border border-[#DDE2DF] rounded-xl p-10 text-center space-y-4">
        <h1 className="text-xl font-semibold text-[#111B18]">Historial de operaciones</h1>
        <p className="text-sm text-[#50605A] max-w-md mx-auto">
          Aún no tienes operaciones guardadas. Guarda conversiones o cobros desde las otras
          pestañas para llevar el control y cierre de tu día en este dispositivo.
        </p>
        <div>
          <button
            type="button"
            onClick={onGoToConverter}
            className="inline-flex items-center justify-center px-5 py-2.5 min-h-[42px] text-sm font-medium text-white bg-[#0F6B4D] hover:bg-[#0B523B] rounded-lg transition-colors cursor-pointer"
          >
            Ir al conversor
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#111B18]">
            Historial de operaciones
          </h1>
          <p className="mt-1 text-sm text-[#50605A]">
            Registros guardados localmente en tu navegador para consulta y cierre rápido.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-medium text-white bg-[#0F6B4D] hover:bg-[#0B523B] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-4 h-4" />
            <span>Copiar cierre</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-medium text-[#111B18] bg-white hover:bg-[#EFF2F0] border border-[#DDE2DF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </button>
          {confirmClear ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-3 py-2 min-h-[40px] text-xs font-medium text-white bg-[#B42318] rounded-lg cursor-pointer whitespace-nowrap"
              >
                Confirmar borrado
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-2 min-h-[40px] text-xs font-medium text-[#50605A] hover:text-[#111B18] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-sm font-medium text-[#50605A] hover:text-[#B42318] bg-white border border-[#DDE2DF] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              <span>Limpiar</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Totals */}
      <div className="bg-white border border-[#DDE2DF] rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-[#DDE2DF]">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-[#50605A]">Operaciones</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#111B18]">
            {totals.count}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-[#50605A]">Total en Bolívares</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#111B18]">
            {formatBs(totals.ves, formatMode)}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-[#50605A]">Equivalente USD BCV</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#0F6B4D]">
            ${formatNumber(totals.usdBcv, 2, formatMode)}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-[#50605A]">Equivalente USDT</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-[#9A5B13]">
            {formatNumber(totals.usdt, 2, formatMode)} USDT
          </div>
        </div>
      </div>

      {/* Filter & Ledger */}
      <div className="bg-white border border-[#DDE2DF] rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#DDE2DF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EFF2F0] rounded-lg w-fit">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'conversion', label: 'Conversiones' },
                { id: 'cobro', label: 'Cobros' },
                { id: 'division', label: 'Divisiones' },
              ] as Array<{ id: FilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white text-[#111B18] shadow-xs'
                    : 'text-[#50605A] hover:text-[#111B18]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#6E7E78] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar concepto o tasa..."
              className="w-full pl-9 pr-3 py-2 min-h-[38px] text-sm bg-[#F6F7F6] border border-[#DDE2DF] rounded-lg focus:bg-white focus:border-[#0F6B4D] focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#F6F7F6] text-[#50605A] text-xs font-medium border-b border-[#DDE2DF]">
                <th className="py-2.5 px-4 text-left">Hora</th>
                <th className="py-2.5 px-4 text-left">Operación</th>
                <th className="py-2.5 px-4 text-left">Tasa</th>
                <th className="py-2.5 px-4 text-right">Base</th>
                <th className="py-2.5 px-4 text-right">Total Bs.</th>
                <th className="py-2.5 px-4 text-right hidden md:table-cell">USD BCV</th>
                <th className="py-2.5 px-4 text-right w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDE2DF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-[#6E7E78]">
                    Ninguna operación coincide con el filtro actual.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F6F7F6]/60 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#6E7E78] whitespace-nowrap">
                      {formatShortTime(rec.createdAt)}
                    </td>
                    <td className="py-3 px-4 min-w-[160px]">
                      <div className="font-medium text-[#111B18]">{rec.concept}</div>
                      <div className="text-xs text-[#6E7E78]">
                        {rec.type === 'cobro'
                          ? 'Cobro'
                          : rec.type === 'division'
                            ? 'División'
                            : 'Conversión'}
                        {rec.ivaApplied ? ' · IVA 16%' : ''}
                        {rec.igtfApplied ? ' · IGTF 3%' : ''}
                        {rec.details ? ` · ${rec.details}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#50605A] whitespace-nowrap">
                      <div>{getRateLabel(rec.rateKey)}</div>
                      <div className="font-mono tabular-nums text-[#6E7E78]">
                        {formatRate(rec.rateUsed, formatMode)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#111B18] whitespace-nowrap">
                      {formatCurrency(rec.inputAmount, rec.inputCurrency, formatMode)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#111B18] whitespace-nowrap">
                      {formatBs(rec.totalVes, formatMode)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#0F6B4D] hidden md:table-cell whitespace-nowrap">
                      ${formatNumber(rec.totalUsdBcv, 2, formatMode)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec.id)}
                        aria-label={`Eliminar ${rec.concept}`}
                        className="p-1.5 text-[#6E7E78] hover:text-[#B42318] rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
