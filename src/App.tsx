import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BellOff,
  BookOpen,
  CandlestickChart as CandleIcon,
  Download,
  History,
  Menu,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  WifiOff,
  X,
} from 'lucide-react';
import { TIMEFRAMES, type MarketAnalysisPayload, type Timeframe } from '../shared/types.ts';
import { AndroidGuideView } from './components/AndroidGuideView.tsx';
import { AnalysisView } from './components/AnalysisView.tsx';
import { BacktestView } from './components/BacktestView.tsx';
import { CandlestickChart } from './components/CandlestickChart.tsx';
import { JournalView } from './components/JournalView.tsx';
import { NewsCalendar } from './components/NewsCalendar.tsx';
import { RiskCalculator } from './components/RiskCalculator.tsx';
import { SignalPanel } from './components/SignalPanel.tsx';
import { useNotifications } from './hooks/useNotifications.ts';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall.ts';
import { useTradingStore } from './hooks/useTradingStore.ts';
import { TRANSLATIONS } from './i18n/translations.ts';

type ActiveView = 'overview' | 'charts' | 'analysis' | 'backtest' | 'news' | 'journal' | 'risk' | 'guide';

function fmtAgo(epochSec: number | null): string {
  if (!epochSec) return '—';
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - epochSec);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function statusTone(status: string): string {
  if (status === 'LIVE') return 'text-[#22C55E]';
  if (status === 'DELAYED') return 'text-[#EAB308]';
  return 'text-[#EF4444]';
}

