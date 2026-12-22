import { useCallback, useEffect, useState } from 'react';
import { CheckoutView } from './components/CheckoutView';
import { ConverterView } from './components/ConverterView';
import { Header, MobileNav } from './components/Header';
import { HistoryView } from './components/HistoryView';
import { RatesBar } from './components/RatesBar';
import { SplitBillView } from './components/SplitBillView';
import { SpreadView } from './components/SpreadView';
import { useRates } from './hooks/useRates';
import {
  ActiveView,
  CalculationRecord,
  CurrencyCode,
  NumberFormatMode,
} from './types/rates';
import {
  loadFormatMode,
  loadHistory,
  saveFormatMode,
  saveHistory,
} from './utils/storage';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('converter');
  const [formatMode, setFormatMode] = useState<NumberFormatMode>(() => loadFormatMode());
  const [history, setHistory] = useState<CalculationRecord[]>(() => loadHistory());
  const [toast, setToast] = useState<string | null>(null);
  const [checkoutSeed, setCheckoutSeed] = useState<{
    amount: number;
    currency: CurrencyCode;
    nonce: number;
  } | null>(null);

  const {
    rates,
    isLoading,
    lastError,
    refreshRates,
    updateRate,
    clearOverrideAndRefresh,
  } = useRates();

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleToggleFormat = (next: NumberFormatMode) => {
    setFormatMode(next);
    saveFormatMode(next);
    notify(
      next === 'es-VE'
        ? 'Formato numérico: 1.234,56 (Venezuela)'
        : 'Formato numérico: 1,234.56 (Internacional)'
    );
  };

  const handleSaveRecord = useCallback((record: CalculationRecord) => {
    setHistory((prev) => {
      const next = [record, ...prev];
      saveHistory(next);
      return next;
    });
  }, []);

  const handleDeleteRecord = useCallback(
    (id: string) => {
      setHistory((prev) => {
        const next = prev.filter((item) => item.id !== id);
        saveHistory(next);
        return next;
      });
      notify('Operación eliminada.');
    },
    [notify]
  );

  const handleClearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
    notify('Historial limpiado.');
  }, [notify]);

  const handleRefresh = useCallback(async () => {
    const result = await refreshRates(true);
    notify(result.message);
  }, [notify, refreshRates]);

  const handleResetOverrides = useCallback(async () => {
    const result = await clearOverrideAndRefresh();
    notify(result.message);
  }, [clearOverrideAndRefresh, notify]);

  const handleGoToCheckout = useCallback((amount: number, currency: CurrencyCode) => {
    setCheckoutSeed({ amount, currency, nonce: Date.now() });
    setActiveView('checkout');
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F6] text-[#111B18]">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        onRefresh={() => void handleRefresh()}
        isRefreshing={isLoading}
        historyCount={history.length}
      />
      <MobileNav
        activeView={activeView}
        onChangeView={setActiveView}
        historyCount={history.length}
      />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <RatesBar
          rates={rates}
          formatMode={formatMode}
          lastError={lastError}
          onUpdateRate={updateRate}
          onResetOverrides={() => void handleResetOverrides()}
          onNotify={notify}
        />

        {activeView === 'converter' && (
          <ConverterView
            rates={rates}
            formatMode={formatMode}
            onSaveRecord={handleSaveRecord}
            onNotify={notify}
            onGoToCheckout={handleGoToCheckout}
          />
        )}

        {activeView === 'checkout' && (
          <CheckoutView
            rates={rates}
            formatMode={formatMode}
            initialTotal={checkoutSeed}
            onSaveRecord={handleSaveRecord}
            onNotify={notify}
          />
        )}

        {activeView === 'split' && (
          <SplitBillView
            rates={rates}
            formatMode={formatMode}
            onSaveRecord={handleSaveRecord}
            onNotify={notify}
          />
        )}

        {activeView === 'spread' && (
          <SpreadView rates={rates} formatMode={formatMode} />
        )}

        {activeView === 'history' && (
          <HistoryView
            records={history}
            formatMode={formatMode}
            onDeleteRecord={handleDeleteRecord}
            onClearAll={handleClearHistory}
            onGoToConverter={() => setActiveView('converter')}
            onNotify={notify}
          />
        )}
      </main>

      <footer className="border-t border-[#DDE2DF] bg-white mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#50605A]">
          <p>
            TasaClara · Referencia informativa y editable para comercio diario en Venezuela.
            Verifica siempre las tasas oficiales publicadas por el BCV antes de facturar.
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[#6E7E78]">Formato:</span>
            <button
              type="button"
              onClick={() => handleToggleFormat('es-VE')}
              className={`px-2 py-1 rounded font-mono cursor-pointer transition-colors ${
                formatMode === 'es-VE'
                  ? 'bg-[#E9F3EF] text-[#0F6B4D] font-semibold'
                  : 'hover:text-[#111B18]'
              }`}
            >
              1.234,56
            </button>
            <button
              type="button"
              onClick={() => handleToggleFormat('en-US')}
              className={`px-2 py-1 rounded font-mono cursor-pointer transition-colors ${
                formatMode === 'en-US'
                  ? 'bg-[#E9F3EF] text-[#0F6B4D] font-semibold'
                  : 'hover:text-[#111B18]'
              }`}
            >
              1,234.56
            </button>
          </div>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-[#111B18] text-white text-xs sm:text-sm font-medium rounded-lg shadow-lg pointer-events-none max-w-[92vw] text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
