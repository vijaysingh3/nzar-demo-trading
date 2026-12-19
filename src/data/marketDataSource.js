// ---------------------------------------------------------------------------
// Nzar — demo market data engine
// ---------------------------------------------------------------------------
// Simulated live price feed (random walk). The rest of the app ONLY talks to
// this module through the exported API below, so it can later be swapped for
// a real feed (e.g. a Binance WebSocket adapter) without touching any screen:
//
//   SYMBOLS               static symbol catalogue
//   PAYOUT                profit fraction credited on TP hit (0.85 -> +85%)
//   TIMEFRAMES            selectable chart timeframes: 1S / 5S / 1M / 5M
//   DEFAULT_TF            timeframe used when none is requested ('5S')
//   subscribe(fn)         fn(seq) fires on every tick (every 900 ms)
//   getSnapshot(id, tf)   { sym, price, candles, changePct, lastT } — the
//                         candle series of the requested timeframe
//   getSymbol(id)         symbol catalogue entry
//   getPrice(id)          latest price
//   getCandleT(id)        wall-clock ms (bucket start) of the newest candle
//   fmt(price, dec)       fixed-decimal price formatter
//
// Candle buckets are wall-clock aligned (t = bucket start in ms) for every
// timeframe. The live price random-walks every TICK_MS exactly as before and
// every initialized timeframe series folds that SAME price stream into its
// own buckets, so switching timeframes never resets the live price, active
// trades or their entry timestamps (order openT is the entry bucket in ms).
// ---------------------------------------------------------------------------

export const TICK_MS = 900; // one price tick every 900 ms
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

const HISTORY = 120; // candles generated when a timeframe is first used
const MAX_CANDLES = 420; // rolling window kept per timeframe
// Volatility reference: the legacy ~5.4 s base candle. A timeframe's
// per-candle volatility scales with sqrt(duration / base), so 5S looks
// exactly like the original chart while wider frames are proportionally
// wilder (1M ≈ 3.3×, 5M ≈ 7.4×).
const BASE_CANDLE_MS = TICK_MS * TICKS_PER_CANDLE;

export const SYMBOLS = [
  { id: 'XAUUSD',   label: 'XAU/USD',   name: 'Gold',      cat: 'metals', price: 2384.40, decimals: 2, vol: 0.00042 },
  { id: 'BTCUSDT',  label: 'BTC/USDT',  name: 'Bitcoin',  cat: 'crypto', price: 96420.00, decimals: 2, vol: 0.00050 },
  { id: 'ETHUSDT',  label: 'ETH/USDT',  name: 'Ethereum', cat: 'crypto', price: 334.50,  decimals: 2, vol: 0.00060 },
  { id: 'SOLUSDT',  label: 'SOL/USDT',  name: 'Solana',   cat: 'crypto', price: 214.80,   decimals: 2, vol: 0.00080 },
  { id: 'BNBUSDT',  label: 'BNB/USDT',  name: 'BNB',      cat: 'crypto', price: 695.40,   decimals: 2, vol: 0.00055 },
  { id: 'XRPUSDT',  label: 'XRP/USDT',  name: 'XRP',      cat: 'crypto', price: 2.4200,   decimals: 4, vol: 0.00085 },
  { id: 'DOGEUSDT', label: 'DOGE/USDT', name: 'Dogecoin', cat: 'crypto', price: 0.3850,   decimals: 4, vol: 0.00095 },
  { id: 'ADAUSDT',  label: 'ADA/USDT',  name: 'Cardano',  cat: 'crypto', price: 0.9640,   decimals: 4, vol: 0.00085 },
  { id: 'AVAXUSDT', label: 'AVAX/USDT', name: 'Avalanche',cat: 'crypto', price: 42.75,    decimals: 2, vol: 0.00080 }
];

const byId = new Map(SYMBOLS.map((s) => [s.id, s]));
const state = new Map();
const listeners = new Set();
let timer = null;
let seq = 0;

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
    s = { price: sym.price, tf: {} };
    s.tf[DEFAULT_TF] = seedTf(sym, DEFAULT_TF);
    state.set(sym.id, s);
  }
  return s;
}

// Candle series of a symbol/timeframe — seeded on first use, then kept live.
function seriesFor(sym, tfKey) {
  const s = ensure(sym);
  const key = TIMEFRAMES[tfKey] ? tfKey : DEFAULT_TF;
  if (!s.tf[key]) s.tf[key] = seedTf(sym, key);
  return s.tf[key];
}

function tick() {
  seq += 1;
  const now = Date.now();
  for (const sym of SYMBOLS) {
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
  }
  for (const fn of listeners) {
    try {
      fn(seq);
    } catch {
      // one bad listener must never kill the engine
    }
  }
}

function ensureAll() {
  SYMBOLS.forEach(ensure);
}

export function subscribe(fn) {
  ensureAll();
  if (!timer) timer = setInterval(tick, TICK_MS);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    // Last listener gone → stop the engine so no background interval leaks.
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
  const ref = n > 24 ? candles[n - 25].c : candles[0].c;
  return {
    sym,
    price: s.price,
    candles,
    changePct: ((s.price - ref) / ref) * 100,
    lastT: candles[n - 1].t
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
  return arr[arr.length - 1].t;
}

export function fmt(price, decimals = 2) {
  return Number(price).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}
