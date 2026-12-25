import { useState } from 'react';
import { Download, Trash2, XCircle } from 'lucide-react';
import type { PaperTrade, SavedSignalRecord } from '../../shared/types.ts';
import { TRANSLATIONS, type Lang } from '../i18n/translations.ts';

interface JournalViewProps {
  lang: Lang;
  liveGoldPrice: number | null;
  paperTrades: PaperTrade[];
  savedSignals: SavedSignalRecord[];
  onClosePaper: (id: string, livePrice: number) => void;
  onDeletePaper: (id: string) => void;
  onClearPaper: () => void;
  onUpdateSignalOutcome: (id: string, outcome: SavedSignalRecord['outcome']) => void;
  onDeleteSignal: (id: string) => void;
  onClearSignals: () => void;
}

function downloadCsv(filename: string, rows: string[][]) {
  const csv = rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function JournalView({
  lang,
  liveGoldPrice,
  paperTrades,
  savedSignals,
  onClosePaper,
  onDeletePaper,
  onClearPaper,
  onUpdateSignalOutcome,
  onDeleteSignal,
  onClearSignals,
}: JournalViewProps) {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<'paper' | 'signals'>('paper');

  const closedPaper = paperTrades.filter((p) => p.status !== 'OPEN');
  const totalPaperPnl = closedPaper.reduce((s, p) => s + (p.pnlUsd ?? 0), 0);
  const wins = closedPaper.filter((p) => (p.pnlUsd ?? 0) > 0).length;

  const handleExport = () => {
    if (tab === 'paper') {
      const rows = [
        ['ID', 'Time', 'TF', 'Direction', 'Entry', 'SL', 'TP1', 'TP2', 'TP3', 'Lot', 'Status', 'Close', 'PnL USD', 'R'],
        ...paperTrades.map((p) => [
          p.id,
          new Date(p.createdAt).toISOString(),
          p.timeframe,
          p.direction,
          p.entryPrice.toFixed(2),
          p.stopLoss.toFixed(2),
          p.takeProfit1.toFixed(2),
          p.takeProfit2.toFixed(2),
          p.takeProfit3.toFixed(2),
          p.lotSize.toFixed(2),
          p.status,
          p.closePrice?.toFixed(2) ?? '',
          p.pnlUsd?.toFixed(2) ?? '',
          p.rMultiple?.toFixed(2) ?? '',
        ]),
      ];
      downloadCsv('gold-ai-signal-paper-trades.csv', rows);
    } else {
      const rows = [
        ['Saved', 'TF', 'Action', 'Entry', 'SL', 'TP1', 'TP2', 'TP3', 'Score', 'DXY', 'Outcome'],
        ...savedSignals.map((s) => [
          new Date(s.savedAt).toISOString(),
          s.timeframe,
          s.action,
          s.entryPrice?.toFixed(2) ?? '',
          s.stopLoss?.toFixed(2) ?? '',
          s.takeProfit1?.toFixed(2) ?? '',
          s.takeProfit2?.toFixed(2) ?? '',
          s.takeProfit3?.toFixed(2) ?? '',
          `${s.confluenceScore}/${s.maxConfluenceScore}`,
          s.dxyBias,
          s.outcome,
        ]),
      ];
      downloadCsv('gold-ai-signal-history.csv', rows);
    }
  };

  return (
    <section className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-800/70">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-slate-100">{t.historyTitle}</h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {tab === 'paper'
              ? `${paperTrades.length} trades · Closed PnL: ${totalPaperPnl >= 0 ? '+' : ''}$${totalPaperPnl.toFixed(2)} · Win Rate: ${closedPaper.length > 0 ? ((wins / closedPaper.length) * 100).toFixed(1) : '0.0'}%`
              : `${savedSignals.length} saved signals (stored locally on this device)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-[#080D17] border border-slate-800 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setTab('paper')}
              className={`min-h-[34px] px-3 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                tab === 'paper' ? 'bg-[#D4AF37] text-[#070B12]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.paperTab}
            </button>
            <button
              type="button"
              onClick={() => setTab('signals')}
              className={`min-h-[34px] px-3 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                tab === 'signals' ? 'bg-[#D4AF37] text-[#070B12]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {t.signalsTab}
            </button>
          </div>
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {t.exportCsv}
          </button>
          {(tab === 'paper' ? paperTrades.length : savedSignals.length) > 0 && (
            <button
              type="button"
              onClick={tab === 'paper' ? onClearPaper : onClearSignals}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-rose-500/40 text-rose-300 hover:bg-rose-500/10 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.clearAll}
            </button>
          )}
        </div>
      </div>

      {tab === 'paper' ? (
        paperTrades.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">{t.noPaperTrades}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-slate-800/70">
                  <th className="py-2.5 px-4 text-left font-medium">Side / TF</th>
                  <th className="py-2.5 px-3 text-right font-medium">Entry</th>
                  <th className="py-2.5 px-3 text-right font-medium">SL</th>
                  <th className="py-2.5 px-3 text-right font-medium">TP1</th>
                  <th className="py-2.5 px-3 text-left font-medium">Status</th>
                  <th className="py-2.5 px-3 text-right font-medium">PnL</th>
                  <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
                {paperTrades.map((pt) => {
                  let livePnl = pt.pnlUsd ?? 0;
                  if (pt.status === 'OPEN' && liveGoldPrice) {
                    const diff = pt.direction === 'BUY' ? liveGoldPrice - pt.entryPrice : pt.entryPrice - liveGoldPrice;
                    const riskPerOz = Math.max(Math.abs(pt.entryPrice - pt.stopLoss), 0.1);
                    livePnl = (diff / riskPerOz) * pt.riskUsd;
                  }
                  return (
                    <tr key={pt.id} className="hover:bg-slate-800/35">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`font-semibold ${pt.direction === 'BUY' ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                          {pt.direction}
                        </span>{' '}
                        <span className="text-slate-400">{pt.timeframe.toUpperCase()}</span>
                      </td>
                      <td className="py-3 px-3 text-right text-slate-200">{pt.entryPrice.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right text-[#EF4444]">{pt.stopLoss.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right text-[#22C55E]">{pt.takeProfit1.toFixed(2)}</td>
                      <td className="py-3 px-3 text-slate-300 whitespace-nowrap">{pt.status}</td>
                      <td className={`py-3 px-3 text-right font-semibold whitespace-nowrap ${livePnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                        {livePnl >= 0 ? '+' : ''}${livePnl.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {pt.status === 'OPEN' && liveGoldPrice && (
                            <button
                              type="button"
                              onClick={() => onClosePaper(pt.id, liveGoldPrice)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 text-slate-200 hover:bg-slate-800 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              {t.closeTrade}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeletePaper(pt.id)}
                            aria-label={t.deleteItem}
                            className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : savedSignals.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-400">{t.noSavedSignals}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800/70">
                <th className="py-2.5 px-4 text-left font-medium">Signal / TF</th>
                <th className="py-2.5 px-3 text-right font-medium">Entry</th>
                <th className="py-2.5 px-3 text-right font-medium">SL</th>
                <th className="py-2.5 px-3 text-right font-medium">TP1</th>
                <th className="py-2.5 px-3 text-right font-medium">Score</th>
                <th className="py-2.5 px-3 text-left font-medium">{t.markOutcome}</th>
                <th className="py-2.5 px-4 text-right font-medium"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50 font-mono tabular-nums">
              {savedSignals.map((s) => (
                <tr key={s.id} className="hover:bg-slate-800/35">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className={`font-semibold ${s.action.includes('BUY') ? 'text-[#22C55E]' : s.action.includes('SELL') ? 'text-[#EF4444]' : 'text-[#EAB308]'}`}>
                      {s.action}
                    </span>{' '}
                    <span className="text-slate-400">{s.timeframe.toUpperCase()}</span>
                  </td>
                  <td className="py-3 px-3 text-right text-slate-200">{s.entryPrice?.toFixed(2) ?? '—'}</td>
                  <td className="py-3 px-3 text-right text-[#EF4444]">{s.stopLoss?.toFixed(2) ?? '—'}</td>
                  <td className="py-3 px-3 text-right text-[#22C55E]">{s.takeProfit1?.toFixed(2) ?? '—'}</td>
                  <td className="py-3 px-3 text-right text-slate-300">{s.confluenceScore}/{s.maxConfluenceScore}</td>
                  <td className="py-3 px-3">
                    <select
                      value={s.outcome}
                      onChange={(e) => onUpdateSignalOutcome(s.id, e.target.value as SavedSignalRecord['outcome'])}
                      className="px-2 py-1 rounded bg-[#080D17] border border-slate-700 text-slate-200 text-[11px]"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="TP1">TP1</option>
                      <option value="TP2">TP2</option>
                      <option value="TP3">TP3</option>
                      <option value="SL">SL</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onDeleteSignal(s.id)}
                      aria-label={t.deleteItem}
                      className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
