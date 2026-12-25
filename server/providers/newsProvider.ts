import type { EconomicEvent, NewsResponse } from '../../shared/types.ts';

const NEWS_URL = 'https://nfs.faireconomy.media/ff_calendar_thisweek.json';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const LOCKOUT_WINDOW_MIN = 30;

let cachedNews: { expiresAt: number; payload: NewsResponse } | null = null;

function classifyEvent(title: string): { category: EconomicEvent['category']; isKey: boolean } {
  const t = title.toLowerCase();
  if (t.includes('cpi') || t.includes('consumer price')) return { category: 'CPI', isKey: true };
  if (t.includes('non-farm') || t.includes('nonfarm') || t.includes('nfp')) return { category: 'NFP', isKey: true };
  if (t.includes('fomc') || t.includes('fed chair') || t.includes('powell')) return { category: 'FOMC', isKey: true };
  if (t.includes('interest rate') || t.includes('funds rate') || t.includes('rate statement')) return { category: 'RATES', isKey: true };
  if (t.includes('pce') || t.includes('personal consumption')) return { category: 'PCE', isKey: true };
  if (t.includes('unemployment') || t.includes('jobless') || t.includes('payroll')) return { category: 'UNEMPLOYMENT', isKey: true };
  return { category: 'USD', isKey: false };
}

export async function fetchEconomicNews(): Promise<NewsResponse> {
  const nowMs = Date.now();
  const nowSec = Math.floor(nowMs / 1000);

  if (cachedNews && cachedNews.expiresAt > nowMs) {
    // Recompute relative minutesUntil and lockout cleanly on each read
    const updated = cachedNews.payload.events.map((e) => ({
      ...e,
      minutesUntil: Math.round((e.timestamp - nowSec) / 60),
    }));
    const activeLockout =
      updated.find(
        (e) =>
          e.country === 'USD' &&
          (e.impact === 'High' || e.isKeyGoldEvent) &&
          Math.abs(e.minutesUntil) <= LOCKOUT_WINDOW_MIN
      ) ?? null;
    const nextHighImpact =
      updated.find((e) => e.country === 'USD' && e.impact === 'High' && e.minutesUntil >= -60) ?? null;
    return {
      ...cachedNews.payload,
      events: updated,
      activeLockout,
      nextHighImpact,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    let raw: unknown;
    try {
      const res = await fetch(NEWS_URL, {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GoldAISignal/1.0)', Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      raw = await res.json();
    } finally {
      clearTimeout(timer);
    }

    if (!Array.isArray(raw)) {
      throw new Error('Unexpected calendar response format');
    }

    const events: EconomicEvent[] = raw
      .filter((item: Record<string, unknown>) => {
        const country = String(item?.country ?? '').toUpperCase();
        return country === 'USD';
      })
      .map((item: Record<string, unknown>, idx: number) => {
        const title = String(item?.title ?? 'USD Economic Release').slice(0, 140);
        const dateIso = String(item?.date ?? '');
        const parsedMs = Date.parse(dateIso);
        const timestamp = Number.isFinite(parsedMs) ? Math.floor(parsedMs / 1000) : nowSec;
        const impactRaw = String(item?.impact ?? 'Low');
        const impact: EconomicEvent['impact'] =
          impactRaw === 'High' || impactRaw === 'Medium' || impactRaw === 'Low' || impactRaw === 'Holiday'
            ? impactRaw
            : 'Low';
        const { category, isKey } = classifyEvent(title);
        return {
          id: `${timestamp}_${idx}_${category}`,
          title,
          country: 'USD',
          dateIso,
          timestamp,
          impact,
          forecast: String(item?.forecast ?? '').slice(0, 40) || '—',
          previous: String(item?.previous ?? '').slice(0, 40) || '—',
          isKeyGoldEvent: isKey || impact === 'High',
          category,
          minutesUntil: Math.round((timestamp - nowSec) / 60),
        };
      })
      .sort((a, b) => a.timestamp - b.timestamp);

    const activeLockout =
      events.find(
        (e) =>
          (e.impact === 'High' || e.isKeyGoldEvent) &&
          Math.abs(e.minutesUntil) <= LOCKOUT_WINDOW_MIN
      ) ?? null;

    const nextHighImpact =
      events.find((e) => e.impact === 'High' && e.minutesUntil >= -60) ?? null;

    const payload: NewsResponse = {
      available: true,
      providerName: 'FairEconomy / Forex Factory Public Feed (USD)',
      fetchedAt: nowSec,
      events,
      activeLockout,
      nextHighImpact,
    };

    cachedNews = { expiresAt: nowMs + CACHE_TTL_MS, payload };
    return payload;
  } catch (err) {
    return {
      available: false,
      providerName: 'FairEconomy Public Calendar Feed',
      fetchedAt: nowSec,
      error: err instanceof Error ? err.message : 'Calendar feed temporarily unreachable',
      events: [],
      activeLockout: null,
      nextHighImpact: null,
    };
  }
}
