import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  PauseCircle,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { TradeSignal } from '../../shared/types.ts';
import { TRANSLATIONS, type Lang } from '../i18n/translations.ts';

interface SignalPanelProps {
  signal: TradeSignal;
  lang: Lang;
  isSaved: boolean;
  onSaveSignal: () => void;
  onOpenPaperTrade: () => void;
}

function fmtTime(epochSec: number | null): string {
  if (!epochSec) return '—';
  return new Date(epochSec * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SignalPanel({
  signal,
  lang,
  isSaved,
  onSaveSignal,
  onOpenPaperTrade,
}: SignalPanelProps) {
  const t = TRANSLATIONS[lang];
  const [copied, setCopied] = useState(false);
  const [paperFeedback, setPaperFeedback] = useState(false);

  const isBuy = signal.action === 'BUY' || signal.action === 'STRONG BUY';
  const isSell = signal.action === 'SELL' || signal.action === 'STRONG SELL';

  const toneClass = isBuy
    ? 'text-[#22C55E] border-[#22C55E]/35 bg-[#22C55E]/[0.06]'
    : isSell
    ? 'text-[#EF4444] border-[#EF4444]/35 bg-[#EF4444]/[0.06]'
    : 'text-[#EAB308] border-[#EAB308]/35 bg-[#EAB308]/[0.05]';

  const barColor = isBuy ? 'bg-[#22C55E]' : isSell ? 'bg-[#EF4444]' : 'bg-[#EAB308]';

  const handleCopyLevels = async () => {
    const lines = [
      `GOLD AI SIGNAL — XAUUSD (${signal.timeframe.toUpperCase()})`,
      `Action: ${signal.action}`,
      signal.entryPrice !== null ? `Entry: ${signal.entryPrice.toFixed(2)} (${signal.entryZoneLow?.toFixed(2)} - ${signal.entryZoneHigh?.toFixed(2)})` : 'Entry: WAIT',
      signal.stopLoss !== null ? `SL: ${signal.stopLoss.toFixed(2)}` : '',
      signal.takeProfit1 !== null ? `TP1: ${signal.takeProfit1.toFixed(2)} (1:${signal.rr1})` : '',
      signal.takeProfit2 !== null ? `TP2: ${signal.takeProfit2.toFixed(2)} (1:${signal.rr2})` : '',
      signal.takeProfit3 !== null ? `TP3: ${signal.takeProfit3.toFixed(2)} (1:${signal.rr3})` : '',
      `DXY Filter: ${signal.dxyConfirmation} (${signal.dxyBias.replace('_', ' ')})`,
      `Confluence: ${signal.confluenceScore}/${signal.maxConfluenceScore} rule points`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors in restricted iframes
    }
  };

  const handlePaper = () => {
    onOpenPaperTrade();
    setPaperFeedback(true);
    setTimeout(() => setPaperFeedback(false), 2000);
  };

  const dxyLabel =
    signal.dxyBias === 'DXY_BULLISH'
      ? lang === 'bn' ? 'DXY বুলিশ' : 'DXY Bullish'
      : signal.dxyBias === 'DXY_BEARISH'
      ? lang === 'bn' ? 'DXY বেয়ারিশ' : 'DXY Bearish'
      : lang === 'bn' ? 'DXY নিউট্রাল' : 'DXY Neutral';

  const confLabel =
    signal.dxyConfirmation === 'CONFIRMS'
      ? lang === 'bn' ? 'সমর্থন করে' : 'Confirms'
      : signal.dxyConfirmation === 'OPPOSES'
      ? lang === 'bn' ? 'বিপরীত' : 'Opposes'
      : lang === 'bn' ? 'নিরপেক্ষ' : 'Neutral';

  const blockers = lang === 'bn' ? signal.blockersBn : signal.blockersEn;
  const explanations = lang === 'bn' ? signal.explanationBn : signal.explanationEn;

  return (
    <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
      {/* Header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-slate-800/70">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">
            {t.signalTitle}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {signal.timeframe.toUpperCase()} · {signal.priceSourceLabel} · {t.candleTime}: {fmtTime(signal.candleTimestamp)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveSignal}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isSaved ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Bookmark className="w-3.5 h-3.5" />}
            {isSaved ? t.signalSaved : t.saveSignal}
          </button>

          {signal.action !== 'WAIT' && (
            <>
              <button
                type="button"
                onClick={handleCopyLevels}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? t.copied : t.copyLevels}
              </button>
              <button
                type="button"
                onClick={handlePaper}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#D4AF37] text-[#070B12] hover:bg-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {paperFeedback ? <Check className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                {paperFeedback ? t.paperOpened : t.openPaper}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main focal signal verdict + levels */}
      <div className="p-4 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Primary Verdict Block */}
          <div className={`lg:col-span-5 rounded-xl border p-5 flex flex-col justify-between ${toneClass}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-400">
                  XAUUSD · {signal.timeframe.toUpperCase()} · {signal.dataStatus}
                </div>
                <div className="mt-2 flex items-center gap-2.5">
                  {isBuy ? (
                    <ArrowUpRight className="w-8 h-8 shrink-0" />
                  ) : isSell ? (
                    <ArrowDownRight className="w-8 h-8 shrink-0" />
                  ) : (
                    <PauseCircle className="w-8 h-8 shrink-0" />
                  )}
                  <span className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
                    {signal.action}
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs text-slate-400">{t.dxyStatus}</div>
                <div className="text-xs font-semibold text-slate-100 mt-1">{dxyLabel}</div>
                <div className="text-xs text-slate-300">{confLabel}</div>
              </div>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-300">{t.confluenceLabel}</span>
                <span className="font-mono font-semibold text-slate-100 tabular-nums">
                  {signal.confluenceScore} / {signal.maxConfluenceScore}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-900/90 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${barColor}`}
                  style={{ width: `${Math.min(100, Math.max(0, (signal.confluenceScore / signal.maxConfluenceScore) * 100))}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-400">{t.confluenceNote}</p>
            </div>
          </div>

          {/* Entry / SL / TP1-3 Grid */}
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3 content-stretch">
            <div className="rounded-lg bg-[#080D17] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">{t.entryZone}</div>
              <div className="font-mono text-lg font-semibold text-[#E5C158] mt-1 tabular-nums">
                {signal.entryPrice !== null ? signal.entryPrice.toFixed(2) : 'WAIT'}
              </div>
              <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {signal.entryZoneLow !== null && signal.entryZoneHigh !== null
                  ? `${signal.entryZoneLow.toFixed(2)} – ${signal.entryZoneHigh.toFixed(2)}`
                  : '—'}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D17] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">{t.stopLoss}</div>
              <div className="font-mono text-lg font-semibold text-[#EF4444] mt-1 tabular-nums">
                {signal.stopLoss !== null ? signal.stopLoss.toFixed(2) : '—'}
              </div>
              <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {signal.riskAmountPerOz !== null ? `Risk: $${signal.riskAmountPerOz.toFixed(2)}/oz` : '—'}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D17] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">{t.riskReward}</div>
              <div className="font-mono text-lg font-semibold text-slate-100 mt-1 tabular-nums">
                {signal.rr1 !== null ? `1:${signal.rr1} / 1:${signal.rr2}` : '—'}
              </div>
              <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                MTF: {signal.mtfAlignmentCount}/{signal.mtfTotalCount}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D17] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">{t.tp1}</div>
              <div className="font-mono text-lg font-semibold text-[#22C55E] mt-1 tabular-nums">
                {signal.takeProfit1 !== null ? signal.takeProfit1.toFixed(2) : '—'}
              </div>
              <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {signal.rr1 !== null ? `1:${signal.rr1}R` : '—'}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D17] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">{t.tp2}</div>
              <div className="font-mono text-lg font-semibold text-[#22C55E] mt-1 tabular-nums">
                {signal.takeProfit2 !== null ? signal.takeProfit2.toFixed(2) : '—'}
              </div>
              <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {signal.rr2 !== null ? `1:${signal.rr2}R` : '—'}
              </div>
            </div>

            <div className="rounded-lg bg-[#080D17] border border-slate-800/80 p-3.5">
              <div className="text-[11px] text-slate-400">{t.tp3}</div>
              <div className="font-mono text-lg font-semibold text-[#22C55E] mt-1 tabular-nums">
                {signal.takeProfit3 !== null ? signal.takeProfit3.toFixed(2) : '—'}
              </div>
              <div className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {signal.rr3 !== null ? `1:${signal.rr3}R` : '—'}
              </div>
            </div>
          </div>
        </div>

        {/* Safety gates / News warning / Blockers */}
        {(signal.newsLockoutActive || blockers.length > 0) && (
          <div className="rounded-lg border border-[#EAB308]/30 bg-[#EAB308]/[0.05] p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#EAB308]">
              {signal.newsLockoutActive ? <ShieldAlert className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>{t.safetyGates}</span>
            </div>
            <ul className="space-y-1 text-xs sm:text-sm text-slate-200 leading-relaxed list-disc pl-5">
              {blockers.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Detailed explanation + factor checklist */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2 border-t border-slate-800/70">
          <div className="lg:col-span-5 space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">{t.whyThisSignal}</h3>
            <ul className="space-y-1.5 text-xs sm:text-sm text-slate-300 leading-relaxed">
              {explanations.map((line, i) => (
                <li key={i} className="pb-1.5 border-b border-slate-800/50 last:border-b-0">
                  {line}
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-slate-500 pt-1">
              {t.signalTime}: {fmtTime(signal.generatedAt)} · Bullish {signal.bullishPoints} / Bearish {signal.bearishPoints}
            </p>
          </div>

          <div className="lg:col-span-7">
            <h3 className="text-xs font-semibold text-slate-300 mb-2">{t.factorBreakdown}</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-500 border-b border-slate-800/70">
                    <th className="py-1.5 text-left font-medium">{lang === 'bn' ? 'ফ্যাক্টর' : 'Factor'}</th>
                    <th className="py-1.5 text-left font-medium">{lang === 'bn' ? 'অবস্থা' : 'Reading'}</th>
                    <th className="py-1.5 text-right font-medium">{lang === 'bn' ? 'পয়েন্ট' : 'Points'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {signal.factors.map((f) => {
                    const cls =
                      f.direction === 'BULLISH'
                        ? 'text-[#22C55E]'
                        : f.direction === 'BEARISH'
                        ? 'text-[#EF4444]'
                        : 'text-slate-400';
                    return (
                      <tr key={f.id}>
                        <td className="py-2 pr-3 text-slate-200 font-medium">{lang === 'bn' ? f.nameBn : f.nameEn}</td>
                        <td className="py-2 pr-3 text-slate-400">{lang === 'bn' ? f.detailBn : f.detailEn}</td>
                        <td className={`py-2 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${cls}`}>
                          {f.direction === 'BULLISH' ? '+' : f.direction === 'BEARISH' ? '−' : ''}
                          {f.points}/{f.maxPoints}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
