// ---------------------------------------------------------------------------
// Nzar — live + fallback market data engine
// ---------------------------------------------------------------------------
// Data sources:
//   XAUUSD          → FCS WebSocket (FX:XAUUSD) live ticks. FCS offline ho to
//                     local simulated random walk (SIM) fallback chalta rehta hai.
//   BTCUSD          → FCS WebSocket (COINBASE:BTCUSD) live ticks (no fake fallback).
//   7 crypto pairs  → LIVE Binance Spot public market data (keyless endpoints):
//                     REST  https://data-api.binance.vision        (history + 24h tickers)
//                     WS    wss://data-stream.binance.vision:443/stream (miniTicker + aggTrade)
//                     ZERO fake fallback: price stays null and candles stay empty
//                     until REAL data arrives; on disconnect everything freezes at
//                     the last real tick (no synthetic prices, ever).
//
// FCS key: Api test file wali key invalid thi ("Invalid API key"), isliye FCS ki
// free public demo key (fcs_socket_demo) use ho rahi hai — 1 connection per IP,
// 5 symbols tak, real-time, all markets.
//
// The rest of the app ONLY talks to this module through the exported API:
//
//   SYMBOLS               static symbol catalogue (crypto prices start null)
//   PAYOUT                profit fraction credited on TP hit (0.85 -> +85%)
//   TIMEFRAMES            selectable chart timeframes: 1S / 5S / 1M / 5M
//   DEFAULT_TF            timeframe used when none is requested ('5S')
//   subscribe(fn)         fn(seq) fires on every tick (gold + live crypto)
//   getSnapshot(id, tf)   { sym, price, candles, changePct, lastT, isLive, feedStatus }
//   getSymbol(id)         symbol catalogue entry
//   getPrice(id)          latest price (null until real crypto data arrives)
//   getCandleT(id)        wall-clock ms (bucket start) of the newest candle
//   fmt(price, dec)       fixed-decimal price formatter ('—' when null/invalid)
//   ensureHistory(id, tf, force)   fetch real Binance klines into a tf buffer
//   setActiveStream(id, tf)        dynamic @aggTrade subscribe for the Trade chart
//   subscribeStatus(fn)   Binance transport status: CONNECTING|LIVE|RECONNECTING|OFFLINE
//   getFeedStatus(id)     per-symbol feed status ('SIM' | 'CONNECTING' | 'LIVE' | ...)
//   isCryptoSymbol(id)    true for the 8 crypto pairs
//   isFcsSymbol(id)       true for FCS-fed symbols (XAUUSD + BTCUSD)
//   isSymbolTradable(id)  gold always; crypto only when LIVE + fresh (<15 s)
//
// Candle buckets are wall-clock aligned (t = bucket start in ms) for every
// timeframe. Gold's SIM fallback random-walks every TICK_MS; every live FCS /
// Binance tick is folded into the same wall-clock buckets, so switching
// timeframes never resets the live price, active trades or their entry
// timestamps (order openT is the entry bucket in ms).
// ---------------------------------------------------------------------------

export const TICK_MS = 900; // one gold SIM tick every 900 ms
export const TICKS_PER_CANDLE = 6; // legacy base candle span (6 ticks ~5.4 s)
export const PAYOUT = 0.85; // +85% profit when TP is hit

// Chart timeframes. `secs` → the axis clock shows HH:mm:ss (else HH:mm).
export const TIMEFRAMES = {
  '1S': { ms: 1000, secs: true },
  '5S': { ms: 5000, secs: true },
  '1M': { ms: 60000, secs: false },
  '5M': { ms: 300000, secs: false }
};
export const DEFAULT_TF = '5S';

const HISTORY = 120; // candles generated when a gold timeframe is first used
const MAX_CANDLES = 420; // rolling window kept per timeframe
// Volatility reference: the legacy ~5.4 s base candle. A timeframe's
// per-candle volatility scales with sqrt(duration / base), so 5S looks
// exactly like the original chart while wider frames are proportionally
// wilder (1M ≈ 3.3×, 5M ≈ 7.4×).
const BASE_CANDLE_MS = TICK_MS * TICKS_PER_CANDLE;

