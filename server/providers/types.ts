import type { Candle, DataQualityReport, DataStatus, InstrumentSeries, SpotQuote, Timeframe } from '../../shared/types.ts';

export interface OHLCFetchResult {
  candles: Candle[];
  previousClose: number | null;
  providerName: string;
  symbolUsed: string;
  isProxy: boolean;
  proxyNote?: string;
}

export interface MarketDataProvider {
  id: string;
  name: string;
  fetchSpotGold?(): Promise<SpotQuote>;
  fetchOHLC(instrument: 'XAUUSD' | 'DXY', timeframe: Timeframe): Promise<OHLCFetchResult | null>;
}

const STALE_THRESHOLDS_SEC: Record<Timeframe, number> = {
  '5m': 15 * 60,
  '15m': 40 * 60,
  '1h': 110 * 60,
  '4h': 6 * 3600,
  '1d': 78 * 3600, // accounts for weekends
};

const DELAY_THRESHOLDS_SEC: Record<Timeframe, number> = {
  '5m': 8 * 60,
  '15m': 20 * 60,
  '1h': 65 * 60,
  '4h': 4.5 * 3600,
  '1d': 36 * 3600,
};

const BAR_SECONDS: Record<Timeframe, number> = {
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14400,
  '1d': 86400,
};

function isWeekendUTC(tsSec: number): boolean {
  const d = new Date(tsSec * 1000);
  const day = d.getUTCDay();
  const hr = d.getUTCHours();
  // Metals & ICE DXY typically closed Fri ~22:00 UTC to Sun ~22:00 UTC
  if (day === 6) return true;
  if (day === 5 && hr >= 22) return true;
  if (day === 0 && hr < 22) return true;
  return false;
}

