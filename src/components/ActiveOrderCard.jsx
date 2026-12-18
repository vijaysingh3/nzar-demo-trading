import React from 'react';
import { livePnl, useNzar } from '../context/NzarContext.jsx';
import { fmt, getPrice } from '../data/marketDataSource.js';

// Live card for an ACTIVE flash trade: SL->TP progress bar,
// floating P&L and the Instant Cashout button at live value.
export default function ActiveOrderCard({ order }) {
  const { cashoutOrder } = useNzar();
  const price = getPrice(order.symbolId);
  const pnl = livePnl(order, price);
  const up = pnl >= 0;
  const frac = Math.min(1, Math.max(0, (price - order.sl) / (order.tp - order.sl)));

  return (
    <div className="rounded-xl border border-cardBorder bg-elevated p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
              order.dir === 'CALL' ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear'
            }`}
          >
            {order.dir}
          </span>
          <span className="text-[13px] font-bold text-t1">{order.label}</span>
          <span className="text-[10px] text-t3">
            {'\u20B9'}
            {order.invested}
          </span>
        </div>
        <span className="flex items-center gap-1 text-[10px] font-semibold text-bull">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-bull" />
          LIVE
        </span>
      </div>

      <div className="tabular mt-2 flex items-center justify-between text-[10px]">
        <span className="text-bear">SL {fmt(order.sl, order.decimals)}</span>
        <span className="text-t3">
          {fmt(order.entry, order.decimals)} &rarr; {fmt(price, order.decimals)}
        </span>
        <span className="text-bull">TP {fmt(order.tp, order.decimals)}</span>
      </div>

      <div className="relative mt-1.5 h-1.5 rounded-full bg-card">
        <div
          className={`h-full rounded-full ${up ? 'bg-bull' : 'bg-bear'}`}
          style={{ width: `${frac * 100}%` }}
        />
        <div
          className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border-2 border-[#0B0F14] bg-gold"
          style={{ left: `calc(${(frac * 100).toFixed(1)}% - 5px)` }}
        />
      </div>

      <div className="mt-2.5 flex items-center justify-between">
        <div>
          <div className={`tabular text-[16px] font-extrabold ${up ? 'text-bull' : 'text-bear'}`}>
            {up ? '+' : '-'}
            {'\u20B9'}
            {Math.abs(pnl).toFixed(2)}
          </div>
          <div className="text-[10px] text-t3">
            Live P&L · invested {'\u20B9'}
            {order.invested}
          </div>
        </div>
        <button
          onClick={() => cashoutOrder(order.id)}
          className="rounded-lg bg-gold px-3.5 py-2 text-[12px] font-extrabold text-[#0B0F14] active:scale-95"
        >
          Cashout {'\u20B9'}
          {(order.invested + pnl).toFixed(2)}
        </button>
      </div>
    </div>
  );
}