export const SYMBOLS = [
  { id: 'XAUUSD',   label: 'XAU/USD',   name: 'Gold',      cat: 'metals', price: 2384.40, decimals: 2, vol: 0.00042, source: 'FCS' },
  { id: 'BTCUSD',   label: 'BTC/USD',   name: 'Bitcoin',   cat: 'crypto', price: null,     decimals: 2, vol: 0.00050, source: 'FCS' },
  { id: 'ETHUSDT',  label: 'ETH/USDT',  name: 'Ethereum',  cat: 'crypto', price: null,     decimals: 2, vol: 0.00060, source: 'BINANCE' },
  { id: 'SOLUSDT',  label: 'SOL/USDT',  name: 'Solana',    cat: 'crypto', price: null,     decimals: 2, vol: 0.00080, source: 'BINANCE' },
  { id: 'BNBUSDT',  label: 'BNB/USDT',  name: 'BNB',       cat: 'crypto', price: null,     decimals: 2, vol: 0.00055, source: 'BINANCE' },
  { id: 'XRPUSDT',  label: 'XRP/USDT',  name: 'XRP',       cat: 'crypto', price: null,     decimals: 4, vol: 0.00085, source: 'BINANCE' },
  { id: 'DOGEUSDT', label: 'DOGE/USDT', name: 'Dogecoin',  cat: 'crypto', price: null,     decimals: 4, vol: 0.00095, source: 'BINANCE' },
  { id: 'ADAUSDT',  label: 'ADA/USDT',  name: 'Cardano',   cat: 'crypto', price: null,     decimals: 4, vol: 0.00085, source: 'BINANCE' },
  { id: 'AVAXUSDT', label: 'AVAX/USDT', name: 'Avalanche', cat: 'crypto', price: null,     decimals: 2, vol: 0.00080, source: 'BINANCE' }
];

// ---- Binance public (keyless, market-data-only) endpoints -----------------
const REST_BASE = 'https://data-api.binance.vision';
const WS_URL = 'wss://data-stream.binance.vision:443/stream';
// combined stream names: one miniTicker per Binance crypto pair (live Markets prices)
const MINI_STREAMS = SYMBOLS.filter((s) => s.source === 'BINANCE')
  .map((s) => s.id.toLowerCase() + '@miniTicker')
  .join('/');

// ---- FCS WebSocket (gold + BTC/USD live ticks) ------------------------------
// free demo key — Api test file wali key FCS par invalid nikli
const FCS_WS_URL = 'wss://ws-v4.fcsapi.com/ws?access_key=fcs_socket_demo';
const FCS_SYMBOLS = { 'FX:XAUUSD': 'XAUUSD', 'COINBASE:BTCUSD': 'BTCUSD' };

const byId = new Map(SYMBOLS.map((s) => [s.id, s]));
const state = new Map();
const listeners = new Set();
let timer = null;
let seq = 0;

export function isCryptoSymbol(id) {
  const s = byId.get(id);
  return !!s && s.cat === 'crypto';
}

// FCS-fed symbols (XAUUSD + BTCUSD) — inke ticks alag FCS socket se aate hain
export function isFcsSymbol(id) {
  const s = byId.get(id);
  return !!s && s.source === 'FCS';
}

function isBinanceSymbol(id) {
  const s = byId.get(id);
  return !!s && s.source === 'BINANCE';
}

// ---- Binance transport status ---------------------------------------------
// 'CONNECTING' → 'LIVE' → ('RECONNECTING' x3 fast retries) → 'OFFLINE'
// OFFLINE keeps a quiet 15 s background retry + window 'online' +
// document 'visibilitychange' auto-resume listeners.
let wsStatus = 'CONNECTING';
const statusListeners = new Set();
let ws = null;
let msgId = 1;
let fastRetries = 0;
let lastMsgAt = 0;
let reconnectTimer = null;
let offlineRetryTimer = null;
let watchdogTimer = null;
let activeAggSymbol = null; // e.g. 'ethusdt@aggTrade' for the Trade chart
const historyFailAt = new Map(); // 'SYMBOL:TF' -> last failure ts (5 s cooldown)
const inflight = new Map(); // 'SYMBOL:TF' -> AbortController (8 s timeout)

// ---- FCS transport state ----------------------------------------------------
let fcsWs = null;
let fcsStatus = 'CONNECTING';
let fcsFastRetries = 0;
let fcsLastMsgAt = 0;
let fcsReconnectTimer = null;
let fcsOfflineTimer = null;
let fcsWatchdogTimer = null;
let fcsJoined = false;
let goldMode = 'SIM'; // 'SIM' fallback ya 'FCS' live gold
const fcsPrevClose = new Map(); // symbol id -> previous day close (change % ke liye)

function setStatus(next) {
  if (wsStatus === next) return;
  wsStatus = next;
  statusListeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // one bad status listener must never kill the engine
    }
  });
}

export function subscribeStatus(fn) {
  statusListeners.add(fn);
  try {
    fn(wsStatus);
  } catch {
    // ignore synchronous listener errors
  }
  return () => statusListeners.delete(fn);
}

