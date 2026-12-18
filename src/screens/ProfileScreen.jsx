import React, { useState } from 'react';
import {
  Activity,
  ChevronRight,
  Eye,
  Info,
  RefreshCw,
  ShieldAlert,
  Wallet
} from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import { signed } from '../utils/format.js';
import Sheet from '../components/Sheet.jsx';

export default function ProfileScreen() {
  const { stats, setActiveTab, resetAll } = useNzar();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const statItems = [
    { label: 'Total Trades', value: String(stats.total) },
    { label: 'Win Rate', value: stats.winRate.toFixed(1) + '%' },
    {
      label: 'Net P&L',
      value: signed(stats.net),
      cls: stats.net >= 0 ? 'text-bull' : 'text-bear'
    },
    { label: 'Volume', value: '\u20B9' + stats.volume.toLocaleString('en-IN') },
    { label: 'Wins', value: String(stats.wins), cls: 'text-bull' },
    { label: 'Losses', value: String(stats.losses), cls: 'text-bear' },
    { label: 'Cashouts', value: String(stats.cashouts), cls: 'text-gold' },
    { label: 'Best Trade', value: signed(stats.best), cls: 'text-bull' }
  ];

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="shrink-0 border-b border-cardBorder px-4 pb-3 pt-4">
        <h1 className="text-[17px] font-extrabold text-t1">Profile</h1>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {/* user card */}
        <div className="mt-3 flex items-center gap-3 rounded-2xl border border-cardBorder bg-card p-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold to-[#B98600] text-[22px] font-extrabold text-[#0B0F14]">
            V
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[16px] font-extrabold text-t1">Vijay</span>
              <span className="rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[8px] font-extrabold text-gold">
                DEMO
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-t3">Demo Trader · Chhattisgarh</div>
            <div className="tabular mt-1.5 inline-block rounded-lg border border-cardBorder bg-elevated px-2 py-0.5 text-[10px] font-semibold text-t2">
              ID NZ-2026-8294
            </div>
          </div>
        </div>

        {/* stats grid */}
        <h2 className="mt-5 text-[12px] font-bold uppercase tracking-wide text-t2">Statistics</h2>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          {statItems.map((s) => (
            <div key={s.label} className="rounded-xl border border-cardBorder bg-card p-3">
              <div className="text-[10px] text-t3">{s.label}</div>
              <div className={`tabular mt-1 text-[15px] font-extrabold ${s.cls || 'text-t1'}`}>
                {s.value}
              </div>
            </div>
          ))}
        </div>

        {/* menu */}
        <h2 className="mt-5 text-[12px] font-bold uppercase tracking-wide text-t2">Menu</h2>
        <div className="mt-2 overflow-hidden rounded-xl border border-cardBorder bg-card">
          <button
            onClick={() => setActiveTab('wallet')}
            className="flex w-full items-center gap-3 border-b border-cardBorder/60 px-4 py-3 text-left active:bg-elevated"
          >
            <Wallet size={16} className="text-gold" />
            <span className="text-[13px] font-semibold text-t1">Wallet</span>
            <ChevronRight size={15} className="ml-auto text-t3" />
          </button>
          <button
            onClick={() => setActiveTab('markets')}
            className="flex w-full items-center gap-3 border-b border-cardBorder/60 px-4 py-3 text-left active:bg-elevated"
          >
            <Activity size={16} className="text-gold" />
            <span className="text-[13px] font-semibold text-t1">Markets</span>
            <ChevronRight size={15} className="ml-auto text-t3" />
          </button>
          <button
            onClick={() => setAboutOpen(true)}
            className="flex w-full items-center gap-3 border-b border-cardBorder/60 px-4 py-3 text-left active:bg-elevated"
          >
            <Info size={16} className="text-gold" />
            <span className="text-[13px] font-semibold text-t1">About Nzar</span>
            <ChevronRight size={15} className="ml-auto text-t3" />
          </button>
          <button
            onClick={() => setResetOpen(true)}
            className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-elevated"
          >
            <RefreshCw size={16} className="text-bear" />
            <span className="text-[13px] font-semibold text-bear">Reset Demo Data</span>
            <ChevronRight size={15} className="ml-auto text-t3" />
          </button>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1 text-[10px] text-t3">
          <Eye size={11} />
          Nzar v1.0.0 · educational demo only
        </p>
      </div>

      {/* about sheet */}
      <Sheet open={aboutOpen} onClose={() => setAboutOpen(false)} title="About Nzar">
        <div className="anim-in space-y-3 text-[12px] leading-relaxed text-t2">
          <p className="text-[13px] font-bold text-t1">Nzar — Demo Flash Trade</p>
          <p>
            Nzar is a mobile-first demo flash-trading simulator. Pick an asset, choose an investment
            between {'\u20B9'}10 and {'\u20B9'}500, and take a CALL (price up) or PUT (price down)
            position.
          </p>
          <ul className="list-inside list-disc space-y-1">
            <li>TP/SL are auto-set at &plusmn;0.08% from your entry price</li>
            <li>TP hit pays +85% profit, SL hit loses the invested amount</li>
            <li>Instant Cashout closes the trade at its live P&amp;L</li>
            <li>9 assets: XAU/USD gold plus 8 crypto pairs, payout 85%</li>
            <li>
              Simulated live feed: 1 tick every 0.9s, a new candle every 6 ticks
            </li>
            <li>All data is stored locally in your browser (localStorage)</li>
          </ul>
          <p className="rounded-xl border border-gold/25 bg-gold/5 p-3 text-[11px] text-gold">
            Educational demo only. Prices are simulated random-walk data — not real market prices.
            No real money is involved anywhere. Nothing here is financial advice.
          </p>
          <p className="text-[11px] text-t3">
            Built with React 18, Vite, Tailwind CSS, lucide-react and the HTML5 canvas.
          </p>
        </div>
      </Sheet>

      {/* reset confirmation modal */}
      {resetOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-6">
          <div className="absolute inset-0 bg-black/65 fade-in" onClick={() => setResetOpen(false)} />
          <div className="anim-in relative w-full rounded-2xl border border-cardBorder bg-elevated p-5 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-bear/40 bg-bear/10">
              <ShieldAlert size={22} className="text-bear" />
            </div>
            <h3 className="mt-3 text-[15px] font-bold text-t1">Reset Demo Data?</h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-t2">
              Wallet resets to {'\u20B9'}50,000 and all orders &amp; transactions are deleted. This
              cannot be undone.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => setResetOpen(false)}
                className="flex-1 rounded-xl border border-cardBorder bg-card py-2.5 text-[13px] font-bold text-t1 active:scale-[0.98]"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  resetAll();
                  setResetOpen(false);
                }}
                className="flex-1 rounded-xl bg-bear py-2.5 text-[13px] font-extrabold text-[#2A040C] active:scale-[0.98]"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
