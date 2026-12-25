import { useCallback, useEffect, useState } from 'react';
import type { PaperTrade, RiskPrefs, SavedSignalRecord, TradeSignal } from '../../shared/types.ts';
import type { Lang } from '../i18n/translations.ts';

const PAPER_KEY = 'gold_ai_signal_paper_trades';
const SIGNALS_KEY = 'gold_ai_signal_saved_signals';
const RISK_KEY = 'gold_ai_signal_risk_prefs';
const LANG_KEY = 'gold_ai_signal_lang';

const DEFAULT_RISK: RiskPrefs = {
  accountBalance: 500,
  riskPct: 1,
  spreadPoints: 30,
  dailyMaxLossPct: 3,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function useTradingStore() {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = readJson<string>(LANG_KEY, 'bn');
    return saved === 'en' ? 'en' : 'bn';
  });
  const [paperTrades, setPaperTrades] = useState<PaperTrade[]>(() => readJson<PaperTrade[]>(PAPER_KEY, []));
  const [savedSignals, setSavedSignals] = useState<SavedSignalRecord[]>(() => readJson<SavedSignalRecord[]>(SIGNALS_KEY, []));
  const [riskPrefs, setRiskPrefsState] = useState<RiskPrefs>(() => readJson<RiskPrefs>(RISK_KEY, DEFAULT_RISK));

  useEffect(() => {
    try { localStorage.setItem(LANG_KEY, JSON.stringify(lang)); } catch {}
  }, [lang]);
  useEffect(() => {
    try { localStorage.setItem(PAPER_KEY, JSON.stringify(paperTrades)); } catch {}
  }, [paperTrades]);
  useEffect(() => {
    try { localStorage.setItem(SIGNALS_KEY, JSON.stringify(savedSignals)); } catch {}
  }, [savedSignals]);
  useEffect(() => {
    try { localStorage.setItem(RISK_KEY, JSON.stringify(riskPrefs)); } catch {}
  }, [riskPrefs]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  const setRiskPrefs = useCallback((next: RiskPrefs) => setRiskPrefsState(next), []);

  const saveSignal = useCallback((sig: TradeSignal) => {
    setSavedSignals((prev) => {
      if (prev.some((s) => s.id === sig.id)) return prev;
      const rec: SavedSignalRecord = {
        id: sig.id,
        savedAt: Date.now(),
        candleTimestamp: sig.candleTimestamp,
        timeframe: sig.timeframe,
        action: sig.action,
        entryPrice: sig.entryPrice,
        stopLoss: sig.stopLoss,
        takeProfit1: sig.takeProfit1,
        takeProfit2: sig.takeProfit2,
        takeProfit3: sig.takeProfit3,
        rr1: sig.rr1,
        confluenceScore: sig.confluenceScore,
        maxConfluenceScore: sig.maxConfluenceScore,
        dxyBias: sig.dxyBias,
        dxyConfirmation: sig.dxyConfirmation,
        priceSourceLabel: sig.priceSourceLabel,
        outcome: 'PENDING',
      };
      return [rec, ...prev].slice(0, 150);
    });
  }, []);

  const updateSignalOutcome = useCallback((id: string, outcome: SavedSignalRecord['outcome']) => {
    setSavedSignals((prev) => prev.map((s) => (s.id === id ? { ...s, outcome } : s)));
  }, []);

  const deleteSignal = useCallback((id: string) => {
    setSavedSignals((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const clearSignals = useCallback(() => setSavedSignals([]), []);

  const openPaperTrade = useCallback((trade: Omit<PaperTrade, 'id' | 'createdAt' | 'status'>) => {
    const item: PaperTrade = {
      ...trade,
      id: `pt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
      status: 'OPEN',
    };
    setPaperTrades((prev) => [item, ...prev].slice(0, 150));
    return item;
  }, []);

  const closePaperTradeManual = useCallback((id: string, currentPrice: number) => {
    setPaperTrades((prev) =>
      prev.map((t) => {
        if (t.id !== id || t.status !== 'OPEN') return t;
        const diff = t.direction === 'BUY' ? currentPrice - t.entryPrice : t.entryPrice - currentPrice;
        const riskPerOz = Math.max(Math.abs(t.entryPrice - t.stopLoss), 0.1);
        const rMult = diff / riskPerOz;
        const pnlUsd = rMult * t.riskUsd;
        return {
          ...t,
          status: 'CLOSED_MANUAL',
          closedAt: Date.now(),
          closePrice: Number(currentPrice.toFixed(2)),
          pnlUsd: Number(pnlUsd.toFixed(2)),
          rMultiple: Number(rMult.toFixed(2)),
        };
      })
    );
  }, []);

  const deletePaperTrade = useCallback((id: string) => {
    setPaperTrades((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const clearPaperTrades = useCallback(() => setPaperTrades([]), []);

  // Automatically check open paper trades against live price and fire hit callback
  const evaluatePaperTrades = useCallback(
    (livePrice: number, onHit?: (trade: PaperTrade, event: 'SL_HIT' | 'TP1_HIT' | 'TP2_HIT' | 'TP3_HIT') => void) => {
      if (!Number.isFinite(livePrice) || livePrice <= 0) return;
      setPaperTrades((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (t.status !== 'OPEN') return t;
          const riskPerOz = Math.max(Math.abs(t.entryPrice - t.stopLoss), 0.1);
          let hit: 'SL_HIT' | 'TP1_HIT' | 'TP2_HIT' | 'TP3_HIT' | null = null;
          let closePx = livePrice;

          if (t.direction === 'BUY') {
            if (livePrice <= t.stopLoss) { hit = 'SL_HIT'; closePx = t.stopLoss; }
            else if (livePrice >= t.takeProfit3) { hit = 'TP3_HIT'; closePx = t.takeProfit3; }
            else if (livePrice >= t.takeProfit2) { hit = 'TP2_HIT'; closePx = t.takeProfit2; }
            else if (livePrice >= t.takeProfit1) { hit = 'TP1_HIT'; closePx = t.takeProfit1; }
          } else {
            if (livePrice >= t.stopLoss) { hit = 'SL_HIT'; closePx = t.stopLoss; }
            else if (livePrice <= t.takeProfit3) { hit = 'TP3_HIT'; closePx = t.takeProfit3; }
            else if (livePrice <= t.takeProfit2) { hit = 'TP2_HIT'; closePx = t.takeProfit2; }
            else if (livePrice <= t.takeProfit1) { hit = 'TP1_HIT'; closePx = t.takeProfit1; }
          }

          if (!hit) return t;
          changed = true;
          const diff = t.direction === 'BUY' ? closePx - t.entryPrice : t.entryPrice - closePx;
          const rMult = diff / riskPerOz;
          const updated: PaperTrade = {
            ...t,
            status: hit,
            closedAt: Date.now(),
            closePrice: Number(closePx.toFixed(2)),
            pnlUsd: Number((rMult * t.riskUsd).toFixed(2)),
            rMultiple: Number(rMult.toFixed(2)),
          };
          onHit?.(updated, hit);
          return updated;
        });
        return changed ? next : prev;
      });
    },
    []
  );

  return {
    lang,
    setLang,
    paperTrades,
    savedSignals,
    riskPrefs,
    setRiskPrefs,
    saveSignal,
    updateSignalOutcome,
    deleteSignal,
    clearSignals,
    openPaperTrade,
    closePaperTradeManual,
    deletePaperTrade,
    clearPaperTrades,
    evaluatePaperTrades,
  };
}
