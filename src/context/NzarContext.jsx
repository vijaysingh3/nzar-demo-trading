import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  PAYOUT,
  getCandleT,
  getPrice,
  getSymbol,
  isSymbolTradable,
  subscribe,
  subscribeStatus
} from '../data/marketDataSource.js';

// ----------------------------------------------------------------------------
// Nzar — global app context (dual account)
// ----------------------------------------------------------------------------
// Two fully independent accounts (DEMO / REAL), each with its own balance,
// orders and transaction ledger. Every trade, settlement and stat below
// operates strictly on ONE account; the UI always reads the ACTIVE account.
//
//   accountType                 'DEMO' | 'REAL' (default 'DEMO')
//   placeOrder() -> order|null  returns the order so the chart can auto-open
//                               its TP/SL levels right away
//   deposit(key, amount, method) / withdraw(key, amount, method)
//                               act on the GIVEN account (not just the active
//                               one) so the Wallet cards can top up either
//                               balance from either account view
//   every addTx entry stores the exact `balanceAfter` of that account
//
// Flash Trade engine (no manual cashout — pure auto TP/SL):
//   entry        deducts `invested`     -> TRADE   tx (-invested)
//   price hits tp -> TP_HIT, credit invested × (1 + PAYOUT), tx +credit (payout)
//   price hits sl -> SL_HIT, credit ₹0,              tx amount 0 (settled loss)
// ----------------------------------------------------------------------------

const STORAGE_KEY = 'nzar_demo_v2';
export const TP_PCT = 0.0008; // TP/SL offset from entry (+/- 0.08%)
const MIN_TRADE = 10;
const MAX_TRADE = 500;
const MAX_ORDERS = 80;
const MAX_TXS = 120;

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
  const top = PAYOUT * 100;
  const pct = Math.min(top, Math.max(-100, -100 + (100 + top) * frac));
  return (order.invested * pct) / 100;
}

function makeId() {
  const rand = Math.floor(Math.random() * 46656)
    .toString(36)
    .padStart(3, '0');
  return ('NZ-' + Date.now().toString(36).slice(-5) + rand).toUpperCase();
}

function freshAccounts() {
  return {
    DEMO: { balance: 50000, orders: [], transactions: [] },
    REAL: { balance: 4250, orders: [], transactions: [] }
  };
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return null;
    if (s.accountType !== 'DEMO' && s.accountType !== 'REAL') return null;
    const a = s.accounts || {};
    const valid = (x) =>
      !!x &&
      typeof x.balance === 'number' &&
      Array.isArray(x.orders) &&
      Array.isArray(x.transactions);
    if (!valid(a.DEMO) || !valid(a.REAL)) return null;
    // purana BTCUSDT symbol ab BTCUSD hai — saved orders/favorites migrate karo
    const fixSym = (x) => (x === 'BTCUSDT' ? 'BTCUSD' : x);
    const fixOrders = (orders) =>
      orders.map((o) =>
        o && o.symbolId === 'BTCUSDT' ? { ...o, symbolId: 'BTCUSD', label: 'BTC/USD' } : o
      );
    return {
      accountType: s.accountType,
      accounts: {
        DEMO: {
          balance: a.DEMO.balance,
          orders: fixOrders(a.DEMO.orders),
          transactions: a.DEMO.transactions
        },
        REAL: {
          balance: a.REAL.balance,
          orders: fixOrders(a.REAL.orders),
          transactions: a.REAL.transactions
        }
      },
      favorites: Array.isArray(s.favorites) ? s.favorites.map(fixSym) : [],
      selectedSymbol: typeof s.selectedSymbol === 'string' ? fixSym(s.selectedSymbol) : 'XAUUSD'
    };
  } catch {
    return null;
  }
}

