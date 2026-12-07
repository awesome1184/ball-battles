// One API, two backends: the Devvit server on Reddit, or the same service
// running in the browser on localStorage (standalone web build).

import type {
  ArmoryDetail,
  BetRequest,
  ChipRequest,
  ChipResponse,
  HistoryResponse,
  SplashResponse,
  StateResponse,
  WatchResponse
} from '../../shared/api.ts';

export type Api = {
  state(date?: string): Promise<StateResponse>;
  splash(date?: string): Promise<SplashResponse>;
  bet(req: BetRequest): Promise<StateResponse>;
  watch(date?: string): Promise<WatchResponse>;
  claim(): Promise<StateResponse>;
  chip(req: ChipRequest): Promise<ChipResponse>;
  armory(weapon: string): Promise<ArmoryDetail>;
  champion(weapon: string): Promise<{ ok: true; flairText?: string }>;
  payoutSeen(): Promise<{ ok: true }>;
  history(): Promise<HistoryResponse>;
};

async function call<T>(path: string, body?: unknown): Promise<T> {
  // State changes after watch/bet/claim; never let the WebView reuse an older
  // GET response and leave the betting book locked with stale eligibility.
  const url = body === undefined
    ? `${path}${path.includes('?') ? '&' : '?'}_=${Date.now()}`
    : path;
  const res = await fetch(
    url,
    body === undefined
      ? { method: 'GET', cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } }
      : { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }, body: JSON.stringify(body) }
  );
  const json = (await res.json().catch(() => null)) as (T & { status?: string; message?: string }) | null;
  if (!res.ok || !json || json.status === 'error') throw new Error(json?.message ?? `Request failed (${res.status})`);
  return json;
}

const qs = (date?: string): string => (date ? `?date=${encodeURIComponent(date)}` : '');

const remote: Api = {
  state: (d) => call(`/api/state${qs(d)}`),
  splash: (d) => call(`/api/splash${qs(d)}`),
  bet: (req) => call('/api/bet', req),
  watch: (d) => call(`/api/watch${qs(d)}`, {}),
  claim: () => call('/api/claim', {}),
  chip: (req) => call('/api/chip', req),
  armory: (w) => call(`/api/armory/${encodeURIComponent(w)}`),
  champion: (weapon) => call('/api/champion', { weapon }),
  payoutSeen: () => call('/api/payout-seen', {}),
  history: () => call('/api/history')
};

export const STANDALONE = import.meta.env.VITE_STANDALONE === '1';

// --- standalone -------------------------------------------------------------

const OFFSET_KEY = 'bb-day-offset';
let offset: number | null = null;

export function dayOffset(): number {
  if (!STANDALONE) return 0;
  if (offset === null) {
    try {
      offset = Math.max(0, Number(localStorage.getItem(OFFSET_KEY) ?? 0) || 0);
    } catch {
      offset = 0;
    }
  }
  return offset;
}

/** Standalone testing: pretend it is `days` later. Fires 'bb-day'. */
export function jumpToDay(days: number): void {
  offset = Math.max(0, days);
  try {
    localStorage.setItem(OFFSET_KEY, String(offset));
  } catch {
    // the offset lasts until the tab closes
  }
  window.dispatchEvent(new CustomEvent('bb-day'));
}

export function clientNow(): number {
  return Date.now() + dayOffset() * 86_400_000;
}

let local: Promise<Api & { addCoins(n: number): Promise<void> }> | null = null;

async function makeLocal(): Promise<Api & { addCoins(n: number): Promise<void> }> {
  const [{ createMemoryKv }, svc] = await Promise.all([import('../../shared/memoryKv.ts'), import('../../shared/service.ts')]);
  const KEY = 'bb-local-v2';
  let saved: Parameters<typeof createMemoryKv>[0];
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) saved = JSON.parse(raw);
  } catch {
    saved = undefined;
  }
  let timer = 0;
  const kv = createMemoryKv(saved, (data) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
      } catch {
        // storage blocked: progress lasts until the tab closes
      }
    }, 150);
  });
  const env = { kv, now: clientNow, user: { name: 'you' } };
  return {
    state: (d) => svc.getState(env, d),
    splash: (d) => svc.getSplash(env, d),
    bet: (req) => svc.placeBet(env, req),
    watch: (d) => svc.watch(env, d),
    claim: () => svc.claim(env),
    chip: (req) => svc.chipIn(env, req),
    armory: (w) => svc.armoryDetail(env, w),
    champion: (w) => svc.setChampion(env, w),
    payoutSeen: () => svc.dismissPayout(env),
    history: () => svc.getHistory(env),
    async addCoins(n) {
      await kv.hIncrBy('user:you', 'coins', n);
    }
  };
}

export function getApi(): Promise<Api> {
  if (!STANDALONE) return Promise.resolve(remote);
  local ??= makeLocal();
  return local;
}

/** Standalone dev drawer only. */
export async function devAddCoins(n: number): Promise<void> {
  if (!STANDALONE) return;
  local ??= makeLocal();
  await (await local).addCoins(n);
}
