import type { Candle, DataStatus, DxyAnalysis, IndicatorSnapshot } from '../types.ts';

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 10) return null;
  const x = xs.slice(-n);
  const y = ys.slice(-n);
  const meanX = x.reduce((s, v) => s + v, 0) / n;
  const meanY = y.reduce((s, v) => s + v, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return null;
  return num / den;
}

function alignLogReturns(goldCandles: Candle[], dxyCandles: Candle[]): { g: number[]; d: number[] } {
  const dMap = new Map<number, number>();
  for (const c of dxyCandles) {
    dMap.set(c.time, c.close);
  }
  const aligned: { time: number; g: number; d: number }[] = [];
  for (const gc of goldCandles) {
    const dc = dMap.get(gc.time);
    if (dc !== undefined && dc > 0 && gc.close > 0) {
      aligned.push({ time: gc.time, g: gc.close, d: dc });
    }
  }
  // Fallback: align by index if timestamps differ slightly across exchanges (futures vs ICE)
  if (aligned.length < 15) {
    const len = Math.min(goldCandles.length, dxyCandles.length);
    const gs = goldCandles.slice(-len);
    const ds = dxyCandles.slice(-len);
    const gRet: number[] = [];
    const dRet: number[] = [];
    for (let i = 1; i < len; i++) {
      if (gs[i - 1].close > 0 && ds[i - 1].close > 0) {
        gRet.push(Math.log(gs[i].close / gs[i - 1].close));
        dRet.push(Math.log(ds[i].close / ds[i - 1].close));
      }
    }
    return { g: gRet, d: dRet };
  }

  const gRet: number[] = [];
  const dRet: number[] = [];
  for (let i = 1; i < aligned.length; i++) {
    gRet.push(Math.log(aligned[i].g / aligned[i - 1].g));
    dRet.push(Math.log(aligned[i].d / aligned[i - 1].d));
  }
  return { g: gRet, d: dRet };
}

