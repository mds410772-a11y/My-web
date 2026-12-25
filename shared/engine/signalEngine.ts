import type {
  Candle,
  DataQualityReport,
  DxyAnalysis,
  DxyConfirmation,
  EconomicEvent,
  IndicatorSnapshot,
  SignalAction,
  SignalFactor,
  StructureAnalysis,
  Timeframe,
  TimeframeSummary,
  TradeSignal,
} from '../types.ts';
import { analyzeIndicators } from './indicators.ts';
import { analyzeStructure } from './structure.ts';

export function summarizeTimeframe(
  timeframe: Timeframe,
  completedCandles: Candle[],
  quality: DataQualityReport
): TimeframeSummary {
  if (quality.status === 'UNAVAILABLE' || completedCandles.length < 35) {
    return {
      timeframe,
      trend: 'RANGING',
      emaStack: 'MIXED',
      rsi14: null,
      adx14: null,
      macdHist: null,
      lastClose: null,
      structure: 'RANGING',
      bias: 'WAIT',
      dataStatus: quality.status,
      lastCandleTime: quality.lastCandleTime,
    };
  }

  const { snapshot } = analyzeIndicators(completedCandles, timeframe);
  const structure = analyzeStructure(completedCandles);
  const lastClose = completedCandles[completedCandles.length - 1].close;

  let pts = 0;
  if (snapshot.emaStack === 'BULLISH') pts += 2;
  else if (snapshot.emaStack === 'BEARISH') pts -= 2;
  else if (snapshot.ema20 !== null && snapshot.ema50 !== null) {
    if (lastClose > snapshot.ema20 && snapshot.ema20 > snapshot.ema50) pts += 1;
    else if (lastClose < snapshot.ema20 && snapshot.ema20 < snapshot.ema50) pts -= 1;
  }

  if (snapshot.rsi14 !== null) {
    if (snapshot.rsi14 >= 55 && snapshot.rsi14 <= 72) pts += 1;
    else if (snapshot.rsi14 <= 45 && snapshot.rsi14 >= 28) pts -= 1;
  }

  if (snapshot.macdHist !== null) {
    if (snapshot.macdHist > 0) pts += 1;
    else if (snapshot.macdHist < 0) pts -= 1;
  }

  if (structure.marketStructure === 'UPTREND') pts += 1;
  else if (structure.marketStructure === 'DOWNTREND') pts -= 1;

  const trend: TimeframeSummary['trend'] =
    pts >= 2 ? 'BULLISH' : pts <= -2 ? 'BEARISH' : 'RANGING';

  const bias: SignalAction =
    pts >= 5 ? 'STRONG BUY' : pts >= 2 ? 'BUY' : pts <= -5 ? 'STRONG SELL' : pts <= -2 ? 'SELL' : 'WAIT';

  return {
    timeframe,
    trend,
    emaStack: snapshot.emaStack,
    rsi14: snapshot.rsi14,
    adx14: snapshot.adx14,
    macdHist: snapshot.macdHist,
    lastClose,
    structure: structure.marketStructure,
    bias,
    dataStatus: quality.status,
    lastCandleTime: quality.lastCandleTime,
  };
}