// Per-symbol feed status for the UI ('SIM' gold fallback | live feed states).
export function getFeedStatus(id) {
  const sym = byId.get(id);
  if (!sym) return 'SIM';
  // gold: FCS live mode me FCS status, warna SIM fallback
  if (sym.id === 'XAUUSD') return goldMode === 'FCS' ? fcsStatus : 'SIM';
  // BTCUSD: FCS socket
  if (sym.source === 'FCS') {
    if (fcsStatus !== 'LIVE') return fcsStatus;
    const s = state.get(id);
    const fresh = !!s && s.price != null && Date.now() - (s.lastUpdateAt || 0) < 15000;
    return fresh ? 'LIVE' : 'CONNECTING';
  }
  // Binance crypto
  if (wsStatus !== 'LIVE') return wsStatus;
  const s = state.get(id);
  const fresh = !!s && s.price != null && Date.now() - (s.lastUpdateAt || 0) < 15000;
  return fresh ? 'LIVE' : 'CONNECTING';
}

// Gold is always tradable (SIM fallback chalta hai); crypto only while LIVE + fresh.
export function isSymbolTradable(id) {
  const sym = byId.get(id);
  if (!sym) return true;
  if (sym.id === 'XAUUSD') return true;
  const s = state.get(id);
  if (sym.source === 'FCS') {
    return fcsStatus === 'LIVE' && !!s && s.price != null && Date.now() - (s.lastUpdateAt || 0) < 15000;
  }
  if (sym.cat !== 'crypto') return true;
  return wsStatus === 'LIVE' && !!s && s.price != null && Date.now() - (s.lastUpdateAt || 0) < 15000;
}

// ---- notify helpers --------------------------------------------------------
function notify() {
  seq += 1;
  for (const fn of listeners) {
    try {
      fn(seq);
    } catch {
      // one bad listener must never kill the engine
    }
  }
}

// Crypto ticks (aggTrade bursts) can arrive many times per second — fold the
// price into the buffers immediately, but throttle listener notification so
// React overlays refresh at a sane rate (the canvas redraws every rAF anyway).
let notifyScheduled = false;
function scheduleNotify() {
  if (notifyScheduled) return;
  notifyScheduled = true;
  setTimeout(() => {
    notifyScheduled = false;
    notify();
  }, 150);
}

// ---- gold: simulated random walk (FCS offline hone par fallback) ----------
// Synthetic history for one timeframe of one symbol, ending at the current
// live price. Mirrors the original seedCandles walk (backwards from price,
// then reversed) with timeframe-scaled volatility and wall-clock buckets.
function seedTf(sym, tfKey) {
  const tf = TIMEFRAMES[tfKey];
  const cvol = sym.vol * Math.sqrt(tf.ms / BASE_CANDLE_MS);
  const liveBucket = Math.floor(Date.now() / tf.ms) * tf.ms;
  const closes = [sym.price];
  for (let i = 1; i < HISTORY; i++) {
    const drift = (Math.random() - 0.5) * 2 * cvol * closes[i - 1];
    closes.push(closes[i - 1] - drift);
  }
  closes.reverse();
  const candles = [];
  for (let i = 0; i < closes.length; i++) {
    const o = i === 0 ? closes[0] : closes[i - 1];
    const c = closes[i];
    candles.push({
      t: liveBucket - (closes.length - 1 - i) * tf.ms,
      o,
      c,
      h: Math.max(o, c) * (1 + Math.random() * cvol * 0.9),
      l: Math.min(o, c) * (1 - Math.random() * cvol * 0.9)
    });
  }
  return candles;
}

function ensure(sym) {
  let s = state.get(sym.id);
  if (!s) {
    // crypto starts with NO price and NO candles — only real data
    // ever fills them (zero fake fallback)
    const sim = sym.cat !== 'crypto';
    s = { price: sim ? sym.price : null, changePct: null, lastUpdateAt: 0, tf: {} };
    if (sim) s.tf[DEFAULT_TF] = seedTf(sym, DEFAULT_TF);
    state.set(sym.id, s);
  }
  return s;
}

// Candle series of a symbol/timeframe — gold seeds on first use; crypto
// starts empty and triggers a real Binance klines fetch (ensureHistory).
function seriesFor(sym, tfKey) {
  const s = ensure(sym);
  const key = TIMEFRAMES[tfKey] ? tfKey : DEFAULT_TF;
  if (!s.tf[key]) {
    const useSim = sym.cat !== 'crypto' && !(sym.id === 'XAUUSD' && goldMode === 'FCS');
    if (useSim) {
      s.tf[key] = seedTf(sym, key);
    } else {
      s.tf[key] = []; // empty until real candles arrive
      ensureHistory(sym.id, key);
    }
  }
  return s.tf[key];
}

