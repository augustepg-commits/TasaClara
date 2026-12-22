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

async function fetchPublicJson(url: string, timeoutMs = 8500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('json')) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1_000_000;
}

function isStaticGitHubHost(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.endsWith('github.io');
}

async function fetchPublicRatesFallback(): Promise<ApiRatesResponse | null> {
  // Query DolarApi, GitHub-hosted BCV JSON, and our own deployed ./rates.json snapshot in parallel
  const [usdRaw, eurRaw, parRaw, chittyRaw, localRaw] = await Promise.all([
    fetchPublicJson('https://ve.dolarapi.com/v1/dolares/oficial'),
    fetchPublicJson('https://ve.dolarapi.com/v1/euros/oficial'),
    fetchPublicJson('https://ve.dolarapi.com/v1/dolares/paralelo'),
    fetchPublicJson('https://chitty400.github.io/chitty-bcv-api/latest.json'),
    fetchPublicJson('./rates.json'),
  ]);

  const usdJson = usdRaw as Record<string, unknown> | null;
  const eurJson = eurRaw as Record<string, unknown> | null;
  const parJson = parRaw as Record<string, unknown> | null;
  const chittyJson = chittyRaw as {
    tasa_bcv?: number;
    tasas?: { usd?: number; eur?: number };
    updated_at?: string;
  } | null;
  const localJson = localRaw as Partial<ApiRatesResponse> | null;

  const usdFromDolarApi = Number(usdJson?.promedio);
  const eurFromDolarApi = Number(eurJson?.promedio);
  const parFromDolarApi = Number(parJson?.promedio);

  const usdFromChitty = Number(chittyJson?.tasas?.usd ?? chittyJson?.tasa_bcv);
  const eurFromChitty = Number(chittyJson?.tasas?.eur);

  const usdFromLocal = Number(localJson?.usdBcv);
  const eurFromLocal = Number(localJson?.eurBcv);
  const usdtFromLocal = Number(localJson?.usdtVes);

  let usdBcv: number | null = null;
  let usdSource: string | null = null;
  if (isPositiveNumber(usdFromDolarApi)) {
    usdBcv = Number(usdFromDolarApi.toFixed(2));
    usdSource = 'BCV (DolarApi)';
  } else if (isPositiveNumber(usdFromChitty)) {
    usdBcv = Number(usdFromChitty.toFixed(2));
    usdSource = 'BCV (chitty-bcv-api)';
  } else if (isPositiveNumber(usdFromLocal)) {
    usdBcv = Number(usdFromLocal.toFixed(2));
    usdSource = localJson?.usdSource || 'BCV (respaldo local)';
  }

  let eurBcv: number | null = null;
  let eurSource: string | null = null;
  if (isPositiveNumber(eurFromDolarApi)) {
    eurBcv = Number(eurFromDolarApi.toFixed(2));
    eurSource = 'BCV EUR (DolarApi)';
  } else if (isPositiveNumber(eurFromChitty)) {
    eurBcv = Number(eurFromChitty.toFixed(2));
    eurSource = 'BCV EUR (chitty-bcv-api)';
  } else if (isPositiveNumber(eurFromLocal)) {
    eurBcv = Number(eurFromLocal.toFixed(2));
    eurSource = localJson?.eurSource || 'BCV EUR (respaldo local)';
  }

  let usdtVes: number | null = null;
  let usdtSource: string | null = null;
  if (isPositiveNumber(usdtFromLocal) && localJson?.usdtSource?.toLowerCase().includes('binance')) {
    // Prefer fresh Binance P2P median snapshot from GitHub Actions when available
    usdtVes = Number(usdtFromLocal.toFixed(2));
    usdtSource = localJson.usdtSource;
  } else if (isPositiveNumber(parFromDolarApi)) {
    usdtVes = Number(parFromDolarApi.toFixed(2));
    usdtSource = 'Paralelo ref. (DolarApi)';
  } else if (isPositiveNumber(usdtFromLocal)) {
    usdtVes = Number(usdtFromLocal.toFixed(2));
    usdtSource = localJson?.usdtSource || 'USDT ref. (respaldo local)';
  }

  if (!usdBcv && !eurBcv && !usdtVes) {
    return null;
  }

  return {
    usdBcv,
    eurBcv,
    usdtVes,
    usdSource,
    eurSource,
    usdtSource,
    updatedAt:
      (typeof usdJson?.fechaActualizacion === 'string' && usdJson.fechaActualizacion) ||
      (typeof chittyJson?.updated_at === 'string' && chittyJson.updated_at) ||
      (typeof eurJson?.fechaActualizacion === 'string' && eurJson.fechaActualizacion) ||
      (typeof localJson?.updatedAt === 'string' && localJson.updatedAt) ||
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

        if (!isStaticGitHubHost()) {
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
        }

        // Static hosts like GitHub Pages have no Express /api/rates backend — use multi-source CORS cascade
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
        [key]: Number(value.toFixed(2)),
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
