import fs from 'fs';
import path from 'path';

function isValidRate(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1_000_000;
}

async function fetchJson(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { Accept: 'application/json', ...(options.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getUsdAndEur() {
  let usdBcv = null;
  let eurBcv = null;
  let usdSource = null;
  let eurSource = null;
  let updatedAt = null;

  try {
    const [u, e] = await Promise.all([
      fetchJson('https://ve.dolarapi.com/v1/dolares/oficial'),
      fetchJson('https://ve.dolarapi.com/v1/euros/oficial'),
    ]);
    const uv = Number(u?.promedio);
    const ev = Number(e?.promedio);
    if (isValidRate(uv)) {
      usdBcv = Number(uv.toFixed(4));
      usdSource = 'BCV (DolarApi)';
      updatedAt = u?.fechaActualizacion || updatedAt;
    }
    if (isValidRate(ev)) {
      eurBcv = Number(ev.toFixed(4));
      eurSource = 'BCV EUR (DolarApi)';
      updatedAt = updatedAt || e?.fechaActualizacion;
    }
  } catch (err) {
    console.warn('DolarApi USD/EUR fallback:', err.message);
  }

  if (!usdBcv || !eurBcv) {
    try {
      const ch = await fetchJson('https://chitty400.github.io/chitty-bcv-api/latest.json');
      const uv = Number(ch?.tasas?.usd ?? ch?.tasa_bcv);
      const ev = Number(ch?.tasas?.eur);
      if (!usdBcv && isValidRate(uv)) {
        usdBcv = Number(uv.toFixed(4));
        usdSource = 'BCV (chitty-bcv-api)';
        updatedAt = updatedAt || ch?.updated_at;
      }
      if (!eurBcv && isValidRate(ev)) {
        eurBcv = Number(ev.toFixed(4));
        eurSource = 'BCV EUR (chitty-bcv-api)';
      }
    } catch (err) {
      console.warn('chitty-bcv-api fallback:', err.message);
    }
  }

  return { usdBcv, eurBcv, usdSource, eurSource, updatedAt };
}

async function getUsdt() {
  try {
    const j = await fetchJson('https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0',
      },
      body: JSON.stringify({
        asset: 'USDT',
        fiat: 'VES',
        tradeType: 'SELL',
        page: 1,
        rows: 10,
        merchantCheck: false,
        payTypes: [],
      }),
    });
    const prices = (j?.data || [])
      .map((item) => Number(item?.adv?.price))
      .filter((n) => isValidRate(n))
      .sort((a, b) => a - b);
    if (prices.length >= 3) {
      const mid = Math.floor(prices.length / 2);
      const median = prices.length % 2 === 0 ? (prices[mid - 1] + prices[mid]) / 2 : prices[mid];
      return { usdtVes: Number(median.toFixed(4)), usdtSource: 'Binance P2P (mediana)' };
    }
  } catch (err) {
    console.warn('Binance P2P fallback:', err.message);
  }

  try {
    const p = await fetchJson('https://ve.dolarapi.com/v1/dolares/paralelo');
    const pv = Number(p?.promedio);
    if (isValidRate(pv)) {
      return { usdtVes: Number(pv.toFixed(4)), usdtSource: 'Paralelo ref. (DolarApi)' };
    }
  } catch (err) {
    console.warn('DolarApi paralelo fallback:', err.message);
  }

  return { usdtVes: null, usdtSource: null };
}

async function main() {
  const outPath = path.resolve(process.cwd(), 'public/rates.json');
  let existing = {};
  try {
    existing = JSON.parse(fs.readFileSync(outPath, 'utf8'));
  } catch {
    existing = {};
  }

  const [official, usdt] = await Promise.all([getUsdAndEur(), getUsdt()]);

  const next = {
    usdBcv: official.usdBcv ?? existing.usdBcv ?? null,
    eurBcv: official.eurBcv ?? existing.eurBcv ?? null,
    usdtVes: usdt.usdtVes ?? existing.usdtVes ?? null,
    usdSource: official.usdSource ?? existing.usdSource ?? null,
    eurSource: official.eurSource ?? existing.eurSource ?? null,
    usdtSource: usdt.usdtSource ?? existing.usdtSource ?? null,
    updatedAt: official.updatedAt || new Date().toISOString(),
    live: Boolean(
      (official.usdBcv ?? existing.usdBcv) ||
        (official.eurBcv ?? existing.eurBcv) ||
        (usdt.usdtVes ?? existing.usdtVes)
    ),
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  console.log('Updated public/rates.json:', next);
}

main().catch((err) => {
  console.warn('Could not refresh public/rates.json, keeping existing file:', err.message);
});