// fold a REAL price into every initialized timeframe buffer of one symbol
function foldPrice(sym, price, ts) {
  const s = ensure(sym);
  s.price = price;
  s.lastUpdateAt = Date.now();
  for (const key in s.tf) {
    const tf = TIMEFRAMES[key];
    const arr = s.tf[key];
    const bucket = Math.floor(ts / tf.ms) * tf.ms;
    if (!arr || !arr.length) {
      // FCS symbol ka pehla real tick → pehla candle banao (empty buffer skip mat karo)
      if (sym.source === 'FCS') s.tf[key] = [{ t: bucket, o: price, c: price, h: price, l: price }];
      continue; // history not loaded yet — no fake buckets
    }
    const last = arr[arr.length - 1];
    if (last.t === bucket) {
      last.c = price;
      if (price > last.h) last.h = price;
      if (price < last.l) last.l = price;
    } else if (bucket > last.t) {
      // gap buckets are NOT synthetically filled — the new real candle opens
      // at the last real close so continuity is preserved without fake data
      arr.push({
        t: bucket,
        o: last.c,
        c: price,
        h: Math.max(last.c, price),
        l: Math.min(last.c, price)
      });
      if (arr.length > MAX_CANDLES) arr.shift();
    }
  }
}

// gold SIM tick — FCS live na ho to existing 900 ms random walk chalta hai
function tick() {
  if (goldMode !== 'SIM') return; // gold FCS par live hai to SIM walk band
  seq += 1;
  const now = Date.now();
  const sym = byId.get('XAUUSD');
  const s = ensure(sym);
  let price = s.price + (Math.random() - 0.5) * 2 * sym.vol * s.price;
  if (Math.random() < 0.06) {
    // occasional volatility spike so the tape feels alive
    price += (Math.random() - 0.5) * 2 * sym.vol * 5 * s.price;
  }
  s.price = price;
  // fold the SAME live price into every initialized timeframe bucket
  for (const key in s.tf) {
    const tf = TIMEFRAMES[key];
    const arr = s.tf[key];
    const bucket = Math.floor(now / tf.ms) * tf.ms;
    const last = arr[arr.length - 1];
    if (last.t === bucket) {
      last.c = price;
      if (price > last.h) last.h = price;
      if (price < last.l) last.l = price;
    } else if (bucket > last.t) {
      arr.push({ t: bucket, o: price, c: price, h: price, l: price });
      if (arr.length > MAX_CANDLES) arr.shift();
    }
  }
  for (const fn of listeners) {
    try {
      fn(seq);
    } catch {
      // one bad listener must never kill the engine
    }
  }
}

// ---- crypto: Binance REST history + batch 24h tickers ---------------------
const TF_KLINES = {
  '1S': { interval: '1s', limit: 120, aggregate: false },
  '5S': { interval: '1s', limit: 600, aggregate: true }, // no native 5s on Binance
  '1M': { interval: '1m', limit: 120, aggregate: false },
  '5M': { interval: '5m', limit: 120, aggregate: false }
};

// Fetch real Binance klines into the (symbol, tf) buffer. AbortController
// caps each request at 8 s; a failed (symbol, tf) cools down for 5 s so
// rapid timeframe/symbol switching can never spin into a retry loop.
export async function ensureHistory(symbolId, tfKey = DEFAULT_TF, force = false) {
  const sym = byId.get(symbolId);
  if (!sym || sym.cat !== 'crypto') return;
  if (sym.source !== 'BINANCE') return; // FCS symbols ki history FCS 'initial' se aati hai
  const key = TIMEFRAMES[tfKey] ? tfKey : DEFAULT_TF;
  const s = ensure(sym);
  if (!force && s.tf[key] && s.tf[key].length) return;
  const ck = symbolId + ':' + key;
  if (inflight.has(ck)) return; // already loading
  if (!force && Date.now() - (historyFailAt.get(ck) || 0) < 5000) return;

  const cfg = TF_KLINES[key];
  const ac = new AbortController();
  inflight.set(ck, ac);
  const timeout = setTimeout(() => ac.abort(), 8000);
  try {
    const res = await fetch(
      `${REST_BASE}/api/v3/klines?symbol=${symbolId}&interval=${cfg.interval}&limit=${cfg.limit}`,
      { signal: ac.signal }
    );
    if (!res.ok) throw new Error('klines ' + res.status);
    const raw = await res.json();
    let candles = raw.map((k) => ({
      t: k[0],
      o: +k[1],
      h: +k[2],
      l: +k[3],
      c: +k[4]
    }));
    if (cfg.aggregate) {
      // deterministic 1s → 5s OHLC buckets on wall-clock 5 s boundaries
      const buckets = new Map();
      for (const c of candles) {
        const bt = Math.floor(c.t / 5000) * 5000;
        const b = buckets.get(bt);
        if (!b) buckets.set(bt, { t: bt, o: c.o, h: c.h, l: c.l, c: c.c });
        else {
          b.c = c.c;
          if (c.h > b.h) b.h = c.h;
          if (c.l < b.l) b.l = c.l;
        }
      }
      candles = [...buckets.values()].sort((a, b) => a.t - b.t).slice(-HISTORY);
    }
    // merge: live-folded candles (fresher closes) win over history on the
    // same bucket; brand-new live buckets are kept after the REST window
    const cur = s.tf[key] || [];
    const map = new Map(candles.map((c) => [c.t, c]));
    cur.forEach((c) => map.set(c.t, c));
    s.tf[key] = [...map.values()].sort((a, b) => a.t - b.t).slice(-MAX_CANDLES);
    if (s.price == null && s.tf[key].length) {
      s.price = s.tf[key][s.tf[key].length - 1].c;
      s.lastUpdateAt = Date.now();
    }
    notify();
  } catch {
    historyFailAt.set(ck, Date.now()); // 5 s cooldown before retrying
  } finally {
    clearTimeout(timeout);
    inflight.delete(ck);
  }
}

