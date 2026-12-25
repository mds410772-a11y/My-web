import type { BacktestConfig, BacktestMetrics, BacktestResult, BacktestTrade, Candle } from '../types.ts';
import { computeADX, computeATR, computeEMA, computeMACD, computeRSI } from './indicators.ts';

function computeMetrics(
  trades: BacktestTrade[],
  initialBalance: number,
  spreadPerOz: number,
  slippagePerOz: number
): BacktestMetrics {
  const closed = trades.filter((t) => t.outcome === 'WIN' || t.outcome === 'LOSS');
  const wins = closed.filter((t) => t.outcome === 'WIN').length;
  const losses = closed.filter((t) => t.outcome === 'LOSS').length;
  const totalTrades = closed.length;

  const grossProfit = closed.filter((t) => t.pnlUsd > 0).reduce((s, t) => s + t.pnlUsd, 0);
  const grossLoss = Math.abs(closed.filter((t) => t.pnlUsd < 0).reduce((s, t) => s + t.pnlUsd, 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.9 : 0;

  const netPnlUsd = closed.reduce((s, t) => s + t.pnlUsd, 0);
  const netReturnPct = initialBalance > 0 ? (netPnlUsd / initialBalance) * 100 : 0;

  // Max drawdown across sequential equity
  let peak = initialBalance;
  let running = initialBalance;
  let maxDd = 0;
  for (const t of closed) {
    running += t.pnlUsd;
    if (running > peak) peak = running;
    const dd = peak > 0 ? ((peak - running) / peak) * 100 : 0;
    if (dd > maxDd) maxDd = dd;
  }

  const avgWinR = wins > 0 ? closed.filter((t) => t.outcome === 'WIN').reduce((s, t) => s + t.rMultiple, 0) / wins : 0;
  const avgLossR = losses > 0 ? Math.abs(closed.filter((t) => t.outcome === 'LOSS').reduce((s, t) => s + t.rMultiple, 0) / losses) : 0;
  const avgRR = avgLossR > 0 ? avgWinR / avgLossR : avgWinR;
  const expectancyR = totalTrades > 0 ? closed.reduce((s, t) => s + t.rMultiple, 0) / totalTrades : 0;

  const costPerOz = spreadPerOz + slippagePerOz;
  // Estimate total transaction cost across executed trades based on actual position sizing
  let totalCostsUsd = 0;
  let eqRef = initialBalance;
  for (const t of closed) {
    const riskPerOz = Math.max(Math.abs(t.entryPrice - t.stopLoss), 0.1);
    const estRiskUsd = Math.max(1, eqRef * 0.01);
    const oz = estRiskUsd / riskPerOz;
    totalCostsUsd += oz * costPerOz;
    eqRef += t.pnlUsd;
  }

  return {
    totalTrades,
    wins,
    losses,
    winRate: totalTrades > 0 ? (wins / totalTrades) * 100 : 0,
    lossRate: totalTrades > 0 ? (losses / totalTrades) * 100 : 0,
    profitFactor: Number(profitFactor.toFixed(2)),
    netPnlUsd: Number(netPnlUsd.toFixed(2)),
    netReturnPct: Number(netReturnPct.toFixed(2)),
    maxDrawdownPct: Number(maxDd.toFixed(2)),
    avgRR: Number(avgRR.toFixed(2)),
    expectancyR: Number(expectancyR.toFixed(3)),
    totalCostsUsd: Number(totalCostsUsd.toFixed(2)),
    sampleWarning: totalTrades < 30,
  };
}

/**
 * Walk-forward backtest strictly using completed candles at index i (no look-ahead bias).
 * Includes spread + slippage on every entry and exit, and splits results into
 * in-sample vs out-of-sample segments.
 */
export function runBacktest(candles: Candle[], config: BacktestConfig): BacktestResult {
  const warmup = Math.min(200, Math.max(60, Math.floor(candles.length * 0.25)));

  if (candles.length < warmup + 25) {
    const empty = computeMetrics([], config.initialBalance, config.spreadPerOz, config.slippagePerOz);
    return {
      timeframe: config.timeframe,
      candlesTested: candles.length,
      dateStart: candles[0]?.time ?? null,
      dateEnd: candles[candles.length - 1]?.time ?? null,
      config,
      all: empty,
      inSample: empty,
      outOfSample: empty,
      trades: [],
      equityCurve: [],
      dataWarning: `Need at least ${warmup + 25} completed candles to backtest reliably; received ${candles.length}.`,
    };
  }

  const ema20 = computeEMA(candles, 20);
  const ema50 = computeEMA(candles, 50);
  const ema100 = computeEMA(candles, 100);
  const ema200 = computeEMA(candles, 200);
  const rsi14 = computeRSI(candles, 14);
  const macd = computeMACD(candles, 12, 26, 9);
  const adx = computeADX(candles, 14);
  const atr = computeATR(candles, 14);

  const usableCount = candles.length - warmup;
  const splitIdx = warmup + Math.floor(usableCount * Math.max(0.5, Math.min(0.85, config.inSampleRatio)));

  const halfSpread = config.spreadPerOz / 2;
  const slip = config.slippagePerOz;

  const trades: BacktestTrade[] = [];
  const equityCurve: BacktestResult['equityCurve'] = [
    { time: candles[warmup].time, equity: config.initialBalance, segment: 'IN_SAMPLE' },
  ];

  let equity = config.initialBalance;
  let openTrade: {
    id: number;
    entryIdx: number;
    entryTime: number;
    direction: 'BUY' | 'SELL';
    segment: 'IN_SAMPLE' | 'OUT_OF_SAMPLE';
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    riskPerOz: number;
    riskUsd: number;
    score: number;
    reason: string;
  } | null = null;

  let nextId = 1;

  for (let i = warmup; i < candles.length; i++) {
    const bar = candles[i];
    const segment: 'IN_SAMPLE' | 'OUT_OF_SAMPLE' = i < splitIdx ? 'IN_SAMPLE' : 'OUT_OF_SAMPLE';

    // 1. Manage open position using current bar high/low conservatively (SL checked before TP on same bar)
    if (openTrade) {
      let exitPrice: number | null = null;
      let outcome: BacktestTrade['outcome'] | null = null;

      if (openTrade.direction === 'BUY') {
        if (bar.low <= openTrade.stopLoss) {
          exitPrice = openTrade.stopLoss - slip;
          outcome = 'LOSS';
        } else if (bar.high >= openTrade.takeProfit) {
          exitPrice = openTrade.takeProfit - halfSpread;
          outcome = 'WIN';
        }
      } else {
        if (bar.high >= openTrade.stopLoss) {
          exitPrice = openTrade.stopLoss + slip;
          outcome = 'LOSS';
        } else if (bar.low <= openTrade.takeProfit) {
          exitPrice = openTrade.takeProfit + halfSpread;
          outcome = 'WIN';
        }
      }

      if (exitPrice !== null && outcome !== null) {
        const rawDiff = openTrade.direction === 'BUY' ? exitPrice - openTrade.entryPrice : openTrade.entryPrice - exitPrice;
        const rMultiple = rawDiff / openTrade.riskPerOz;
        const pnlUsd = rMultiple * openTrade.riskUsd;
        equity = Math.max(0, equity + pnlUsd);

        trades.push({
          id: openTrade.id,
          entryTime: openTrade.entryTime,
          exitTime: bar.time,
          direction: openTrade.direction,
          segment: openTrade.segment,
          entryPrice: Number(openTrade.entryPrice.toFixed(2)),
          exitPrice: Number(exitPrice.toFixed(2)),
          stopLoss: Number(openTrade.stopLoss.toFixed(2)),
          takeProfit: Number(openTrade.takeProfit.toFixed(2)),
          outcome,
          rMultiple: Number(rMultiple.toFixed(2)),
          pnlUsd: Number(pnlUsd.toFixed(2)),
          equityAfter: Number(equity.toFixed(2)),
          score: openTrade.score,
          reason: openTrade.reason,
        });
        equityCurve.push({ time: bar.time, equity: Number(equity.toFixed(2)), segment });
        openTrade = null;
      }
      continue;
    }

    // 2. Evaluate completed bar i-1 indicators to enter on bar i open (strict zero look-ahead)
    const idx = i - 1;
    const e20 = ema20[idx];
    const e50 = ema50[idx];
    const e100 = ema100[idx];
    const e200 = ema200[idx];
    const rsi = rsi14[idx];
    const mHist = macd.hist[idx];
    const mHistPrev = macd.hist[idx - 1];
    const adxVal = adx.adx[idx];
    const pdi = adx.plusDI[idx];
    const mdi = adx.minusDI[idx];
    const atrVal = atr[idx];

    if (e20 === null || e50 === null || e100 === null || rsi === null || mHist === null || mHistPrev === null || atrVal === null || atrVal <= 0) {
      continue;
    }

    const prevClose = candles[idx].close;
    let bullPts = 0;
    let bearPts = 0;
    const maxPts = 100;

    // EMA alignment (30)
    if (e200 !== null) {
      if (prevClose > e20 && e20 > e50 && e50 > e100 && e100 > e200) bullPts += 30;
      else if (prevClose < e20 && e20 < e50 && e50 < e100 && e100 < e200) bearPts += 30;
      else if (e20 > e50 && prevClose > e200) bullPts += 18;
      else if (e20 < e50 && prevClose < e200) bearPts += 18;
    } else {
      if (prevClose > e20 && e20 > e50 && e50 > e100) bullPts += 28;
      else if (prevClose < e20 && e20 < e50 && e50 < e100) bearPts += 28;
    }

    // RSI & MACD momentum (25)
    if (rsi >= 52 && rsi <= 70 && mHist > 0) bullPts += mHist > mHistPrev ? 25 : 16;
    if (rsi <= 48 && rsi >= 30 && mHist < 0) bearPts += mHist < mHistPrev ? 25 : 16;

    // ADX directional strength (20)
    if (adxVal !== null && pdi !== null && mdi !== null && adxVal >= 20) {
      if (pdi > mdi) bullPts += adxVal >= 28 ? 20 : 14;
      else if (mdi > pdi) bearPts += adxVal >= 28 ? 20 : 14;
    }

    // Recent swing breakout confirmation over last 12 bars (25)
    const look = candles.slice(Math.max(0, idx - 12), idx);
    const high12 = Math.max(...look.map((c) => c.high));
    const low12 = Math.min(...look.map((c) => c.low));
    if (prevClose > high12 - atrVal * 0.2 && prevClose > candles[idx].open) bullPts += 25;
    if (prevClose < low12 + atrVal * 0.2 && prevClose < candles[idx].open) bearPts += 25;

    const threshold = Math.max(45, Math.min(85, config.minConfluencePct));
    let direction: 'BUY' | 'SELL' | null = null;
    let score = 0;

    if (bullPts >= threshold && bullPts - bearPts >= 20) {
      direction = 'BUY';
      score = Math.round((bullPts / maxPts) * 100);
    } else if (bearPts >= threshold && bearPts - bullPts >= 20) {
      direction = 'SELL';
      score = Math.round((bearPts / maxPts) * 100);
    }

    if (!direction) continue;

    // Realistic fill at current bar open + half-spread + slippage
    const fill = direction === 'BUY' ? bar.open + halfSpread + slip : bar.open - halfSpread - slip;
    const stopDist = atrVal * 1.5;
    const riskPerOz = Math.max(stopDist, config.spreadPerOz * 3 + 0.5);
    const riskUsd = equity * (Math.max(0.25, Math.min(5, config.riskPctPerTrade)) / 100);

    const stopLoss = direction === 'BUY' ? fill - riskPerOz : fill + riskPerOz;
    const takeProfit = direction === 'BUY' ? fill + riskPerOz * config.tpTargetR : fill - riskPerOz * config.tpTargetR;

    openTrade = {
      id: nextId++,
      entryIdx: i,
      entryTime: bar.time,
      direction,
      segment,
      entryPrice: fill,
      stopLoss,
      takeProfit,
      riskPerOz,
      riskUsd,
      score,
      reason: direction === 'BUY' ? 'EMA + Momentum + ADX + Breakout' : 'EMA + Bearish Momentum + ADX + Breakdown',
    };
  }

  // Record any still-open trade at end of sample as OPEN_END (excluded from win/loss stats)
  if (openTrade) {
    const last = candles[candles.length - 1];
    const rawDiff = openTrade.direction === 'BUY' ? last.close - openTrade.entryPrice : openTrade.entryPrice - last.close;
    const rMult = rawDiff / openTrade.riskPerOz;
    trades.push({
      id: openTrade.id,
      entryTime: openTrade.entryTime,
      exitTime: last.time,
      direction: openTrade.direction,
      segment: openTrade.segment,
      entryPrice: Number(openTrade.entryPrice.toFixed(2)),
      exitPrice: Number(last.close.toFixed(2)),
      stopLoss: Number(openTrade.stopLoss.toFixed(2)),
      takeProfit: Number(openTrade.takeProfit.toFixed(2)),
      outcome: 'OPEN_END',
      rMultiple: Number(rMult.toFixed(2)),
      pnlUsd: Number((rMult * openTrade.riskUsd).toFixed(2)),
      equityAfter: Number(equity.toFixed(2)),
      score: openTrade.score,
      reason: openTrade.reason,
    });
  }

  const inSampleTrades = trades.filter((t) => t.segment === 'IN_SAMPLE');
  const outSampleTrades = trades.filter((t) => t.segment === 'OUT_OF_SAMPLE');

  return {
    timeframe: config.timeframe,
    candlesTested: candles.length - warmup,
    dateStart: candles[warmup].time,
    dateEnd: candles[candles.length - 1].time,
    config,
    all: computeMetrics(trades, config.initialBalance, config.spreadPerOz, config.slippagePerOz),
    inSample: computeMetrics(inSampleTrades, config.initialBalance, config.spreadPerOz, config.slippagePerOz),
    outOfSample: computeMetrics(outSampleTrades, config.initialBalance, config.spreadPerOz, config.slippagePerOz),
    trades: trades.slice(-120).reverse(),
    equityCurve,
  };
}
