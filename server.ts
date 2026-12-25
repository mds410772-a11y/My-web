import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { runBacktest } from './shared/engine/backtestEngine.ts';
import { analyzeDXY } from './shared/engine/dxyEngine.ts';
import { analyzeIndicators } from './shared/engine/indicators.ts';
import { generateTradeSignal, summarizeTimeframe } from './shared/engine/signalEngine.ts';
import { analyzeStructure } from './shared/engine/structure.ts';
import {
  TIMEFRAMES,
  type BacktestConfig,
  type BacktestResult,
  type InstrumentSeries,
  type MarketAnalysisPayload,
  type Timeframe,
} from './shared/types.ts';
import { fetchDxyOHLC, fetchGoldOHLC, fetchGoldSpotQuote } from './server/providers/marketProviders.ts';
import { fetchEconomicNews } from './server/providers/newsProvider.ts';
import { cleanAndValidateSeries } from './server/providers/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CACHE_TTL_MS = 45 * 1000; // 45s polite cache for free public feeds

const VALID_TFS = new Set<Timeframe>(TIMEFRAMES);

function parseTimeframe(raw: unknown): Timeframe {
  const s = String(raw ?? '15m').toLowerCase() as Timeframe;
  return VALID_TFS.has(s) ? s : '15m';
}

function clampNum(raw: unknown, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

const analysisCache = new Map<Timeframe, { expiresAt: number; payload: MarketAnalysisPayload }>();
const seriesCache = new Map<string, { expiresAt: number; series: InstrumentSeries }>();

async function getSeriesCached(
  instrument: 'XAUUSD' | 'DXY',
  timeframe: Timeframe,
  nowSec: number,
  spotQuote?: Awaited<ReturnType<typeof fetchGoldSpotQuote>>
): Promise<InstrumentSeries> {
  const key = `${instrument}_${timeframe}`;
  const cached = seriesCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    // Update live spot price if provided fresh
    if (instrument === 'XAUUSD' && spotQuote?.isAvailable && cached.series.candles.length > 0) {
      const lastFutures = cached.series.candles[cached.series.candles.length - 1].close;
      const prevClose = cached.series.previousClose;
      const changeAbs = prevClose !== null ? Number((spotQuote.price - prevClose).toFixed(3)) : cached.series.changeAbs;
      const changePct =
        changeAbs !== null && prevClose && prevClose > 0
          ? Number(((changeAbs / prevClose) * 100).toFixed(3))
          : cached.series.changePct;
      return {
        ...cached.series,
        livePrice: spotQuote.price,
        basisDiff: Number((spotQuote.price - lastFutures).toFixed(2)),
        changeAbs,
        changePct,
      };
    }
    return cached.series;
  }

  const raw = instrument === 'XAUUSD' ? await fetchGoldOHLC(timeframe) : await fetchDxyOHLC(timeframe);
  const series = cleanAndValidateSeries({
    instrument,
    timeframe,
    raw,
    spotQuote: instrument === 'XAUUSD' ? spotQuote : null,
    nowSec,
  });

  seriesCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, series });
  return series;
}

