import { useEffect, useState } from 'react';
import type { RiskPrefs, TradeSignal } from '../../shared/types.ts';
import { TRANSLATIONS, type Lang } from '../i18n/translations.ts';

interface RiskCalculatorProps {
  lang: Lang;
  signal: TradeSignal;
  liveGoldPrice: number | null;
  riskPrefs: RiskPrefs;
  onChangePrefs: (next: RiskPrefs) => void;
}

export function RiskCalculator({ lang, signal, liveGoldPrice, riskPrefs, onChangePrefs }: RiskCalculatorProps) {
  const t = TRANSLATIONS[lang];
  const defaultEntry = signal.entryPrice ?? liveGoldPrice ?? 2650;
  const defaultSL = signal.stopLoss ?? Number((defaultEntry - 8).toFixed(2));

  const [entry, setEntry] = useState(defaultEntry);
  const [sl, setSl] = useState(defaultSL);

  useEffect(() => {
    if (signal.entryPrice && signal.stopLoss) {
      setEntry(signal.entryPrice);
      setSl(signal.stopLoss);
    }
  }, [signal.id, signal.entryPrice, signal.stopLoss]);

  // Exness Standard XAUUSD: 1.00 lot = 100 oz, so $1 move = $100 per 1.00 lot ($1 per 0.01 lot)
  const riskUsd = riskPrefs.accountBalance * (riskPrefs.riskPct / 100);
  const dailyLimitUsd = riskPrefs.accountBalance * (riskPrefs.dailyMaxLossPct / 100);
  const slDistOz = Math.max(Math.abs(entry - sl), 0.1);
  const spreadPerOz = riskPrefs.spreadPoints * 0.01;
  const effectiveRiskPerOz = slDistOz + spreadPerOz;
  const rawLots = riskUsd / (effectiveRiskPerOz * 100);
  const safeLot = Math.max(0.01, Math.floor(rawLots * 100) / 100);
  const actualRiskUsd = safeLot * 100 * slDistOz;
  const estSpreadCost = safeLot * 100 * spreadPerOz;
  const overMinLotRisk = actualRiskUsd > riskUsd * 1.25;

  return (
    <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-slate-800/70">
        <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">{t.riskTitle}</h2>
        <p className="text-xs text-slate-400 mt-0.5">{t.lotNote}</p>
      </div>

      <div className="p-4 sm:p-6 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">{t.accountBalance}</span>
            <input
              type="number"
              min="10"
              step="10"
              value={riskPrefs.accountBalance}
              onChange={(e) => onChangePrefs({ ...riskPrefs, accountBalance: Math.max(10, Number(e.target.value)) })}
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.riskPercent}</span>
            <input
              type="number"
              min="0.1"
              max="5"
              step="0.1"
              value={riskPrefs.riskPct}
              onChange={(e) => onChangePrefs({ ...riskPrefs, riskPct: Math.max(0.1, Math.min(5, Number(e.target.value))) })}
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.spreadPoints}</span>
            <input
              type="number"
              min="0"
              max="200"
              step="5"
              value={riskPrefs.spreadPoints}
              onChange={(e) => onChangePrefs({ ...riskPrefs, spreadPoints: Math.max(0, Number(e.target.value)) })}
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.dailyLossLimit}</span>
            <input
              type="number"
              min="0.5"
              max="10"
              step="0.5"
              value={riskPrefs.dailyMaxLossPct}
              onChange={(e) => onChangePrefs({ ...riskPrefs, dailyMaxLossPct: Math.max(0.5, Number(e.target.value)) })}
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080D17] border border-slate-700 text-slate-100 font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.entryPrice}</span>
            <input
              type="number"
              step="0.1"
              value={entry}
              onChange={(e) => setEntry(Number(e.target.value))}
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080D17] border border-slate-700 text-[#E5C158] font-mono tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">{t.stopLoss}</span>
            <input
              type="number"
              step="0.1"
              value={sl}
              onChange={(e) => setSl(Number(e.target.value))}
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080D17] border border-slate-700 text-[#EF4444] font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-[#080D17] border border-[#D4AF37]/35 rounded-lg p-4">
            <div className="text-[11px] text-slate-400">{t.recommendedLot}</div>
            <div className="font-mono text-2xl font-bold text-[#E5C158] tabular-nums mt-1">
              {safeLot.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              SL distance: ${slDistOz.toFixed(2)}/oz
            </div>
          </div>

          <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-4">
            <div className="text-[11px] text-slate-400">{t.riskUsdLabel}</div>
            <div className="font-mono text-2xl font-bold text-slate-100 tabular-nums mt-1">
              ${riskUsd.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              At {safeLot.toFixed(2)} lot: ${actualRiskUsd.toFixed(2)}
            </div>
          </div>

          <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-4">
            <div className="text-[11px] text-slate-400">{t.spreadCostLabel}</div>
            <div className="font-mono text-2xl font-bold text-slate-200 tabular-nums mt-1">
              ${estSpreadCost.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
              {riskPrefs.spreadPoints} pts (${spreadPerOz.toFixed(2)}/oz)
            </div>
          </div>

          <div className="bg-[#080D17] border border-slate-800/70 rounded-lg p-4">
            <div className="text-[11px] text-slate-400">{t.dailyLimitUsd}</div>
            <div className="font-mono text-2xl font-bold text-[#EF4444] tabular-nums mt-1">
              ${dailyLimitUsd.toFixed(2)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {lang === 'bn' ? 'সীমা ছুঁলে ট্রেড বন্ধ করুন' : 'Stop trading if reached'}
            </div>
          </div>
        </div>

        {overMinLotRisk && (
          <div className="rounded-lg border border-[#EAB308]/35 bg-[#EAB308]/[0.06] p-3 text-xs text-amber-200">
            {lang === 'bn'
              ? `সতর্কতা: ন্যূনতম ০.০১ লটে আপনার প্রকৃত রিস্ক ($${actualRiskUsd.toFixed(2)}) নির্ধারিত রিস্কের ($${riskUsd.toFixed(2)}) চেয়ে বেশি। ছোট SL বা অপেক্ষা করার কথা বিবেচনা করুন।`
              : `Warning: Even at the minimum 0.01 lot, your actual risk ($${actualRiskUsd.toFixed(2)}) exceeds your target risk ($${riskUsd.toFixed(2)}). Consider skipping this setup or using a Cent account.`}
          </div>
        )}
      </div>
    </section>
  );
}
