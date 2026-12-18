import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { PAYOUT, getCandleT, getPrice, getSymbol, subscribe } from '../data/marketDataSource.js';

const STORAGE_KEY = 'nzar_demo_v1';
const DEFAULT_BALANCE = 50000;
const TP_PCT = 0.0008; // TP/SL offset from entry (+/- 0.08%)

const NzarContext = createContext(null);

export function useNzar() {
  const ctx = useContext(NzarContext);
  if (!ctx) throw new Error('useNzar must be used inside <NzarProvider>');
  return ctx;
}

// Floating P&L is linear between SL (-100%) and TP (+85%).
// At entry the position sits at -7.5%, so it must move your way to profit.
export function livePnl(order, price) {
  const frac = (price - order.sl) / (order.tp - order.sl);
  const pct = Math.min(85, Math.max(-100, -100 + 185 * frac));
  return (order.invested * pct) / 100;
}

function makeOrderId() {
  const rand = Math.floor(Math.random() * 46656)
    .toString(36)
    .padStart(3, '0');
  return ('NZ-' + Date.now().toString(36).slice(-5) + rand).toUpperCase();
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (typeof s.balance !== 'number' || !Array.isArray(s.orders)) return null;
    return s;
  } catch {
    return null;
  }
}

export function NzarProvider({ children }) {
  const [saved] = useState(loadSaved);
  const [balance, setBalance] = useState(saved ? saved.balance : DEFAULT_BALANCE);
  const [orders, setOrders] = useState(saved ? saved.orders : []);
  const [transactions, setTransactions] = useState(saved ? saved.transactions || [] : []);
  const [favorites, setFavorites] = useState(saved ? saved.favorites || [] : []);
  const [selectedSymbol, setSelectedSymbol] = useState(
    saved ? saved.selectedSymbol || 'XAUUSD' : 'XAUUSD'
  );
  const [activeTab, setActiveTab] = useState('trade');
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState(null);

  const ordersRef = useRef(orders);
  const balanceRef = useRef(balance);
  const toastTimer = useRef(null);
  ordersRef.current = orders;
  balanceRef.current = balance;

  const pushToast = useCallback((text, kind = 'info') => {
    setToast({ text, kind, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const addTx = useCallback((tx) => {
    setTransactions((prev) => [{ id: makeOrderId(), ...tx }, ...prev].slice(0, 100));
  }, []);

  // Persist everything to localStorage on every change.
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          balance,
          orders: orders.slice(0, 80),
          transactions: transactions.slice(0, 100),
          favorites,
          selectedSymbol
        })
      );
    } catch {
      // storage unavailable — the app still works in-memory
    }
  }, [balance, orders, transactions, favorites, selectedSymbol]);

  // Market engine + TP/SL watcher. Runs on every live tick.
  useEffect(() => {
    const unsub = subscribe(() => {
      setTick((t) => (t + 1) % 1000000);
      const current = ordersRef.current;
      if (!current.some((o) => o.status === 'ACTIVE')) return;

      let changed = false;
      const closedTxs = [];
      const next = current.map((o) => {
        if (o.status !== 'ACTIVE') return o;
        const price = getPrice(o.symbolId);
        let hit = null;
        if (o.dir === 'CALL') {
          if (price >= o.tp) {
            hit = { status: 'TP_HIT', close: o.tp, profit: o.invested * PAYOUT, credit: o.invested * (1 + PAYOUT) };
          } else if (price <= o.sl) {
            hit = { status: 'SL_HIT', close: o.sl, profit: -o.invested, credit: 0 };
          }
        } else {
          if (price <= o.tp) {
            hit = { status: 'TP_HIT', close: o.tp, profit: o.invested * PAYOUT, credit: o.invested * (1 + PAYOUT) };
          } else if (price >= o.sl) {
            hit = { status: 'SL_HIT', close: o.sl, profit: -o.invested, credit: 0 };
          }
        }
        if (!hit) return o;
        changed = true;
        closedTxs.push({
          type: hit.status,
          amount: hit.credit - o.invested,
          note: `${o.label} ${o.dir} · ${hit.status === 'TP_HIT' ? 'TP hit' : 'SL hit'}`,
          at: Date.now()
        });
        if (hit.credit > 0) setBalance((b) => b + hit.credit);
        return {
          ...o,
          status: hit.status,
          closePrice: hit.close,
          closedAt: Date.now(),
          profit: hit.profit,
          credited: hit.credit
        };
      });

      if (changed) {
        setOrders(next);
        closedTxs.forEach(addTx);
        const winAny = closedTxs.some((t) => t.type === 'TP_HIT');
        pushToast(
          winAny ? 'TP hit — profit credited to wallet' : 'SL hit — invested amount lost',
          winAny ? 'win' : 'loss'
        );
      }
    });
    return unsub;
  }, [addTx, pushToast]);

  const placeOrder = useCallback(
    (symbolId, dir, amount) => {
      const sym = getSymbol(symbolId);
      const amt = Math.round(Number(amount) || 0);
      if (amt < 10 || amt > 500) {
        pushToast('Amount must be between \u20B910 and \u20B9500', 'warn');
        return false;
      }
      if (balanceRef.current < amt) {
        pushToast('Insufficient demo balance — deposit from Wallet', 'warn');
        return false;
      }
      const price = getPrice(symbolId);
      const up = dir === 'CALL';
      const order = {
        id: makeOrderId(),
        symbolId,
        label: sym.label,
        decimals: sym.decimals,
        dir: up ? 'CALL' : 'PUT',
        entry: price,
        tp: price * (up ? 1 + TP_PCT : 1 - TP_PCT),
        sl: price * (up ? 1 - TP_PCT : 1 + TP_PCT),
        invested: amt,
        openT: getCandleT(symbolId),
        openedAt: Date.now(),
        status: 'ACTIVE',
        closePrice: null,
        closedAt: null,
        profit: 0,
        credited: 0
      };
      setOrders((prev) => [order, ...prev].slice(0, 80));
      setBalance((b) => b - amt);
      addTx({ type: 'TRADE', amount: -amt, note: `${sym.label} ${order.dir} opened`, at: Date.now() });
      pushToast(`${order.dir} · ${sym.label} · \u20B9${amt}`, 'info');
      return true;
    },
    [addTx, pushToast]
  );

  const cashoutOrder = useCallback(
    (orderId) => {
      const o = ordersRef.current.find((x) => x.id === orderId);
      if (!o || o.status !== 'ACTIVE') return;
      const price = getPrice(o.symbolId);
      const pnl = livePnl(o, price);
      const credit = Math.max(0, o.invested + pnl);
      setOrders((prev) =>
        prev.map((x) =>
          x.id === orderId
            ? { ...x, status: 'CASHED_OUT', closePrice: price, closedAt: Date.now(), profit: pnl, credited: credit }
            : x
        )
      );
      setBalance((b) => b + credit);
      addTx({ type: 'CASHOUT', amount: pnl, note: `${o.label} ${o.dir} cashed out`, at: Date.now() });
      pushToast(
        `${pnl >= 0 ? 'Cashed out +' : 'Cashed out -'}\u20B9${Math.abs(pnl).toFixed(2)}`,
        pnl >= 0 ? 'win' : 'loss'
      );
    },
    [addTx, pushToast]
  );

  const deposit = useCallback(
    (amount) => {
      const amt = Math.round(Number(amount) || 0);
      if (amt < 1) {
        pushToast('Enter a valid amount', 'warn');
        return false;
      }
      setBalance((b) => b + amt);
      addTx({ type: 'DEPOSIT', amount: amt, note: 'Demo deposit', at: Date.now() });
      pushToast(`\u20B9${amt.toLocaleString('en-IN')} demo funds added`, 'win');
      return true;
    },
    [addTx, pushToast]
  );

  const withdraw = useCallback(
    (amount) => {
      const amt = Math.round(Number(amount) || 0);
      if (amt < 1) {
        pushToast('Enter a valid amount', 'warn');
        return false;
      }
      if (amt > balanceRef.current) {
        pushToast('Insufficient balance', 'warn');
        return false;
      }
      setBalance((b) => b - amt);
      addTx({ type: 'WITHDRAW', amount: -amt, note: 'Demo withdrawal', at: Date.now() });
      pushToast(`\u20B9${amt.toLocaleString('en-IN')} withdrawn (demo)`, 'info');
      return true;
    },
    [addTx, pushToast]
  );

  const resetAll = useCallback(() => {
    setOrders([]);
    setTransactions([]);
    setBalance(DEFAULT_BALANCE);
    pushToast('Demo data reset — wallet back to \u20B950,000', 'info');
  }, [pushToast]);

  const toggleFavorite = useCallback((symbolId) => {
    setFavorites((prev) =>
      prev.includes(symbolId) ? prev.filter((x) => x !== symbolId) : [...prev, symbolId]
    );
  }, []);

  const stats = useMemo(() => {
    const wins = orders.filter((o) => o.status === 'TP_HIT').length;
    const losses = orders.filter((o) => o.status === 'SL_HIT').length;
    const cashouts = orders.filter((o) => o.status === 'CASHED_OUT').length;
    const closed = orders.filter((o) => o.status !== 'ACTIVE');
    const net = closed.reduce((s, o) => s + o.profit, 0);
    const volume = orders.reduce((s, o) => s + o.invested, 0);
    const best = closed.length ? Math.max(...closed.map((o) => o.profit)) : 0;
    const worst = closed.length ? Math.min(...closed.map((o) => o.profit)) : 0;
    return {
      total: orders.length,
      closed: closed.length,
      wins,
      losses,
      cashouts,
      net,
      volume,
      best,
      worst,
      winRate: wins + losses ? (wins / (wins + losses)) * 100 : 0
    };
  }, [orders]);

  const value = {
    balance,
    orders,
    transactions,
    favorites,
    selectedSymbol,
    activeTab,
    tick,
    toast,
    stats,
    setActiveTab,
    selectSymbol: setSelectedSymbol,
    placeOrder,
    cashoutOrder,
    deposit,
    withdraw,
    resetAll,
    toggleFavorite,
    pushToast
  };

  return <NzarContext.Provider value={value}>{children}</NzarContext.Provider>;
}
