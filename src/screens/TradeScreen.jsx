import React, { useState } from 'react';
import { Bell, Check, ChevronDown, Lock, Minus, Plus, Star, Wifi, WifiOff, Zap } from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import {
  PAYOUT,
  SYMBOLS,
  fmt,
  getSnapshot,
  isCryptoSymbol
} from '../data/marketDataSource.js';
import FloatableCandleChart from '../components/FloatableCandleChart.jsx';
import Sheet from '../components/Sheet.jsx';

const CHIPS = [10, 20, 50, 100, 200, 500];

function badgeText(sym) {
  return sym.id === 'XAUUSD' ? 'Au' : sym.label.split('/')[0];
}

// asset feed badge: gold SIM (gold) · crypto LIVE (green) · crypto
// RECONNECTING/CONNECTING SYNC (red) · crypto OFFLINE (red)
function FeedBadge({ id, feedStatus }) {
  if (!isCryptoSymbol(id)) {
    return (
      <span className="flex items-center gap-1 rounded bg-gold/10 px-1 py-0.5 text-[8px] font-bold text-gold">
        <span className="live-dot h-1 w-1 rounded-full bg-gold" />
        SIM
      </span>
    );
  }
  const live = feedStatus === 'LIVE';
  const label = live ? 'LIVE' : feedStatus === 'OFFLINE' ? 'OFFLINE' : 'SYNC';
  return (
    <span
      className={`flex items-center gap-1 rounded px-1 py-0.5 text-[8px] font-bold ${
        live ? 'bg-bull/10 text-bull' : 'bg-bear/15 text-bear'
      }`}
    >
      <span className={`live-dot h-1 w-1 rounded-full ${live ? 'bg-bull' : 'bg-bear'}`} />
      {label}
    </span>
  );
}

