import { useState } from 'react';
import { AlertTriangle, ExternalLink, ShieldAlert } from 'lucide-react';
import type { NewsResponse } from '../../shared/types.ts';
import { TRANSLATIONS, type Lang } from '../i18n/translations.ts';

interface NewsCalendarProps {
  news: NewsResponse;
  lang: Lang;
}

export function NewsCalendar({ news, lang }: NewsCalendarProps) {
  const t = TRANSLATIONS[lang];
  const [filter, setFilter] = useState<'ALL' | 'HIGH' | 'KEY'>('KEY');

  const filtered = news.events.filter((e) => {
    if (filter === 'HIGH') return e.impact === 'High';
    if (filter === 'KEY') return e.isKeyGoldEvent || e.impact === 'High' || e.impact === 'Medium';
    return true;
  });

  const fmtCountdown = (mins: number) => {
    if (Math.abs(mins) <= 30) return lang === 'bn' ? 'সক্রিয় উইন্ডো' : 'Active window';
    if (mins < 0) {
      const h = Math.round(Math.abs(mins) / 60);
      return h >= 24 ? `${Math.round(h / 24)}d ago` : h >= 1 ? `${h}h ago` : `${Math.abs(mins)}m ago`;
    }
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h >= 24) return `in ${Math.floor(h / 24)}d ${h % 24}h`;
    return h > 0 ? `in ${h}h ${m}m` : `in ${m}m`;
  };

  return (
    <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800/70">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">{t.newsTitle}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            CPI · NFP · FOMC · Interest Rates · PCE · Unemployment · {news.providerName}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#080D17] border border-slate-800 rounded-lg text-xs">
          {(['KEY', 'HIGH', 'ALL'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`min-h-[34px] px-3 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === k ? 'bg-[#D4AF37] text-[#070B12]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {k === 'KEY' ? (lang === 'bn' ? 'গুরুত্বপূর্ণ' : 'Key USD') : k === 'HIGH' ? 'High' : 'All'}
            </button>
          ))}
        </div>
      </div>

      {news.activeLockout && (
        <div className="mx-4 sm:mx-6 mt-4 rounded-lg border border-[#EF4444]/40 bg-[#EF4444]/10 p-3.5 flex items-center gap-2.5 text-xs sm:text-sm text-rose-200">
          <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0" />
          <span>
            <strong>{t.newsLockoutBanner}:</strong> {news.activeLockout.title} ({news.activeLockout.impact})
          </span>
        </div>
      )}

      {!news.available ? (
        <div className="p-6 space-y-4">
          <div className="flex items-start gap-2.5 text-sm text-[#EAB308]">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p>{t.newsUnavailable}</p>
          </div>
          {news.error && <p className="text-xs font-mono text-slate-500">{news.error}</p>}
          <div className="flex flex-wrap gap-3 text-xs">
            <a href="https://www.forexfactory.com/calendar" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[#E5C158] hover:underline">
              Forex Factory Calendar <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a href="https://www.bls.gov/schedule/news_release/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[#E5C158] hover:underline">
              BLS CPI / NFP Schedule <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <a href="https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[#E5C158] hover:underline">
              Federal Reserve FOMC <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-6 text-sm text-slate-400">
          {lang === 'bn'
            ? 'এই সপ্তাহে নির্বাচিত ফিল্টারে কোনো USD ইভেন্ট নেই।'
            : 'No USD economic events match this filter for the current week.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800/70">
                <th className="py-2.5 px-4 text-left font-medium">{lang === 'bn' ? 'সময়' : 'Time'}</th>
                <th className="py-2.5 px-3 text-left font-medium">{lang === 'bn' ? 'ইভেন্ট' : 'Event'}</th>
                <th className="py-2.5 px-3 text-left font-medium">{lang === 'bn' ? 'প্রভাব' : 'Impact'}</th>
                <th className="py-2.5 px-3 text-right font-medium">{lang === 'bn' ? 'পূর্বাভাস' : 'Forecast'}</th>
                <th className="py-2.5 px-3 text-right font-medium">{lang === 'bn' ? 'পূর্ববর্তী' : 'Previous'}</th>
                <th className="py-2.5 px-4 text-right font-medium">{lang === 'bn' ? 'অবস্থা' : 'Window'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {filtered.map((ev) => {
                const isActive = Math.abs(ev.minutesUntil) <= 30 && ev.impact === 'High';
                const impactCls =
                  ev.impact === 'High'
                    ? 'text-[#EF4444] font-semibold'
                    : ev.impact === 'Medium'
                    ? 'text-[#EAB308]'
                    : 'text-slate-400';
                return (
                  <tr key={ev.id} className={isActive ? 'bg-[#EF4444]/10' : 'hover:bg-slate-800/35'}>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-300 whitespace-nowrap text-xs">
                      {new Date(ev.timestamp * 1000).toLocaleString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-3 text-slate-100">
                      <span className="font-medium">{ev.title}</span>
                      {ev.category !== 'USD' && ev.category !== 'OTHER' && (
                        <span className="ml-2 text-[11px] font-mono text-[#E5C158]">{ev.category}</span>
                      )}
                    </td>
                    <td className={`py-3 px-3 whitespace-nowrap ${impactCls}`}>{ev.impact}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-200">{ev.forecast}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400">{ev.previous}</td>
                    <td className={`py-3 px-4 text-right font-mono text-xs whitespace-nowrap ${isActive ? 'text-[#EF4444] font-semibold' : 'text-slate-400'}`}>
                      {fmtCountdown(ev.minutesUntil)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