// One batched call for 24h price + % change of all 7 Binance crypto pairs.
async function fetchBatchTickers() {
  try {
    const q = encodeURIComponent(
      JSON.stringify(SYMBOLS.filter((s) => s.source === 'BINANCE').map((s) => s.id))
    );
    const res = await fetch(`${REST_BASE}/api/v3/ticker/24hr?symbols=${q}`);
    if (!res.ok) return;
    const arr = await res.json();
    const now = Date.now();
    arr.forEach((t) => {
      const sym = byId.get(t.symbol);
      if (!sym || sym.source !== 'BINANCE') return;
      const s = ensure(sym);
      const stale = now - (s.lastUpdateAt || 0) > 15000;
      if (s.price == null || stale) {
        const p = parseFloat(t.lastPrice);
        if (isFinite(p) && p > 0) {
          s.price = p;
          s.lastUpdateAt = now;
        }
      }
      const pct = parseFloat(t.priceChangePercent);
      if (isFinite(pct)) s.changePct = pct;
    });
    notify();
  } catch {
    // offline / blocked — WS reconnect path will retry the batch too
  }
}

// ---- crypto: single combined WebSocket -------------------------------------
function onMiniTicker(d) {
  const sym = byId.get(d.s);
  if (!sym || sym.source !== 'BINANCE') return;
  const price = parseFloat(d.c);
  if (!isFinite(price) || price <= 0) return;
  foldPrice(sym, price, Date.now());
  const open = parseFloat(d.o);
  if (isFinite(open) && open > 0) {
    ensure(sym).changePct = ((price - open) / open) * 100;
  }
  scheduleNotify();
}

function onAggTrade(d) {
  const sym = byId.get(d.s);
  if (!sym || sym.source !== 'BINANCE') return;
  const price = parseFloat(d.p);
  if (!isFinite(price) || price <= 0) return;
  foldPrice(sym, price, d.T || Date.now());
  scheduleNotify();
}

function startWatchdog() {
  stopWatchdog();
  // 12 s stale-tick watchdog: zero WS messages while connected → the socket
  // is silently dead (common on mobile) → force close to trigger reconnect
  watchdogTimer = setInterval(() => {
    if (wsStatus === 'LIVE' && Date.now() - lastMsgAt > 12000 && ws) {
      try {
        ws.close();
      } catch {
        // already closing — onclose will fire anyway
      }
    }
  }, 3000);
}

function stopWatchdog() {
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
}

function clearRetryTimers() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (offlineRetryTimer) {
    clearTimeout(offlineRetryTimer);
    offlineRetryTimer = null;
  }
}

function connectWS() {
  if (typeof WebSocket === 'undefined') {
    setStatus('OFFLINE');
    scheduleOfflineRetry();
    return;
  }
  clearRetryTimers();
  setStatus(fastRetries > 0 ? 'RECONNECTING' : 'CONNECTING');
  let sock;
  try {
    sock = new WebSocket(WS_URL);
  } catch {
    onSocketDie();
    return;
  }
  ws = sock;
  sock.onopen = () => {
    if (ws !== sock) return;
    fastRetries = 0;
    lastMsgAt = Date.now();
    setStatus('LIVE');
    const params = MINI_STREAMS.split('/');
    if (activeAggSymbol) params.push(activeAggSymbol);
    try {
      sock.send(JSON.stringify({ method: 'SUBSCRIBE', params, id: msgId++ }));
    } catch {
      // send on a closing socket — onclose handles the retry
    }
    startWatchdog();
    // refresh tickers + backfill missed candles on every (re)connect
    fetchBatchTickers();
    backfillAll();
  };
  sock.onmessage = (ev) => {
    if (ws !== sock) return;
    lastMsgAt = Date.now();
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return; // non-JSON frame — ignore
    }
    const d = msg && msg.data;
    if (!d || typeof d !== 'object') return; // subscribe confirmations etc.
    if (d.e === '24hrMiniTicker') onMiniTicker(d);
    else if (d.e === 'aggTrade') onAggTrade(d);
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    stopWatchdog();
    onSocketDie();
  };
  sock.onerror = () => {
    // onclose always follows onerror — reconnect handled there
  };
}