export function cleanAndValidateSeries(params: {
  instrument: 'XAUUSD' | 'DXY';
  timeframe: Timeframe;
  raw: OHLCFetchResult | null;
  spotQuote?: SpotQuote | null;
  nowSec: number;
}): InstrumentSeries {
  const { instrument, timeframe, raw, spotQuote, nowSec } = params;

  if (!raw || raw.candles.length === 0) {
    return {
      instrument,
      timeframe,
      candles: [],
      completedCandles: [],
      livePrice: spotQuote?.isAvailable ? spotQuote.price : null,
      previousClose: null,
      changeAbs: null,
      changePct: null,
      basisDiff: null,
      quality: {
        status: 'UNAVAILABLE',
        providerName: raw?.providerName ?? 'None reachable',
        requestedInstrument: instrument,
        symbolUsed: raw?.symbolUsed ?? '—',
        isProxy: false,
        lastCandleTime: null,
        fetchedAt: nowSec,
        delaySeconds: null,
        totalCandles: 0,
        completedCandles: 0,
        invalidCandlesDropped: 0,
        duplicateCandlesDropped: 0,
        issues: [`No valid ${instrument} OHLC data could be fetched from configured providers.`],
        issuesBn: [`${instrument} এর কোনো বৈধ OHLC ডেটা পাওয়া যায়নি।`],
      },
    };
  }

  // Deduplicate & sanitize OHLC integrity
  let invalidDropped = 0;
  let dupDropped = 0;
  const seen = new Map<number, Candle>();

  for (const c of raw.candles) {
    if (
      !Number.isFinite(c.time) ||
      !Number.isFinite(c.open) ||
      !Number.isFinite(c.high) ||
      !Number.isFinite(c.low) ||
      !Number.isFinite(c.close) ||
      c.open <= 0 ||
      c.high <= 0 ||
      c.low <= 0 ||
      c.close <= 0 ||
      c.high < c.low ||
      c.high < Math.max(c.open, c.close) - 0.01 ||
      c.low > Math.min(c.open, c.close) + 0.01
    ) {
      invalidDropped++;
      continue;
    }
    if (seen.has(c.time)) {
      dupDropped++;
    }
    seen.set(c.time, {
      time: Math.floor(c.time),
      open: c.open,
      high: Math.max(c.high, c.open, c.close),
      low: Math.min(c.low, c.open, c.close),
      close: c.close,
      volume: Number.isFinite(c.volume) && c.volume >= 0 ? c.volume : 0,
    });
  }

  const candles = [...seen.values()].sort((a, b) => a.time - b.time);
  const barSec = BAR_SECONDS[timeframe];

  // Exclude currently forming candle so signal engine ONLY reads completed candles
  const lastRaw = candles[candles.length - 1];
  const isLastBarForming = lastRaw ? nowSec - lastRaw.time < barSec : false;
  const completedCandles = isLastBarForming && candles.length > 1 ? candles.slice(0, -1) : candles;

  const lastCandleTime = lastRaw?.time ?? null;
  const delaySeconds = lastCandleTime ? Math.max(0, nowSec - lastCandleTime) : null;

  const issues: string[] = [];
  const issuesBn: string[] = [];
  let status: DataStatus = 'LIVE';

  if (completedCandles.length < 30) {
    status = 'UNAVAILABLE';
    issues.push(`Insufficient history: only ${completedCandles.length} completed candles.`);
    issuesBn.push(`পর্যাপ্ত ডেটা নেই: মাত্র ${completedCandles.length}টি সম্পূর্ণ ক্যান্ডেল।`);
  } else if (delaySeconds !== null) {
    const weekend = isWeekendUTC(nowSec);
    if (weekend && delaySeconds <= 72 * 3600) {
      status = 'DELAYED';
      issues.push('Global metals/FX market is in weekend close; displaying last completed Friday session.');
      issuesBn.push('সপ্তাহান্তে মার্কেট বন্ধ আছে; শুক্রবারের সর্বশেষ সম্পূর্ণ সেশন দেখানো হচ্ছে।');
    } else if (delaySeconds > STALE_THRESHOLDS_SEC[timeframe]) {
      status = 'STALE';
      issues.push(`Data feed lag (${Math.round(delaySeconds / 60)}m) exceeds ${timeframe} freshness limit.`);
      issuesBn.push(`ডেটা ${Math.round(delaySeconds / 60)} মিনিট পুরানো; সিগন্যাল WAIT রাখা হয়েছে।`);
    } else if (delaySeconds > DELAY_THRESHOLDS_SEC[timeframe]) {
      status = 'DELAYED';
      issues.push(`Minor feed delay (${Math.round(delaySeconds / 60)}m) — free public feed latency.`);
      issuesBn.push(`ফ্রি ডেটা ফিডে সামান্য বিলম্ব (${Math.round(delaySeconds / 60)} মিনিট)।`);
    }
  }

  if (raw.isProxy && raw.proxyNote) {
    issues.push(raw.proxyNote);
    issuesBn.push(`ফ্রি OHLC ক্যান্ডেল সোর্স: ${raw.symbolUsed} (লাইভ স্পট দামের সাথে বেসিস পার্থক্য প্রদর্শিত)।`);
  }
  if (invalidDropped > 0) {
    issues.push(`Dropped ${invalidDropped} malformed candle(s) during validation.`);
    issuesBn.push(`ভ্যালিডেশনে ${invalidDropped}টি ত্রুটিপূর্ণ ক্যান্ডেল বাদ দেওয়া হয়েছে।`);
  }

  const lastFuturesPrice = lastRaw?.close ?? null;
  const spotAvailable = instrument === 'XAUUSD' && spotQuote?.isAvailable && spotQuote.price > 0;
  const livePrice = spotAvailable ? spotQuote!.price : lastFuturesPrice;
  const basisDiff =
    spotAvailable && lastFuturesPrice !== null ? Number((spotQuote!.price - lastFuturesPrice).toFixed(2)) : null;

  const prevClose = raw.previousClose ?? (completedCandles.length >= 2 ? completedCandles[completedCandles.length - 2].close : null);
  const changeAbs = livePrice !== null && prevClose !== null ? Number((livePrice - prevClose).toFixed(3)) : null;
  const changePct = changeAbs !== null && prevClose && prevClose > 0 ? Number(((changeAbs / prevClose) * 100).toFixed(3)) : null;

  const quality: DataQualityReport = {
    status,
    providerName: raw.providerName,
    requestedInstrument: instrument,
    symbolUsed: raw.symbolUsed,
    isProxy: raw.isProxy,
    proxyNote: raw.proxyNote,
    lastCandleTime,
    fetchedAt: nowSec,
    delaySeconds,
    totalCandles: candles.length,
    completedCandles: completedCandles.length,
    invalidCandlesDropped: invalidDropped,
    duplicateCandlesDropped: dupDropped,
    issues,
    issuesBn,
  };

  return {
    instrument,
    timeframe,
    candles,
    completedCandles,
    livePrice,
    previousClose: prevClose,
    changeAbs,
    changePct,
    basisDiff,
    quality,
  };
}
