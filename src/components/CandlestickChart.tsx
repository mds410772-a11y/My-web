import { useEffect, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle, IndicatorSeries, PriceZone, StructureEvent, TradeSignal } from '../../shared/types.ts';

interface CandlestickChartProps {
  title: string;
  subtitle: string;
  candles: Candle[];
  indicators?: IndicatorSeries;
  signal?: TradeSignal | null;
  basisDiff?: number | null;
  structureEvents?: StructureEvent[];
  zones?: PriceZone[];
  height?: number;
  precision?: number;
  showEmaControls?: boolean;
}

export function CandlestickChart({
  title,
  subtitle,
  candles,
  indicators,
  signal,
  basisDiff = 0,
  structureEvents = [],
  zones = [],
  height = 360,
  precision = 2,
  showEmaControls = true,
}: CandlestickChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(true);
  const [showEma200, setShowEma200] = useState(true);
  const [showVwap, setShowVwap] = useState(false);
  const [showLevels, setShowLevels] = useState(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: '#0B111D' },
        textColor: '#94A3B8',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(148, 163, 184, 0.06)' },
        horzLines: { color: 'rgba(148, 163, 184, 0.06)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(212, 175, 55, 0.45)', labelBackgroundColor: '#1E293B' },
        horzLine: { color: 'rgba(212, 175, 55, 0.45)', labelBackgroundColor: '#1E293B' },
      },
      rightPriceScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        scaleMargins: { top: 0.1, bottom: 0.12 },
      },
      timeScale: {
        borderColor: 'rgba(148, 163, 184, 0.14)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });

    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#22C55E',
      downColor: '#EF4444',
      borderUpColor: '#22C55E',
      borderDownColor: '#EF4444',
      wickUpColor: '#22C55E',
      wickDownColor: '#EF4444',
      priceFormat: { type: 'price', precision, minMove: Math.pow(10, -precision) },
    });

    if (candles.length > 0) {
      candleSeries.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
    }

    // EMA overlays
    const addOverlay = (pts: { time: number; value: number }[] | undefined, color: string, lineWidth: 1 | 2) => {
      if (!pts || pts.length === 0) return;
      const line = chart.addSeries(LineSeries, {
        color,
        lineWidth,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      line.setData(pts.map((p) => ({ time: p.time as UTCTimestamp, value: p.value })));
    };

    if (indicators) {
      if (showEma20) addOverlay(indicators.ema20, '#E5C158', 1);
      if (showEma50) addOverlay(indicators.ema50, '#38BDF8', 1);
      if (showEma200) addOverlay(indicators.ema200, '#C084FC', 2);
      if (showVwap) addOverlay(indicators.vwap, '#F97316', 1);
    }

    // Signal entry/SL/TP lines (adjusted back from spot basis to chart OHLC space so they align visually)
    if (showLevels && signal && signal.action !== 'WAIT' && signal.entryPrice !== null) {
      const shift = basisDiff && Math.abs(basisDiff) < 120 ? -basisDiff : 0;
      const lineSpecs: { price: number | null; title: string; color: string; style: LineStyle }[] = [
        { price: signal.entryPrice, title: 'ENTRY', color: '#E5C158', style: LineStyle.Solid },
        { price: signal.stopLoss, title: 'SL', color: '#EF4444', style: LineStyle.Dashed },
        { price: signal.takeProfit1, title: 'TP1', color: '#22C55E', style: LineStyle.Dashed },
        { price: signal.takeProfit2, title: 'TP2', color: '#16A34A', style: LineStyle.Dotted },
        { price: signal.takeProfit3, title: 'TP3', color: '#15803D', style: LineStyle.Dotted },
      ];
      for (const spec of lineSpecs) {
        if (spec.price === null) continue;
        candleSeries.createPriceLine({
          price: Number((spec.price + shift).toFixed(precision)),
          color: spec.color,
          lineWidth: 1,
          lineStyle: spec.style,
          axisLabelVisible: true,
          title: spec.title,
        });
      }
    }

    // Key S/R lines when no active signal overlay is crowding them
    if (showLevels && zones.length > 0 && (!signal || signal.action === 'WAIT')) {
      for (const z of zones.slice(0, 4)) {
        candleSeries.createPriceLine({
          price: Number(z.mid.toFixed(precision)),
          color: z.kind === 'SUPPORT' || z.kind === 'DEMAND' ? 'rgba(34, 197, 94, 0.45)' : 'rgba(239, 68, 68, 0.45)',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: false,
          title: z.kind === 'SUPPORT' ? 'S' : z.kind === 'RESISTANCE' ? 'R' : z.kind === 'DEMAND' ? 'DM' : 'SP',
        });
      }
    }

    // Structure event markers (BOS / CHoCH / Sweep / Retest)
    if (showLevels && structureEvents.length > 0 && candles.length > 0) {
      const validTimes = new Set(candles.map((c) => c.time));
      const markers: SeriesMarker<Time>[] = structureEvents
        .filter((e) => validTimes.has(e.time))
        .slice(-10)
        .map((e) => {
          const isBull =
            e.type === 'BOS_BULL' ||
            e.type === 'CHOCH_BULL' ||
            e.type === 'SWEEP_LOW' ||
            e.type === 'BREAKOUT_RETEST_BULL';
          const shortText =
            e.type === 'BOS_BULL' || e.type === 'BOS_BEAR'
              ? 'BOS'
              : e.type === 'CHOCH_BULL' || e.type === 'CHOCH_BEAR'
              ? 'CHoCH'
              : e.type === 'SWEEP_HIGH' || e.type === 'SWEEP_LOW'
              ? 'SWP'
              : 'RTEST';
          const position: 'belowBar' | 'aboveBar' = isBull ? 'belowBar' : 'aboveBar';
          const shape: 'arrowUp' | 'arrowDown' = isBull ? 'arrowUp' : 'arrowDown';
          return {
            time: e.time as UTCTimestamp,
            position,
            color: isBull ? '#22C55E' : '#EF4444',
            shape,
            text: shortText,
          };
        })
        .sort((a, b) => Number(a.time) - Number(b.time));

      if (markers.length > 0) {
        createSeriesMarkers(candleSeries, markers);
      }
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: entry.contentRect.width });
        }
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, indicators, signal, basisDiff, structureEvents, zones, height, precision, showEma20, showEma50, showEma200, showVwap, showLevels]);

  return (
    <div className="bg-[#0D1422] border border-slate-800/80 rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-800/70">
        <div className="min-w-0">
          <h3 className="font-display text-sm sm:text-base font-semibold text-slate-100 truncate">{title}</h3>
          <p className="text-xs text-slate-400 truncate">{subtitle}</p>
        </div>

        {showEmaControls && (
          <div className="flex flex-wrap items-center gap-1 text-[11px] font-mono">
            <button
              type="button"
              onClick={() => setShowEma20((v) => !v)}
              className={`px-2 py-1 rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showEma20 ? 'border-[#E5C158]/60 bg-[#E5C158]/10 text-[#E5C158]' : 'border-slate-700/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              EMA20
            </button>
            <button
              type="button"
              onClick={() => setShowEma50((v) => !v)}
              className={`px-2 py-1 rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showEma50 ? 'border-sky-400/60 bg-sky-400/10 text-sky-300' : 'border-slate-700/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              EMA50
            </button>
            <button
              type="button"
              onClick={() => setShowEma200((v) => !v)}
              className={`px-2 py-1 rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showEma200 ? 'border-purple-400/60 bg-purple-400/10 text-purple-300' : 'border-slate-700/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              EMA200
            </button>
            <button
              type="button"
              onClick={() => setShowVwap((v) => !v)}
              className={`px-2 py-1 rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showVwap ? 'border-orange-400/60 bg-orange-400/10 text-orange-300' : 'border-slate-700/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              VWAP
            </button>
            <button
              type="button"
              onClick={() => setShowLevels((v) => !v)}
              className={`px-2 py-1 rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showLevels ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300' : 'border-slate-700/70 text-slate-400 hover:text-slate-200'
              }`}
            >
              Levels
            </button>
          </div>
        )}
      </div>

      {candles.length === 0 ? (
        <div
          className="flex items-center justify-center text-sm text-slate-400 bg-[#0B111D] px-4 text-center"
          style={{ height }}
        >
          No verified OHLC candles available for this instrument/timeframe right now.
        </div>
      ) : (
        <div ref={containerRef} className="w-full" style={{ height }} />
      )}
    </div>
  );
}
