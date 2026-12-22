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

async function fetchPublicJson(url: string, timeoutMs = 5000): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1_000_000;
}

async function fetchPublicRatesFallback(): Promise<ApiRatesResponse | null> {
  const [usdJson, eurJson, parJson] = await Promise.all([
    fetchPublicJson('https://ve.dolarapi.com/v1/dolares/oficial'),
    fetchPublicJson('https://ve.dolarapi.com/v1/euros/oficial'),
    fetchPublicJson('https://ve.dolarapi.com/v1/dolares/paralelo'),
  ]);

  const usdVal = Number(usdJson?.promedio);
  const eurVal = Number(eurJson?.promedio);
  const parVal = Number(parJson?.promedio);

  const usdBcv = isPositiveNumber(usdVal) ? Number(usdVal.toFixed(4)) : null;
  const eurBcv = isPositiveNumber(eurVal) ? Number(eurVal.toFixed(4)) : null;
  const usdtVes = isPositiveNumber(parVal) ? Number(parVal.toFixed(4)) : null;

  if (!usdBcv && !eurBcv && !usdtVes) {
    return null;
  }

  return {
    usdBcv,
    eurBcv,
    usdtVes,
    usdSource: usdBcv ? 'BCV (DolarApi)' : null,
    eurSource: eurBcv ? 'BCV EUR (DolarApi)' : null,
    usdtSource: usdtVes ? 'Paralelo ref. (DolarApi)' : null,
    updatedAt:
      (typeof usdJson?.fechaActualizacion === 'string' && usdJson.fechaActualizacion) ||
      (typeof eurJson?.fechaActualizacion === 'string' && eurJson.fechaActualizacion) ||
      new Date().toISOString(),
    live: true,
  };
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
        let data: ApiRatesResponse | null = null;

        try {
          const res = await fetch(`./api/rates${force ? '?refresh=1' : ''}`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            data = (await res.json()) as ApiRatesResponse;
          }
        } catch {
          data = null;
        }

        // Static hosts like GitHub Pages have no Express /api/rates backend — fallback directly
        if (!data || !data.live) {
          const fallback = await fetchPublicRatesFallback();
          if (fallback) {
            data = fallback;
          }
        }

        if (!data || !data.live) {
          setLiveAvailable(false);
          const msg =
            data?.message ||
            'Fuentes en línea no disponibles. Puedes ajustar las tasas manualmente.';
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
