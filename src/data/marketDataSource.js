// ---------------------------------------------------------------------------
// Nzar — demo market data engine
// ---------------------------------------------------------------------------
// Simulated live price feed (random walk). The rest of the app ONLY talks to
// this module through the exported API below, so it can later be swapped for
// a real feed (e.g. a Binance WebSocket adapter) without touching any screen:
//
//   SYMBOLS            static symbol catalogue
//   PAYOUT             profit fraction credited on TP hit (0.85 -> +85%)
//   subscribe(fn)      fn(seq) fires on every tick (every 900 ms)
//   getSnapshot(id)    { sym, price, candles, changePct, lastT }
//   getSymbol(id)      symbol catalogue entry
//   getPrice(id)       latest price
//   getCandleT(id)     t-index of the newest candle
//   fmt(price, dec)    fixed-decimal price formatter
// ---------------------------------------------------------------------------

export const TICK_MS = 900; // one price tick every 900 ms
export const TICKS_PER_CANDLE = 6; // a new candle every 6 ticks (~5.4 s)
export const PAYOUT = 0.85; // +85% profit when TP is hit

const HISTORY = 120; // candles generated at boot
const MAX_CANDLES = 420; // rolling window kept in memory

export const SYMBOLS = [
  { id: 'XAUUSD',   label: 'XAU/USD',   name: 'Gold',      cat: 'metals', price: 2384.40, decimals: 2, vol: 0.00042 },
  { id: 'BTCUSDT',  label: 'BTC/USDT',  name: 'Bitcoin',  cat: 'crypto', price: 96420.00, decimals: 2, vol: 0.00050 },
  { id: 'ETHUSDT',  label: 'ETH/USDT',  name: 'Ethereum', cat: 'crypto', price: 3340.50,  decimals: 2, vol: 0.00060 },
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

function seedCandles(sym) {
  // Walk backwards from the listed price so history ends at sym.price.
  const closes = [sym.price];
  for (let i = 1; i < HISTORY; i++) {
    const drift = (Math.random() - 0.5) * 2 * sym.vol * closes[i - 1];
    closes.push(closes[i - 1] - drift);
  }
  closes.reverse();
  const candles = [];
  for (let i = 0; i < closes.length; i++) {
    const o = i === 0 ? closes[0] : closes[i - 1];
    const c = closes[i];
    candles.push({
      t: i,
      o,
      c,
      h: Math.max(o, c) * (1 + Math.random() * sym.vol * 0.9),
      l: Math.min(o, c) * (1 - Math.random() * sym.vol * 0.9)
    });
  }
  return candles;
}

function ensure(sym) {
  let s = state.get(sym.id);
  if (!s) {
    s = { candles: seedCandles(sym), tickIdx: 0, price: sym.price };
    state.set(sym.id, s);
  }
  return s;
}

function tick() {
  seq += 1;
  for (const sym of SYMBOLS) {
    const s = ensure(sym);
    const last = s.candles[s.candles.length - 1];
    let price = last.c + (Math.random() - 0.5) * 2 * sym.vol * last.c;
    if (Math.random() < 0.06) {
      // occasional volatility spike so the tape feels alive
      price += (Math.random() - 0.5) * 2 * sym.vol * 5 * last.c;
    }
    s.tickIdx += 1;
    if (s.tickIdx % TICKS_PER_CANDLE === 0) {
      s.candles.push({
        t: last.t + 1,
        o: last.c,
        c: price,
        h: Math.max(last.c, price),
        l: Math.min(last.c, price)
      });
      if (s.candles.length > MAX_CANDLES) s.candles.shift();
    } else {
      last.c = price;
      if (price > last.h) last.h = price;
      if (price < last.l) last.l = price;
    }
    s.price = price;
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

export function getSnapshot(id) {
  const sym = getSymbol(id);
  const s = ensure(sym);
  const n = s.candles.length;
  const ref = n > 24 ? s.candles[n - 25].c : s.candles[0].c;
  return {
    sym,
    price: s.price,
    candles: s.candles,
    changePct: ((s.price - ref) / ref) * 100,
    lastT: s.candles[n - 1].t
  };
}

export function getPrice(id) {
  return ensure(getSymbol(id)).price;
}

export function getCandleT(id) {
  const s = ensure(getSymbol(id));
  return s.candles[s.candles.length - 1].t;
}

export function fmt(price, decimals = 2) {
  return Number(price).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}
