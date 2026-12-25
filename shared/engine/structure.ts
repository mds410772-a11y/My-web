import type { Candle, CandlePattern, PriceZone, StructureAnalysis, StructureEvent } from '../types.ts';
import { computeATR } from './indicators.ts';

interface SwingPoint {
  index: number;
  time: number;
  price: number;
  type: 'HIGH' | 'LOW';
}

function findSwings(candles: Candle[], lookback = 3): SwingPoint[] {
  const swings: SwingPoint[] = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (candles[j].high >= candles[i].high) isHigh = false;
      if (candles[j].low <= candles[i].low) isLow = false;
    }
    if (isHigh) swings.push({ index: i, time: candles[i].time, price: candles[i].high, type: 'HIGH' });
    if (isLow) swings.push({ index: i, time: candles[i].time, price: candles[i].low, type: 'LOW' });
  }
  return swings;
}

function clusterZones(
  points: SwingPoint[],
  kind: 'SUPPORT' | 'RESISTANCE',
  tolerance: number
): PriceZone[] {
  const sorted = [...points].sort((a, b) => a.price - b.price);
  const clusters: SwingPoint[][] = [];

  for (const pt of sorted) {
    const existing = clusters.find((cl) => {
      const avg = cl.reduce((s, p) => s + p.price, 0) / cl.length;
      return Math.abs(pt.price - avg) <= tolerance;
    });
    if (existing) existing.push(pt);
    else clusters.push([pt]);
  }

  return clusters
    .map((cl, idx) => {
      const prices = cl.map((p) => p.price);
      const low = Math.min(...prices) - tolerance * 0.2;
      const high = Math.max(...prices) + tolerance * 0.2;
      const mid = (low + high) / 2;
      const touches = cl.length;
      const lastTouchTime = Math.max(...cl.map((p) => p.time));
      const strength: PriceZone['strength'] = touches >= 3 ? 'STRONG' : touches === 2 ? 'MODERATE' : 'WEAK';
      return {
        id: `${kind}_${idx}`,
        kind,
        low,
        high,
        mid,
        touches,
        strength,
        lastTouchTime,
      };
    })
    .sort((a, b) => b.touches - a.touches || b.lastTouchTime - a.lastTouchTime)
    .slice(0, 4);
}

function detectSupplyDemand(candles: Candle[], atrArr: (number | null)[]): { supply: PriceZone[]; demand: PriceZone[] } {
  const supply: PriceZone[] = [];
  const demand: PriceZone[] = [];
  const n = candles.length;
  const start = Math.max(2, n - 120);

  for (let i = start; i < n - 3; i++) {
    const atr = atrArr[i] ?? (candles[i].high - candles[i].low);
    if (!atr || atr <= 0) continue;

    const base = candles[i];
    const move1 = candles[i + 1];
    const move2 = candles[i + 2];

    const rallyBody = move1.close - base.high;
    const dropBody = base.low - move1.close;

    // Demand: consolidation/bearish base followed by strong bullish impulse >= 1.6 ATR
    if (
      move1.close > move1.open &&
      rallyBody > 0 &&
      move2.close - base.low >= atr * 1.8 &&
      Math.abs(base.close - base.open) <= atr * 0.9
    ) {
      const zoneLow = Math.min(base.low, move1.low);
      const zoneHigh = Math.max(base.open, base.close);
      // Verify zone hasn't been decisively broken below afterwards
      const broken = candles.slice(i + 3).some((c) => c.close < zoneLow);
      if (!broken) {
        demand.push({
          id: `DEMAND_${base.time}`,
          kind: 'DEMAND',
          low: zoneLow,
          high: zoneHigh,
          mid: (zoneLow + zoneHigh) / 2,
          touches: 1,
          strength: move2.close - base.low >= atr * 2.5 ? 'STRONG' : 'MODERATE',
          lastTouchTime: base.time,
        });
      }
    }

    // Supply: base followed by strong bearish impulse >= 1.8 ATR
    if (
      move1.close < move1.open &&
      dropBody > 0 &&
      base.high - move2.close >= atr * 1.8 &&
      Math.abs(base.close - base.open) <= atr * 0.9
    ) {
      const zoneLow = Math.min(base.open, base.close);
      const zoneHigh = Math.max(base.high, move1.high);
      const broken = candles.slice(i + 3).some((c) => c.close > zoneHigh);
      if (!broken) {
        supply.push({
          id: `SUPPLY_${base.time}`,
          kind: 'SUPPLY',
          low: zoneLow,
          high: zoneHigh,
          mid: (zoneLow + zoneHigh) / 2,
          touches: 1,
          strength: base.high - move2.close >= atr * 2.5 ? 'STRONG' : 'MODERATE',
          lastTouchTime: base.time,
        });
      }
    }
  }

  return {
    supply: supply.sort((a, b) => b.lastTouchTime - a.lastTouchTime).slice(0, 3),
    demand: demand.sort((a, b) => b.lastTouchTime - a.lastTouchTime).slice(0, 3),
  };
}