function onSocketDie() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    goOffline();
    return;
  }
  if (fastRetries < 3) {
    setStatus('RECONNECTING');
    const delay = [2000, 4000, 8000][fastRetries];
    fastRetries += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectWS();
    }, delay);
  } else {
    goOffline();
  }
}

function goOffline() {
  // ZERO fake fallback: crypto pairs stay frozen at their last real candle
  // and last real price until the connection genuinely returns
  setStatus('OFFLINE');
  scheduleOfflineRetry();
}

function scheduleOfflineRetry() {
  if (offlineRetryTimer) return;
  offlineRetryTimer = setTimeout(() => {
    offlineRetryTimer = null;
    if (wsStatus === 'OFFLINE') {
      fastRetries = 0;
      fetchBatchTickers();
      connectWS();
    }
  }, 15000);
}

// backfill every initialized crypto buffer with fresh REST klines (seamless
// gap fill after a reconnect — no page reload needed)
function backfillAll() {
  state.forEach((s, id) => {
    for (const key in s.tf) {
      if (s.tf[key] && s.tf[key].length) ensureHistory(id, key, true);
    }
  });
}

// Dynamic per-chart stream: the Trade chart's active Binance crypto symbol gets
// its own @aggTrade subscription on the SAME open socket (1S line + beat dot +
// TP/SL preview all move on every real trade tick). FCS symbols already stream.
export function setActiveStream(symbolId, tfKey = DEFAULT_TF) {
  const key = TIMEFRAMES[tfKey] ? tfKey : DEFAULT_TF;
  const want = isBinanceSymbol(symbolId) ? symbolId.toLowerCase() + '@aggTrade' : null;
  if (want !== activeAggSymbol) {
    if (ws && ws.readyState === 1) {
      try {
        if (activeAggSymbol) {
          ws.send(JSON.stringify({ method: 'UNSUBSCRIBE', params: [activeAggSymbol], id: msgId++ }));
        }
        if (want) {
          ws.send(JSON.stringify({ method: 'SUBSCRIBE', params: [want], id: msgId++ }));
        }
      } catch {
        // socket closing — the new stream is re-subscribed on next open
      }
    }
    activeAggSymbol = want;
  }
  if (isBinanceSymbol(symbolId)) ensureHistory(symbolId, key);
}

// ---- FCS: gold (FX:XAUUSD) + BTC/USD (COINBASE:BTCUSD) live ticks ----------
function setFcsStatus(next) {
  if (fcsStatus === next) return;
  fcsStatus = next;
  notify();
}

function stopFcsWatchdog() {
  if (fcsWatchdogTimer) {
    clearInterval(fcsWatchdogTimer);
    fcsWatchdogTimer = null;
  }
}

function startFcsWatchdog() {
  stopFcsWatchdog();
  // 30 s tak koi FCS message nahi (BTCUSD har second tick karta hai) → socket dead maano
  fcsWatchdogTimer = setInterval(() => {
    if (fcsWs && Date.now() - fcsLastMsgAt > 30000) {
      try {
        fcsWs.close();
      } catch {
        // onclose sambhal lega
      }
    }
  }, 5000);
}

function clearFcsTimers() {
  if (fcsReconnectTimer) {
    clearTimeout(fcsReconnectTimer);
    fcsReconnectTimer = null;
  }
  if (fcsOfflineTimer) {
    clearTimeout(fcsOfflineTimer);
    fcsOfflineTimer = null;
  }
}

// gold SIM se FCS live par shift — purane SIM candles hatao, real data aage bharega
function switchGoldToFcs() {
  if (goldMode === 'FCS') return;
  const s = ensure(byId.get('XAUUSD'));
  s.tf = {};
  s.price = null;
  s.changePct = null;
  s.lastUpdateAt = 0;
  goldMode = 'FCS';
}

// FCS history buffer ko live candles ke saath merge karo (live close fresher hai)
function mergeFcsBuf(s, key, fresh) {
  const cur = s.tf[key] || [];
  const map = new Map(fresh.map((c) => [c.t, c]));
  cur.forEach((c) => map.set(c.t, c));
  s.tf[key] = [...map.values()].sort((a, b) => a.t - b.t).slice(-MAX_CANDLES);
}