export function NzarProvider({ children }) {
  const [saved] = useState(loadSaved);
  const [accounts, setAccounts] = useState(() => (saved ? saved.accounts : freshAccounts()));
  const [accountType, setAccountType] = useState(saved ? saved.accountType : 'DEMO');
  const [favorites, setFavorites] = useState(saved ? saved.favorites : []);
  const [selectedSymbol, setSelectedSymbol] = useState(saved ? saved.selectedSymbol : 'XAUUSD');
  const [activeTab, setActiveTab] = useState('trade');
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState(null);
  const [binanceStatus, setBinanceStatus] = useState('CONNECTING');

  const accountsRef = useRef(accounts);
  const accountTypeRef = useRef(accountType);
  const toastTimer = useRef(null);
  const offlineToastShownRef = useRef(false); // offline toast fires only once
  accountsRef.current = accounts;
  accountTypeRef.current = accountType;

  const pushToast = useCallback((text, kind = 'info') => {
    setToast({ text, kind, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist both accounts under `nzar_demo_v2` on every change.
  useEffect(() => {
    try {
      const trim = (a) => ({
        balance: a.balance,
        orders: a.orders.slice(0, MAX_ORDERS),
        transactions: a.transactions.slice(0, MAX_TXS)
      });
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          accountType,
          accounts: { DEMO: trim(accounts.DEMO), REAL: trim(accounts.REAL) },
          favorites,
          selectedSymbol
        })
      );
    } catch {
      // storage unavailable — the app still works in-memory
    }
  }, [accounts, accountType, favorites, selectedSymbol]);

  // Binance transport status → offline toast (once per outage) + context.
  useEffect(() => {
    const unsub = subscribeStatus((st) => {
      setBinanceStatus(st);
      // browser UI bar: red while offline (visual clarity), normal dark otherwise
      try {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', st === 'OFFLINE' ? '#FF3B5C' : '#0B0F14');
      } catch {
        // DOM unavailable — ignore
      }
      if (st === 'OFFLINE' && !offlineToastShownRef.current) {
        offlineToastShownRef.current = true;
        pushToast('Please connect with internet', 'warn');
      }
      if (st === 'LIVE') offlineToastShownRef.current = false;
    });
    return unsub;
  }, [pushToast]);

  // Market engine + auto TP/SL watcher. Runs on every live tick and settles
  // ACTIVE orders of BOTH accounts (prices move globally); toasts fire only
  // for trades that belong to the ACTIVE account.
  useEffect(() => {
    const unsub = subscribe(() => {
      setTick((t) => (t + 1) % 1000000);
      const prev = accountsRef.current;
      if (!['DEMO', 'REAL'].some((k) => prev[k].orders.some((o) => o.status === 'ACTIVE'))) return;

      const next = {};
      const hits = [];
      let settled = 0;
      ['DEMO', 'REAL'].forEach((key) => {
        const acct = prev[key];
        if (!acct.orders.some((o) => o.status === 'ACTIVE')) {
          next[key] = acct;
          return;
        }
        let bal = acct.balance;
        const txs = [];
        const orders = acct.orders.map((o) => {
          if (o.status !== 'ACTIVE') return o;
          // stale-price settlement guard — frozen crypto orders must never
          // falsely settle while offline (gold is always tradable)
          if (!isSymbolTradable(o.symbolId)) return o;
          const price = getPrice(o.symbolId);
          if (price == null) return o;
          let hit = null;
          if (o.dir === 'CALL') {
            if (price >= o.tp) hit = { status: 'TP_HIT', close: o.tp };
            else if (price <= o.sl) hit = { status: 'SL_HIT', close: o.sl };
          } else if (price <= o.tp) {
            hit = { status: 'TP_HIT', close: o.tp };
          } else if (price >= o.sl) {
            hit = { status: 'SL_HIT', close: o.sl };
          }
          if (!hit) return o;
          const tp = hit.status === 'TP_HIT';
          const credit = tp ? o.invested * (1 + PAYOUT) : 0;
          bal += credit;
          settled += 1;
          txs.push({
            id: makeId(),
            type: hit.status,
            title: `${o.label} ${o.dir} · ${tp ? 'TP hit' : 'SL hit'}`,
            amount: credit, // TP: total payout credited · SL: settled at ₹0
            balanceAfter: bal,
            at: Date.now(),
            account: key
          });
          hits.push({ key, tp });
          return {
            ...o,
            status: hit.status,
            closePrice: hit.close,
            closedAt: Date.now(),
            profit: tp ? o.invested * PAYOUT : -o.invested,
            credited: credit
          };
        });
        next[key] = txs.length
          ? { balance: bal, orders, transactions: [...txs, ...acct.transactions].slice(0, MAX_TXS) }
          : acct;
      });

      if (settled) setAccounts(next);
      const mine = hits.filter((h) => h.key === accountTypeRef.current);
      if (mine.length) {
        const anyTp = mine.some((h) => h.tp);
        pushToast(
          anyTp ? 'TP hit — payout credited to wallet' : 'SL hit — invested amount lost',
          anyTp ? 'win' : 'loss'
        );
      }
    });
    return unsub;
  }, [pushToast]);

  const placeOrder = useCallback(
    (symbolId, dir, amount) => {
      const key = accountTypeRef.current;
      const sym = getSymbol(symbolId);
      const amt = Math.round(Number(amount) || 0);
      if (amt < MIN_TRADE || amt > MAX_TRADE) {
        pushToast(`Amount must be between \u20B9${MIN_TRADE} and \u20B9${MAX_TRADE}`, 'warn');
        return null;
      }
      const acct = accountsRef.current[key];
      if (acct.balance < amt) {
        pushToast(
          `Insufficient ${key === 'DEMO' ? 'demo' : 'real'} balance — top up from Wallet`,
          'warn'
        );
        return null;
      }
      // stale-price order guard — no crypto trade while feed is frozen/offline
      if (!isSymbolTradable(symbolId) || getPrice(symbolId) == null) {
        pushToast('Please connect with internet', 'warn');
        return null;
      }
      const price = getPrice(symbolId);
      const up = dir === 'CALL';
      const order = {
        id: makeId(),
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
        credited: 0,
        account: key
      };
      setAccounts((prev) => {
        const a = prev[key];
        const balanceAfter = a.balance - amt;
        return {
          ...prev,
          [key]: {
            balance: balanceAfter,
            orders: [order, ...a.orders].slice(0, MAX_ORDERS),
            transactions: [
              {
                id: makeId(),
                type: 'TRADE',
                title: `${sym.label} ${order.dir} · trade opened`,
                amount: -amt,
                balanceAfter,
                at: Date.now(),
                account: key
              },
              ...a.transactions
            ].slice(0, MAX_TXS)
          }
        };
      });
      pushToast(`${order.dir} placed · ${sym.label} · \u20B9${amt}`, 'info');
      return order;
    },
    [pushToast]
  );

  const deposit = useCallback(
    (accountKey, amount, method = 'UPI') => {
      const key = accountKey === 'REAL' ? 'REAL' : 'DEMO';
      const amt = Math.round(Number(amount) || 0);
      if (amt < 1) {
        pushToast('Enter a valid amount', 'warn');
        return false;
      }
      setAccounts((prev) => {
        const balanceAfter = prev[key].balance + amt;
        return {
          ...prev,
          [key]: {
            ...prev[key],
            balance: balanceAfter,
            transactions: [
              {
                id: makeId(),
                type: 'DEPOSIT',
                title: `Deposit via ${method}`,
                amount: amt,
                balanceAfter,
                at: Date.now(),
                account: key
              },
              ...prev[key].transactions
            ].slice(0, MAX_TXS)
          }
        };
      });
      pushToast(
        `\u20B9${amt.toLocaleString('en-IN')} added to ${key === 'DEMO' ? 'Demo' : 'Real'} account`,
        'win'
      );
      return true;
    },
    [pushToast]
  );

  const withdraw = useCallback(
    (accountKey, amount, method = 'Bank') => {
      const key = accountKey === 'REAL' ? 'REAL' : 'DEMO';
      if (key === 'DEMO') {
        // Demo funds are virtual — they can never be withdrawn.
        pushToast('Demo balance is virtual — only the Real account can withdraw', 'warn');
        return false;
      }
      const amt = Math.round(Number(amount) || 0);
      if (amt < 1) {
        pushToast('Enter a valid amount', 'warn');
        return false;
      }
      if (accountsRef.current[key].balance < amt) {
        pushToast(`Insufficient ${key === 'DEMO' ? 'demo' : 'real'} balance`, 'warn');
        return false;
      }
      setAccounts((prev) => {
        const balanceAfter = prev[key].balance - amt;
        return {
          ...prev,
          [key]: {
            ...prev[key],
            balance: balanceAfter,
            transactions: [
              {
                id: makeId(),
                type: 'WITHDRAW',
                title: `Withdrawal via ${method}`,
                amount: -amt,
                balanceAfter,
                at: Date.now(),
                account: key
              },
              ...prev[key].transactions
            ].slice(0, MAX_TXS)
          }
        };
      });
      pushToast(
        `\u20B9${amt.toLocaleString('en-IN')} withdrawn from ${
          key === 'DEMO' ? 'Demo' : 'Real'
        } account`,
        'info'
      );
      return true;
    },
    [pushToast]
  );

  const resetAll = useCallback(() => {
    setAccounts(freshAccounts());
    pushToast('Demo data reset — both accounts restored', 'info');
  }, [pushToast]);

  const toggleFavorite = useCallback((symbolId) => {
    setFavorites((prev) =>
      prev.includes(symbolId) ? prev.filter((x) => x !== symbolId) : [...prev, symbolId]
    );
  }, []);

  const acct = accounts[accountType];

  const stats = useMemo(() => {
    const orders = acct.orders;
    const wins = orders.filter((o) => o.status === 'TP_HIT').length;
    const losses = orders.filter((o) => o.status === 'SL_HIT').length;
    const closed = orders.filter((o) => o.status !== 'ACTIVE');
    const net = closed.reduce((s, o) => s + o.profit, 0);
    const volume = orders.reduce((s, o) => s + o.invested, 0);
    const best = closed.length ? Math.max(...closed.map((o) => o.profit)) : 0;
    const winRate = wins + losses ? (wins / (wins + losses)) * 100 : 0;
    let rank = 'Rookie';
    if (closed.length >= 5 && winRate >= 60) rank = 'Gold';
    else if (closed.length >= 5 && winRate >= 50) rank = 'Silver';
    else if (closed.length >= 3) rank = 'Bronze';
    return {
      total: orders.length,
      closed: closed.length,
      wins,
      losses,
      net,
      volume,
      best,
      winRate,
      rank
    };
  }, [acct]);

  const value = {
    accountType,
    setAccountType,
    accounts,
    balance: acct.balance,
    orders: acct.orders,
    transactions: acct.transactions,
    favorites,
    selectedSymbol,
    activeTab,
    tick,
    toast,
    binanceStatus,
    isSymbolTradable,
    stats,
    setActiveTab,
    selectSymbol: setSelectedSymbol,
    placeOrder,
    deposit,
    withdraw,
    resetAll,
    toggleFavorite,
    pushToast
  };

  return <NzarContext.Provider value={value}>{children}</NzarContext.Provider>;
}
