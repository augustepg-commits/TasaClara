import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

interface RateResponsePayload {
  usdBcv: number | null;
  eurBcv: number | null;
  usdtVes: number | null;
  usdtSource: string | null;
  usdSource: string | null;
  eurSource: string | null;
  updatedAt: string;
  live: boolean;
  message?: string;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
let cachedRates: { data: RateResponsePayload; timestamp: number } | null = null;

function isValidPositiveRate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value < 1_000_000;
}

async function fetchJsonWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5000
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.headers || {}),
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchUsdBcv(): Promise<{ rate: number; source: string; date?: string } | null> {
  try {
    const json = (await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/oficial')) as Record<
      string,
      unknown
    >;
    const candidate = Number(json.promedio);
    if (isValidPositiveRate(candidate)) {
      return {
        rate: candidate,
        source: 'BCV (DolarApi)',
        date: typeof json.fechaActualizacion === 'string' ? json.fechaActualizacion : undefined,
      };
    }
  } catch {
    // Fallback below
  }

  try {
    const json = (await fetchJsonWithTimeout('https://pydolarve.org/api/v1/dollar?page=bcv')) as {
      monitors?: { usd?: { price?: number } };
    };
    const candidate = Number(json?.monitors?.usd?.price);
    if (isValidPositiveRate(candidate)) {
      return { rate: candidate, source: 'BCV (pyDolarVE)' };
    }
  } catch {
    // Handled by caller
  }
  return null;
}

async function fetchEurBcv(): Promise<{ rate: number; source: string; date?: string } | null> {
  try {
    const json = (await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/euros/oficial')) as Record<
      string,
      unknown
    >;
    const candidate = Number(json.promedio);
    if (isValidPositiveRate(candidate)) {
      return {
        rate: candidate,
        source: 'BCV EUR (DolarApi)',
        date: typeof json.fechaActualizacion === 'string' ? json.fechaActualizacion : undefined,
      };
    }
  } catch {
    // Fallback below
  }

  try {
    const json = (await fetchJsonWithTimeout('https://pydolarve.org/api/v1/euro?page=bcv')) as {
      monitors?: { eur?: { price?: number } };
    };
    const candidate = Number(json?.monitors?.eur?.price);
    if (isValidPositiveRate(candidate)) {
      return { rate: candidate, source: 'BCV EUR (pyDolarVE)' };
    }
  } catch {
    // Handled by caller
  }
  return null;
}

async function fetchUsdtVes(): Promise<{ rate: number; source: string } | null> {
  try {
    const body = JSON.stringify({
      asset: 'USDT',
      fiat: 'VES',
      tradeType: 'SELL',
      page: 1,
      rows: 10,
      merchantCheck: false,
      payTypes: [],
    });
    const json = (await fetchJsonWithTimeout(
      'https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0',
        },
        body,
      },
      5500
    )) as { data?: Array<{ adv?: { price?: string } }> };

    const prices = (json.data || [])
      .map((item) => Number(item?.adv?.price))
      .filter((n) => isValidPositiveRate(n))
      .sort((a, b) => a - b);

    if (prices.length >= 3) {
      const mid = Math.floor(prices.length / 2);
      const median =
        prices.length % 2 === 0 ? (prices[mid - 1] + prices[mid]) / 2 : prices[mid];
      return { rate: Number(median.toFixed(2)), source: 'Binance P2P (mediana)' };
    }
  } catch {
    // Fallback below
  }

  try {
    const json = (await fetchJsonWithTimeout('https://ve.dolarapi.com/v1/dolares/paralelo')) as Record<
      string,
      unknown
    >;
    const candidate = Number(json.promedio);
    if (isValidPositiveRate(candidate)) {
      return { rate: candidate, source: 'Paralelo ref. (DolarApi)' };
    }
  } catch {
    // Handled by caller
  }
  return null;
}

async function getLatestRates(forceRefresh = false): Promise<RateResponsePayload> {
  const now = Date.now();
  if (!forceRefresh && cachedRates && now - cachedRates.timestamp < CACHE_TTL_MS) {
    return cachedRates.data;
  }

  const [usd, eur, usdt] = await Promise.all([fetchUsdBcv(), fetchEurBcv(), fetchUsdtVes()]);

  const hasAny = Boolean(usd || eur || usdt);
  const payload: RateResponsePayload = {
    usdBcv: usd ? Number(usd.rate.toFixed(2)) : null,
    eurBcv: eur ? Number(eur.rate.toFixed(2)) : null,
    usdtVes: usdt ? Number(usdt.rate.toFixed(2)) : null,
    usdSource: usd?.source ?? null,
    eurSource: eur?.source ?? null,
    usdtSource: usdt?.source ?? null,
    updatedAt: usd?.date ?? eur?.date ?? new Date().toISOString(),
    live: hasAny,
    message: hasAny
      ? undefined
      : 'No se pudo conectar con las fuentes externas en este momento. Puedes ajustar las tasas manualmente.',
  };

  if (hasAny) {
    cachedRates = { data: payload, timestamp: now };
  }
  return payload;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/rates', async (req, res) => {
    try {
      const force = req.query.refresh === '1';
      const data = await getLatestRates(force);
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.json(data);
    } catch {
      res.status(200).json({
        usdBcv: null,
        eurBcv: null,
        usdtVes: null,
        usdSource: null,
        eurSource: null,
        usdtSource: null,
        updatedAt: new Date().toISOString(),
        live: false,
        message: 'Error temporal consultando tasas. Edítalas manualmente.',
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TasaClara server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