export default function App() {
  const store = useTradingStore();
  const { lang, setLang } = store;
  const t = TRANSLATIONS[lang];
  const isOnline = useOnlineStatus();
  const pwa = usePWAInstall();
  const notif = useNotifications();

  const [view, setView] = useState<ActiveView>('overview');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [data, setData] = useState<MarketAnalysisPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState<boolean>(false);
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);

  const prevActionRef = useRef<string | null>(null);

  const loadAnalysis = useCallback(
    async (tf: Timeframe, force = false) => {
      if (force) setRefreshing(true);
      else setLoading((prev) => (data === null ? true : prev));
      setError(null);

      try {
        const res = await fetch(`/api/analysis?tf=${encodeURIComponent(tf)}${force ? '&refresh=1' : ''}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as MarketAnalysisPayload;
        setData(payload);

        // Save latest summary to localStorage for offline fallback
        try {
          localStorage.setItem(`gold_ai_signal_cache_${tf}`, JSON.stringify(payload));
        } catch {}

        // Trigger notifications with deduplication
        const sig = payload.signal;
        if (sig.action === 'BUY' || sig.action === 'STRONG BUY') {
          notif.notifyOnce(
            `sig_${sig.id}`,
            `GOLD AI SIGNAL · ${sig.action} (${tf.toUpperCase()})`,
            `Entry ${sig.entryPrice?.toFixed(2) ?? '—'} · SL ${sig.stopLoss?.toFixed(2) ?? '—'} · TP1 ${sig.takeProfit1?.toFixed(2) ?? '—'}`
          );
        } else if (sig.action === 'SELL' || sig.action === 'STRONG SELL') {
          notif.notifyOnce(
            `sig_${sig.id}`,
            `GOLD AI SIGNAL · ${sig.action} (${tf.toUpperCase()})`,
            `Entry ${sig.entryPrice?.toFixed(2) ?? '—'} · SL ${sig.stopLoss?.toFixed(2) ?? '—'} · TP1 ${sig.takeProfit1?.toFixed(2) ?? '—'}`
          );
        } else if (
          prevActionRef.current &&
          prevActionRef.current !== 'WAIT' &&
          sig.action === 'WAIT'
        ) {
          notif.notifyOnce(
            `cancel_${tf}_${sig.candleTimestamp}`,
            `GOLD AI SIGNAL · Setup Cancelled (${tf.toUpperCase()})`,
            'Conditions moved back to WAIT.'
          );
        }
        prevActionRef.current = sig.action;

        // High-impact news alert
        if (payload.news.activeLockout) {
          notif.notifyOnce(
            `news_${payload.news.activeLockout.id}`,
            'High-Impact USD News Alert',
            `${payload.news.activeLockout.title} — signals locked to WAIT.`
          );
        }

        // Check open paper trades against real live price
        if (payload.gold.livePrice) {
          store.evaluatePaperTrades(payload.gold.livePrice, (trade, evt) => {
            notif.notifyOnce(
              `paper_${trade.id}_${evt}`,
              `Paper Trade ${evt.replace('_', ' ')}`,
              `${trade.direction} ${trade.timeframe.toUpperCase()} closed at ${trade.closePrice?.toFixed(2)} (${trade.pnlUsd && trade.pnlUsd >= 0 ? '+' : ''}$${trade.pnlUsd?.toFixed(2)})`
            );
          });
        }
      } catch (err) {
        // Fallback to cached snapshot if offline or temporarily unreachable
        try {
          const cached = localStorage.getItem(`gold_ai_signal_cache_${tf}`);
          if (cached && !data) {
            setData(JSON.parse(cached) as MarketAnalysisPayload);
          }
        } catch {}
        setError(err instanceof Error ? err.message : 'Unable to reach market server');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [data, notif, store]
  );

  useEffect(() => {
    loadAnalysis(timeframe, false);
    const id = window.setInterval(() => loadAnalysis(timeframe, false), 60_000);
    return () => window.clearInterval(id);
  }, [timeframe]);

  const handleOpenPaperFromSignal = () => {
    if (!data || data.signal.action === 'WAIT') return;
    const s = data.signal;
    if (
      s.entryPrice === null ||
      s.stopLoss === null ||
      s.takeProfit1 === null ||
      s.takeProfit2 === null ||
      s.takeProfit3 === null
    ) {
      return;
    }
    const direction = s.action.includes('BUY') ? 'BUY' : 'SELL';
    const riskUsd = store.riskPrefs.accountBalance * (store.riskPrefs.riskPct / 100);
    const riskPerOz = Math.max(Math.abs(s.entryPrice - s.stopLoss), 0.1);
    const lotSize = Math.max(0.01, Math.floor((riskUsd / (riskPerOz * 100)) * 100) / 100);

    store.openPaperTrade({
      timeframe: s.timeframe,
      direction,
      entryPrice: s.entryPrice,
      stopLoss: s.stopLoss,
      takeProfit1: s.takeProfit1,
      takeProfit2: s.takeProfit2,
      takeProfit3: s.takeProfit3,
      lotSize,
      riskUsd: Number(riskUsd.toFixed(2)),
      signalId: s.id,
    });
  };

  const handleSelectTf = (tf: Timeframe) => {
    setTimeframe(tf);
    if (view === 'analysis') setView('overview');
  };

  const navDesktop: { id: ActiveView; label: string }[] = [
    { id: 'overview', label: t.navOverview },
    { id: 'analysis', label: t.navAnalysis },
    { id: 'backtest', label: t.navBacktest },
    { id: 'news', label: t.navNews },
    { id: 'guide', label: t.navGuide },
  ];

  const isSignalSaved = data ? store.savedSignals.some((s) => s.id === data.signal.id) : false;

  return (
    <div className="min-h-screen bg-[#070B12] text-[#E6ECF5] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar (48px mobile / 60px desktop) */}
      <header className="sticky top-0 z-30 h-12 sm:h-15 bg-[#070B12]/95 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setView('overview')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-[#E5C158] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.brand}
          </button>

          {/* Zone 2: 5 clean single-line text nav links (desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navDesktop.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  view === item.id
                    ? 'border-[#D4AF37] text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action (Bangla / English language switch) */}
          <button
            type="button"
            onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}
            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[#E5C158] hover:bg-[#D4AF37]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'bn' ? 'English' : 'বাংলা'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-4 pb-24 md:pb-12 space-y-5">
        {/* Offline Banner */}
        {!isOnline && (
          <div className="rounded-lg border border-[#EAB308]/40 bg-[#EAB308]/10 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-200">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t.offlineMsg}</span>
          </div>
        )}

        {/* Workspace Toolbar (Timeframe selector + utility actions below header) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0D1422] border border-slate-800/80 rounded-lg overflow-x-auto max-w-full">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`min-h-[36px] min-w-[46px] px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  timeframe === tf
                    ? 'bg-[#D4AF37] text-[#070B12]'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Desktop quick links for Journal & Risk */}
            <button
              type="button"
              onClick={() => setView('journal')}
              className={`hidden md:inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'journal'
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[#E5C158]'
                  : 'border-slate-800 text-slate-300 hover:bg-slate-800/60'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              {t.navHistory}
            </button>
            <button
              type="button"
              onClick={() => setView('risk')}
              className={`hidden md:inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'risk'
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[#E5C158]'
                  : 'border-slate-800 text-slate-300 hover:bg-slate-800/60'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Risk
            </button>

            {notif.supported && (
              <button
                type="button"
                onClick={notif.toggleNotifications}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  notif.enabled
                    ? 'border-[#22C55E]/50 bg-[#22C55E]/10 text-[#22C55E]'
                    : 'border-slate-800 bg-[#0D1422] text-slate-300 hover:bg-slate-800/60'
                }`}
              >
                {notif.enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                {notif.enabled ? t.alertsOn : t.alerts}
              </button>
            )}

            {!pwa.isInstalled && (pwa.isInstallable || pwa.isIOS) && (
              <button
                type="button"
                onClick={() => (pwa.isInstallable ? pwa.install() : setShowIOSGuide(true))}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#D4AF37] text-[#070B12] hover:bg-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.installApp}
              </button>
            )}

            <button
              type="button"
              onClick={() => loadAnalysis(timeframe, true)}
              disabled={refreshing}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-800 bg-[#0D1422] text-slate-200 hover:bg-slate-800/70 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? t.refreshing : t.refresh}
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && !data && (
          <div className="bg-[#0D1422] border border-slate-800/80 rounded-xl p-10 text-center space-y-3">
            <RefreshCw className="w-6 h-6 text-[#D4AF37] animate-spin mx-auto" />
            <p className="text-sm text-slate-300">{t.loadingMarket}</p>
          </div>
        )}

        {/* Fatal Error State (no cached data) */}
        {error && !data && !loading && (
          <div className="bg-[#0D1422] border border-[#EF4444]/40 rounded-xl p-8 text-center space-y-3">
            <AlertTriangle className="w-6 h-6 text-[#EF4444] mx-auto" />
            <p className="text-sm text-slate-200">{t.errorMarket}</p>
            <p className="text-xs font-mono text-slate-500">{error}</p>
            <button
              type="button"
              onClick={() => loadAnalysis(timeframe, true)}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4AF37] text-[#070B12] cursor-pointer"
            >
              {t.retry}
            </button>
          </div>
        )}

        {data && (
          <>
            {/* Top Live Price Strip: Gold Live Price + DXY Live Price */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
              {/* 1. Gold Live Price */}
              <div className="bg-[#0D1422] border border-slate-800/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-400">{t.goldLivePrice}</div>
                    <div className="mt-1 flex items-baseline gap-3">
                      <span className="font-mono text-3xl sm:text-4xl font-bold text-[#E5C158] tabular-nums">
                        {data.gold.livePrice !== null ? `$${data.gold.livePrice.toFixed(2)}` : 'N/A'}
                      </span>
                      {data.gold.changePct !== null && (
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            data.gold.changePct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                          }`}
                        >
                          {data.gold.changePct >= 0 ? '+' : ''}
                          {data.gold.changePct.toFixed(2)}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-mono">
                    <div className={`font-semibold ${statusTone(data.gold.quality.status)}`}>
                      {data.gold.quality.status}
                    </div>
                    <div className="text-slate-500 mt-0.5">{fmtAgo(data.gold.quality.lastCandleTime)}</div>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-800/60 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 tabular-nums">
                  <span>{data.spotGold.isAvailable ? t.spotPriceLabel : data.gold.quality.symbolUsed}</span>
                  <span aria-hidden="true">·</span>
                  <span>OHLC: {data.gold.quality.symbolUsed}</span>
                  {data.gold.basisDiff !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.basisSpread}: {data.gold.basisDiff >= 0 ? '+' : ''}
                        {data.gold.basisDiff.toFixed(2)}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{t.completedCandles}: {data.gold.quality.completedCandles}</span>
                </div>
              </div>

              {/* 2. DXY Live Price */}
              <div className="bg-[#0D1422] border border-slate-800/80 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-400">{t.dxyLivePrice}</div>
                    <div className="mt-1 flex items-baseline gap-3">
                      <span className="font-mono text-3xl sm:text-4xl font-bold text-slate-100 tabular-nums">
                        {data.dxy.livePrice !== null ? data.dxy.livePrice.toFixed(3) : 'N/A'}
                      </span>
                      {data.dxy.changePct !== null && (
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            data.dxy.changePct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                          }`}
                        >
                          {data.dxy.changePct >= 0 ? '+' : ''}
                          {data.dxy.changePct.toFixed(2)}%
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right text-[11px] font-mono">
                    <div className={`font-semibold ${statusTone(data.dxy.quality.status)}`}>
                      {data.dxy.quality.status}
                    </div>
                    <div className="text-slate-500 mt-0.5">{fmtAgo(data.dxy.quality.lastCandleTime)}</div>
                  </div>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-800/60 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400 tabular-nums">
                  <span>{t.dxySub}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      data.dxyAnalysis.bias === 'DXY_BULLISH'
                        ? 'text-[#22C55E]'
                        : data.dxyAnalysis.bias === 'DXY_BEARISH'
                        ? 'text-[#EF4444]'
                        : 'text-[#EAB308]'
                    }
                  >
                    {data.dxyAnalysis.bias.replace('_', ' ')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Corr20: {data.dxyAnalysis.correlation20?.toFixed(2) ?? '—'}</span>
                </div>
              </div>
            </div>

            {/* Active High-Impact News Lockout Strip */}
            {data.news.activeLockout && view !== 'news' && (
              <div className="rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-rose-200">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0" />
                  <span>
                    <strong>{t.newsLockoutBanner}:</strong> {data.news.activeLockout.title}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setView('news')}
                  className="text-xs font-semibold text-[#E5C158] hover:underline cursor-pointer"
                >
                  {t.navNews}
                </button>
              </div>
            )}

            {/* VIEW ROUTER */}
            {view === 'overview' && (
              <div className="space-y-6">
                <SignalPanel
                  signal={data.signal}
                  lang={lang}
                  isSaved={isSignalSaved}
                  onSaveSignal={() => store.saveSignal(data.signal)}
                  onOpenPaperTrade={handleOpenPaperFromSignal}
                />

                {/* Gold + DXY Charts side by side on desktop */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  <div className="xl:col-span-8">
                    <CandlestickChart
                      title={`${t.goldChartTitle} · ${data.gold.quality.symbolUsed} (${timeframe.toUpperCase()})`}
                      subtitle={`${data.gold.quality.providerName} · ${t.lastUpdated}: ${fmtAgo(data.gold.quality.lastCandleTime)}`}
                      candles={data.gold.candles}
                      indicators={data.goldSeries}
                      signal={data.signal}
                      basisDiff={data.gold.basisDiff}
                      structureEvents={data.structure.events}
                      zones={[...data.structure.supportZones, ...data.structure.resistanceZones]}
                      height={360}
                      precision={2}
                    />
                  </div>
                  <div className="xl:col-span-4">
                    <CandlestickChart
                      title={`${t.dxyChartTitle} · DX-Y.NYB (${timeframe.toUpperCase()})`}
                      subtitle={`${data.dxy.quality.providerName} · ${t.lastUpdated}: ${fmtAgo(data.dxy.quality.lastCandleTime)}`}
                      candles={data.dxy.candles}
                      indicators={data.dxySeries}
                      height={360}
                      precision={3}
                    />
                  </div>
                </div>

                {/* Compact Risk Calculator + News Preview on Overview */}
                <RiskCalculator
                  lang={lang}
                  signal={data.signal}
                  liveGoldPrice={data.gold.livePrice}
                  riskPrefs={store.riskPrefs}
                  onChangePrefs={store.setRiskPrefs}
                />
              </div>
            )}

            {view === 'charts' && (
              <div className="space-y-5">
                <CandlestickChart
                  title={`${t.goldChartTitle} · ${data.gold.quality.symbolUsed} (${timeframe.toUpperCase()})`}
                  subtitle={`${data.gold.quality.providerName}`}
                  candles={data.gold.candles}
                  indicators={data.goldSeries}
                  signal={data.signal}
                  basisDiff={data.gold.basisDiff}
                  structureEvents={data.structure.events}
                  zones={[...data.structure.supportZones, ...data.structure.resistanceZones]}
                  height={400}
                  precision={2}
                />
                <CandlestickChart
                  title={`${t.dxyChartTitle} · DX-Y.NYB (${timeframe.toUpperCase()})`}
                  subtitle={`${data.dxy.quality.providerName}`}
                  candles={data.dxy.candles}
                  indicators={data.dxySeries}
                  height={320}
                  precision={3}
                />
              </div>
            )}

            {view === 'analysis' && (
              <AnalysisView data={data} lang={lang} onSelectTimeframe={handleSelectTf} />
            )}

            {view === 'backtest' && <BacktestView initialTimeframe={timeframe} lang={lang} />}

            {view === 'news' && <NewsCalendar news={data.news} lang={lang} />}

            {view === 'journal' && (
              <JournalView
                lang={lang}
                liveGoldPrice={data.gold.livePrice}
                paperTrades={store.paperTrades}
                savedSignals={store.savedSignals}
                onClosePaper={store.closePaperTradeManual}
                onDeletePaper={store.deletePaperTrade}
                onClearPaper={store.clearPaperTrades}
                onUpdateSignalOutcome={store.updateSignalOutcome}
                onDeleteSignal={store.deleteSignal}
                onClearSignals={store.clearSignals}
              />
            )}

            {view === 'risk' && (
              <RiskCalculator
                lang={lang}
                signal={data.signal}
                liveGoldPrice={data.gold.livePrice}
                riskPrefs={store.riskPrefs}
                onChangePrefs={store.setRiskPrefs}
              />
            )}

            {view === 'guide' && <AndroidGuideView lang={lang} />}
          </>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="hidden md:block border-t border-slate-800/70 py-5 px-6 text-center text-xs text-slate-500 space-y-1">
        <div>{t.freeNotice}</div>
        <div>{t.disclaimerShort}</div>
      </footer>

      {/* Mobile Bottom Thumb Tab Bar (60px height — combined w/ 48px header = 108px < 15% of 800px phone screen) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-[#070B12]/95 backdrop-blur-md border-t border-slate-800/80 grid grid-cols-5 items-center pb-safe">
        {[
          { id: 'overview' as const, label: t.tabSignal, Icon: TrendingUp },
          { id: 'charts' as const, label: t.tabCharts, Icon: CandleIcon },
          { id: 'analysis' as const, label: t.tabAnalysis, Icon: Activity },
          { id: 'backtest' as const, label: t.tabBacktest, Icon: BarChart3 },
        ].map(({ id, label, Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => { setView(id); setMoreOpen(false); }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                active ? 'text-[#E5C158]' : 'text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
            moreOpen || ['news', 'journal', 'risk', 'guide'].includes(view) ? 'text-[#E5C158]' : 'text-slate-400'
          }`}
        >
          {moreOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          <span>{t.tabMore}</span>
        </button>
      </nav>

      {/* Mobile More Bottom Sheet */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full bg-[#0D1422] border-t border-slate-800 rounded-t-2xl p-4 pb-8 space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-slate-700 rounded-full mx-auto mb-3" />
            {[
              { id: 'news' as const, label: t.newsTitle, Icon: ShieldAlert },
              { id: 'journal' as const, label: t.historyTitle, Icon: History },
              { id: 'risk' as const, label: t.riskTitle, Icon: Activity },
              { id: 'guide' as const, label: t.guideTitle, Icon: BookOpen },
            ].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => { setView(id); setMoreOpen(false); }}
                className={`w-full min-h-[48px] flex items-center gap-3 px-4 rounded-xl text-left text-sm font-medium transition-colors cursor-pointer ${
                  view === id ? 'bg-[#D4AF37]/15 text-[#E5C158]' : 'text-slate-200 hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
            <p className="text-[11px] text-slate-500 px-4 pt-2">{t.disclaimerShort}</p>
          </div>
        </div>
      )}

      {/* iOS Safari Install Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#0D1422] border border-slate-800 p-6 space-y-3">
            <h3 className="font-display text-base font-semibold text-slate-100">Install on iPhone / iPad</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-lg bg-[#D4AF37] text-[#070B12] text-sm font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
