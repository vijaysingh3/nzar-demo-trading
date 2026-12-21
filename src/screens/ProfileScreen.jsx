import React, { useState } from 'react';
import {
  BadgeCheck,
  ChevronRight,
  Info,
  LifeBuoy,
  PieChart,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck
} from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import { PAYOUT } from '../data/marketDataSource.js';
import Sheet from '../components/Sheet.jsx';

// Tab 5 — profile & account. Stats are dynamic for the ACTIVE account and
// the Trader Rank grows with closed trades and win rate.
export default function ProfileScreen() {
  const { accountType, stats, setActiveTab, resetAll, pushToast } = useNzar();
  const [aboutOpen, setAboutOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const menu = [
    {
      id: 'security',
      Icon: ShieldCheck,
      label: 'Account & Security',
      action: () => pushToast('Security settings are illustrative in this demo build', 'info')
    },
    { id: 'tx', Icon: Receipt, label: 'Transaction History', action: () => setActiveTab('wallet') },
    {
      id: 'kyc',
      Icon: BadgeCheck,
      label: 'KYC Verification',
      right: 'Approved ✓',
      action: () => pushToast('KYC already approved', 'win')
    },
    {
      id: 'analytics',
      Icon: PieChart,
      label: 'Trade Analytics & Reports',
      action: () => pushToast('Analytics dashboard coming in the full version', 'info')
    },
    {
      id: 'support',
      Icon: LifeBuoy,
      label: 'Help & 24/7 Support',
      action: () => pushToast('Support is illustrative in this demo build', 'info')
    },
    {
      id: 'settings',
      Icon: Settings,
      label: 'Settings & Language',
      action: () => pushToast('Settings are illustrative in this demo build', 'info')
    },
    { id: 'about', Icon: Info, label: 'About Nzar & Legal', action: () => setAboutOpen(true) }
  ];

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="shrink-0 border-b border-cardBorder px-4 pb-3 pt-4">
        <h1 className="text-[17px] font-extrabold tracking-tight text-t1">Profile &amp; Account</h1>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {/* user card with 3-column dynamic stats */}
        <div className="mt-3 rounded-2xl border border-cardBorder bg-card p-4">
          <div className="flex items-center gap-3.5">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-gold to-[#B98600] text-[22px] font-extrabold text-[#0B0F14]">
              V
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[16px] font-extrabold text-t1">Vijay</span>
                <span className="flex shrink-0 items-center gap-0.5 rounded-full border border-bull/40 bg-bull/10 px-1.5 py-0.5 text-[8.5px] font-extrabold text-bull">
                  <BadgeCheck size={9} /> Verified
                </span>
              </div>
              <div className="tabular mt-0.5 text-[10px] text-t3">ID: NZ-2026-8294</div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <span className="shrink-0 rounded-md border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[9px] font-extrabold text-gold">
                  {accountType === 'DEMO' ? 'Demo Account' : 'Real Account'}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-3 gap-2 border-t border-cardBorder pt-3">
            <div className="text-center">
              <div className="tabular text-[17px] font-extrabold text-t1">{stats.total}</div>
              <div className="text-[9px] text-t3">Total Trades</div>
            </div>
            <div className="text-center">
              <div className="tabular text-[17px] font-extrabold text-t1">
                {stats.winRate.toFixed(1)}%
              </div>
              <div className="text-[9px] text-t3">Win Rate</div>
            </div>
            <div className="text-center">
              <div className="text-[17px] font-extrabold text-gold">{stats.rank}</div>
              <div className="text-[9px] text-t3">Trader Rank</div>
            </div>
          </div>
        </div>

        {/* menu list */}
        <div className="mt-4 overflow-hidden rounded-xl border border-cardBorder bg-card">
          {menu.map(({ id, Icon, label, right, action }, i) => (
            <button
              key={id}
              onClick={action}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left active:bg-elevated ${
                i < menu.length - 1 ? 'border-b border-cardBorder/60' : ''
              }`}
            >
              <Icon size={16} className="shrink-0 text-gold" />
              <span className="text-[13px] font-semibold text-t1">{label}</span>
              {right && (
                <span className="ml-auto flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-bull">
                  {right}
                </span>
              )}
              <ChevronRight size={15} className={`${right ? '' : 'ml-auto'} shrink-0 text-t3`} />
            </button>
          ))}
        </div>

        {/* reset demo data */}
        <button
          onClick={() => setResetOpen(true)}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-bear/50 bg-transparent py-2.5 text-[13px] font-bold text-bear active:scale-[0.98]"
        >
          <RefreshCw size={14} />
          Reset Demo Data
        </button>

        <p className="mt-4 text-center text-[10px] text-t3">
          Nzar v1.1.3 · educational demo only
        </p>
      </div>

      {/* about sheet */}
      <Sheet open={aboutOpen} onClose={() => setAboutOpen(false)} title="About Nzar & Legal">
        <div className="anim-in space-y-3 text-[12px] leading-relaxed text-t2">
          <p className="text-[13px] font-bold text-t1">Nzar — Demo Flash Trade</p>
          <p>
            Nzar is a mobile-first demo flash-trading simulator with two fully independent
            accounts (Demo ₹50,000 / Real ₹4,250 — both simulated). Pick an asset, choose an
            investment between ₹10 and ₹500 and take a CALL (up) or PUT (down) position.
          </p>
          <ul className="list-inside list-disc space-y-1">
            <li>TP/SL auto-set at ±0.08% from entry — trades close only on Auto TP or Auto SL</li>
            <li>
              TP hit pays +{Math.round(PAYOUT * 100)}% profit, SL hit loses the invested amount
            </li>
            <li>
              9 assets: XAU/USD gold + BTC/USD (live FCS WebSocket) and 7 crypto pairs (live
              Binance Spot data), {Math.round(PAYOUT * 100)}% payout
            </li>
            <li>
              Gold falls back to a simulated feed if FCS is offline; Binance crypto freezes
              when offline
            </li>
            <li>All data stays in your browser (localStorage)</li>
          </ul>
          <p className="rounded-xl border border-gold/25 bg-gold/5 p-3 text-[11px] text-gold">
            Educational demo only. Gold and BTC/USD prices come from the FCS WebSocket feed
            (gold uses a simulated fallback when FCS is offline). Other crypto prices come
            from Binance's public market feed. No real money is involved anywhere. Nothing
            here is financial advice.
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
              <RefreshCw size={22} className="text-bear" />
            </div>
            <h3 className="mt-3 text-[15px] font-bold text-t1">Reset Demo Data?</h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-t2">
              Both accounts reset to ₹50,000 (Demo) and ₹4,250 (Real). All orders &amp;
              transactions are deleted. This cannot be undone.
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
