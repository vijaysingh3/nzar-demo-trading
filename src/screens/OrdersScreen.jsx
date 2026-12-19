import React, { useState } from 'react';
import { ClipboardList, TrendingDown } from 'lucide-react';
import { useNzar, livePnl } from '../context/NzarContext.jsx';
import { PAYOUT, fmt, getPrice } from '../data/marketDataSource.js';
import { dateDM, signed, timeHM } from '../utils/format.js';
import Sheet from '../components/Sheet.jsx';

function statusChip(status) {
  if (status === 'TP_HIT') return 'bg-bull/15 text-bull';
  return 'bg-bear/15 text-bear';
}

function statusLabel(status) {
  return status === 'TP_HIT' ? 'TP HIT' : 'SL HIT';
}

function DetailRow({ label, value, valueClass = '' }) {
  return (
    <div className="flex items-center justify-between border-b border-cardBorder/60 py-2.5 last:border-b-0">
      <span className="text-[12px] text-t3">{label}</span>
      <span className={`tabular text-[12px] font-semibold text-t1 ${valueClass}`}>{value}</span>
    </div>
  );
}

// ---- active trade card: live P&L, animated SL→TP bar, auto TP/SL pill -----
function ActiveCard({ order, onOpen }) {
  // offline/frozen crypto → fall back to entry so P&L never shows NaN/-100%
  const price = getPrice(order.symbolId) ?? order.entry;
  const pnl = livePnl(order, price);
  const pct = (pnl / order.invested) * 100;
  const frac = Math.min(1, Math.max(0, (price - order.sl) / (order.tp - order.sl)));
  const win = pnl >= 0;
  return (
    <button
      onClick={() => onOpen(order)}
      className="w-full rounded-xl border border-cardBorder bg-elevated p-3 text-left active:scale-[0.99]"
    >
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
              order.dir === 'CALL' ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear'
            }`}
          >
            {order.dir === 'CALL' ? 'Call' : 'Put'}
          </span>
          <span className="truncate text-[13px] font-bold text-t1">{order.label}</span>
          <span className="shrink-0 rounded border border-cardBorder bg-card px-1 py-0.5 text-[8.5px] font-bold text-t3">
            Flash Trade
          </span>
        </div>
        <span className="tabular shrink-0 text-[10px] font-semibold text-t3">#{order.id}</span>
      </div>

      <div className="tabular mt-2 flex items-center justify-between text-[11px]">
        <span className="text-t2">
          Invested: <span className="font-bold text-t1">{'\u20B9'}{order.invested}</span>
        </span>
        <span className={win ? 'font-bold text-bull' : 'font-bold text-bear'}>
          Live P&amp;L: {win ? '+' : '-'}
          {'\u20B9'}
          {Math.abs(pnl).toFixed(2)} ({pct >= 0 ? '+' : ''}
          {pct.toFixed(1)}%)
        </span>
      </div>

      {/* animated SL -100% → TP +85% progress bar with live % marker */}
      <div
        className="relative mt-2.5 h-[8px] rounded-full"
        style={{
          background:
            'linear-gradient(90deg, rgba(255,59,92,0.55), rgba(39,53,63,0.95) 50%, rgba(0,200,117,0.55))'
        }}
      >
        <div
          className="absolute top-1/2 grid h-[15px] w-[30px] -translate-y-1/2 place-items-center rounded-full border border-[#0B0F14] bg-t1 shadow transition-all duration-700 ease-out"
          style={{ left: `calc(${(frac * 100).toFixed(1)}% - 15px)` }}
        >
          <span className="text-[7.5px] font-extrabold text-[#0B0F14]">
            {pct >= 0 ? '+' : ''}
            {pct.toFixed(0)}%
          </span>
        </div>
      </div>
      <div className="mt-1 flex items-center justify-between text-[9px] font-bold">
        <span className="text-bear">SL -100%</span>
        <span className="text-bull">TP +{Math.round(PAYOUT * 100)}%</span>
      </div>

      {/* entry / target TP / SL readouts */}
      <div className="tabular mt-2 grid grid-cols-3 gap-1 text-center">
        <div className="rounded-lg border border-cardBorder bg-card py-1.5">
          <div className="text-[8.5px] text-t3">Entry</div>
          <div className="text-[11px] font-semibold text-t1">{fmt(order.entry, order.decimals)}</div>
        </div>
        <div className="rounded-lg border border-bull/25 bg-bull/5 py-1.5">
          <div className="text-[8.5px] text-t3">Target TP</div>
          <div className="text-[11px] font-semibold text-bull">{fmt(order.tp, order.decimals)}</div>
        </div>
        <div className="rounded-lg border border-bear/25 bg-bear/5 py-1.5">
          <div className="text-[8.5px] text-t3">SL</div>
          <div className="text-[11px] font-semibold text-bear">{fmt(order.sl, order.decimals)}</div>
        </div>
      </div>

      {/* bottom status pill — pure auto TP/SL, no manual cashout */}
      <div className="mx-auto mt-2.5 w-fit rounded-full border border-bull/30 bg-bull/10 px-3 py-1 text-[10px] font-bold text-bull">
        Auto TP &amp; SL Active
      </div>
    </button>
  );
}

// ---- closed history card --------------------------------------------------
function ClosedCard({ order, onOpen }) {
  return (
    <button
      onClick={() => onOpen(order)}
      className="w-full rounded-xl border border-cardBorder bg-elevated p-3 text-left active:scale-[0.99]"
    >
      <div className="flex items-center justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
              order.dir === 'CALL' ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear'
            }`}
          >
            {order.dir === 'CALL' ? 'Call' : 'Put'}
          </span>
          <span className="truncate text-[13px] font-bold text-t1">{order.label}</span>
        </div>
        <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold ${statusChip(order.status)}`}>
          {statusLabel(order.status)}
        </span>
      </div>
      <div className="mt-2 flex items-end justify-between">
        <div className="tabular">
          <div className="text-[10px] text-t3">
            Invested {'\u20B9'}
            {order.invested} · Return {'\u20B9'}
            {order.credited.toFixed(2)}
          </div>
          <div className="text-[10px] text-t3">
            {fmt(order.entry, order.decimals)} &rarr; {fmt(order.closePrice, order.decimals)}
          </div>
        </div>
        <div
          className={`tabular text-[15px] font-extrabold ${
            order.profit >= 0 ? 'text-bull' : 'text-bear'
          }`}
        >
          {signed(order.profit)}
        </div>
      </div>
      <div className="mt-1.5 text-[9px] text-t3">
        {dateDM(order.closedAt)} · {timeHM(order.closedAt)} · #{order.id}
      </div>
    </button>
  );
}

// Tab 3 — Orders. All lists are filtered to the ACTIVE account via context.
export default function OrdersScreen() {
  const { orders, accountType, setActiveTab } = useNzar();
  const [tab, setTab] = useState('active');
  const [detail, setDetail] = useState(null);

  const active = orders.filter((o) => o.status === 'ACTIVE');
  const closed = orders.filter((o) => o.status !== 'ACTIVE');

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="shrink-0 border-b border-cardBorder px-4 pb-2.5 pt-4">
        <div className="flex items-center justify-between pr-1">
          <h1 className="text-[17px] font-extrabold tracking-tight text-t1">My Orders</h1>
          <span className="shrink-0 rounded-md border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[9px] font-extrabold text-gold">
            {accountType === 'DEMO' ? 'DEMO' : 'REAL'}
          </span>
        </div>
        <div className="mt-3 flex gap-5 border-b border-cardBorder">
          <button
            onClick={() => setTab('active')}
            className={`relative pb-2 pr-1 text-[12.5px] font-bold ${
              tab === 'active' ? 'text-bull' : 'text-t3'
            }`}
          >
            • Active ({active.length})
            {tab === 'active' && (
              <span className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-bull" />
            )}
          </button>
          <button
            onClick={() => setTab('closed')}
            className={`relative pb-2 pr-1 text-[12.5px] font-bold ${
              tab === 'closed' ? 'text-bull' : 'text-t3'
            }`}
          >
            Closed History ({closed.length})
            {tab === 'closed' && (
              <span className="absolute inset-x-0 bottom-[-1px] h-[2px] rounded-full bg-bull" />
            )}
          </button>
        </div>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4">
        {tab === 'active' && active.length === 0 && (
          <div className="grid place-items-center py-16 text-center">
            <ClipboardList size={26} className="text-t3" />
            <p className="mt-2 text-[13px] font-semibold text-t2">No active orders</p>
            <p className="mt-1 text-[11px] text-t3">Place a Flash Trade from the Trade tab</p>
            <button
              onClick={() => setActiveTab('trade')}
              className="mt-4 rounded-xl bg-gold px-4 py-2 text-[12px] font-extrabold text-[#0B0F14] active:scale-95"
            >
              Go to Trade
            </button>
          </div>
        )}
        {tab === 'active' && active.map((o) => <ActiveCard key={o.id} order={o} onOpen={setDetail} />)}

        {tab === 'closed' && closed.length === 0 && (
          <div className="grid place-items-center py-16 text-center">
            <TrendingDown size={26} className="text-t3" />
            <p className="mt-2 text-[13px] font-semibold text-t2">No closed orders yet</p>
            <p className="mt-1 text-[11px] text-t3">
              Trades closed by Auto TP or Auto SL appear here
            </p>
          </div>
        )}
        {tab === 'closed' && closed.map((o) => <ClosedCard key={o.id} order={o} onOpen={setDetail} />)}
      </div>

      <Sheet open={!!detail} onClose={() => setDetail(null)} title="Order Details">
        {detail && (
          <div className="anim-in">
            <div className="mb-3 flex items-center gap-2">
              <span
                className={`rounded-md px-2 py-1 text-[11px] font-extrabold ${
                  detail.dir === 'CALL' ? 'bg-bull/15 text-bull' : 'bg-bear/15 text-bear'
                }`}
              >
                {detail.dir}
              </span>
              <span className="text-[14px] font-bold text-t1">{detail.label}</span>
              <span
                className={`ml-auto rounded-md px-2 py-1 text-[10px] font-extrabold ${statusChip(detail.status)}`}
              >
                {detail.status === 'ACTIVE' ? 'RUNNING' : statusLabel(detail.status)}
              </span>
            </div>
            <DetailRow label="Order ID" value={`#${detail.id}`} />
            <DetailRow
              label="Account"
              value={detail.account === 'REAL' ? 'Real Account' : 'Demo Account'}
            />
            <DetailRow label="Symbol" value={detail.label} />
            <DetailRow label="Direction" value={detail.dir} />
            <DetailRow label="Invested" value={'\u20B9' + detail.invested.toFixed(2)} />
            <DetailRow label="Entry Price" value={fmt(detail.entry, detail.decimals)} />
            <DetailRow
              label={`Take Profit (+${Math.round(PAYOUT * 100)}%)`}
              value={fmt(detail.tp, detail.decimals)}
              valueClass="text-bull"
            />
            <DetailRow
              label="Stop Loss (-100%)"
              value={fmt(detail.sl, detail.decimals)}
              valueClass="text-bear"
            />
            <DetailRow
              label="Opened"
              value={`${dateDM(detail.openedAt)} · ${timeHM(detail.openedAt)}`}
            />
            {detail.closedAt && (
              <DetailRow
                label="Closed"
                value={`${dateDM(detail.closedAt)} · ${timeHM(detail.closedAt)}`}
              />
            )}
            {detail.closePrice != null && (
              <DetailRow label="Close Price" value={fmt(detail.closePrice, detail.decimals)} />
            )}
            {detail.status === 'ACTIVE' && (
              <DetailRow label="Status" value="Running — Auto TP &amp; SL watching" valueClass="text-bull" />
            )}
            {detail.status !== 'ACTIVE' && (
              <>
                <DetailRow label="Credited to wallet" value={'\u20B9' + detail.credited.toFixed(2)} />
                <DetailRow
                  label="Profit / Loss"
                  value={signed(detail.profit)}
                  valueClass={detail.profit >= 0 ? 'text-bull' : 'text-bear'}
                />
              </>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
