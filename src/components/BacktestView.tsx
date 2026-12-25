import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Play, RefreshCw } from 'lucide-react';
import { TIMEFRAMES, type BacktestMetrics, type BacktestResult, type Timeframe } from '../../shared/types.ts';
import { TRANSLATIONS, type Lang } from '../i18n/translations.ts';

interface BacktestViewProps {
  initialTimeframe: Timeframe;
  lang: Lang;
}

interface CompareRow {
  timeframe: Timeframe;
  candlesTested: number;
  all: BacktestMetrics;
  inSample: BacktestMetrics;
  outOfSample: BacktestMetrics;
  dataWarning?: string;
}

function EquityChart({
  curve,
  initialBalance,
}: {
  curve: BacktestResult['equityCurve'];
  initialBalance: number;
}) {
  if (curve.length < 2) {
    return (
      <div className="h-48 flex items-center justify-center text-xs text-slate-500 bg-[#080D17] rounded-lg border border-slate-800/70">
        Not enough trades to render equity curve.
      </div>
    );
  }
  const w = 720;
  const h = 200;
  const pad = 20;
  const vals = curve.map((c) => c.equity);
  const minV = Math.min(initialBalance, ...vals) * 0.99;
  const maxV = Math.max(initialBalance, ...vals) * 1.01;
  const range = Math.max(maxV - minV, 1);

  const toX = (i: number) => pad + (i / (curve.length - 1)) * (w - pad * 2);
  const toY = (v: number) => h - pad - ((v - minV) / range) * (h - pad * 2);

  const baseY = toY(initialBalance);
  const splitIdx = curve.findIndex((c) => c.segment === 'OUT_OF_SAMPLE');

  const inPts = curve
    .slice(0, splitIdx >= 0 ? splitIdx + 1 : curve.length)
    .map((c, i) => `${toX(i).toFixed(1)},${toY(c.equity).toFixed(1)}`)
    .join(' ');

  const outPts =
    splitIdx >= 0
      ? curve
          .slice(splitIdx)
          .map((c, i) => `${toX(splitIdx + i).toFixed(1)},${toY(c.equity).toFixed(1)}`)
          .join(' ')
      : '';

  return (
    <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] mb-2">
        <div className="flex items-center gap-4">
          <span className="text-[#E5C158] font-medium">In-Sample</span>
          <span className="text-sky-400 font-medium">Out-of-Sample</span>
        </div>
        <span className="font-mono tabular-nums text-slate-400">
          Start ${initialBalance.toFixed(0)} → End ${curve[curve.length - 1].equity.toFixed(2)}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 sm:h-52" preserveAspectRatio="none">
        <line x1={pad} y1={baseY} x2={w - pad} y2={baseY} stroke="rgba(148,163,184,0.22)" strokeDasharray="4 4" />
        {splitIdx > 0 && (
          <line
            x1={toX(splitIdx)}
            y1={pad}
            x2={toX(splitIdx)}
            y2={h - pad}
            stroke="rgba(56,189,248,0.35)"
            strokeDasharray="3 3"
          />
        )}
        <polyline fill="none" stroke="#E5C158" strokeWidth="2.2" points={inPts} />
        {outPts && <polyline fill="none" stroke="#38BDF8" strokeWidth="2.2" points={outPts} />}
      </svg>
    </div>
  );
}