export function analyzeDXY(
  dxyCandles: Candle[],
  dxyIndicators: IndicatorSnapshot,
  goldCandles: Candle[],
  dxyStatus: DataStatus
): DxyAnalysis {
  if (dxyStatus === 'UNAVAILABLE' || dxyCandles.length < 25) {
    return {
      bias: 'DXY_NEUTRAL',
      emaStructure: 'MIXED',
      momentum: 'FLAT',
      change5BarsPct: null,
      change20BarsPct: null,
      rsi14: dxyIndicators.rsi14,
      macdHist: dxyIndicators.macdHist,
      adx14: dxyIndicators.adx14,
      correlation20: null,
      correlation50: null,
      inverseRelationshipState: 'UNKNOWN',
      confirmationForGold: 'NEUTRAL',
      summaryEn: 'Reliable DXY candle data is currently unavailable. Signals cannot rely on DXY confirmation and will default to WAIT.',
      summaryBn: 'নির্ভরযোগ্য DXY ক্যান্ডেল ডেটা এখন পাওয়া যাচ্ছে না। DXY নিশ্চিতকরণ ছাড়া সিগন্যাল WAIT থাকবে।',
      dataStatus: dxyStatus,
    };
  }

  const last = dxyCandles[dxyCandles.length - 1].close;
  const c5 = dxyCandles.length >= 6 ? dxyCandles[dxyCandles.length - 6].close : null;
  const c20 = dxyCandles.length >= 21 ? dxyCandles[dxyCandles.length - 21].close : null;

  const change5BarsPct = c5 && c5 > 0 ? ((last - c5) / c5) * 100 : null;
  const change20BarsPct = c20 && c20 > 0 ? ((last - c20) / c20) * 100 : null;

  let score = 0;
  // EMA structure
  if (dxyIndicators.emaStack === 'BULLISH') score += 2;
  else if (dxyIndicators.emaStack === 'BEARISH') score -= 2;
  else if (dxyIndicators.ema20 !== null && dxyIndicators.ema50 !== null) {
    if (last > dxyIndicators.ema20 && dxyIndicators.ema20 > dxyIndicators.ema50) score += 1;
    else if (last < dxyIndicators.ema20 && dxyIndicators.ema20 < dxyIndicators.ema50) score -= 1;
  }

  // Momentum
  let momentum: DxyAnalysis['momentum'] = 'FLAT';
  if (dxyIndicators.rsi14 !== null && dxyIndicators.macdHist !== null) {
    if (dxyIndicators.rsi14 >= 55 && dxyIndicators.macdHist > 0) {
      momentum = 'RISING';
      score += 1;
    } else if (dxyIndicators.rsi14 <= 45 && dxyIndicators.macdHist < 0) {
      momentum = 'FALLING';
      score -= 1;
    }
  }

  // Recent movement
  if (change5BarsPct !== null) {
    if (change5BarsPct >= 0.15) score += 1;
    else if (change5BarsPct <= -0.15) score -= 1;
  }

  const bias: DxyAnalysis['bias'] =
    score >= 2 ? 'DXY_BULLISH' : score <= -2 ? 'DXY_BEARISH' : 'DXY_NEUTRAL';

  // Rolling return correlation between XAUUSD & DXY
  const { g, d } = alignLogReturns(goldCandles, dxyCandles);
  const correlation20 = pearsonCorrelation(g.slice(-20), d.slice(-20));
  const correlation50 = pearsonCorrelation(g.slice(-50), d.slice(-50));

  const corrRef = correlation20 ?? correlation50;
  let inverseRelationshipState: DxyAnalysis['inverseRelationshipState'] = 'UNKNOWN';
  if (corrRef !== null) {
    if (corrRef <= -0.35) inverseRelationshipState = 'HOLDING';
    else if (corrRef <= 0.1) inverseRelationshipState = 'WEAK';
    else inverseRelationshipState = 'BROKEN';
  }

  let confirmationForGold: DxyAnalysis['confirmationForGold'] = 'NEUTRAL';
  if (bias === 'DXY_BEARISH') confirmationForGold = 'BULLISH_GOLD';
  else if (bias === 'DXY_BULLISH') confirmationForGold = 'BEARISH_GOLD';

  const corrNoteEn =
    inverseRelationshipState === 'HOLDING'
      ? `Inverse correlation is holding (${corrRef?.toFixed(2)}).`
      : inverseRelationshipState === 'BROKEN'
      ? `Warning: XAUUSD/DXY correlation is currently positive (${corrRef?.toFixed(2)}); inverse link is temporarily broken.`
      : inverseRelationshipState === 'WEAK'
      ? `Inverse correlation is weak (${corrRef?.toFixed(2)}); treat DXY filter cautiously.`
      : 'Insufficient overlap to compute correlation.';

  const corrNoteBn =
    inverseRelationshipState === 'HOLDING'
      ? `বিপরীত সম্পর্ক সক্রিয় আছে (${corrRef?.toFixed(2)})।`
      : inverseRelationshipState === 'BROKEN'
      ? `সতর্কতা: XAUUSD/DXY সম্পর্ক বর্তমানে ধনাত্মক (${corrRef?.toFixed(2)}); বিপরীত সম্পর্ক এখন কাজ করছে না।`
      : inverseRelationshipState === 'WEAK'
      ? `বিপরীত সম্পর্ক দুর্বল (${corrRef?.toFixed(2)}); DXY ফিল্টার সতর্কতার সাথে বিবেচনা করুন।`
      : 'কোরিলেশন হিসাব করার জন্য পর্যাপ্ত ডেটা নেই।';

  const summaryEn =
    bias === 'DXY_BULLISH'
      ? `DXY is bullish (EMA: ${dxyIndicators.emaStack.toLowerCase()}, momentum: ${momentum.toLowerCase()}), generally adding bearish pressure to Gold. ${corrNoteEn}`
      : bias === 'DXY_BEARISH'
      ? `DXY is bearish (EMA: ${dxyIndicators.emaStack.toLowerCase()}, momentum: ${momentum.toLowerCase()}), generally supporting upside in Gold. ${corrNoteEn}`
      : `DXY is neutral / consolidating without decisive directional pressure. ${corrNoteEn}`;

  const summaryBn =
    bias === 'DXY_BULLISH'
      ? `DXY বুলিশ (শক্তিশালী ডলার), যা সাধারণত গোল্ডে নিম্নমুখী চাপ তৈরি করে। ${corrNoteBn}`
      : bias === 'DXY_BEARISH'
      ? `DXY বেয়ারিশ (দুর্বল ডলার), যা সাধারণত গোল্ডের ঊর্ধ্বমুখী মুভকে সহায়তা করে। ${corrNoteBn}`
      : `DXY নিউট্রাল অবস্থায় আছে; কোনো স্পষ্ট একমুখী চাপ নেই। ${corrNoteBn}`;

  return {
    bias,
    emaStructure: dxyIndicators.emaStack,
    momentum,
    change5BarsPct,
    change20BarsPct,
    rsi14: dxyIndicators.rsi14,
    macdHist: dxyIndicators.macdHist,
    adx14: dxyIndicators.adx14,
    correlation20,
    correlation50,
    inverseRelationshipState,
    confirmationForGold,
    summaryEn,
    summaryBn,
    dataStatus: dxyStatus,
  };
}
