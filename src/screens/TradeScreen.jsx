import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Lock,
  Minus,
  Plus,
  Star,
  TrendingDown,
  TrendingUp,
  Wallet,
  Zap
} from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import { PAYOUT, SYMBOLS, fmt, getSnapshot } from '../data/marketDataSource.js';
import FloatableCandleChart from '../components/FloatableCandleChart.jsx';
import ActiveOrderCard from '../components/ActiveOrderCard.jsx';
import Sheet from '../components/Sheet.jsx';

const CHIPS = [10, 50, 100, 250, 500];

export default function TradeScreen() {
  const {
    balance,
    orders,
    favorites,
    selectedSymbol,
    selectSymbol,
    placeOrder,
    toggleFavorite,
    setActiveTab
  } = useNzar();

  const [amount, setAmount] = useState(100);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [leverageOpen, setLeverageOpen] = useState(false);

  const snap = getSnapshot(selectedSymbol);
  const sym = snap.sym;
  const chg = snap.changePct;

  const activeHere = orders.filter((o) => o.status === 'ACTIVE' && o.symbolId === selectedSymbol);
  const featured = activeHere[0] || null;
  const canTrade = amount >= 10 && amount <= 500 && balance >= amount;

  const pick = (s) => {
    selectSymbol(s.id);
    setPickerOpen(false);
  };

  return (
    <div className="absolute inset-0 flex flex-col">
      {/* header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-cardBorder px-4">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-lg border border-gold/40 bg-gold/15">
            <Zap size={15} className="text-gold" />
          </div>
          <span className="text-[17px] font-extrabold tracking-tight text-t1">Nzar</span>
          <span className="rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[9px] font-extrabold text-gold">
            DEMO
          </span>
        </div>
        <button
          onClick={() => setActiveTab('wallet')}
          className="tabular flex items-center gap-1.5 rounded-full border border-cardBorder bg-elevated px-3 py-1.5 active:scale-95"
        >
          <Wallet size={13} className="text-gold" />
          <span className="text-[13px] font-bold text-t1">
            {'\u20B9'}
            {balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </button>
      </header>

      {/* asset selector */}
      <button
        onClick={() => setPickerOpen(true)}
        className="mx-4 mt-3 flex shrink-0 items-center gap-3 rounded-xl border border-cardBorder bg-card px-3 py-2.5 text-left active:scale-[0.99]"
      >
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold/10">
          <Zap size={15} className="text-gold" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[14px] font-bold text-t1">{sym.label}</span>
            <span className="flex items-center gap-1 rounded bg-bull/10 px-1 py-0.5 text-[8px] font-bold text-bull">
              <span className="live-dot h-1 w-1 rounded-full bg-bull" />
              LIVE
            </span>
          </div>
          <div className="text-[10px] text-t3">
            {sym.name} · payout 85%
          </div>
        </div>
        <div className="tabular ml-auto text-right">
          <div className="text-[14px] font-bold text-t1">{fmt(snap.price, sym.decimals)}</div>
          <div className={`text-[10px] font-semibold ${chg >= 0 ? 'text-bull' : 'text-bear'}`}>
            {chg >= 0 ? '+' : ''}
            {chg.toFixed(2)}%
          </div>
        </div>
        <ChevronDown size={16} className="shrink-0 text-t3" />
      </button>

      {/* mode switcher */}
      <div className="mx-4 mt-2.5 flex shrink-0 gap-2">
        <div className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-gold/50 bg-gold/10 py-2 text-[12px] font-bold text-gold">
          <Zap size={13} />
          Flash Trade
        </div>
        <button
          onClick={() => setLeverageOpen(true)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-cardBorder bg-card py-2 text-[12px] font-bold text-t3 active:scale-[0.98]"
        >
          <Lock size={12} />
          Leverage
        </button>
      </div>

      {/* chart */}
      <div className="relative mt-2 h-[42%] min-h-[230px] shrink-0 border-b border-cardBorder">
        <FloatableCandleChart symbolId={selectedSymbol} order={featured} />
      </div>

      {/* controls */}
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        {activeHere.length > 0 && (
          <div className="space-y-2 px-4 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-t2">
                Active Trade{activeHere.length > 1 ? 's' : ''}
              </span>
              <button
                onClick={() => setActiveTab('orders')}
                className="text-[11px] font-bold text-gold"
              >
                All orders
              </button>
            </div>
            {activeHere.map((o) => (
              <ActiveOrderCard key={o.id} order={o} />
            ))}
          </div>
        )}

        <div className="px-4 pt-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-t2">Investment</span>
            <span className="text-[11px] font-bold text-bull">
              Win +{'\u20B9'}
              {(amount * PAYOUT).toFixed(2)}
            </span>
          </div>

          <div className="mt-2 flex items-center gap-3">
            <button
              onClick={() => setAmount((a) => Math.max(10, a - 10))}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cardBorder bg-elevated text-t1 active:scale-95"
              aria-label="Decrease amount"
            >
              <Minus size={15} />
            </button>
            <div className="flex-1 rounded-xl border border-cardBorder bg-card py-2 text-center">
              <div className="tabular text-[20px] font-extrabold text-t1">
                {'\u20B9'}
                {amount}
              </div>
              <div className="text-[9px] font-semibold uppercase tracking-wide text-t3">
                min {'\u20B9'}10 · max {'\u20B9'}500
              </div>
            </div>
            <button
              onClick={() => setAmount((a) => Math.min(500, a + 10))}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cardBorder bg-elevated text-t1 active:scale-95"
              aria-label="Increase amount"
            >
              <Plus size={15} />
            </button>
          </div>

          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
            {CHIPS.map((c) => (
              <button
                key={c}
                onClick={() => setAmount(c)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                  amount === c
                    ? 'border-gold/60 bg-gold/10 text-gold'
                    : 'border-cardBorder bg-card text-t2'
                }`}
              >
                {'\u20B9'}
                {c}
              </button>
            ))}
            <button
              onClick={() => setAmount(500)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                amount === 500 ? 'border-gold/60 bg-gold/10 text-gold' : 'border-cardBorder bg-card text-t2'
              }`}
            >
              MAX
            </button>
          </div>

          <p className="tabular mt-2 text-[10px] leading-relaxed text-t3">
            TP/SL auto-set at &plusmn;0.08% from entry · TP hit pays back {'\u20B9'}
            {(amount * 1.85).toFixed(2)} · SL hit returns {'\u20B9'}0
          </p>
        </div>

        <div className="flex gap-3 px-4 pb-4 pt-3">
          <button
            disabled={!canTrade}
            onClick={() => placeOrder(selectedSymbol, 'CALL', amount)}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl bg-bull py-2.5 font-extrabold text-[#04150D] disabled:opacity-40 active:scale-[0.98]"
          >
            <TrendingUp size={20} />
            <span className="text-[14px]">CALL</span>
            <span className="text-[9px] font-bold opacity-70">PRICE UP</span>
          </button>
          <button
            disabled={!canTrade}
            onClick={() => placeOrder(selectedSymbol, 'PUT', amount)}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl bg-bear py-2.5 font-extrabold text-[#2A040C] disabled:opacity-40 active:scale-[0.98]"
          >
            <TrendingDown size={20} />
            <span className="text-[14px]">PUT</span>
            <span className="text-[9px] font-bold opacity-70">PRICE DOWN</span>
          </button>
        </div>
      </div>

      {/* asset picker sheet */}
      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title="Select Asset">
        <div className="space-y-1">
          {SYMBOLS.map((s) => {
            const ss = getSnapshot(s.id);
            const c = ss.changePct;
            const isSel = selectedSymbol === s.id;
            return (
              <div
                key={s.id}
                onClick={() => pick(s)}
                className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 active:bg-elevated"
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFavorite(s.id);
                  }}
                  className="p-1"
                  aria-label="Toggle favourite"
                >
                  <Star
                    size={15}
                    className={favorites.includes(s.id) ? 'fill-gold text-gold' : 'text-t3'}
                  />
                </button>
                <div className="w-[92px]">
                  <div className="text-[13px] font-bold text-t1">{s.label}</div>
                  <div className="text-[10px] text-t3">{s.name}</div>
                </div>
                <div className="tabular ml-auto text-right">
                  <div className="text-[13px] font-semibold text-t1">{fmt(ss.price, s.decimals)}</div>
                  <div className={`text-[10px] ${c >= 0 ? 'text-bull' : 'text-bear'}`}>
                    {c >= 0 ? '+' : ''}
                    {c.toFixed(2)}%
                  </div>
                </div>
                {isSel && <Check size={15} className="ml-1 shrink-0 text-gold" />}
              </div>
            );
          })}
        </div>
      </Sheet>

      {/* leverage coming soon modal */}
      {leverageOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/65 fade-in" onClick={() => setLeverageOpen(false)} />
          <div className="anim-in relative w-full rounded-2xl border border-cardBorder bg-elevated p-5 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-gold/40 bg-gold/10">
              <Lock size={22} className="text-gold" />
            </div>
            <h3 className="mt-3 text-[15px] font-bold text-t1">Leverage Coming Soon</h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-t2">
              Leveraged margin trading is under development. For now, enjoy Flash Trade mode with a
              fixed +85% payout.
            </p>
            <button
              onClick={() => setLeverageOpen(false)}
              className="mt-4 w-full rounded-xl bg-gold py-2.5 text-[13px] font-extrabold text-[#0B0F14] active:scale-[0.98]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
