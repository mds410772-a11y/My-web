import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { MarketAnalysisPayload, Timeframe } from '../../shared/types.ts';
import { TRANSLATIONS, type Lang } from '../i18n/translations.ts';

interface AnalysisViewProps {
  data: MarketAnalysisPayload;
  lang: Lang;
  onSelectTimeframe: (tf: Timeframe) => void;
}

function fmt(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toFixed(digits);
}

function biasColor(bias: string): string {
  if (bias.includes('BUY') || bias === 'BULLISH' || bias === 'UPTREND' || bias === 'DXY_BEARISH') return 'text-[#22C55E]';
  if (bias.includes('SELL') || bias === 'BEARISH' || bias === 'DOWNTREND' || bias === 'DXY_BULLISH') return 'text-[#EF4444]';
  return 'text-[#EAB308]';
}

export function AnalysisView({ data, lang, onSelectTimeframe }: AnalysisViewProps) {
  const t = TRANSLATIONS[lang];
  const { goldIndicators: ind, structure, dxyAnalysis: dxy, mtf } = data;

  const indicatorRows = [
    { label: 'EMA 20', value: fmt(ind.ema20), note: ind.ema20 && data.gold.completedCandles.at(-1) ? (data.gold.completedCandles.at(-1)!.close > ind.ema20 ? 'Above' : 'Below') : '—' },
    { label: 'EMA 50', value: fmt(ind.ema50), note: ind.emaStack },
    { label: 'EMA 100', value: fmt(ind.ema100), note: '' },
    { label: 'EMA 200', value: fmt(ind.ema200), note: ind.ema200 === null ? (lang === 'bn' ? '২০০ বার প্রয়োজন' : 'Need 200 bars') : '' },
    { label: 'RSI 14', value: fmt(ind.rsi14, 1), note: ind.rsi14 !== null ? (ind.rsi14 >= 70 ? 'Overbought' : ind.rsi14 <= 30 ? 'Oversold' : 'Neutral zone') : '—' },
    { label: 'MACD (12,26,9)', value: fmt(ind.macd, 3), note: `Sig ${fmt(ind.macdSignal, 3)} · Hist ${fmt(ind.macdHist, 3)}` },
    { label: 'ADX 14', value: fmt(ind.adx14, 1), note: `+DI ${fmt(ind.plusDI, 1)} / -DI ${fmt(ind.minusDI, 1)}` },
    { label: 'ATR 14', value: `$${fmt(ind.atr14, 2)}`, note: ind.atrPct !== null ? `${ind.atrPct.toFixed(2)}% of price` : '—' },
    { label: ind.vwapLabel, value: fmt(ind.vwap), note: '' },
    { label: t.volatility, value: ind.volatilityRegime, note: ind.volatilityPercentile !== null ? `${ind.volatilityPercentile}th percentile` : '—' },
  ];

  const dxyLabel =
    dxy.bias === 'DXY_BULLISH'
      ? lang === 'bn' ? 'DXY বুলিশ' : 'DXY Bullish'
      : dxy.bias === 'DXY_BEARISH'
      ? lang === 'bn' ? 'DXY বেয়ারিশ' : 'DXY Bearish'
      : lang === 'bn' ? 'DXY নিউট্রাল' : 'DXY Neutral';

  return (
    <div className="space-y-6">
      {/* 1. Multi-Timeframe Matrix */}
      <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70">
          <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">{t.mtfTitle}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {lang === 'bn'
              ? 'যেকোনো টাইমফ্রেমে ট্যাপ করে চার্ট ও সিগন্যাল পরিবর্তন করুন'
              : 'Tap any timeframe row to switch the active chart and signal'}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800/70">
                <th className="py-2.5 px-4 text-left font-medium">TF</th>
                <th className="py-2.5 px-3 text-left font-medium">{t.trend}</th>
                <th className="py-2.5 px-3 text-left font-medium">EMA</th>
                <th className="py-2.5 px-3 text-right font-medium">RSI</th>
                <th className="py-2.5 px-3 text-right font-medium">ADX</th>
                <th className="py-2.5 px-3 text-left font-medium">{t.structureCol}</th>
                <th className="py-2.5 px-3 text-left font-medium">{t.biasCol}</th>
                <th className="py-2.5 px-4 text-right font-medium">{t.statusCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {mtf.map((row) => {
                const active = row.timeframe === data.timeframe;
                return (
                  <tr
                    key={row.timeframe}
                    onClick={() => onSelectTimeframe(row.timeframe)}
                    className={`cursor-pointer transition-colors ${active ? 'bg-[#D4AF37]/[0.08]' : 'hover:bg-slate-800/40'}`}
                  >
                    <td className="py-3 px-4 font-mono font-semibold text-slate-100 whitespace-nowrap">
                      {row.timeframe.toUpperCase()}
                    </td>
                    <td className={`py-3 px-3 font-medium whitespace-nowrap ${biasColor(row.trend)}`}>
                      <span className="inline-flex items-center gap-1">
                        {row.trend === 'BULLISH' ? <ArrowUpRight className="w-3.5 h-3.5" /> : row.trend === 'BEARISH' ? <ArrowDownRight className="w-3.5 h-3.5" /> : <Minus className="w-3.5 h-3.5" />}
                        {row.trend}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-slate-300 font-mono text-xs">{row.emaStack}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200">{fmt(row.rsi14, 1)}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200">{fmt(row.adx14, 1)}</td>
                    <td className="py-3 px-3 text-slate-300 text-xs whitespace-nowrap">{row.structure}</td>
                    <td className={`py-3 px-3 font-mono font-semibold text-xs whitespace-nowrap ${biasColor(row.bias)}`}>
                      {row.bias}
                    </td>
                    <td className="py-3 px-4 text-right text-[11px] font-mono text-slate-400">{row.dataStatus}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. DXY Confirmation Engine */}
      <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">{t.dxyEngineTitle}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{t.dxyNeverAlone}</p>
          </div>
          <span className={`font-display text-lg font-bold ${dxy.bias === 'DXY_BULLISH' ? 'text-[#22C55E]' : dxy.bias === 'DXY_BEARISH' ? 'text-[#EF4444]' : 'text-[#EAB308]'}`}>
            {dxyLabel}
          </span>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3">
              <div className="text-[11px] text-slate-400">{t.emaStructure}</div>
              <div className="font-mono text-sm font-semibold text-slate-100 mt-1">{dxy.emaStructure}</div>
            </div>
            <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3">
              <div className="text-[11px] text-slate-400">{t.momentum}</div>
              <div className="font-mono text-sm font-semibold text-slate-100 mt-1">{dxy.momentum}</div>
            </div>
            <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3">
              <div className="text-[11px] text-slate-400">{t.change5}</div>
              <div className={`font-mono text-sm font-semibold tabular-nums mt-1 ${dxy.change5BarsPct !== null && dxy.change5BarsPct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                {dxy.change5BarsPct !== null ? `${dxy.change5BarsPct >= 0 ? '+' : ''}${dxy.change5BarsPct.toFixed(2)}%` : '—'}
              </div>
            </div>
            <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3">
              <div className="text-[11px] text-slate-400">{t.change20}</div>
              <div className={`font-mono text-sm font-semibold tabular-nums mt-1 ${dxy.change20BarsPct !== null && dxy.change20BarsPct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                {dxy.change20BarsPct !== null ? `${dxy.change20BarsPct >= 0 ? '+' : ''}${dxy.change20BarsPct.toFixed(2)}%` : '—'}
              </div>
            </div>
            <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3">
              <div className="text-[11px] text-slate-400">{t.corr20} / {t.corr50}</div>
              <div className="font-mono text-sm font-semibold tabular-nums text-slate-100 mt-1">
                {fmt(dxy.correlation20, 2)} / {fmt(dxy.correlation50, 2)}
              </div>
            </div>
            <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-3">
              <div className="text-[11px] text-slate-400">{t.inverseState}</div>
              <div className={`font-mono text-sm font-semibold mt-1 ${dxy.inverseRelationshipState === 'HOLDING' ? 'text-[#22C55E]' : dxy.inverseRelationshipState === 'BROKEN' ? 'text-[#EF4444]' : 'text-[#EAB308]'}`}>
                {dxy.inverseRelationshipState}
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {lang === 'bn' ? dxy.summaryBn : dxy.summaryEn}
          </p>
        </div>
      </section>

      {/* 3. Technical Indicators + Market Structure */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70">
            <h2 className="font-display text-base font-semibold text-slate-100">
              {t.indicatorsTitle} ({data.timeframe.toUpperCase()})
            </h2>
          </div>
          <div className="divide-y divide-slate-800/60">
            {indicatorRows.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 text-xs sm:text-sm">
                <div className="min-w-0">
                  <div className="text-slate-300 font-medium truncate">{r.label}</div>
                  {r.note && <div className="text-[11px] text-slate-500 truncate">{r.note}</div>}
                </div>
                <div className="font-mono font-semibold text-slate-100 tabular-nums shrink-0">{r.value}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-slate-100">{t.structureTitle}</h2>
            <span className={`font-mono text-xs font-semibold ${biasColor(structure.marketStructure)}`}>
              {structure.marketStructure}
            </span>
          </div>
          <div className="p-4 sm:p-6 space-y-5">
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {lang === 'bn' ? structure.priceActionSummaryBn : structure.priceActionSummaryEn}
            </p>

            {/* Support & Resistance + Supply & Demand */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <h3 className="text-slate-400 font-medium mb-2">{t.supportZones}</h3>
                {structure.supportZones.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  <ul className="space-y-1.5 font-mono tabular-nums">
                    {structure.supportZones.map((z) => (
                      <li key={z.id} className="flex justify-between py-1 border-b border-slate-800/50 text-[#22C55E]">
                        <span>{z.low.toFixed(2)} – {z.high.toFixed(2)}</span>
                        <span className="text-slate-400">{z.touches}x</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-slate-400 font-medium mb-2">{t.resistanceZones}</h3>
                {structure.resistanceZones.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  <ul className="space-y-1.5 font-mono tabular-nums">
                    {structure.resistanceZones.map((z) => (
                      <li key={z.id} className="flex justify-between py-1 border-b border-slate-800/50 text-[#EF4444]">
                        <span>{z.low.toFixed(2)} – {z.high.toFixed(2)}</span>
                        <span className="text-slate-400">{z.touches}x</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-slate-400 font-medium mb-2">{t.demandZones}</h3>
                {structure.demandZones.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  <ul className="space-y-1.5 font-mono tabular-nums">
                    {structure.demandZones.map((z) => (
                      <li key={z.id} className="flex justify-between py-1 border-b border-slate-800/50 text-emerald-300">
                        <span>{z.low.toFixed(2)} – {z.high.toFixed(2)}</span>
                        <span className="text-slate-500">{z.strength}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-slate-400 font-medium mb-2">{t.supplyZones}</h3>
                {structure.supplyZones.length === 0 ? (
                  <p className="text-slate-500">—</p>
                ) : (
                  <ul className="space-y-1.5 font-mono tabular-nums">
                    {structure.supplyZones.map((z) => (
                      <li key={z.id} className="flex justify-between py-1 border-b border-slate-800/50 text-rose-300">
                        <span>{z.low.toFixed(2)} – {z.high.toFixed(2)}</span>
                        <span className="text-slate-500">{z.strength}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Recent Events & Candlestick Patterns */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/70 text-xs">
              <div>
                <h3 className="text-slate-400 font-medium mb-2">{t.recentEvents}</h3>
                {structure.events.length === 0 ? (
                  <p className="text-slate-500">None detected in recent bars.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {[...structure.events].reverse().slice(0, 5).map((e, i) => (
                      <li key={`${e.time}_${i}`} className="flex justify-between gap-2 py-1 border-b border-slate-800/50">
                        <span className={e.type.includes('BULL') || e.type === 'SWEEP_LOW' ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
                          {lang === 'bn' ? e.labelBn : e.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">{e.level.toFixed(2)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-slate-400 font-medium mb-2">{t.candlePatterns}</h3>
                {structure.patterns.length === 0 ? (
                  <p className="text-slate-500">No strong reversal pattern on latest bars.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {structure.patterns.slice(0, 5).map((p, i) => (
                      <li key={`${p.time}_${i}`} className="flex justify-between gap-2 py-1 border-b border-slate-800/50">
                        <span className="text-slate-200">{lang === 'bn' ? p.nameBn : p.name}</span>
                        <span className={`font-mono ${biasColor(p.bias)}`}>{p.bias}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
