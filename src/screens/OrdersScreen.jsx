import React, { useState } from 'react';
import { ClipboardList, TrendingDown } from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import { fmt } from '../data/marketDataSource.js';
import { dateDM, signed, timeHM } from '../utils/format.js';
import ActiveOrderCard from '../components/ActiveOrderCard.jsx';
import Sheet from '../components/Sheet.jsx';

function statusChip(status) {
  if (status === 'TP_HIT') return 'bg-bull/15 text-bull';
  if (status === 'CASHED_OUT') return 'bg-gold/15 text-gold';
  return 'bg-bear/15 text-bear';
}

function statusLabel(status) {
  if (status === 'TP_HIT') return 'TP HIT';
  if (status === 'CASHED_OUT') return 'CASHED OUT';
  return 'SL HIT';
}

function DetailRow({ label, value, valueClass = '' }) {
  return (
    <div className="flex items-center justify-between border-b border-cardBorder/60 py-2.5 last:border-b-0">
      <span className="text-[12px] text-t3">{label}</span>
      <span className={`tabular text-[12px] font-semibold text-t1 ${valueClass}`}>{value}</span>
    </div>
  );
}

function ClosedCard({ order, onOpen }) {
  const win = order.status === 'TP_HIT';
  const cash = order.status === 'CASHED_OUT';
  return (
    <button
      onClick={() => onOpen(order)}
      className="w-full rounded-xl border border-cardBorder bg-elevated p-3 text-left active:scale-[0.99]"
    >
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
        </div>
        <span
          className={`rounded-md px-1.5 py-0.5 text-[9px] font-extrabold ${statusChip(order.status)}`}
        >
          {statusLabel(order.status)}
        </span>
      </div>
      <div className="mt-2 flex items-end justify-between">
        <div className="tabular">
          <div className="text-[10px] text-t3">
            Invested {'\u20B9'}
            {order.invested} · returned {'\u20B9'}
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
        {dateDM(order.closedAt)} · {timeHM(order.closedAt)}
        {win ? ' · TP hit' : cash ? ' · cashed out' : ' · SL hit'}
      </div>
    </button>
  );
}

export default function OrdersScreen() {
  const { orders, setActiveTab } = useNzar();
  const [tab, setTab] = useState('active');
  const [detail, setDetail] = useState(null);

  const active = orders.filter((o) => o.status === 'ACTIVE');
  const closed = orders.filter((o) => o.status !== 'ACTIVE');

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="shrink-0 border-b border-cardBorder px-4 pb-3 pt-4">
        <h1 className="text-[17px] font-extrabold text-t1">Orders</h1>
        <div className="mt-3 flex rounded-xl border border-cardBorder bg-card p-1">
          <button
            onClick={() => setTab('active')}
            className={`flex-1 rounded-lg py-1.5 text-[12px] font-bold ${
              tab === 'active' ? 'bg-elevated text-gold' : 'text-t3'
            }`}
          >
            Active ({active.length})
          </button>
          <button
            onClick={() => setTab('closed')}
            className={`flex-1 rounded-lg py-1.5 text-[12px] font-bold ${
              tab === 'closed' ? 'bg-elevated text-gold' : 'text-t3'
            }`}
          >
            Closed ({closed.length})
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
        {tab === 'active' && active.map((o) => <ActiveOrderCard key={o.id} order={o} />)}

        {tab === 'closed' && closed.length === 0 && (
          <div className="grid place-items-center py-16 text-center">
            <TrendingDown size={26} className="text-t3" />
            <p className="mt-2 text-[13px] font-semibold text-t2">No closed orders yet</p>
            <p className="mt-1 text-[11px] text-t3">
              Closed trades with TP hit / SL hit / cashout appear here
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
                {statusLabel(detail.status)}
              </span>
            </div>
            <DetailRow label="Order ID" value={detail.id} />
            <DetailRow label="Symbol" value={detail.label} />
            <DetailRow label="Direction" value={detail.dir} />
            <DetailRow
              label="Invested"
              value={'\u20B9' + detail.invested.toFixed(2)}
            />
            <DetailRow label="Entry Price" value={fmt(detail.entry, detail.decimals)} />
            <DetailRow
              label="Take Profit (+85%)"
              value={fmt(detail.tp, detail.decimals)}
              valueClass="text-bull"
            />
            <DetailRow
              label="Stop Loss (-100%)"
              value={fmt(detail.sl, detail.decimals)}
              valueClass="text-bear"
            />
            <DetailRow label="Opened" value={`${dateDM(detail.openedAt)} · ${timeHM(detail.openedAt)}`} />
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
              <DetailRow label="Status" value="Running — watching live price" valueClass="text-bull" />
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
