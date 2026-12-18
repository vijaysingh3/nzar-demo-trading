import React, { useState } from 'react';
import { Search, Star } from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import { SYMBOLS, fmt, getSnapshot } from '../data/marketDataSource.js';
import Sparkline from '../components/Sparkline.jsx';

const CATS = [
  { id: 'all', label: 'All' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'metals', label: 'Metals' },
  { id: 'fav', label: 'Favorites' }
];

export default function MarketsScreen() {
  const { favorites, toggleFavorite, selectSymbol, setActiveTab } = useNzar();
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');

  const query = q.trim().toLowerCase();
  const list = SYMBOLS.filter((s) => {
    const inCat =
      cat === 'all' || (cat === 'fav' ? favorites.includes(s.id) : s.cat === cat);
    const inQuery = !query || `${s.label} ${s.name}`.toLowerCase().includes(query);
    return inCat && inQuery;
  });

  const pick = (s) => {
    selectSymbol(s.id);
    setActiveTab('trade');
  };

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="shrink-0 border-b border-cardBorder px-4 pb-3 pt-4">
        <h1 className="text-[17px] font-extrabold text-t1">Markets</h1>
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-cardBorder bg-card px-3 py-2">
          <Search size={14} className="shrink-0 text-t3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search symbol..."
            className="w-full bg-transparent text-[13px] text-t1 outline-none placeholder:text-t3"
          />
        </div>
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
          {CATS.map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[11px] font-bold ${
                cat === c.id
                  ? 'border-gold/60 bg-gold/10 text-gold'
                  : 'border-cardBorder bg-card text-t2'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </header>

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
              className="flex cursor-pointer items-center gap-3 border-b border-cardBorder/60 px-4 py-3 active:bg-elevated"
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFavorite(s.id);
                }}
                className="shrink-0 p-1"
                aria-label="Toggle favourite"
              >
                <Star
                  size={16}
                  className={favorites.includes(s.id) ? 'fill-gold text-gold' : 'text-t3'}
                />
              </button>
              <div className="w-[86px]">
                <div className="text-[13px] font-bold text-t1">{s.label}</div>
                <div className="text-[10px] text-t3">{s.name}</div>
              </div>
              <Sparkline symbolId={s.id} up={up} />
              <div className="tabular ml-auto text-right">
                <div className="text-[13px] font-semibold text-t1">{fmt(snap.price, s.decimals)}</div>
                <div className={`text-[11px] font-semibold ${up ? 'text-bull' : 'text-bear'}`}>
                  {up ? '+' : ''}
                  {chg.toFixed(2)}%
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-bull/10 px-1.5 py-0.5 text-[9px] font-bold text-bull">
                85%
              </span>
            </div>
          );
        })}
        <p className="px-4 py-4 text-center text-[10px] leading-relaxed text-t3">
          Simulated market feed · 1 tick / 0.9s · new candle every 6 ticks
        </p>
      </div>
    </div>
  );
}