export function BacktestView({ initialTimeframe, lang }: BacktestViewProps) {
  const t = TRANSLATIONS[lang];
  const [timeframe, setTimeframe] = useState<Timeframe>(initialTimeframe);
  const [spread, setSpread] = useState(0.30);
  const [slippage, setSlippage] = useState(0.10);
  const [riskPct, setRiskPct] = useState(1.0);
  const [tpR, setTpR] = useState(1.8);
  const [minScore, setMinScore] = useState(55);
  const [splitPct, setSplitPct] = useState(70);
  const [balance, setBalance] = useState(1000);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(BacktestResult & { symbolUsed?: string; providerName?: string }) | null>(null);
  const [compareRows, setCompareRows] = useState<CompareRow[]>([]);
  const [segmentView, setSegmentView] = useState<'all' | 'inSample' | 'outOfSample'>('outOfSample');

  const run = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = new URLSearchParams({
        tf: timeframe,
        spread: String(spread),
        slippage: String(slippage),
        risk: String(riskPct),
        tpR: String(tpR),
        minScore: String(minScore),
        split: String(splitPct / 100),
        balance: String(balance),
      });
      const [btRes, cmpRes] = await Promise.all([
        fetch(`/api/backtest?${q.toString()}`),
        fetch(`/api/backtest/compare?${q.toString()}`),
      ]);
      if (!btRes.ok) throw new Error(`HTTP ${btRes.status}`);
      const btData = await btRes.json();
      setResult(btData);
      if (cmpRes.ok) {
        const cmpData = await cmpRes.json();
        setCompareRows(cmpData.rows ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backtest failed');
    } finally {
      setLoading(false);
    }
  }, [timeframe, spread, slippage, riskPct, tpR, minScore, splitPct, balance]);

  useEffect(() => {
    run();
  }, []);

  const m: BacktestMetrics | null = result ? result[segmentView] : null;

  return (
    <div className="space-y-6">
      <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800/70">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">{t.backtestTitle}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{t.backtestDisclaimer}</p>
          </div>
          <button
            type="button"
            onClick={run}
            disabled={loading}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#D4AF37] text-[#070B12] hover:bg-[#E5C158] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {loading ? t.runningBacktest : t.runBacktest}
          </button>
        </div>

        {/* Parameters */}
        <div className="p-4 sm:p-6 border-b border-slate-800/70 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Timeframe</span>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as Timeframe)}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono"
            >
              {TIMEFRAMES.map((tf) => (
                <option key={tf} value={tf}>{tf.toUpperCase()}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.spreadLabel}</span>
            <input
              type="number"
              step="0.05"
              min="0"
              max="5"
              value={spread}
              onChange={(e) => setSpread(Number(e.target.value))}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.slippageLabel}</span>
            <input
              type="number"
              step="0.05"
              min="0"
              max="3"
              value={slippage}
              onChange={(e) => setSlippage(Number(e.target.value))}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.riskPercent}</span>
            <input
              type="number"
              step="0.25"
              min="0.25"
              max="5"
              value={riskPct}
              onChange={(e) => setRiskPct(Number(e.target.value))}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.tpTargetLabel}</span>
            <input
              type="number"
              step="0.1"
              min="1.0"
              max="4.0"
              value={tpR}
              onChange={(e) => setTpR(Number(e.target.value))}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.minScoreLabel}</span>
            <input
              type="number"
              step="5"
              min="45"
              max="85"
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.splitLabel}</span>
            <input
              type="number"
              step="5"
              min="50"
              max="85"
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1 lg:col-span-2">
            <span className="text-slate-400">{t.accountBalance}</span>
            <input
              type="number"
              step="100"
              min="100"
              value={balance}
              onChange={(e) => setBalance(Math.max(100, Number(e.target.value)))}
              className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 text-xs text-rose-200">{error}</div>
          )}

          {result?.dataWarning && (
            <div className="p-3 rounded-lg border border-[#EAB308]/40 bg-[#EAB308]/10 text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{result.dataWarning}</span>
            </div>
          )}

          {result && m && (
            <>
              {/* Segment switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#080D17] border border-slate-800 rounded-lg text-xs">
                  {([
                    ['outOfSample', t.outOfSample],
                    ['inSample', t.inSample],
                    ['all', t.allTrades],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSegmentView(key)}
                      className={`min-h-[34px] px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        segmentView === key ? 'bg-[#D4AF37] text-[#070B12]' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="text-xs text-slate-400 font-mono tabular-nums">
                  {result.symbolUsed} · {result.candlesTested} bars tested
                </div>
              </div>

              {(m.sampleWarning || (m.totalTrades > 0 && m.profitFactor <= 1)) && (
                <div className="rounded-lg border border-[#EAB308]/35 bg-[#EAB308]/[0.06] p-3 text-xs text-amber-200 space-y-1">
                  {m.sampleWarning && <div>{t.sampleWarn}</div>}
                  {m.totalTrades > 0 && m.profitFactor <= 1 && <div>{t.negPfWarn}</div>}
                </div>
              )}

              {/* KPI grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">{t.totalTrades} (W / L)</div>
                  <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums mt-1">
                    {m.totalTrades} <span className="text-xs text-slate-400">({m.wins}/{m.losses})</span>
                  </div>
                </div>
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">{t.winRate} / {t.lossRate}</div>
                  <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums mt-1">
                    {m.winRate.toFixed(1)}% <span className="text-xs text-slate-400">/ {m.lossRate.toFixed(1)}%</span>
                  </div>
                </div>
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">{t.profitFactor}</div>
                  <div className={`font-mono text-lg font-semibold tabular-nums mt-1 ${m.profitFactor > 1 ? 'text-[#22C55E]' : m.totalTrades === 0 ? 'text-slate-300' : 'text-[#EF4444]'}`}>
                    {m.profitFactor.toFixed(2)}
                  </div>
                </div>
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">{t.maxDrawdown}</div>
                  <div className="font-mono text-lg font-semibold text-[#EF4444] tabular-nums mt-1">
                    {m.maxDrawdownPct.toFixed(2)}%
                  </div>
                </div>
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">{t.avgRR}</div>
                  <div className="font-mono text-lg font-semibold text-slate-100 tabular-nums mt-1">
                    1:{m.avgRR.toFixed(2)}
                  </div>
                </div>
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">{t.expectancy}</div>
                  <div className={`font-mono text-lg font-semibold tabular-nums mt-1 ${m.expectancyR >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                    {m.expectancyR >= 0 ? '+' : ''}{m.expectancyR.toFixed(2)}R
                  </div>
                </div>
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">Net PnL</div>
                  <div className={`font-mono text-lg font-semibold tabular-nums mt-1 ${m.netPnlUsd >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                    {m.netPnlUsd >= 0 ? '+' : ''}${m.netPnlUsd.toFixed(2)}
                  </div>
                </div>
                <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3.5">
                  <div className="text-[11px] text-slate-400">{t.estCosts}</div>
                  <div className="font-mono text-lg font-semibold text-slate-300 tabular-nums mt-1">
                    ${m.totalCostsUsd.toFixed(2)}
                  </div>
                </div>
              </div>

              {/* Equity Curve */}
              <EquityChart curve={result.equityCurve} initialBalance={result.config.initialBalance} />
            </>
          )}
        </div>
      </section>

      {/* Timeframe Comparison */}
      {compareRows.length > 0 && (
        <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70">
            <h3 className="font-display text-base font-semibold text-slate-100">{t.tfComparison}</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800/70">
                  <th className="py-2.5 px-4 text-left font-medium">TF</th>
                  <th className="py-2.5 px-3 text-right font-medium">Bars</th>
                  <th className="py-2.5 px-3 text-right font-medium">All Trades</th>
                  <th className="py-2.5 px-3 text-right font-medium">Win %</th>
                  <th className="py-2.5 px-3 text-right font-medium">PF (All)</th>
                  <th className="py-2.5 px-3 text-right font-medium">OOS Trades</th>
                  <th className="py-2.5 px-3 text-right font-medium">OOS PF</th>
                  <th className="py-2.5 px-4 text-right font-medium">Max DD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
                {compareRows.map((r) => (
                  <tr key={r.timeframe} className="hover:bg-slate-800/35">
                    <td className="py-2.5 px-4 font-semibold text-slate-100">{r.timeframe.toUpperCase()}</td>
                    <td className="py-2.5 px-3 text-right text-slate-400">{r.candlesTested}</td>
                    <td className="py-2.5 px-3 text-right text-slate-200">{r.all.totalTrades}</td>
                    <td className="py-2.5 px-3 text-right text-slate-200">{r.all.winRate.toFixed(1)}%</td>
                    <td className={`py-2.5 px-3 text-right font-semibold ${r.all.profitFactor > 1 ? 'text-[#22C55E]' : r.all.totalTrades === 0 ? 'text-slate-500' : 'text-[#EF4444]'}`}>
                      {r.all.profitFactor.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-sky-300">{r.outOfSample.totalTrades}</td>
                    <td className={`py-2.5 px-3 text-right font-semibold ${r.outOfSample.profitFactor > 1 ? 'text-[#22C55E]' : r.outOfSample.totalTrades === 0 ? 'text-slate-500' : 'text-[#EF4444]'}`}>
                      {r.outOfSample.profitFactor.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[#EF4444]">{r.all.maxDrawdownPct.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Trade Log */}
      {result && result.trades.length > 0 && (
        <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70">
            <h3 className="font-display text-base font-semibold text-slate-100">{t.tradeLog}</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800/70">
                  <th className="py-2 px-4 text-left font-medium">#</th>
                  <th className="py-2 px-3 text-left font-medium">Side</th>
                  <th className="py-2 px-3 text-left font-medium">Segment</th>
                  <th className="py-2 px-3 text-right font-medium">Entry</th>
                  <th className="py-2 px-3 text-right font-medium">Exit</th>
                  <th className="py-2 px-3 text-right font-medium">R</th>
                  <th className="py-2 px-4 text-right font-medium">PnL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
                {result.trades.slice(0, 40).map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-800/35">
                    <td className="py-2 px-4 text-slate-400">{tr.id}</td>
                    <td className={`py-2 px-3 font-semibold ${tr.direction === 'BUY' ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>{tr.direction}</td>
                    <td className="py-2 px-3 text-slate-400">{tr.segment === 'IN_SAMPLE' ? 'IS' : 'OOS'}</td>
                    <td className="py-2 px-3 text-right text-slate-200">{tr.entryPrice.toFixed(2)}</td>
                    <td className="py-2 px-3 text-right text-slate-200">{tr.exitPrice.toFixed(2)}</td>
                    <td className={`py-2 px-3 text-right ${tr.rMultiple >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      {tr.rMultiple >= 0 ? '+' : ''}{tr.rMultiple.toFixed(2)}R
                    </td>
                    <td className={`py-2 px-4 text-right font-semibold ${tr.pnlUsd >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      {tr.pnlUsd >= 0 ? '+' : ''}${tr.pnlUsd.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
