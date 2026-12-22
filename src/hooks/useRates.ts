import { useCallback, useEffect, useState } from 'react';
import { ApiRatesResponse, ExchangeRates, RateKey } from '../types/rates';
import { loadRates, saveRates } from '../utils/storage';

interface UseRatesResult {
  rates: ExchangeRates;
  isLoading: boolean;
  lastError: string | null;
  liveAvailable: boolean;
  refreshRates: (force?: boolean) => Promise<{ ok: boolean; message: string }>;
  updateRate: (key: RateKey, value: number) => void;
  clearOverrideAndRefresh: () => Promise<{ ok: boolean; message: string }>;
}

export function useRates(): UseRatesResult {
  const [rates, setRates] = useState<ExchangeRates>(() => loadRates());
  const [isLoading, setIsLoading] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [liveAvailable, setLiveAvailable] = useState(false);

  const persistRates = useCallback((next: ExchangeRates) => {
    setRates(next);
    saveRates(next);
  }, []);

  const fetchFromApi = useCallback(
    async (force = false, ignoreOverrides = false): Promise<{ ok: boolean; message: string }> => {
      setIsLoading(true);
      setLastError(null);
      try {
        const res = await fetch(`/api/rates${force ? '?refresh=1' : ''}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as ApiRatesResponse;

        if (!data.live) {
          setLiveAvailable(false);
          const msg =
            data.message || 'Fuentes en línea no disponibles. Puedes ajustar las tasas manualmente.';
          setLastError(msg);
          return { ok: false, message: msg };
        }

        setLiveAvailable(true);
        setRates((current) => {
          const next: ExchangeRates = {
            usdBcv:
              (ignoreOverrides || !current.isManualOverride.usdBcv) && data.usdBcv
                ? data.usdBcv
                : current.usdBcv,
            eurBcv:
              (ignoreOverrides || !current.isManualOverride.eurBcv) && data.eurBcv
                ? data.eurBcv
                : current.eurBcv,
            usdtVes:
              (ignoreOverrides || !current.isManualOverride.usdtVes) && data.usdtVes
                ? data.usdtVes
                : current.usdtVes,
            usdSource:
              (ignoreOverrides || !current.isManualOverride.usdBcv) && data.usdSource
                ? data.usdSource
                : current.usdSource,
            eurSource:
              (ignoreOverrides || !current.isManualOverride.eurBcv) && data.eurSource
                ? data.eurSource
                : current.eurSource,
            usdtSource:
              (ignoreOverrides || !current.isManualOverride.usdtVes) && data.usdtSource
                ? data.usdtSource
                : current.usdtSource,
            updatedAt: data.updatedAt || new Date().toISOString(),
            isManualOverride: ignoreOverrides
              ? { usdBcv: false, eurBcv: false, usdtVes: false }
              : current.isManualOverride,
          };
          saveRates(next);
          return next;
        });

        const partial = !data.usdBcv || !data.eurBcv || !data.usdtVes;
        return {
          ok: true,
          message: partial
            ? 'Tasas disponibles actualizadas. Revisa si alguna quedó con valor manual.'
            : 'Tasas actualizadas correctamente.',
        };
      } catch {
        setLiveAvailable(false);
        const msg = 'Sin conexión con las fuentes de tasas. Se mantienen tus tasas guardadas.';
        setLastError(msg);
        return { ok: false, message: msg };
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchFromApi(false, false);
  }, [fetchFromApi]);

  const updateRate = useCallback(
    (key: RateKey, value: number) => {
      if (!Number.isFinite(value) || value <= 0) return;
      const sourceField =
        key === 'usdBcv' ? 'usdSource' : key === 'eurBcv' ? 'eurSource' : 'usdtSource';
      const next: ExchangeRates = {
        ...rates,
        [key]: Number(value.toFixed(4)),
        [sourceField]: 'Ajuste manual',
        updatedAt: new Date().toISOString(),
        isManualOverride: {
          ...rates.isManualOverride,
          [key]: true,
        },
      };
      persistRates(next);
    },
    [persistRates, rates]
  );

  const clearOverrideAndRefresh = useCallback(async () => {
    return fetchFromApi(true, true);
  }, [fetchFromApi]);

  return {
    rates,
    isLoading,
    lastError,
    liveAvailable,
    refreshRates: (force = true) => fetchFromApi(force, false),
    updateRate,
    clearOverrideAndRefresh,
  };
}