function fmtINR(n) {
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// real-time feed tracker pill — pink pulsing Wi-Fi while the feed is
// ticking (SIM gold / LIVE crypto / SYNC reconnecting), red Wi-FiOff offline
function FeedTracker({ feedStatus }) {
  const offline = feedStatus === 'OFFLINE';
  const label =
    feedStatus === 'SIM' || feedStatus === 'LIVE'
      ? feedStatus
      : offline
        ? 'OFFLINE'
        : 'SYNC';
  const pink = '#EC4899';
  return (
    <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-cardBorder bg-elevated px-2.5 py-1">
      {offline ? (
        <WifiOff size={12} className="shrink-0 text-bear" />
      ) : (
        <Wifi
          size={12}
          className={`shrink-0 ${feedStatus === 'SIM' || feedStatus === 'LIVE' ? 'live-dot' : ''}`}
          style={{ color: pink }}
        />
      )}
      <span className={`text-[9px] font-extrabold ${offline ? 'text-bear' : ''}`} style={offline ? undefined : { color: pink }}>
        {label}
      </span>
    </div>
  );
}

// Tab 1 — zero-scroll single-screen Trade layout. Everything fits a 390×844
// viewport: compact header, combined asset + account card, mode switcher,
// flexible chart and a compact execution dock with CALL/PUT always visible.
export default function TradeScreen() {
  const {
    accountType,
    setAccountType,
    accounts,
    balance,
    orders,
    favorites,
    selectedSymbol,
    selectSymbol,
    placeOrder,
    toggleFavorite,
    pushToast,
    setActiveTab
  } = useNzar();

  const [amount, setAmount] = useState(100);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const [leverageOpen, setLeverageOpen] = useState(false);
  const [lastTradeId, setLastTradeId] = useState(null);

  const snap = getSnapshot(selectedSymbol);
  const sym = snap.sym;
  const chg = snap.changePct;

  const activeHere = orders.filter((o) => o.status === 'ACTIVE' && o.symbolId === selectedSymbol);
  const canTrade = amount >= 10 && amount <= 500 && balance >= amount;

  const place = (dir) => {
    const o = placeOrder(selectedSymbol, dir, amount);
    if (o) setLastTradeId(o.id); // chart auto-opens this trade's TP/SL
  };

  const pick = (s) => {
    selectSymbol(s.id);
    setPickerOpen(false);
  };

  const switchAccount = (k) => {
    setAccountType(k);
    setAcctOpen(false);
    pushToast(`Switched to ${k === 'DEMO' ? 'Demo' : 'Real'} Account`, 'info');
  };

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden">
      {acctOpen && <div className="absolute inset-0 z-20" onClick={() => setAcctOpen(false)} />}

      {/* compact header */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-cardBorder px-4">
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-lg border border-gold/40 bg-gold/15">
            <Zap size={14} className="text-gold" />
          </div>
          <span className="text-[16px] font-extrabold tracking-tight text-t1">Nzar</span>
        </div>
        <div className="flex items-center gap-2">
          <FeedTracker feedStatus={snap.feedStatus} />
          <button
            onClick={() => pushToast('No new notifications — demo build', 'info')}
            className="grid h-8 w-8 place-items-center rounded-lg border border-cardBorder bg-elevated active:scale-95"
            aria-label="Notifications"
          >
            <Bell size={14} className="text-t2" />
          </button>
        </div>
      </header>

      {/* combined card: asset (left ~55%) + dual account switcher (right ~45%) */}
      <div className="mx-3 mt-2.5 flex shrink-0 items-stretch rounded-xl border border-cardBorder bg-card">
        <button
          onClick={() => setPickerOpen(true)}
          className="flex min-w-0 flex-[55] items-center gap-2.5 px-3 py-2.5 text-left active:bg-elevated"
          aria-label="Select asset"
        >
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gold/10 text-[11.5px] font-extrabold text-gold">
            {badgeText(sym)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <span className="truncate text-[12.5px] font-bold text-t1">{sym.label}</span>
              <ChevronDown size={12} className="shrink-0 text-t3" />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <FeedBadge id={sym.id} feedStatus={snap.feedStatus} />
              <span className="truncate text-[9.5px] text-t3">{sym.name}</span>
            </div>
          </div>
          <div className="tabular ml-auto shrink-0 text-right">
            <div className="text-[13px] font-bold text-t1">{fmt(snap.price, sym.decimals)}</div>
            <div className={`text-[9.5px] font-semibold ${chg >= 0 ? 'text-bull' : 'text-bear'}`}>
              {snap.price == null ? '—' : `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`}
            </div>
          </div>
        </button>

        <div className="my-2 w-px shrink-0 bg-cardBorder" />

        <div className="relative flex-[45]">
          <button
            onClick={() => setAcctOpen((v) => !v)}
            className="flex h-full w-full items-center gap-2 px-3 py-2.5 text-left active:bg-elevated"
            aria-label="Switch account"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="truncate text-[11.5px] font-bold text-t2">
                  {accountType === 'DEMO' ? 'Demo Account' : 'Real Account'}
                </span>
                <ChevronDown size={12} className="shrink-0 text-t3" />
              </div>
              <div className="tabular truncate text-[14px] font-extrabold text-t1">
                {'\u20B9'}
                {fmtINR(balance)}
              </div>
            </div>
          </button>
          {acctOpen && (
            <div className="absolute right-2 top-[calc(100%+8px)] z-30 w-[200px] overflow-hidden rounded-xl border border-cardBorder bg-nav shadow-xl anim-in">
              <div className="px-3 pb-1 pt-2.5 text-[9px] font-bold uppercase tracking-wide text-t3">
                Switch Account
              </div>
              {['DEMO', 'REAL'].map((k) => (
                <button
                  key={k}
                  onClick={() => switchAccount(k)}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left active:bg-elevated"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-bold text-t1">
                      {k === 'DEMO' ? 'Demo Account' : 'Real Account'}
                    </div>
                    <div className="tabular text-[10px] text-t3">
                      {'\u20B9'}
                      {fmtINR(accounts[k].balance)}
                    </div>
                  </div>
                  {accountType === k && <Check size={14} className="shrink-0 text-gold" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* mode switcher row */}
      <div className="mx-3 mt-2 flex shrink-0 gap-2">
        <div className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-bull/50 bg-bull/10 py-1.5 text-[12px] font-bold text-bull">
          <Zap size={13} />
          Flash Trade
        </div>
        <button
          onClick={() => setLeverageOpen(true)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-cardBorder bg-card py-1.5 text-[12px] font-bold text-t3 active:scale-[0.98]"
        >
          <Lock size={12} />
          Leverage Mode (Soon)
        </button>
      </div>

      {/* flexible candlestick chart */}
      <div className="relative mx-3 mt-2 min-h-[240px] flex-1 overflow-hidden rounded-xl border border-cardBorder bg-card">
        <FloatableCandleChart
          symbolId={selectedSymbol}
          orders={activeHere}
          autoSelectId={lastTradeId}
        />
      </div>
      <div className="h-[15px] shrink-0 text-center text-[9px] leading-[15px] text-t3">
        {activeHere.length > 0
          ? 'Tap dot to show/hide TP/SL lines · drag to pan · pinch to zoom'
          : 'drag to pan · pinch/scroll to zoom'}
      </div>

      {/* compact execution dock */}
      <div className="shrink-0 px-3 pb-2.5 pt-1.5">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setAmount((a) => Math.max(10, a - 10))}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-cardBorder bg-elevated text-t1 active:scale-95"
            aria-label="Decrease investment"
          >
            <Minus size={14} />
          </button>
          <div className="flex flex-1 items-baseline justify-center gap-1.5 rounded-xl border border-cardBorder bg-card py-2">
            <span className="text-[9.5px] font-semibold uppercase tracking-wide text-t3">
              Investment:
            </span>
            <span className="tabular text-[19px] font-extrabold leading-none text-t1">
              {'\u20B9'}
              {amount}
            </span>
          </div>
          <button
            onClick={() => setAmount((a) => Math.min(500, a + 10))}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-cardBorder bg-elevated text-t1 active:scale-95"
            aria-label="Increase investment"
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="mt-2 flex gap-1.5">
          {CHIPS.map((c) => (
            <button
              key={c}
              onClick={() => setAmount(c)}
              className={`tabular flex-1 rounded-lg border py-1.5 text-[11px] font-bold ${
                amount === c
                  ? 'border-gold/60 bg-gold/10 text-gold'
                  : 'border-cardBorder bg-card text-t2'
              }`}
            >
              {'\u20B9'}
              {c}
            </button>
          ))}
        </div>

        <div className="tabular mt-2 truncate rounded-xl border border-cardBorder bg-elevated px-2.5 py-2 text-[10px] font-semibold text-t2">
          Auto Targets:{' '}
          <span className="text-bull">TP +{Math.round(PAYOUT * 100)}%</span> (Profit {'\u20B9'}
          {(amount * PAYOUT).toFixed(0)}) · <span className="text-bear">SL -100%</span> (Loss{' '}
          {'\u20B9'}
          {amount}) | No Time Limit
        </div>

        <div className="mt-2.5 flex gap-3">
          {/* offline crypto stays clickable (dimmed) so placeOrder() fires the
              "Please connect with internet" toast; hard-disable only for an
              invalid amount / insufficient balance */}
          <button
            disabled={!canTrade}
            onClick={() => place('CALL')}
            className={`flex-1 rounded-xl bg-bull py-3 text-[13.5px] font-extrabold text-[#04150D] disabled:opacity-40 active:scale-[0.98] ${
              snap.isLive ? '' : 'opacity-50'
            }`}
          >
            ▲ CALL / UP (Buy)
          </button>
          <button
            disabled={!canTrade}
            onClick={() => place('PUT')}
            className={`flex-1 rounded-xl bg-bear py-3 text-[13.5px] font-extrabold text-[#2A040C] disabled:opacity-40 active:scale-[0.98] ${
              snap.isLive ? '' : 'opacity-50'
            }`}
          >
            ▼ PUT / DOWN (Sell)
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
                    {ss.price == null ? '—' : `${c >= 0 ? '+' : ''}${c.toFixed(2)}%`}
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
              fixed +{Math.round(PAYOUT * 100)}% payout.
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