// FCS 'initial' history (1m candles) → 1M buffer + 1m se banaye gaye 5M buckets
function fillFcsHistory(sym, history) {
  const s = ensure(sym);
  const fresh1m = [];
  for (const k of history || []) {
    const t = Number(k.t) * 1000;
    const c = Number(k.c);
    if (!isFinite(t) || !isFinite(c) || c <= 0) continue;
    fresh1m.push({
      t: Math.floor(t / 60000) * 60000,
      o: Number(k.o),
      h: Number(k.h),
      l: Number(k.l),
      c
    });
  }
  if (!fresh1m.length) return;
  fresh1m.sort((a, b) => a.t - b.t);
  mergeFcsBuf(s, '1M', fresh1m);
  const buckets = new Map();
  for (const c of fresh1m) {
    const bt = Math.floor(c.t / 300000) * 300000;
    const b = buckets.get(bt);
    if (!b) buckets.set(bt, { t: bt, o: c.o, h: c.h, l: c.l, c: c.c });
    else {
      b.c = c.c;
      if (c.h > b.h) b.h = c.h;
      if (c.l < b.l) b.l = c.l;
    }
  }
  mergeFcsBuf(s, '5M', [...buckets.values()]);
  if (s.price == null) {
    const arr = s.tf['1M'];
    s.price = arr[arr.length - 1].c;
    s.lastUpdateAt = Date.now();
  }
}

// BTCUSD ka change % FCS previous day close (pc_1D) se nikalo
function updateFcsChange(sym) {
  if (sym.cat !== 'crypto') return;
  const s = state.get(sym.id);
  const ref = fcsPrevClose.get(sym.id);
  if (s && s.price != null && ref) s.changePct = ((s.price - ref) / ref) * 100;
}

function onFcsPrice(msg) {
  const id = FCS_SYMBOLS[msg.symbol];
  const sym = id && byId.get(id);
  const p = msg.prices;
  if (!sym || !p) return;
  if (sym.id === 'XAUUSD') switchGoldToFcs(); // pehla real gold message → SIM band
  if (p.mode === 'profile') {
    // profile me previous day close hota hai — sirf change % ke liye
    if (p.profile && Number.isFinite(p.profile.pc_1D) && p.profile.pc_1D > 0) {
      fcsPrevClose.set(sym.id, p.profile.pc_1D);
    }
    return;
  }
  if (p.mode === 'initial') {
    if (Array.isArray(p.history)) fillFcsHistory(sym, p.history);
    const price = parseFloat(p.c);
    const ts = (parseFloat(p.update) || Date.now() / 1000) * 1000;
    if (isFinite(price) && price > 0) foldPrice(sym, price, ts);
    updateFcsChange(sym);
    notify();
    return;
  }
  if (p.mode === 'candle' || p.mode === 'askbid' || p.mode === 'close') {
    const price = parseFloat(p.c);
    const ts = (parseFloat(p.update || p.t) || Date.now() / 1000) * 1000;
    if (!isFinite(price) || price <= 0) return;
    foldPrice(sym, price, ts);
    updateFcsChange(sym);
    scheduleNotify();
  }
}

function fcsGoOffline() {
  setFcsStatus('OFFLINE');
  goldMode = 'SIM'; // gold SIM fallback wapas chalu ho jata hai
  scheduleFcsRetry();
}

function scheduleFcsRetry() {
  if (fcsOfflineTimer) return;
  fcsOfflineTimer = setTimeout(() => {
    fcsOfflineTimer = null;
    if (fcsStatus === 'OFFLINE') {
      fcsFastRetries = 0;
      connectFcs();
    }
  }, 15000);
}

function fcsOnDie() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    fcsGoOffline();
    return;
  }
  if (fcsFastRetries < 3) {
    setFcsStatus('RECONNECTING');
    const delay = [2000, 4000, 8000][fcsFastRetries];
    fcsFastRetries += 1;
    fcsReconnectTimer = setTimeout(() => {
      fcsReconnectTimer = null;
      connectFcs();
    }, delay);
  } else {
    fcsGoOffline();
  }
}