async function buildAnalysisPayload(timeframe: Timeframe): Promise<MarketAnalysisPayload> {
  const cached = analysisCache.get(timeframe);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.payload;
  }

  const nowSec = Math.floor(Date.now() / 1000);

  // Fetch spot gold, news, primary Gold & DXY, and remaining MTF Gold candles in parallel
  const [spotGold, news, ...goldSeriesList] = await Promise.all([
    fetchGoldSpotQuote(),
    fetchEconomicNews(),
    ...TIMEFRAMES.map((tf) => getSeriesCached('XAUUSD', tf, nowSec)),
  ]);

  const goldByTf = new Map<Timeframe, InstrumentSeries>();
  TIMEFRAMES.forEach((tf, idx) => {
    const s = goldSeriesList[idx];
    if (spotGold.isAvailable && s.candles.length > 0) {
      const lastFutures = s.candles[s.candles.length - 1].close;
      const changeAbs = s.previousClose !== null ? Number((spotGold.price - s.previousClose).toFixed(3)) : s.changeAbs;
      const changePct =
        changeAbs !== null && s.previousClose && s.previousClose > 0
          ? Number(((changeAbs / s.previousClose) * 100).toFixed(3))
          : s.changePct;
      goldByTf.set(tf, {
        ...s,
        livePrice: spotGold.price,
        basisDiff: Number((spotGold.price - lastFutures).toFixed(2)),
        changeAbs,
        changePct,
      });
    } else {
      goldByTf.set(tf, s);
    }
  });

  const gold = goldByTf.get(timeframe)!;
  const dxy = await getSeriesCached('DXY', timeframe, nowSec);

  const { snapshot: goldIndicators, series: goldSeries } = analyzeIndicators(gold.completedCandles, timeframe);
  const { snapshot: dxyIndicators, series: dxySeries } = analyzeIndicators(dxy.completedCandles, timeframe);
  const structure = analyzeStructure(gold.completedCandles);
  const dxyAnalysis = analyzeDXY(dxy.completedCandles, dxyIndicators, gold.completedCandles, dxy.quality.status);

  const mtf = TIMEFRAMES.map((tf) => {
    const s = goldByTf.get(tf)!;
    return summarizeTimeframe(tf, s.completedCandles, s.quality);
  });

  const signal = generateTradeSignal({
    timeframe,
    completedCandles: gold.completedCandles,
    goldQuality: gold.quality,
    dxyQuality: dxy.quality,
    goldIndicators,
    structure,
    dxyAnalysis,
    mtf,
    activeNewsLockout: news.activeLockout,
    liveSpotPrice: spotGold.isAvailable ? spotGold.price : null,
    basisDiff: gold.basisDiff,
  });

  const payload: MarketAnalysisPayload = {
    timeframe,
    fetchedAt: nowSec,
    spotGold,
    gold,
    dxy,
    goldIndicators,
    goldSeries,
    dxyIndicators,
    dxySeries,
    structure,
    dxyAnalysis,
    mtf,
    signal,
    news,
  };

  analysisCache.set(timeframe, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
  return payload;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'GOLD AI SIGNAL',
      timestamp: Math.floor(Date.now() / 1000),
      marketDataMode: 'free-no-key',
    });
  });

  app.get('/api/analysis', async (req, res) => {
    try {
      const tf = parseTimeframe(req.query.tf);
      const force = req.query.refresh === '1';
      if (force) {
        analysisCache.delete(tf);
        seriesCache.delete(`XAUUSD_${tf}`);
        seriesCache.delete(`DXY_${tf}`);
      }
      const payload = await buildAnalysisPayload(tf);
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Market analysis failed',
      });
    }
  });

  app.get('/api/news', async (_req, res) => {
    try {
      const news = await fetchEconomicNews();
      res.json(news);
    } catch (err) {
      res.status(502).json({
        available: false,
        providerName: 'FairEconomy Public Calendar Feed',
        fetchedAt: Math.floor(Date.now() / 1000),
        error: err instanceof Error ? err.message : 'News feed failed',
        events: [],
        activeLockout: null,
        nextHighImpact: null,
      });
    }
  });

  app.get('/api/backtest', async (req, res) => {
    try {
      const tf = parseTimeframe(req.query.tf);
      const config: BacktestConfig = {
        timeframe: tf,
        spreadPerOz: clampNum(req.query.spread, 0.30, 0, 5),
        slippagePerOz: clampNum(req.query.slippage, 0.10, 0, 3),
        riskPctPerTrade: clampNum(req.query.risk, 1.0, 0.25, 5),
        inSampleRatio: clampNum(req.query.split, 0.7, 0.5, 0.85),
        initialBalance: clampNum(req.query.balance, 1000, 100, 1000000),
        tpTargetR: clampNum(req.query.tpR, 1.8, 1.0, 4.0),
        minConfluencePct: clampNum(req.query.minScore, 55, 45, 85),
      };

      const nowSec = Math.floor(Date.now() / 1000);
      const series = await getSeriesCached('XAUUSD', tf, nowSec);
      const result: BacktestResult = runBacktest(series.completedCandles, config);
      res.json({
        ...result,
        symbolUsed: series.quality.symbolUsed,
        providerName: series.quality.providerName,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Backtest execution failed',
      });
    }
  });

  app.get('/api/backtest/compare', async (req, res) => {
    try {
      const spreadPerOz = clampNum(req.query.spread, 0.30, 0, 5);
      const slippagePerOz = clampNum(req.query.slippage, 0.10, 0, 3);
      const riskPctPerTrade = clampNum(req.query.risk, 1.0, 0.25, 5);
      const inSampleRatio = clampNum(req.query.split, 0.7, 0.5, 0.85);
      const initialBalance = clampNum(req.query.balance, 1000, 100, 1000000);
      const tpTargetR = clampNum(req.query.tpR, 1.8, 1.0, 4.0);
      const minConfluencePct = clampNum(req.query.minScore, 55, 45, 85);

      const nowSec = Math.floor(Date.now() / 1000);
      const rows = await Promise.all(
        TIMEFRAMES.map(async (tf) => {
          const series = await getSeriesCached('XAUUSD', tf, nowSec);
          const bt = runBacktest(series.completedCandles, {
            timeframe: tf,
            spreadPerOz,
            slippagePerOz,
            riskPctPerTrade,
            inSampleRatio,
            initialBalance,
            tpTargetR,
            minConfluencePct,
          });
          return {
            timeframe: tf,
            candlesTested: bt.candlesTested,
            all: bt.all,
            inSample: bt.inSample,
            outOfSample: bt.outOfSample,
            dataWarning: bt.dataWarning,
          };
        })
      );
      res.json({ rows });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Backtest comparison failed',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GOLD AI SIGNAL server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server start error:', err);
  process.exit(1);
});
