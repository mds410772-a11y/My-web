export type Timeframe = '5m' | '15m' | '1h' | '4h' | '1d';

export const TIMEFRAMES: Timeframe[] = ['5m', '15m', '1h', '4h', '1d'];

export interface Candle {
  /** Unix epoch timestamp in seconds (UTC) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type DataStatus = 'LIVE' | 'DELAYED' | 'STALE' | 'UNAVAILABLE';

export interface DataQualityReport {
  status: DataStatus;
  providerName: string;
  requestedInstrument: string;
  symbolUsed: string;
  isProxy: boolean;
  proxyNote?: string;
  lastCandleTime: number | null;
  fetchedAt: number;
  delaySeconds: number | null;
  totalCandles: number;
  completedCandles: number;
  invalidCandlesDropped: number;
  duplicateCandlesDropped: number;
  issues: string[];
  issuesBn: string[];
}

export interface SpotQuote {
  instrument: string;
  price: number;
  currency: string;
  providerName: string;
  updatedAt: number;
  updatedLabel: string;
  isAvailable: boolean;
  error?: string;
}

export interface InstrumentSeries {
  instrument: 'XAUUSD' | 'DXY';
  timeframe: Timeframe;
  candles: Candle[];
  completedCandles: Candle[];
  livePrice: number | null;
  previousClose: number | null;
  changeAbs: number | null;
  changePct: number | null;
  basisDiff: number | null;
  quality: DataQualityReport;
}

export interface IndicatorPoint {
  time: number;
  value: number;
}

export interface IndicatorSnapshot {
  ema20: number | null;
  ema50: number | null;
  ema100: number | null;
  ema200: number | null;
  rsi14: number | null;
  macd: number | null;
  macdSignal: number | null;
  macdHist: number | null;
  adx14: number | null;
  plusDI: number | null;
  minusDI: number | null;
  atr14: number | null;
  atrPct: number | null;
  vwap: number | null;
  vwapLabel: string;
  volatilityRegime: 'LOW' | 'NORMAL' | 'HIGH' | 'EXTREME';
  volatilityPercentile: number | null;
  emaStack: 'BULLISH' | 'BEARISH' | 'MIXED';
}

export interface IndicatorSeries {
  ema20: IndicatorPoint[];
  ema50: IndicatorPoint[];
  ema100: IndicatorPoint[];
  ema200: IndicatorPoint[];
  vwap: IndicatorPoint[];
  rsi14: IndicatorPoint[];
  macd: IndicatorPoint[];
  macdSignal: IndicatorPoint[];
  macdHist: IndicatorPoint[];
}

export interface PriceZone {
  id: string;
  kind: 'SUPPORT' | 'RESISTANCE' | 'SUPPLY' | 'DEMAND';
  low: number;
  high: number;
  mid: number;
  touches: number;
  strength: 'WEAK' | 'MODERATE' | 'STRONG';
  lastTouchTime: number;
}

export interface StructureEvent {
  time: number;
  type: 'BOS_BULL' | 'BOS_BEAR' | 'CHOCH_BULL' | 'CHOCH_BEAR' | 'SWEEP_HIGH' | 'SWEEP_LOW' | 'BREAKOUT_RETEST_BULL' | 'BREAKOUT_RETEST_BEAR';
  level: number;
  label: string;
  labelBn: string;
}

export interface CandlePattern {
  time: number;
  name: string;
  nameBn: string;
  bias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  strength: 'MODERATE' | 'STRONG';
}

export interface StructureAnalysis {
  marketStructure: 'UPTREND' | 'DOWNTREND' | 'RANGING';
  lastSwingHigh: { time: number; price: number } | null;
  lastSwingLow: { time: number; price: number } | null;
  supportZones: PriceZone[];
  resistanceZones: PriceZone[];
  supplyZones: PriceZone[];
  demandZones: PriceZone[];
  events: StructureEvent[];
  recentBOS: StructureEvent | null;
  recentCHoCH: StructureEvent | null;
  recentSweep: StructureEvent | null;
  recentBreakoutRetest: StructureEvent | null;
  patterns: CandlePattern[];
  priceActionBias: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  priceActionSummaryEn: string;
  priceActionSummaryBn: string;
}

export type DxyBias = 'DXY_BULLISH' | 'DXY_BEARISH' | 'DXY_NEUTRAL';
export type DxyConfirmation = 'CONFIRMS' | 'OPPOSES' | 'NEUTRAL';

export interface DxyAnalysis {
  bias: DxyBias;
  emaStructure: 'BULLISH' | 'BEARISH' | 'MIXED';
  momentum: 'RISING' | 'FALLING' | 'FLAT';
  change5BarsPct: number | null;
  change20BarsPct: number | null;
  rsi14: number | null;
  macdHist: number | null;
  adx14: number | null;
  correlation20: number | null;
  correlation50: number | null;
  inverseRelationshipState: 'HOLDING' | 'WEAK' | 'BROKEN' | 'UNKNOWN';
  confirmationForGold: 'BULLISH_GOLD' | 'BEARISH_GOLD' | 'NEUTRAL';
  summaryEn: string;
  summaryBn: string;
  dataStatus: DataStatus;
}

export type SignalAction = 'STRONG BUY' | 'BUY' | 'WAIT' | 'SELL' | 'STRONG SELL';

export interface SignalFactor {
  id: string;
  nameEn: string;
  nameBn: string;
  direction: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  points: number;
  maxPoints: number;
  detailEn: string;
  detailBn: string;
}

export interface TradeSignal {
  id: string;
  instrument: 'XAUUSD';
  priceSourceLabel: string;
  timeframe: Timeframe;
  action: SignalAction;
  rawDirection: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  confluenceScore: number;
  maxConfluenceScore: number;
  bullishPoints: number;
  bearishPoints: number;
  entryPrice: number | null;
  entryZoneLow: number | null;
  entryZoneHigh: number | null;
  stopLoss: number | null;
  takeProfit1: number | null;
  takeProfit2: number | null;
  takeProfit3: number | null;
  rr1: number | null;
  rr2: number | null;
  rr3: number | null;
  riskAmountPerOz: number | null;
  candleTimestamp: number | null;
  generatedAt: number;
  dxyBias: DxyBias;
  dxyConfirmation: DxyConfirmation;
  mtfAlignmentCount: number;
  mtfTotalCount: number;
  factors: SignalFactor[];
  blockersEn: string[];
  blockersBn: string[];
  explanationEn: string[];
  explanationBn: string[];
  dataStatus: DataStatus;
  dxyDataStatus: DataStatus;
  newsLockoutActive: boolean;
  newsLockoutEvent?: string;
}

export interface TimeframeSummary {
  timeframe: Timeframe;
  trend: 'BULLISH' | 'BEARISH' | 'RANGING';
  emaStack: 'BULLISH' | 'BEARISH' | 'MIXED';
  rsi14: number | null;
  adx14: number | null;
  macdHist: number | null;
  lastClose: number | null;
  structure: 'UPTREND' | 'DOWNTREND' | 'RANGING';
  bias: 'STRONG BUY' | 'BUY' | 'WAIT' | 'SELL' | 'STRONG SELL';
  dataStatus: DataStatus;
  lastCandleTime: number | null;
}

export interface EconomicEvent {
  id: string;
  title: string;
  country: string;
  dateIso: string;
  timestamp: number;
  impact: 'High' | 'Medium' | 'Low' | 'Holiday';
  forecast: string;
  previous: string;
  isKeyGoldEvent: boolean;
  category: 'CPI' | 'NFP' | 'FOMC' | 'RATES' | 'PCE' | 'UNEMPLOYMENT' | 'USD' | 'OTHER';
  minutesUntil: number;
}

export interface NewsResponse {
  available: boolean;
  providerName: string;
  fetchedAt: number;
  error?: string;
  events: EconomicEvent[];
  activeLockout: EconomicEvent | null;
  nextHighImpact: EconomicEvent | null;
}

export interface MarketAnalysisPayload {
  timeframe: Timeframe;
  fetchedAt: number;
  spotGold: SpotQuote;
  gold: InstrumentSeries;
  dxy: InstrumentSeries;
  goldIndicators: IndicatorSnapshot;
  goldSeries: IndicatorSeries;
  dxyIndicators: IndicatorSnapshot;
  dxySeries: IndicatorSeries;
  structure: StructureAnalysis;
  dxyAnalysis: DxyAnalysis;
  mtf: TimeframeSummary[];
  signal: TradeSignal;
  news: NewsResponse;
}

export interface BacktestConfig {
  timeframe: Timeframe;
  spreadPerOz: number;
  slippagePerOz: number;
  riskPctPerTrade: number;
  inSampleRatio: number; // e.g. 0.7
  initialBalance: number;
  tpTargetR: number; // e.g. 1.5 or 2.0
  minConfluencePct: number; // e.g. 58
}

export interface BacktestTrade {
  id: number;
  entryTime: number;
  exitTime: number;
  direction: 'BUY' | 'SELL';
  segment: 'IN_SAMPLE' | 'OUT_OF_SAMPLE';
  entryPrice: number;
  exitPrice: number;
  stopLoss: number;
  takeProfit: number;
  outcome: 'WIN' | 'LOSS' | 'OPEN_END';
  rMultiple: number;
  pnlUsd: number;
  equityAfter: number;
  score: number;
  reason: string;
}

export interface BacktestMetrics {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  lossRate: number;
  profitFactor: number;
  netPnlUsd: number;
  netReturnPct: number;
  maxDrawdownPct: number;
  avgRR: number;
  expectancyR: number;
  totalCostsUsd: number;
  sampleWarning: boolean;
}

export interface BacktestResult {
  timeframe: Timeframe;
  candlesTested: number;
  dateStart: number | null;
  dateEnd: number | null;
  config: BacktestConfig;
  all: BacktestMetrics;
  inSample: BacktestMetrics;
  outOfSample: BacktestMetrics;
  trades: BacktestTrade[];
  equityCurve: { time: number; equity: number; segment: 'IN_SAMPLE' | 'OUT_OF_SAMPLE' }[];
  dataWarning?: string;
}

export interface PaperTrade {
  id: string;
  createdAt: number;
  timeframe: Timeframe;
  direction: 'BUY' | 'SELL';
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  takeProfit3: number;
  lotSize: number;
  riskUsd: number;
  status: 'OPEN' | 'TP1_HIT' | 'TP2_HIT' | 'TP3_HIT' | 'SL_HIT' | 'CLOSED_MANUAL';
  closedAt?: number;
  closePrice?: number;
  pnlUsd?: number;
  rMultiple?: number;
  signalId?: string;
}

export interface SavedSignalRecord {
  id: string;
  savedAt: number;
  candleTimestamp: number | null;
  timeframe: Timeframe;
  action: SignalAction;
  entryPrice: number | null;
  stopLoss: number | null;
  takeProfit1: number | null;
  takeProfit2: number | null;
  takeProfit3: number | null;
  rr1: number | null;
  confluenceScore: number;
  maxConfluenceScore: number;
  dxyBias: DxyBias;
  dxyConfirmation: DxyConfirmation;
  priceSourceLabel: string;
  outcome: 'PENDING' | 'TP1' | 'TP2' | 'TP3' | 'SL' | 'CANCELLED';
}

export interface RiskPrefs {
  accountBalance: number;
  riskPct: number;
  spreadPoints: number; // 1 point = $0.01/oz on Exness XAUUSD Standard
  dailyMaxLossPct: number;
}
