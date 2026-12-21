import React, { useMemo, useState } from 'react';
import { Bell, Lock, Search, Star, X, Zap } from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import {
  PAYOUT,
  SYMBOLS,
  fmt,
  getSnapshot
} from '../data/marketDataSource.js';
import Sparkline from '../components/Sparkline.jsx';

const CATS = [
  { id: 'all', label: 'All' },
  { id: 'metals', label: 'Gold' },
  { id: 'crypto', label: 'Crypto' }
];

// Distinct badge colour per symbol (XAU gold, BTC orange, ETH indigo, SOL
// purple/teal, BNB yellow, XRP blue, DOGE amber, ADA sky, AVAX red).
const BADGE = {
  XAUUSD: '#F5B700',
  BTCUSD: '#F7931A',
  ETHUSDT: '#627EEA',
  SOLUSDT: '#9945FF',
  BNBUSDT: '#F3BA2F',
  XRPUSDT: '#25A0E0',
  DOGEUSDT: '#C2A633',
  ADAUSDT: '#38BDF8',
  AVAXUSDT: '#E84142'
};

// Tab 2 — Markets watchlist. PAYOUT and tick constants are bound dynamically
// from marketDataSource (no hardcoded values) and list filtering is memoized.
export default function MarketsScreen() {
  const { favorites, toggleFavorite, selectSymbol, setActiveTab, pushToast } = useNzar();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const query = q.trim().toLowerCase();
    return SYMBOLS.filter((s) => {
      const inCat = cat === 'all' || s.cat === cat;
      const inQuery = !query || `${s.label} ${s.name}`.toLowerCase().includes(query);
      return inCat && inQuery;
    });
  }, [q, cat]);

  const pick = (s) => {
    selectSymbol(s.id);
    setActiveTab('trade');
  };

  return (
    <div className="absolute inset-0 flex flex-col">
      {/* header */}
      <header className="shrink-0 border-b border-cardBorder px-4 pb-2.5 pt-3">
        <div className="flex h-8 items-center justify-between">
          <span className="text-[17px] font-extrabold tracking-tight text-t1">Nzar</span>
          <button
            onClick={() => pushToast('No new notifications — demo build', 'info')}
            className="grid h-8 w-8 place-items-center rounded-lg border border-cardBorder bg-elevated active:scale-95"
            aria-label="Notifications"
          >
            <Bell size={14} className="text-t2" />
          </button>
        </div>

        {/* search with clear button */}
        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-cardBorder bg-card px-3 py-2">
          <Search size={14} className="shrink-0 text-t3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search symbol or name..."
            className="w-full bg-transparent text-[13px] text-t1 outline-none placeholder:text-t3"
          />
          {q && (
            <button onClick={() => setQ('')} className="shrink-0" aria-label="Clear search">
              <X size={14} className="text-t3" />
            </button>
          )}
        </div>

        {/* category pills */}
        <div className="mt-2.5 flex gap-2">
          {CATS.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[11px] font-bold ${
                cat === c.id
                  ? 'border-bull/60 bg-bull/10 text-bull'
                  : 'border-cardBorder bg-card text-t2'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* mode sub-tabs */}
        <div className="mt-2.5 flex gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-bull/50 bg-bull/10 px-3 py-1 text-[11px] font-bold text-bull">
            <Zap size={11} />
            Flash Trade {Math.round(PAYOUT * 100)}%
          </div>
          <button
            onClick={() => pushToast('Leverage mode coming soon', 'info')}
            className="flex items-center gap-1.5 rounded-lg border border-cardBorder bg-card px-3 py-1 text-[11px] font-bold text-t3 active:scale-[0.98]"
          >
            <Lock size={11} />
            Leverage Soon
          </button>
        </div>
      </header>

      {/* list */}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        {list.length === 0 && (
          <div className="grid place-items-center py-16 text-center">
            <Star size={26} className="text-t3" />
            <p className="mt-2 text-[13px] font-semibold text-t2">No assets found</p>
            <p className="mt-1 text-[11px] text-t3">Try a different search or category</p>
          </div>
        )}
        {list.map((s) => {
          const snap = getSnapshot(s.id);
          const chg = snap.changePct;
          const up = chg >= 0;
          return (
            <div
              key={s.id}
              onClick={() => pick(s)}
              className="flex cursor-pointer items-center gap-3 border-b border-cardBorder/60 px-4 py-2.5 active:bg-elevated"
            >
              <div
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[8.5px] font-extrabold text-[#0B0F14]"
                style={{ backgroundColor: BADGE[s.id] || '#9CA3AF' }}
              >
                {s.label.split('/')[0]}
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(s.id);
                }}
                className="shrink-0 p-0.5"
                aria-label="Toggle favourite"
              >
                <Star
                  size={15}
                  className={favorites.includes(s.id) ? 'fill-gold text-gold' : 'text-t3'}
                />
              </button>
              <div className="w-[82px] min-w-0">
                <div className="truncate text-[13px] font-bold text-t1">{s.label}</div>
                <div className="truncate text-[10px] text-t3">{s.name}</div>
              </div>
              <Sparkline symbolId={s.id} up={up} />
              <div className="tabular ml-auto text-right">
                {snap.price == null ? (
                  // crypto with no real Binance data yet → dash + muted red
                  <>
                    <div className="text-[13px] font-semibold text-t3">—</div>
                    <div className="text-[11px] font-semibold text-bear/60">Offline</div>
                  </>
                ) : (
                  <>
                    <div className="text-[13px] font-semibold text-t1">{fmt(snap.price, s.decimals)}</div>
                    <div className={`text-[11px] font-semibold ${up ? 'text-bull' : 'text-bear'}`}>
                      {up ? '+' : ''}
                      {chg.toFixed(2)}%
                    </div>
                  </>
                )}
              </div>
              <span className="shrink-0 rounded-md bg-bull/10 px-1.5 py-0.5 text-[9px] font-bold text-bull">
                {Math.round(PAYOUT * 100)}%
              </span>
            </div>
          );
        })}
        <p className="px-4 py-4 text-center text-[10px] leading-relaxed text-t3">
          Live feed · Gold & BTC/USD via FCS WebSocket · 7 Crypto via Binance Spot
        </p>
      </div>
    </div>
  );
}
