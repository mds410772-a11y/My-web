import type { Candle, SpotQuote, Timeframe } from '../../shared/types.ts';
import type { OHLCFetchResult } from './types.ts';

const FETCH_TIMEOUT_MS = 7000;
const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];

async function fetchJsonWithTimeout(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GoldAISignal/1.0)',
        Accept: 'application/json',
        ...headers,
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches live spot XAU/USD price from Gold-API (100% free, zero API keys required).
 */
export async function fetchGoldSpotQuote(): Promise<SpotQuote> {
  const nowSec = Math.floor(Date.now() / 1000);
  try {
    const data = (await fetchJsonWithTimeout('https://api.gold-api.com/price/XAU')) as {
      price?: number;
      currency?: string;
      updatedAt?: string;
      updatedAtReadable?: string;
    };
    const price = Number(data?.price);
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Invalid spot price payload');
    }
    const updatedAt = data.updatedAt ? Math.floor(new Date(data.updatedAt).getTime() / 1000) : nowSec;
    return {
      instrument: 'XAU/USD',
      price: Number(price.toFixed(2)),
      currency: data.currency || 'USD',
      providerName: 'Gold-API.com (Free Spot XAU/USD)',
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : nowSec,
      updatedLabel: data.updatedAtReadable || 'just now',
      isAvailable: true,
    };
  } catch (err) {
    return {
      instrument: 'XAU/USD',
      price: 0,
      currency: 'USD',
      providerName: 'Gold-API.com',
      updatedAt: nowSec,
      updatedLabel: 'unavailable',
      isAvailable: false,
      error: err instanceof Error ? err.message : 'Spot feed unreachable',
    };
  }
}

function aggregateTo4H(hourly: Candle[]): Candle[] {
  const buckets = new Map<number, Candle>();
  for (const c of hourly) {
    const bucketTime = Math.floor(c.time / 14400) * 14400;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, {
        time: bucketTime,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
    }
  }
  return [...buckets.values()].sort((a, b) => a.time - b.time);
}

/**
 * Yahoo Finance free public chart endpoint with automatic query1/query2 mirror failover.
 * - For DXY: fetches DX-Y.NYB (genuine ICE US Dollar Index — zero substitution).
 * - For Gold OHLC: fetches GC=F (COMEX Gold Futures) and marks isProxy=true with clear disclosure.
 * - Requires zero API keys.
 */
async function fetchYahooChart(symbol: 'GC=F' | 'DX-Y.NYB', timeframe: Timeframe): Promise<OHLCFetchResult | null> {
  const paramsMap: Record<Timeframe, { interval: string; range: string; aggregate4h?: boolean }> = {
    '5m': { interval: '5m', range: '5d' },
    '15m': { interval: '15m', range: '14d' },
    '1h': { interval: '1h', range: '60d' },
    '4h': { interval: '1h', range: '90d', aggregate4h: true },
    '1d': { interval: '1d', range: '2y' },
  };
  const cfg = paramsMap[timeframe];

  for (const host of YAHOO_HOSTS) {
    try {
      const url = `${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${encodeURIComponent(
        cfg.interval
      )}&range=${encodeURIComponent(cfg.range)}`;

      const data = (await fetchJsonWithTimeout(url)) as {
        chart?: {
          result?: {
            meta?: { previousClose?: number; chartPreviousClose?: number; regularMarketPrice?: number };
            timestamp?: number[];
            indicators?: {
              quote?: {
                open?: (number | null)[];
                high?: (number | null)[];
                low?: (number | null)[];
                close?: (number | null)[];
                volume?: (number | null)[];
              }[];
            };
          }[];
        };
      };

      const result = data?.chart?.result?.[0];
      const ts = result?.timestamp;
      const q = result?.indicators?.quote?.[0];
      if (!result || !Array.isArray(ts) || !q) continue;

      let candles: Candle[] = [];
      for (let i = 0; i < ts.length; i++) {
        const o = q.open?.[i];
        const h = q.high?.[i];
        const l = q.low?.[i];
        const c = q.close?.[i];
        const v = q.volume?.[i];
        if (o == null || h == null || l == null || c == null) continue;
        candles.push({
          time: ts[i],
          open: Number(o),
          high: Number(h),
          low: Number(l),
          close: Number(c),
          volume: v != null ? Number(v) : 0,
        });
      }

      if (cfg.aggregate4h) {
        candles = aggregateTo4H(candles);
      }

      if (candles.length === 0) continue;

      const previousClose =
        result.meta?.previousClose ??
        result.meta?.chartPreviousClose ??
        (candles.length >= 2 ? candles[candles.length - 2].close : null);

      const isGold = symbol === 'GC=F';
      return {
        candles,
        previousClose: previousClose !== null && Number.isFinite(Number(previousClose)) ? Number(previousClose) : null,
        providerName: isGold
          ? 'Yahoo Finance (COMEX Gold Futures OHLC)'
          : 'Yahoo Finance (ICE US Dollar Index)',
        symbolUsed: symbol,
        isProxy: isGold,
        proxyNote: isGold
          ? 'Free OHLC candles use COMEX Gold Futures (GC=F) with zero API keys required. Live spot XAU/USD price comes separately from Gold-API.com and the basis spread is shown explicitly.'
          : undefined,
      };
    } catch {
      // Try next public mirror host before reporting unavailable (WAIT)
    }
  }

  return null;
}

export async function fetchGoldOHLC(timeframe: Timeframe): Promise<OHLCFetchResult | null> {
  return await fetchYahooChart('GC=F', timeframe);
}

export async function fetchDxyOHLC(timeframe: Timeframe): Promise<OHLCFetchResult | null> {
  // Strictly ICE US Dollar Index (DX-Y.NYB) — NEVER substitute another currency pair
  return await fetchYahooChart('DX-Y.NYB', timeframe);
}
