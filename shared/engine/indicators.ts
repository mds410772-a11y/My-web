import type { Candle, IndicatorPoint, IndicatorSeries, IndicatorSnapshot, Timeframe } from '../types.ts';

export function computeEMA(candles: Candle[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length < period || period <= 0) return out;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
  }
  let ema = sum / period;
  out[period - 1] = ema;

  const k = 2 / (period + 1);
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function computeRSI(candles: Candle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;

  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function computeMACD(
  candles: Candle[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): { macd: (number | null)[]; signal: (number | null)[]; hist: (number | null)[] } {
  const n = candles.length;
  const macd: (number | null)[] = new Array(n).fill(null);
  const signal: (number | null)[] = new Array(n).fill(null);
  const hist: (number | null)[] = new Array(n).fill(null);

  const emaFast = computeEMA(candles, fast);
  const emaSlow = computeEMA(candles, slow);

  const macdValues: number[] = [];
  const macdIndices: number[] = [];
  for (let i = 0; i < n; i++) {
    if (emaFast[i] !== null && emaSlow[i] !== null) {
      const val = emaFast[i]! - emaSlow[i]!;
      macd[i] = val;
      macdValues.push(val);
      macdIndices.push(i);
    }
  }

  if (macdValues.length < signalPeriod) {
    return { macd, signal, hist };
  }

  let sum = 0;
  for (let i = 0; i < signalPeriod; i++) sum += macdValues[i];
  let sig = sum / signalPeriod;
  const k = 2 / (signalPeriod + 1);

  const firstIdx = macdIndices[signalPeriod - 1];
  signal[firstIdx] = sig;
  hist[firstIdx] = macdValues[signalPeriod - 1] - sig;

  for (let i = signalPeriod; i < macdValues.length; i++) {
    sig = macdValues[i] * k + sig * (1 - k);
    const idx = macdIndices[i];
    signal[idx] = sig;
    hist[idx] = macdValues[i] - sig;
  }

  return { macd, signal, hist };
}

export function computeATR(candles: Candle[], period = 14): (number | null)[] {
  const n = candles.length;
  const out: (number | null)[] = new Array(n).fill(null);
  if (n <= period) return out;

  const tr: number[] = new Array(n).fill(0);
  tr[0] = candles[0].high - candles[0].low;
  for (let i = 1; i < n; i++) {
    const hl = candles[i].high - candles[i].low;
    const hc = Math.abs(candles[i].high - candles[i - 1].close);
    const lc = Math.abs(candles[i].low - candles[i - 1].close);
    tr[i] = Math.max(hl, hc, lc);
  }

  let sum = 0;
  for (let i = 1; i <= period; i++) sum += tr[i];
  let atr = sum / period;
  out[period] = atr;

  for (let i = period + 1; i < n; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

export function computeADX(
  candles: Candle[],
  period = 14
): { adx: (number | null)[]; plusDI: (number | null)[]; minusDI: (number | null)[] } {
  const n = candles.length;
  const adx: (number | null)[] = new Array(n).fill(null);
  const plusDI: (number | null)[] = new Array(n).fill(null);
  const minusDI: (number | null)[] = new Array(n).fill(null);
  if (n <= period * 2) return { adx, plusDI, minusDI };

  const tr: number[] = new Array(n).fill(0);
  const dmPlus: number[] = new Array(n).fill(0);
  const dmMinus: number[] = new Array(n).fill(0);

  for (let i = 1; i < n; i++) {
    const upMove = candles[i].high - candles[i - 1].high;
    const downMove = candles[i - 1].low - candles[i].low;
    dmPlus[i] = upMove > downMove && upMove > 0 ? upMove : 0;
    dmMinus[i] = downMove > upMove && downMove > 0 ? downMove : 0;
    tr[i] = Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close)
    );
  }

  let smoothTR = 0;
  let smoothPlus = 0;
  let smoothMinus = 0;
  for (let i = 1; i <= period; i++) {
    smoothTR += tr[i];
    smoothPlus += dmPlus[i];
    smoothMinus += dmMinus[i];
  }

  const dxValues: { idx: number; dx: number }[] = [];
  for (let i = period; i < n; i++) {
    if (i > period) {
      smoothTR = smoothTR - smoothTR / period + tr[i];
      smoothPlus = smoothPlus - smoothPlus / period + dmPlus[i];
      smoothMinus = smoothMinus - smoothMinus / period + dmMinus[i];
    }
    const pdi = smoothTR === 0 ? 0 : (100 * smoothPlus) / smoothTR;
    const mdi = smoothTR === 0 ? 0 : (100 * smoothMinus) / smoothTR;
    plusDI[i] = pdi;
    minusDI[i] = mdi;
    const denom = pdi + mdi;
    const dx = denom === 0 ? 0 : (100 * Math.abs(pdi - mdi)) / denom;
    dxValues.push({ idx: i, dx });
  }

  if (dxValues.length >= period) {
    let sumDX = 0;
    for (let i = 0; i < period; i++) sumDX += dxValues[i].dx;
    let curADX = sumDX / period;
    adx[dxValues[period - 1].idx] = curADX;
    for (let i = period; i < dxValues.length; i++) {
      curADX = (curADX * (period - 1) + dxValues[i].dx) / period;
      adx[dxValues[i].idx] = curADX;
    }
  }

  return { adx, plusDI, minusDI };
}

export function computeVWAP(candles: Candle[], timeframe: Timeframe): { values: (number | null)[]; label: string } {
  const n = candles.length;
  const values: (number | null)[] = new Array(n).fill(null);
  if (n === 0) return { values, label: 'Session VWAP' };

  const hasMeaningfulVolume = candles.some((c) => c.volume > 0);
  if (timeframe === '1d') {
    // Rolling 20-day anchor for daily chart
    const win = 20;
    for (let i = 0; i < n; i++) {
      const start = Math.max(0, i - win + 1);
      let pv = 0;
      let vol = 0;
      for (let j = start; j <= i; j++) {
        const tp = (candles[j].high + candles[j].low + candles[j].close) / 3;
        const w = hasMeaningfulVolume ? Math.max(candles[j].volume, 1) : 1;
        pv += tp * w;
        vol += w;
      }
      values[i] = vol > 0 ? pv / vol : candles[i].close;
    }
    return {
      values,
      label: hasMeaningfulVolume ? 'Rolling 20D VWAP' : 'Rolling 20D TWAP (no vol)',
    };
  }

  // UTC day session-anchored VWAP for intraday timeframes
  let currentDay = '';
  let cumPV = 0;
  let cumVol = 0;
  for (let i = 0; i < n; i++) {
    const dayKey = new Date(candles[i].time * 1000).toISOString().slice(0, 10);
    if (dayKey !== currentDay) {
      currentDay = dayKey;
      cumPV = 0;
      cumVol = 0;
    }
    const tp = (candles[i].high + candles[i].low + candles[i].close) / 3;
    const w = hasMeaningfulVolume ? Math.max(candles[i].volume, 1) : 1;
    cumPV += tp * w;
    cumVol += w;
    values[i] = cumVol > 0 ? cumPV / cumVol : candles[i].close;
  }

  return {
    values,
    label: hasMeaningfulVolume ? 'UTC Session VWAP' : 'UTC Session TWAP (no vol)',
  };
}

function toPoints(candles: Candle[], arr: (number | null)[]): IndicatorPoint[] {
  const pts: IndicatorPoint[] = [];
  for (let i = 0; i < candles.length; i++) {
    const v = arr[i];
    if (v !== null && Number.isFinite(v)) {
      pts.push({ time: candles[i].time, value: Number(v.toFixed(4)) });
    }
  }
  return pts;
}

export function analyzeIndicators(
  candles: Candle[],
  timeframe: Timeframe
): { snapshot: IndicatorSnapshot; series: IndicatorSeries } {
  const ema20Arr = computeEMA(candles, 20);
  const ema50Arr = computeEMA(candles, 50);
  const ema100Arr = computeEMA(candles, 100);
  const ema200Arr = computeEMA(candles, 200);
  const rsiArr = computeRSI(candles, 14);
  const macdObj = computeMACD(candles, 12, 26, 9);
  const adxObj = computeADX(candles, 14);
  const atrArr = computeATR(candles, 14);
  const vwapObj = computeVWAP(candles, timeframe);

  const last = candles.length - 1;
  const lastClose = last >= 0 ? candles[last].close : null;
  const ema20 = last >= 0 ? ema20Arr[last] : null;
  const ema50 = last >= 0 ? ema50Arr[last] : null;
  const ema100 = last >= 0 ? ema100Arr[last] : null;
  const ema200 = last >= 0 ? ema200Arr[last] : null;
  const atr14 = last >= 0 ? atrArr[last] : null;
  const atrPct = atr14 !== null && lastClose && lastClose > 0 ? (atr14 / lastClose) * 100 : null;

  // ATR percentile over recent 100 completed candles
  let volatilityPercentile: number | null = null;
  let volatilityRegime: IndicatorSnapshot['volatilityRegime'] = 'NORMAL';
  if (atrPct !== null) {
    const sample: number[] = [];
    const start = Math.max(0, candles.length - 100);
    for (let i = start; i < candles.length; i++) {
      if (atrArr[i] !== null && candles[i].close > 0) {
        sample.push((atrArr[i]! / candles[i].close) * 100);
      }
    }
    if (sample.length >= 15) {
      const below = sample.filter((x) => x <= atrPct).length;
      volatilityPercentile = Math.round((below / sample.length) * 100);
      if (volatilityPercentile >= 95) volatilityRegime = 'EXTREME';
      else if (volatilityPercentile >= 75) volatilityRegime = 'HIGH';
      else if (volatilityPercentile <= 25) volatilityRegime = 'LOW';
      else volatilityRegime = 'NORMAL';
    }
  }

  let emaStack: IndicatorSnapshot['emaStack'] = 'MIXED';
  if (ema20 !== null && ema50 !== null && ema100 !== null) {
    if (ema200 !== null) {
      if (ema20 > ema50 && ema50 > ema100 && ema100 > ema200) emaStack = 'BULLISH';
      else if (ema20 < ema50 && ema50 < ema100 && ema100 < ema200) emaStack = 'BEARISH';
    } else {
      if (ema20 > ema50 && ema50 > ema100) emaStack = 'BULLISH';
      else if (ema20 < ema50 && ema50 < ema100) emaStack = 'BEARISH';
    }
  }

  return {
    snapshot: {
      ema20,
      ema50,
      ema100,
      ema200,
      rsi14: last >= 0 ? rsiArr[last] : null,
      macd: last >= 0 ? macdObj.macd[last] : null,
      macdSignal: last >= 0 ? macdObj.signal[last] : null,
      macdHist: last >= 0 ? macdObj.hist[last] : null,
      adx14: last >= 0 ? adxObj.adx[last] : null,
      plusDI: last >= 0 ? adxObj.plusDI[last] : null,
      minusDI: last >= 0 ? adxObj.minusDI[last] : null,
      atr14,
      atrPct,
      vwap: last >= 0 ? vwapObj.values[last] : null,
      vwapLabel: vwapObj.label,
      volatilityRegime,
      volatilityPercentile,
      emaStack,
    },
    series: {
      ema20: toPoints(candles, ema20Arr),
      ema50: toPoints(candles, ema50Arr),
      ema100: toPoints(candles, ema100Arr),
      ema200: toPoints(candles, ema200Arr),
      vwap: toPoints(candles, vwapObj.values),
      rsi14: toPoints(candles, rsiArr),
      macd: toPoints(candles, macdObj.macd),
      macdSignal: toPoints(candles, macdObj.signal),
      macdHist: toPoints(candles, macdObj.hist),
    },
  };
}