function connectFcs() {
  if (typeof WebSocket === 'undefined') {
    fcsGoOffline();
    return;
  }
  clearFcsTimers();
  setFcsStatus(fcsFastRetries > 0 ? 'RECONNECTING' : 'CONNECTING');
  let sock;
  try {
    sock = new WebSocket(FCS_WS_URL);
  } catch {
    fcsOnDie();
    return;
  }
  fcsWs = sock;
  sock.onopen = () => {
    if (fcsWs !== sock) return;
    fcsLastMsgAt = Date.now();
    fcsJoined = false;
    startFcsWatchdog();
  };
  sock.onmessage = (ev) => {
    if (fcsWs !== sock) return;
    fcsLastMsgAt = Date.now();
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return; // non-JSON frame — ignore
    }
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'welcome') {
      if (fcsJoined) return;
      fcsJoined = true;
      fcsFastRetries = 0;
      setFcsStatus('LIVE');
      // 1m timeframe join — initial history + live candle/askbid ticks dono milte hain
      for (const symbol of Object.keys(FCS_SYMBOLS)) {
        try {
          sock.send(JSON.stringify({ type: 'join_symbol', symbol, timeframe: '1' }));
        } catch {
          // socket closing — onclose reconnect karega
        }
      }
      return;
    }
    if (msg.type === 'error') {
      // key/plan error → socket band karo, OFFLINE path sambhal lega
      try {
        sock.close();
      } catch {
        // ignore
      }
      return;
    }
    if (msg.type === 'price') onFcsPrice(msg);
  };
  sock.onclose = () => {
    if (fcsWs !== sock) return;
    fcsWs = null;
    stopFcsWatchdog();
    fcsOnDie();
  };
  sock.onerror = () => {
    // onclose always follows onerror
  };
}

// ---- engine lifecycle ------------------------------------------------------
let engineStarted = false;

function startEngine() {
  if (engineStarted) return;
  engineStarted = true;
  fetchBatchTickers();
  connectWS();
  connectFcs();
  // auto-resume listeners: browser reports internet back / tab visible again
  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (wsStatus === 'OFFLINE') {
        fastRetries = 0;
        clearRetryTimers();
        fetchBatchTickers();
        connectWS();
      }
      if (fcsStatus === 'OFFLINE') {
        fcsFastRetries = 0;
        clearFcsTimers();
        connectFcs();
      }
    });
    window.addEventListener('offline', () => {
      // instant freeze: drop the sockets, onclose routes to OFFLINE
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore — onclose/onerror already fired
        }
      }
      if (fcsWs) {
        try {
          fcsWs.close();
        } catch {
          // ignore — onclose already fired
        }
      }
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && wsStatus === 'OFFLINE') {
          fastRetries = 0;
          clearRetryTimers();
          fetchBatchTickers();
          connectWS();
        }
        if (document.visibilityState === 'visible' && fcsStatus === 'OFFLINE') {
          fcsFastRetries = 0;
          clearFcsTimers();
          connectFcs();
        }
      });
    }
  }
}

function ensureAll() {
  SYMBOLS.forEach(ensure);
}

export function subscribe(fn) {
  ensureAll();
  startEngine(); // gold timer + live transports start with the first listener
  if (!timer) timer = setInterval(tick, TICK_MS);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    // Last listener gone → stop the gold timer so no interval leaks.
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function getSymbol(id) {
  return byId.get(id) || SYMBOLS[0];
}

export function getSnapshot(id, tfKey = DEFAULT_TF) {
  const sym = getSymbol(id);
  const s = ensure(sym);
  const candles = seriesFor(sym, tfKey);
  const n = candles.length;
  const tf = TIMEFRAMES[tfKey] || TIMEFRAMES[DEFAULT_TF];
  if (sym.cat === 'crypto') {
    const ref = n > 24 ? candles[n - 25].c : candles[0] ? candles[0].c : null;
    const candlePct = ref != null && s.price != null ? ((s.price - ref) / ref) * 100 : null;
    return {
      sym,
      price: s.price, // null until real data arrives
      candles,
      changePct: s.changePct != null ? s.changePct : candlePct != null ? candlePct : 0,
      lastT: n ? candles[n - 1].t : Math.floor(Date.now() / tf.ms) * tf.ms,
      isLive: getFeedStatus(id) === 'LIVE',
      feedStatus: getFeedStatus(id)
    };
  }
  const ref = n > 24 ? candles[n - 25].c : n ? candles[0].c : s.price;
  return {
    sym,
    price: s.price,
    candles,
    changePct: ref ? ((s.price - ref) / ref) * 100 : 0,
    lastT: n ? candles[n - 1].t : Math.floor(Date.now() / tf.ms) * tf.ms,
    isLive: getFeedStatus(id) === 'LIVE',
    feedStatus: getFeedStatus(id)
  };
}

export function getPrice(id) {
  return ensure(getSymbol(id)).price;
}

// Newest default-timeframe candle bucket start (wall-clock ms). The trade
// engine stores this as order.openT, so entries map onto any timeframe via
// Math.floor(openT / tfMs) * tfMs.
export function getCandleT(id) {
  const s = ensure(getSymbol(id));
  const arr = s.tf[DEFAULT_TF];
  if (!arr || !arr.length) {
    const ms = TIMEFRAMES[DEFAULT_TF].ms;
    return Math.floor(Date.now() / ms) * ms;
  }
  return arr[arr.length - 1].t;
}

export function fmt(price, decimals = 2) {
  if (price == null || !isFinite(price)) return '—';
  return Number(price).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}