function detectCandlestickPatterns(candles: Candle[]): CandlePattern[] {
  const patterns: CandlePattern[] = [];
  const n = candles.length;
  if (n < 3) return patterns;

  const start = Math.max(2, n - 12);
  for (let i = start; i < n; i++) {
    const c = candles[i];
    const p = candles[i - 1];
    const p2 = candles[i - 2];

    const body = Math.abs(c.close - c.open);
    const range = Math.max(c.high - c.low, 0.0001);
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const pBody = Math.abs(p.close - p.open);

    // Bullish Engulfing
    if (p.close < p.open && c.close > c.open && c.open <= p.close && c.close >= p.open && body > pBody) {
      patterns.push({
        time: c.time,
        name: 'Bullish Engulfing',
        nameBn: 'বুলিশ এনগালফিং',
        bias: 'BULLISH',
        strength: 'STRONG',
      });
    }
    // Bearish Engulfing
    else if (p.close > p.open && c.close < c.open && c.open >= p.close && c.close <= p.open && body > pBody) {
      patterns.push({
        time: c.time,
        name: 'Bearish Engulfing',
        nameBn: 'বেয়ারিশ এনগালফিং',
        bias: 'BEARISH',
        strength: 'STRONG',
      });
    }
    // Hammer / Bullish Pin Bar
    else if (lowerWick >= body * 2.0 && upperWick <= range * 0.25 && body / range >= 0.1) {
      patterns.push({
        time: c.time,
        name: 'Bullish Pin Bar / Hammer',
        nameBn: 'বুলিশ পিন বার / হ্যামার',
        bias: 'BULLISH',
        strength: lowerWick >= body * 3.0 ? 'STRONG' : 'MODERATE',
      });
    }
    // Shooting Star / Bearish Pin Bar
    else if (upperWick >= body * 2.0 && lowerWick <= range * 0.25 && body / range >= 0.1) {
      patterns.push({
        time: c.time,
        name: 'Shooting Star / Bearish Pin',
        nameBn: 'শুটিং স্টার / বেয়ারিশ পিন',
        bias: 'BEARISH',
        strength: upperWick >= body * 3.0 ? 'STRONG' : 'MODERATE',
      });
    }
    // Doji
    else if (body / range <= 0.12) {
      patterns.push({
        time: c.time,
        name: 'Doji (Indecision)',
        nameBn: 'ডোজি (অনিশ্চয়তা)',
        bias: 'NEUTRAL',
        strength: 'MODERATE',
      });
    }

    // Morning Star (3-candle bullish reversal)
    if (
      p2.close < p2.open &&
      Math.abs(p.close - p.open) < Math.abs(p2.close - p2.open) * 0.45 &&
      c.close > c.open &&
      c.close > (p2.open + p2.close) / 2
    ) {
      patterns.push({
        time: c.time,
        name: 'Morning Star',
        nameBn: 'মর্নিং স্টার',
        bias: 'BULLISH',
        strength: 'STRONG',
      });
    }

    // Evening Star (3-candle bearish reversal)
    if (
      p2.close > p2.open &&
      Math.abs(p.close - p.open) < Math.abs(p2.close - p2.open) * 0.45 &&
      c.close < c.open &&
      c.close < (p2.open + p2.close) / 2
    ) {
      patterns.push({
        time: c.time,
        name: 'Evening Star',
        nameBn: 'ইভনিং স্টার',
        bias: 'BEARISH',
        strength: 'STRONG',
      });
    }
  }

  return patterns.slice(-6).reverse();
}