export function generateTradeSignal(params: {
  timeframe: Timeframe;
  completedCandles: Candle[];
  goldQuality: DataQualityReport;
  dxyQuality: DataQualityReport;
  goldIndicators: IndicatorSnapshot;
  structure: StructureAnalysis;
  dxyAnalysis: DxyAnalysis;
  mtf: TimeframeSummary[];
  activeNewsLockout: EconomicEvent | null;
  liveSpotPrice: number | null;
  basisDiff: number | null;
}): TradeSignal {
  const {
    timeframe,
    completedCandles,
    goldQuality,
    dxyQuality,
    goldIndicators,
    structure,
    dxyAnalysis,
    mtf,
    activeNewsLockout,
    liveSpotPrice,
    basisDiff,
  } = params;

  const generatedAt = Math.floor(Date.now() / 1000);
  const lastCandle = completedCandles.length ? completedCandles[completedCandles.length - 1] : null;
  const priceSourceLabel = goldQuality.isProxy
    ? `${goldQuality.symbolUsed} OHLC (${liveSpotPrice ? 'Spot Basis Adjusted' : 'Futures Reference'})`
    : `${goldQuality.symbolUsed}`;

  const blockersEn: string[] = [];
  const blockersBn: string[] = [];

  if (goldQuality.status === 'UNAVAILABLE' || completedCandles.length < 50) {
    blockersEn.push('Gold OHLC data is unavailable or has fewer than 50 completed candles.');
    blockersBn.push('গোল্ডের সম্পূর্ণ OHLC ডেটা পাওয়া যায়নি বা ৫০টির কম ক্যান্ডেল আছে।');
  } else if (goldQuality.status === 'STALE') {
    blockersEn.push(`Gold market data is stale (${goldQuality.delaySeconds}s behind schedule).`);
    blockersBn.push(`গোল্ডের মার্কেট ডেটা পুরানো (${goldQuality.delaySeconds} সেকেন্ড বিলম্বিত)।`);
  }

  if (dxyQuality.status === 'UNAVAILABLE') {
    blockersEn.push('DXY data is unavailable; signals are paused until DXY confirmation is reliable.');
    blockersBn.push('DXY ডেটা পাওয়া যাচ্ছে না; নির্ভরযোগ্য DXY নিশ্চিতকরণ ছাড়া সিগন্যাল WAIT থাকবে।');
  } else if (dxyQuality.status === 'STALE') {
    blockersEn.push('DXY market data is stale; waiting for fresh candles.');
    blockersBn.push('DXY মার্কেট ডেটা পুরানো; নতুন ক্যান্ডেলের জন্য অপেক্ষা করা হচ্ছে।');
  }

  if (goldIndicators.volatilityRegime === 'EXTREME') {
    blockersEn.push(`Extreme volatility detected (${goldIndicators.volatilityPercentile}th ATR percentile). High stop-hunt risk.`);
    blockersBn.push(`অতিরিক্ত ভোলাটিলিটি শনাক্ত হয়েছে (${goldIndicators.volatilityPercentile}তম পার্সেন্টাইল)। স্টপ-লস হিট ঝুঁকি বেশি।`);
  }

  if (activeNewsLockout) {
    blockersEn.push(`High-impact USD news window active: ${activeNewsLockout.title}.`);
    blockersBn.push(`হাই-ইমপ্যাক্ট USD নিউজ চলছে: ${activeNewsLockout.title}।`);
  }

  // Factor-based transparent rule confluence scoring
  const factors: SignalFactor[] = [];
  let bullishPoints = 0;
  let bearishPoints = 0;
  const maxConfluenceScore = 100;

  const lastClose = lastCandle?.close ?? 0;

  // 1. EMA Trend Structure (18 pts)
  let emaDir: SignalFactor['direction'] = 'NEUTRAL';
  let emaPts = 0;
  if (goldIndicators.emaStack === 'BULLISH' && goldIndicators.ema20 !== null && lastClose >= goldIndicators.ema20 * 0.999) {
    emaDir = 'BULLISH';
    emaPts = 18;
  } else if (goldIndicators.emaStack === 'BEARISH' && goldIndicators.ema20 !== null && lastClose <= goldIndicators.ema20 * 1.001) {
    emaDir = 'BEARISH';
    emaPts = 18;
  } else if (goldIndicators.ema20 !== null && goldIndicators.ema50 !== null) {
    if (lastClose > goldIndicators.ema20 && goldIndicators.ema20 > goldIndicators.ema50) {
      emaDir = 'BULLISH';
      emaPts = 10;
    } else if (lastClose < goldIndicators.ema20 && goldIndicators.ema20 < goldIndicators.ema50) {
      emaDir = 'BEARISH';
      emaPts = 10;
    }
  }
  if (emaDir === 'BULLISH') bullishPoints += emaPts;
  else if (emaDir === 'BEARISH') bearishPoints += emaPts;
  factors.push({
    id: 'ema',
    nameEn: 'EMA 20/50/100/200 Alignment',
    nameBn: 'EMA ২০/৫০/১০০/২০০ অ্যালাইনমেন্ট',
    direction: emaDir,
    points: emaPts,
    maxPoints: 18,
    detailEn: `Stack: ${goldIndicators.emaStack}`,
    detailBn: `স্ট্যাক: ${goldIndicators.emaStack === 'BULLISH' ? 'বুলিশ' : goldIndicators.emaStack === 'BEARISH' ? 'বেয়ারিশ' : 'মিশ্র'}`,
  });

  // 2. Multi-Timeframe Consensus (20 pts)
  const validMtf = mtf.filter((m) => m.dataStatus !== 'UNAVAILABLE');
  const bullMtf = validMtf.filter((m) => m.trend === 'BULLISH').length;
  const bearMtf = validMtf.filter((m) => m.trend === 'BEARISH').length;
  let mtfDir: SignalFactor['direction'] = 'NEUTRAL';
  let mtfPts = 0;
  if (validMtf.length >= 3) {
    if (bullMtf >= 4) { mtfDir = 'BULLISH'; mtfPts = 20; }
    else if (bullMtf === 3 && bearMtf <= 1) { mtfDir = 'BULLISH'; mtfPts = 13; }
    else if (bearMtf >= 4) { mtfDir = 'BEARISH'; mtfPts = 20; }
    else if (bearMtf === 3 && bullMtf <= 1) { mtfDir = 'BEARISH'; mtfPts = 13; }
  }
  if (mtfDir === 'BULLISH') bullishPoints += mtfPts;
  else if (mtfDir === 'BEARISH') bearishPoints += mtfPts;
  factors.push({
    id: 'mtf',
    nameEn: 'Multi-Timeframe Consensus',
    nameBn: 'মাল্টি-টাইমফ্রেম কনসেনসাস',
    direction: mtfDir,
    points: mtfPts,
    maxPoints: 20,
    detailEn: `${bullMtf} Bullish / ${bearMtf} Bearish across ${validMtf.length} active TFs`,
    detailBn: `${validMtf.length}টি টাইমফ্রেমে ${bullMtf}টি বুলিশ / ${bearMtf}টি বেয়ারিশ`,
  });

  // 3. Momentum: RSI 14 + MACD (14 pts)
  let momDir: SignalFactor['direction'] = 'NEUTRAL';
  let momPts = 0;
  if (goldIndicators.rsi14 !== null && goldIndicators.macdHist !== null) {
    const r = goldIndicators.rsi14;
    const h = goldIndicators.macdHist;
    if (r >= 52 && r <= 72 && h > 0) { momDir = 'BULLISH'; momPts = 14; }
    else if (r > 72 && h > 0) { momDir = 'BULLISH'; momPts = 6; } // overbought caution
    else if (r <= 48 && r >= 28 && h < 0) { momDir = 'BEARISH'; momPts = 14; }
    else if (r < 28 && h < 0) { momDir = 'BEARISH'; momPts = 6; } // oversold caution
    else if (h > 0 && r > 50) { momDir = 'BULLISH'; momPts = 8; }
    else if (h < 0 && r < 50) { momDir = 'BEARISH'; momPts = 8; }
  }
  if (momDir === 'BULLISH') bullishPoints += momPts;
  else if (momDir === 'BEARISH') bearishPoints += momPts;
  factors.push({
    id: 'momentum',
    nameEn: 'RSI 14 & MACD Momentum',
    nameBn: 'RSI ১৪ ও MACD মোমেন্টাম',
    direction: momDir,
    points: momPts,
    maxPoints: 14,
    detailEn: `RSI ${goldIndicators.rsi14?.toFixed(1) ?? '—'} · MACD Hist ${goldIndicators.macdHist?.toFixed(3) ?? '—'}`,
    detailBn: `RSI ${goldIndicators.rsi14?.toFixed(1) ?? '—'} · MACD হিস্ট ${goldIndicators.macdHist?.toFixed(3) ?? '—'}`,
  });

  // 4. ADX Trend Strength (10 pts)
  let adxDir: SignalFactor['direction'] = 'NEUTRAL';
  let adxPts = 0;
  if (goldIndicators.adx14 !== null && goldIndicators.plusDI !== null && goldIndicators.minusDI !== null) {
    const strongTrend = goldIndicators.adx14 >= 22;
    if (strongTrend && goldIndicators.plusDI > goldIndicators.minusDI) {
      adxDir = 'BULLISH';
      adxPts = goldIndicators.adx14 >= 30 ? 10 : 7;
    } else if (strongTrend && goldIndicators.minusDI > goldIndicators.plusDI) {
      adxDir = 'BEARISH';
      adxPts = goldIndicators.adx14 >= 30 ? 10 : 7;
    }
  }
  if (adxDir === 'BULLISH') bullishPoints += adxPts;
  else if (adxDir === 'BEARISH') bearishPoints += adxPts;
  factors.push({
    id: 'adx',
    nameEn: 'ADX Directional Strength',
    nameBn: 'ADX ট্রেন্ড শক্তি',
    direction: adxDir,
    points: adxPts,
    maxPoints: 10,
    detailEn: `ADX ${goldIndicators.adx14?.toFixed(1) ?? '—'} (+DI ${goldIndicators.plusDI?.toFixed(1) ?? '—'} / -DI ${goldIndicators.minusDI?.toFixed(1) ?? '—'})`,
    detailBn: `ADX ${goldIndicators.adx14?.toFixed(1) ?? '—'} (+DI ${goldIndicators.plusDI?.toFixed(1) ?? '—'} / -DI ${goldIndicators.minusDI?.toFixed(1) ?? '—'})`,
  });

  // 5. Market Structure & BOS/CHoCH (14 pts)
  let structDir: SignalFactor['direction'] = 'NEUTRAL';
  let structPts = 0;
  if (structure.marketStructure === 'UPTREND') { structDir = 'BULLISH'; structPts = 10; }
  else if (structure.marketStructure === 'DOWNTREND') { structDir = 'BEARISH'; structPts = 10; }
  if (structure.recentBOS?.type === 'BOS_BULL' && structDir !== 'BEARISH') {
    structDir = 'BULLISH';
    structPts = Math.min(14, structPts + 4);
  } else if (structure.recentBOS?.type === 'BOS_BEAR' && structDir !== 'BULLISH') {
    structDir = 'BEARISH';
    structPts = Math.min(14, structPts + 4);
  }
  if (structDir === 'BULLISH') bullishPoints += structPts;
  else if (structDir === 'BEARISH') bearishPoints += structPts;
  factors.push({
    id: 'structure',
    nameEn: 'Market Structure & BOS/CHoCH',
    nameBn: 'মার্কেট স্ট্রাকচার ও BOS/CHoCH',
    direction: structDir,
    points: structPts,
    maxPoints: 14,
    detailEn: structure.marketStructure,
    detailBn: structure.marketStructure === 'UPTREND' ? 'আপট্রেন্ড' : structure.marketStructure === 'DOWNTREND' ? 'ডাউনট্রেন্ড' : 'রেঞ্জিং',
  });

  // 6. Price Action / VWAP / Patterns / Sweeps (10 pts)
  let paDir: SignalFactor['direction'] = 'NEUTRAL';
  let paPts = 0;
  const aboveVwap = goldIndicators.vwap !== null ? lastClose > goldIndicators.vwap : null;
  const sweep = structure.recentSweep;
  const brk = structure.recentBreakoutRetest;
  if (aboveVwap === true && (structure.priceActionBias === 'BULLISH' || sweep?.type === 'SWEEP_LOW' || brk?.type === 'BREAKOUT_RETEST_BULL')) {
    paDir = 'BULLISH';
    paPts = 10;
  } else if (aboveVwap === false && (structure.priceActionBias === 'BEARISH' || sweep?.type === 'SWEEP_HIGH' || brk?.type === 'BREAKOUT_RETEST_BEAR')) {
    paDir = 'BEARISH';
    paPts = 10;
  } else if (structure.priceActionBias === 'BULLISH') {
    paDir = 'BULLISH';
    paPts = 5;
  } else if (structure.priceActionBias === 'BEARISH') {
    paDir = 'BEARISH';
    paPts = 5;
  }
  if (paDir === 'BULLISH') bullishPoints += paPts;
  else if (paDir === 'BEARISH') bearishPoints += paPts;
  factors.push({
    id: 'priceAction',
    nameEn: 'VWAP, Sweeps & Candlestick PA',
    nameBn: 'VWAP, সুইপ ও প্রাইস অ্যাকশন',
    direction: paDir,
    points: paPts,
    maxPoints: 10,
    detailEn: `${aboveVwap === null ? 'VWAP N/A' : aboveVwap ? 'Above VWAP' : 'Below VWAP'} · ${structure.priceActionBias}`,
    detailBn: `${aboveVwap === null ? 'VWAP নেই' : aboveVwap ? 'VWAP এর উপরে' : 'VWAP এর নিচে'} · ${structure.priceActionBias === 'BULLISH' ? 'বুলিশ' : structure.priceActionBias === 'BEARISH' ? 'বেয়ারিশ' : 'নিউট্রাল'}`,
  });

  // 7. DXY Confirmation Filter (14 pts) — Never generates standalone signal!
  let dxyDir: SignalFactor['direction'] = 'NEUTRAL';
  let dxyPts = 0;
  if (dxyAnalysis.confirmationForGold === 'BULLISH_GOLD') {
    dxyDir = 'BULLISH';
    dxyPts = dxyAnalysis.inverseRelationshipState === 'HOLDING' ? 14 : dxyAnalysis.inverseRelationshipState === 'BROKEN' ? 3 : 8;
  } else if (dxyAnalysis.confirmationForGold === 'BEARISH_GOLD') {
    dxyDir = 'BEARISH';
    dxyPts = dxyAnalysis.inverseRelationshipState === 'HOLDING' ? 14 : dxyAnalysis.inverseRelationshipState === 'BROKEN' ? 3 : 8;
  }
  if (dxyDir === 'BULLISH') bullishPoints += dxyPts;
  else if (dxyDir === 'BEARISH') bearishPoints += dxyPts;
  factors.push({
    id: 'dxy',
    nameEn: 'DXY Confirmation Filter',
    nameBn: 'DXY কনফার্মেশন ফিল্টার',
    direction: dxyDir,
    points: dxyPts,
    maxPoints: 14,
    detailEn: `${dxyAnalysis.bias.replace('_', ' ')} (${dxyAnalysis.inverseRelationshipState})`,
    detailBn: `${dxyAnalysis.bias === 'DXY_BULLISH' ? 'DXY বুলিশ' : dxyAnalysis.bias === 'DXY_BEARISH' ? 'DXY বেয়ারিশ' : 'DXY নিউট্রাল'}`,
  });

  const rawDirection: TradeSignal['rawDirection'] =
    bullishPoints - bearishPoints >= 14
      ? 'BULLISH'
      : bearishPoints - bullishPoints >= 14
      ? 'BEARISH'
      : 'NEUTRAL';

  const dominantScore = rawDirection === 'BULLISH' ? bullishPoints : rawDirection === 'BEARISH' ? bearishPoints : Math.max(bullishPoints, bearishPoints);
  const netSpread = Math.abs(bullishPoints - bearishPoints);

  // Determine DXY confirmation against Gold's rawDirection
  let dxyConfirmation: DxyConfirmation = 'NEUTRAL';
  if (rawDirection === 'BULLISH') {
    if (dxyAnalysis.bias === 'DXY_BEARISH') dxyConfirmation = 'CONFIRMS';
    else if (dxyAnalysis.bias === 'DXY_BULLISH') dxyConfirmation = 'OPPOSES';
  } else if (rawDirection === 'BEARISH') {
    if (dxyAnalysis.bias === 'DXY_BULLISH') dxyConfirmation = 'CONFIRMS';
    else if (dxyAnalysis.bias === 'DXY_BEARISH') dxyConfirmation = 'OPPOSES';
  }

  // Higher-timeframe contradiction gate (4h & 1d)
  const h4 = mtf.find((m) => m.timeframe === '4h');
  const d1 = mtf.find((m) => m.timeframe === '1d');
  if (
    rawDirection === 'BULLISH' &&
    h4?.trend === 'BEARISH' &&
    d1?.trend === 'BEARISH' &&
    timeframe !== '1d'
  ) {
    blockersEn.push('Lower-timeframe bullish setup conflicts with both 4H and 1D bearish trends.');
    blockersBn.push('নিম্ন টাইমফ্রেমের বুলিশ সেটআপ 4H এবং 1D বেয়ারিশ ট্রেন্ডের বিপরীত।');
  } else if (
    rawDirection === 'BEARISH' &&
    h4?.trend === 'BULLISH' &&
    d1?.trend === 'BULLISH' &&
    timeframe !== '1d'
  ) {
    blockersEn.push('Lower-timeframe bearish setup conflicts with both 4H and 1D bullish trends.');
    blockersBn.push('নিম্ন টাইমফ্রেমের বেয়ারিশ সেটআপ 4H এবং 1D বুলিশ ট্রেন্ডের বিপরীত।');
  }

  // DXY strong opposition filter
  if (dxyConfirmation === 'OPPOSES' && dxyAnalysis.inverseRelationshipState === 'HOLDING') {
    blockersEn.push('DXY strongly opposes this Gold direction while inverse correlation is holding.');
    blockersBn.push('বিপরীত সম্পর্ক সক্রিয় থাকা অবস্থায় DXY এই গোল্ড সিগন্যালের বিপরীতে যাচ্ছে।');
  }

  let action: SignalAction = 'WAIT';
  const mtfAlignmentCount = rawDirection === 'BULLISH' ? bullMtf : rawDirection === 'BEARISH' ? bearMtf : 0;

  if (blockersEn.length === 0 && rawDirection !== 'NEUTRAL') {
    if (rawDirection === 'BULLISH') {
      if (dominantScore >= 72 && netSpread >= 35 && dxyConfirmation === 'CONFIRMS' && mtfAlignmentCount >= 4) {
        action = 'STRONG BUY';
      } else if (dominantScore >= 52 && netSpread >= 20) {
        action = 'BUY';
      }
    } else if (rawDirection === 'BEARISH') {
      if (dominantScore >= 72 && netSpread >= 35 && dxyConfirmation === 'CONFIRMS' && mtfAlignmentCount >= 4) {
        action = 'STRONG SELL';
      } else if (dominantScore >= 52 && netSpread >= 20) {
        action = 'SELL';
      }
    }
  }

  if (action === 'WAIT' && blockersEn.length === 0) {
    blockersEn.push(
      `Mixed or insufficient confluence (Bullish ${bullishPoints} vs Bearish ${bearishPoints} / 100 rule points). Waiting for cleaner alignment.`
    );
    blockersBn.push(
      `মিশ্র বা অপর্যাপ্ত কনফ্লুয়েন্স (বুলিশ ${bullishPoints} বনাম বেয়ারিশ ${bearishPoints} / ১০০ পয়েন্ট)। পরিষ্কার সেটআপের জন্য অপেক্ষা করুন।`
    );
  }

  // Compute Entry Zone, Structure SL, TP1/2/3 ONLY when actionable BUY/SELL
  let entryPrice: number | null = null;
  let entryZoneLow: number | null = null;
  let entryZoneHigh: number | null = null;
  let stopLoss: number | null = null;
  let takeProfit1: number | null = null;
  let takeProfit2: number | null = null;
  let takeProfit3: number | null = null;
  let rr1: number | null = null;
  let rr2: number | null = null;
  let rr3: number | null = null;
  let riskAmountPerOz: number | null = null;

  if (action !== 'WAIT' && lastCandle && goldIndicators.atr14) {
    // Adjust futures OHLC prices to live XAUUSD spot basis when available & sane
    const applyBasis = basisDiff !== null && Math.abs(basisDiff) < 120 ? basisDiff : 0;
    const baseEntry = lastCandle.close + applyBasis;
    const atr = goldIndicators.atr14;
    const minRisk = atr * 1.1;
    const maxRisk = atr * 2.6;

    entryPrice = Number(baseEntry.toFixed(2));
    entryZoneLow = Number((baseEntry - atr * 0.15).toFixed(2));
    entryZoneHigh = Number((baseEntry + atr * 0.15).toFixed(2));

    if (action === 'BUY' || action === 'STRONG BUY') {
      const swingLowRef = structure.lastSwingLow ? structure.lastSwingLow.price + applyBasis : baseEntry - atr * 1.5;
      const rawRisk = Math.max(minRisk, Math.min(maxRisk, baseEntry - (swingLowRef - atr * 0.35)));
      stopLoss = Number((baseEntry - rawRisk).toFixed(2));
      takeProfit1 = Number((baseEntry + rawRisk * 1.5).toFixed(2));
      takeProfit2 = Number((baseEntry + rawRisk * 2.5).toFixed(2));
      takeProfit3 = Number((baseEntry + rawRisk * 3.5).toFixed(2));
      riskAmountPerOz = Number(rawRisk.toFixed(2));
    } else {
      const swingHighRef = structure.lastSwingHigh ? structure.lastSwingHigh.price + applyBasis : baseEntry + atr * 1.5;
      const rawRisk = Math.max(minRisk, Math.min(maxRisk, swingHighRef + atr * 0.35 - baseEntry));
      stopLoss = Number((baseEntry + rawRisk).toFixed(2));
      takeProfit1 = Number((baseEntry - rawRisk * 1.5).toFixed(2));
      takeProfit2 = Number((baseEntry - rawRisk * 2.5).toFixed(2));
      takeProfit3 = Number((baseEntry - rawRisk * 3.5).toFixed(2));
      riskAmountPerOz = Number(rawRisk.toFixed(2));
    }
    rr1 = 1.5;
    rr2 = 2.5;
    rr3 = 3.5;
  }

  const explanationEn: string[] = [];
  const explanationBn: string[] = [];
  if (action === 'WAIT') {
    explanationEn.push('No high-probability setup passed all safety gates. Preserving capital is part of trading.');
    explanationBn.push('কোনো নিরাপদ ও পরিষ্কার সেটআপ সব শর্ত পূরণ করেনি। অপ্রয়োজনীয় ট্রেড থেকে বিরত থাকা ভালো।');
  } else {
    explanationEn.push(
      `${action} generated strictly from completed ${timeframe.toUpperCase()} candle closing at ${lastClose.toFixed(2)} (${goldQuality.symbolUsed}).`
    );
    explanationBn.push(
      `সম্পূর্ণ হওয়া ${timeframe.toUpperCase()} ক্যান্ডেলের (${lastClose.toFixed(2)}, ${goldQuality.symbolUsed}) ভিত্তিতে ${action} সিগন্যাল তৈরি হয়েছে।`
    );
    explanationEn.push(`Confluence score: ${dominantScore}/${maxConfluenceScore} rule points (${mtfAlignmentCount}/${validMtf.length} timeframes aligned).`);
    explanationBn.push(`কনফ্লুয়েন্স স্কোর: ${dominantScore}/${maxConfluenceScore} রুল পয়েন্ট (${mtfAlignmentCount}/${validMtf.length} টাইমফ্রেম একমত)।`);
    explanationEn.push(`DXY confirmation status: ${dxyConfirmation} (${dxyAnalysis.bias.replace('_', ' ')}).`);
    explanationBn.push(`DXY নিশ্চিতকরণ: ${dxyConfirmation === 'CONFIRMS' ? 'সমর্থন করে' : dxyConfirmation === 'OPPOSES' ? 'বিপরীত' : 'নিরপেক্ষ'}।`);
    explanationEn.push('Note: Rule confluence is not a guaranteed win rate. Always manage lot size manually on Exness MT5 Standard.');
    explanationBn.push('দ্রষ্টব্য: কনফ্লুয়েন্স স্কোর মানে নিশ্চিত লাভ নয়। Exness MT5 এ সর্বদা লট সাইজ হিসাব করে ম্যানুয়ালি ট্রেড করুন।');
  }

  const sigId = `${timeframe}_${lastCandle?.time ?? generatedAt}_${action.replace(/\s+/g, '_')}`;

  return {
    id: sigId,
    instrument: 'XAUUSD',
    priceSourceLabel,
    timeframe,
    action,
    rawDirection,
    confluenceScore: dominantScore,
    maxConfluenceScore,
    bullishPoints,
    bearishPoints,
    entryPrice,
    entryZoneLow,
    entryZoneHigh,
    stopLoss,
    takeProfit1,
    takeProfit2,
    takeProfit3,
    rr1,
    rr2,
    rr3,
    riskAmountPerOz,
    candleTimestamp: lastCandle?.time ?? null,
    generatedAt,
    dxyBias: dxyAnalysis.bias,
    dxyConfirmation,
    mtfAlignmentCount,
    mtfTotalCount: validMtf.length,
    factors,
    blockersEn,
    blockersBn,
    explanationEn,
    explanationBn,
    dataStatus: goldQuality.status,
    dxyDataStatus: dxyQuality.status,
    newsLockoutActive: Boolean(activeNewsLockout),
    newsLockoutEvent: activeNewsLockout?.title,
  };
}