export function analyzeStructure(candles: Candle[]): StructureAnalysis {
  if (candles.length < 30) {
    return {
      marketStructure: 'RANGING',
      lastSwingHigh: null,
      lastSwingLow: null,
      supportZones: [],
      resistanceZones: [],
      supplyZones: [],
      demandZones: [],
      events: [],
      recentBOS: null,
      recentCHoCH: null,
      recentSweep: null,
      recentBreakoutRetest: null,
      patterns: [],
      priceActionBias: 'NEUTRAL',
      priceActionSummaryEn: 'Insufficient completed candles to establish market structure.',
      priceActionSummaryBn: 'মার্কেট স্ট্রাকচার নির্ধারণের জন্য পর্যাপ্ত সম্পূর্ণ ক্যান্ডেল নেই।',
    };
  }

  const atrArr = computeATR(candles, 14);
  const lastAtr = atrArr[candles.length - 1] ?? (candles[candles.length - 1].close * 0.004);
  const currentPrice = candles[candles.length - 1].close;

  const swings = findSwings(candles, 3);
  const swingHighs = swings.filter((s) => s.type === 'HIGH');
  const swingLows = swings.filter((s) => s.type === 'LOW');

  const lastSwingHigh = swingHighs.length ? { time: swingHighs[swingHighs.length - 1].time, price: swingHighs[swingHighs.length - 1].price } : null;
  const lastSwingLow = swingLows.length ? { time: swingLows[swingLows.length - 1].time, price: swingLows[swingLows.length - 1].price } : null;

  // Market Structure classification (HH/HL vs LH/LL)
  let marketStructure: StructureAnalysis['marketStructure'] = 'RANGING';
  if (swingHighs.length >= 2 && swingLows.length >= 2) {
    const h1 = swingHighs[swingHighs.length - 1].price;
    const h0 = swingHighs[swingHighs.length - 2].price;
    const l1 = swingLows[swingLows.length - 1].price;
    const l0 = swingLows[swingLows.length - 2].price;
    if (h1 > h0 && l1 > l0) marketStructure = 'UPTREND';
    else if (h1 < h0 && l1 < l0) marketStructure = 'DOWNTREND';
  }

  // Support & Resistance clustering from recent swings
  const tolerance = Math.max(lastAtr * 0.45, currentPrice * 0.0012);
  const supportZones = clusterZones(
    swingLows.filter((s) => s.price <= currentPrice * 1.005).slice(-14),
    'SUPPORT',
    tolerance
  );
  const resistanceZones = clusterZones(
    swingHighs.filter((s) => s.price >= currentPrice * 0.995).slice(-14),
    'RESISTANCE',
    tolerance
  );

  // Supply & Demand zones
  const { supply: supplyZones, demand: demandZones } = detectSupplyDemand(candles, atrArr);

  // BOS, CHoCH, and Liquidity Sweep detection over recent bars
  const events: StructureEvent[] = [];
  let trend: 'UP' | 'DOWN' | 'UNKNOWN' = 'UNKNOWN';
  let activeHigh: SwingPoint | null = null;
  let activeLow: SwingPoint | null = null;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const matchingSwing = swings.find((s) => s.index === i - 3); // confirmed swing
    if (matchingSwing) {
      if (matchingSwing.type === 'HIGH') activeHigh = matchingSwing;
      else activeLow = matchingSwing;
    }

    if (activeHigh && i > activeHigh.index + 3) {
      if (c.close > activeHigh.price) {
        const isChoch = trend === 'DOWN';
        events.push({
          time: c.time,
          type: isChoch ? 'CHOCH_BULL' : 'BOS_BULL',
          level: activeHigh.price,
          label: isChoch ? 'Bullish CHoCH' : 'Bullish BOS',
          labelBn: isChoch ? 'বুলিশ CHoCH' : 'বুলিশ BOS',
        });
        trend = 'UP';
        activeHigh = null;
      } else if (c.high > activeHigh.price && c.close < activeHigh.price) {
        events.push({
          time: c.time,
          type: 'SWEEP_HIGH',
          level: activeHigh.price,
          label: 'Buy-side Liquidity Sweep',
          labelBn: 'উপরের লিকুইডিটি সুইপ',
        });
        activeHigh = null;
      }
    }

    if (activeLow && i > activeLow.index + 3) {
      if (c.close < activeLow.price) {
        const isChoch = trend === 'UP';
        events.push({
          time: c.time,
          type: isChoch ? 'CHOCH_BEAR' : 'BOS_BEAR',
          level: activeLow.price,
          label: isChoch ? 'Bearish CHoCH' : 'Bearish BOS',
          labelBn: isChoch ? 'বেয়ারিশ CHoCH' : 'বেয়ারিশ BOS',
        });
        trend = 'DOWN';
        activeLow = null;
      } else if (c.low < activeLow.price && c.close > activeLow.price) {
        events.push({
          time: c.time,
          type: 'SWEEP_LOW',
          level: activeLow.price,
          label: 'Sell-side Liquidity Sweep',
          labelBn: 'নিচের লিকুইডিটি সুইপ',
        });
        activeLow = null;
      }
    }
  }

  // Breakout & Retest detection on recent 25 bars against last confirmed BOS levels
  const recentLookback = Math.max(0, candles.length - 25);
  const recentBosEvents = events.filter((e) => (e.type === 'BOS_BULL' || e.type === 'BOS_BEAR' || e.type === 'CHOCH_BULL' || e.type === 'CHOCH_BEAR') && e.time >= candles[recentLookback].time);
  let recentBreakoutRetest: StructureEvent | null = null;
  for (const bos of [...recentBosEvents].reverse()) {
    const bosIdx = candles.findIndex((c) => c.time === bos.time);
    if (bosIdx < 0 || bosIdx >= candles.length - 2) continue;
    const after = candles.slice(bosIdx + 1);
    const retestTol = lastAtr * 0.45;
    if (bos.type === 'BOS_BULL' || bos.type === 'CHOCH_BULL') {
      const retest = after.find((c) => c.low <= bos.level + retestTol && c.close > bos.level);
      if (retest) {
        recentBreakoutRetest = {
          time: retest.time,
          type: 'BREAKOUT_RETEST_BULL',
          level: bos.level,
          label: 'Bullish Breakout & Retest',
          labelBn: 'বুলিশ ব্রেকআউট ও রিটেস্ট',
        };
        break;
      }
    } else {
      const retest = after.find((c) => c.high >= bos.level - retestTol && c.close < bos.level);
      if (retest) {
        recentBreakoutRetest = {
          time: retest.time,
          type: 'BREAKOUT_RETEST_BEAR',
          level: bos.level,
          label: 'Bearish Breakout & Retest',
          labelBn: 'বেয়ারিশ ব্রেকআউট ও রিটেস্ট',
        };
        break;
      }
    }
  }

  const trimmedEvents = [...events.slice(-18)];
  if (recentBreakoutRetest) trimmedEvents.push(recentBreakoutRetest);

  const recentBOS = [...events].reverse().find((e) => e.type === 'BOS_BULL' || e.type === 'BOS_BEAR') ?? null;
  const recentCHoCH = [...events].reverse().find((e) => e.type === 'CHOCH_BULL' || e.type === 'CHOCH_BEAR') ?? null;
  const recentSweep = [...events].reverse().find((e) => e.type === 'SWEEP_HIGH' || e.type === 'SWEEP_LOW') ?? null;
  const patterns = detectCandlestickPatterns(candles);

  // Price action bias combining last 5 candle closes + structure + recent pattern
  let paScore = 0;
  const recent5 = candles.slice(-5);
  const netMove = recent5[recent5.length - 1].close - recent5[0].open;
  if (netMove > lastAtr * 0.4) paScore += 1;
  else if (netMove < -lastAtr * 0.4) paScore -= 1;

  if (marketStructure === 'UPTREND') paScore += 1;
  else if (marketStructure === 'DOWNTREND') paScore -= 1;

  const latestPattern = patterns[0];
  if (latestPattern && latestPattern.time >= candles[candles.length - 3].time) {
    if (latestPattern.bias === 'BULLISH') paScore += 1;
    else if (latestPattern.bias === 'BEARISH') paScore -= 1;
  }

  const priceActionBias: StructureAnalysis['priceActionBias'] =
    paScore >= 1 ? 'BULLISH' : paScore <= -1 ? 'BEARISH' : 'NEUTRAL';

  const latestClose = candles[candles.length - 1].close;
  const bodySize = Math.abs(latestClose - candles[candles.length - 1].open);
  const candleStrength = bodySize > lastAtr * 0.8 ? 'strong' : bodySize > lastAtr * 0.4 ? 'moderate' : 'small';
  const candleStrengthBn = bodySize > lastAtr * 0.8 ? 'শক্তিশালী' : bodySize > lastAtr * 0.4 ? 'মাঝারি' : 'ছোট';

  const priceActionSummaryEn = `Structure is ${marketStructure.toLowerCase()} with ${candleStrength} recent candle bodies.${
    recentBOS ? ` Last BOS: ${recentBOS.label} near ${recentBOS.level.toFixed(2)}.` : ''
  }${recentSweep ? ` Recent liquidity event: ${recentSweep.label} at ${recentSweep.level.toFixed(2)}.` : ''}`;

  const structBn = marketStructure === 'UPTREND' ? 'আপট্রেন্ড (HH/HL)' : marketStructure === 'DOWNTREND' ? 'ডাউনট্রেন্ড (LH/LL)' : 'রেঞ্জিং';
  const priceActionSummaryBn = `বর্তমান স্ট্রাকচার ${structBn}, সাম্প্রতিক ক্যান্ডেলের বডি ${candleStrengthBn}।${
    recentBOS ? ` সর্বশেষ BOS: ${recentBOS.labelBn} (${recentBOS.level.toFixed(2)})।` : ''
  }${recentSweep ? ` লিকুইডিটি সুইপ: ${recentSweep.labelBn} (${recentSweep.level.toFixed(2)})।` : ''}`;

  return {
    marketStructure,
    lastSwingHigh,
    lastSwingLow,
    supportZones,
    resistanceZones,
    supplyZones,
    demandZones,
    events: trimmedEvents.sort((a, b) => a.time - b.time),
    recentBOS,
    recentCHoCH,
    recentSweep,
    recentBreakoutRetest,
    patterns,
    priceActionBias,
    priceActionSummaryEn,
    priceActionSummaryBn,
  };
}
