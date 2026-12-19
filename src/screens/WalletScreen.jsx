import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Check,
  ChevronRight,
  Crown,
  Landmark,
  Smartphone,
  TrendingDown,
  Trophy,
  Zap
} from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import { dateDM, timeHM } from '../utils/format.js';
import Sheet from '../components/Sheet.jsx';

const PRESETS = [100, 500, 1000, 5000, 10000];
const DEP_METHODS = ['UPI', 'Bank', 'Card'];
const WD_METHODS = ['Bank', 'UPI', 'Card'];

const TX_META = {
  DEPOSIT: { Icon: ArrowDownToLine, cls: 'text-bull bg-bull/10' },
  WITHDRAW: { Icon: ArrowUpFromLine, cls: 'text-bear bg-bear/10' },
  TRADE: { Icon: Zap, cls: 'text-gold bg-gold/10' },
  TP_HIT: { Icon: Trophy, cls: 'text-bull bg-bull/10' },
  SL_HIT: { Icon: TrendingDown, cls: 'text-bear bg-bear/10' }
};

function fmtINR(n) {
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function txAmount(tx) {
  if (tx.type === 'TP_HIT') return { text: '+\u20B9' + tx.amount.toFixed(2), cls: 'text-bull' };
  if (tx.type === 'SL_HIT') return { text: '\u20B90.00', cls: 'text-t3' };
  if (tx.amount >= 0)
    return { text: '+\u20B9' + tx.amount.toLocaleString('en-IN'), cls: 'text-bull' };
  return { text: '-\u20B9' + Math.abs(tx.amount).toLocaleString('en-IN'), cls: 'text-bear' };
}

// ---- dual balance cards ---------------------------------------------------
// The Real card wears a premium metallic-gold look (gradient, sheen, glow,
// Crown) with Deposit + Withdraw. The Demo card stays flat and matte with a
// VIRTUAL tag and a single Deposit button — virtual funds can never be
// withdrawn, so the Demo card has no Withdraw action at all.
function RealBalanceCard({ balance, isActive, onAction }) {
  return (
    <div className="relative mt-3 overflow-hidden rounded-2xl border border-[#F5B700]/70 bg-gradient-to-br from-[#2A2210] via-[#17140D] to-[#0D1117] p-4 shadow-[0_0_24px_rgba(245,183,0,0.14)]">
      {/* subtle diagonal light sheen across the metallic face */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(115deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.0) 34%)'
        }}
      />
      {/* soft golden ambient glow in the top-right corner */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 88% 8%, rgba(245,183,0,0.20), rgba(245,183,0,0) 58%)'
        }}
      />
      <div className="relative">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Crown size={14} className="text-[#F5B700]" />
            <span className="text-[12px] font-semibold text-[#E5C97B]">
              Real Account Balance
            </span>
          </div>
          {isActive && (
            <span className="rounded bg-gradient-to-r from-[#F5B700] to-[#D99B00] px-1.5 py-0.5 text-[8px] font-bold tracking-wide text-[#0B0F14]">
              ACTIVE
            </span>
          )}
        </div>
        <div className="tabular mt-1 text-[26px] font-extrabold leading-tight text-white">
          {'\u20B9'}
          {fmtINR(balance)}
        </div>
        <div className="mt-3 flex gap-3">
          <button
            onClick={() => onAction('deposit', 'REAL')}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#00D67F] to-[#00B368] py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_14px_rgba(0,200,117,0.28)] active:scale-[0.98]"
          >
            <ArrowDownToLine size={15} />
            Deposit
          </button>
          <button
            onClick={() => onAction('withdraw', 'REAL')}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#F5B700]/45 bg-[#1A160E]/80 py-2.5 text-[13px] font-semibold text-[#F3E6C0] hover:bg-[#241E12] active:scale-[0.98]"
          >
            <ArrowUpFromLine size={15} />
            Withdraw
          </button>
        </div>
      </div>
    </div>
  );
}

function DemoBalanceCard({ balance, isActive, onAction }) {
  return (
    <div className="mt-3 rounded-2xl border border-[#1F2937] bg-[#121821] p-4">
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-[#9CA3AF]">
          Demo Account Balance
        </span>
        <div className="flex items-center gap-1.5">
          {isActive && <span className="h-1.5 w-1.5 rounded-full bg-[#00C875]" />}
          <span className="rounded border border-[#2D3748] bg-[#1A222E] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#9CA3AF]">
            VIRTUAL
          </span>
        </div>
      </div>
      <div className="tabular mt-1 text-[26px] font-extrabold leading-tight text-white">
        {'\u20B9'}
        {fmtINR(balance)}
      </div>
      <button
        onClick={() => onAction('deposit', 'DEMO')}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#263244] bg-[#0F151E] py-2.5 text-[13px] font-semibold text-[#00C875] hover:bg-[#16202E] active:scale-[0.98]"
      >
        <ArrowDownToLine size={15} />
        Deposit
      </button>
    </div>
  );
}

// Tab 4 — clean dual-balance wallet with Quick Deposit / Quick Withdraw
// bottom sheets. Deposits/withdrawals act on the card's own account and log
// a transaction with the exact balanceAfter.
export default function WalletScreen() {
  const { accounts, accountType, transactions, deposit, withdraw } = useNzar();
  const [sheet, setSheet] = useState(null); // {mode:'deposit'|'withdraw', account}
  const [amount, setAmount] = useState('500');
  const [method, setMethod] = useState('UPI');
  const [showAll, setShowAll] = useState(false);

  const openSheet = (mode, account) => {
    setAmount('500');
    setMethod(mode === 'deposit' ? 'UPI' : 'Bank');
    setSheet({ mode, account });
  };

  const submit = () => {
    if (!sheet) return;
    const amt = Number(amount);
    if (sheet.mode === 'deposit') {
      if (deposit(sheet.account, amt, method)) setSheet(null);
    } else if (withdraw(sheet.account, amt, method)) {
      setSheet(null);
    }
  };

  const shown = showAll ? transactions : transactions.slice(0, 5);

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="shrink-0 border-b border-cardBorder px-4 pb-3 pt-4">
        <h1 className="text-[17px] font-extrabold tracking-tight text-t1">Wallet &amp; Funds</h1>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {/* card 1 — real account (premium metallic gold · Deposit + Withdraw) */}
        <RealBalanceCard
          balance={accounts.REAL.balance}
          isActive={accountType === 'REAL'}
          onAction={openSheet}
        />

        {/* card 2 — demo account (flat matte · virtual funds, Deposit only) */}
        <DemoBalanceCard
          balance={accounts.DEMO.balance}
          isActive={accountType === 'DEMO'}
          onAction={openSheet}
        />

        {/* recent transactions */}
        <div className="mt-5 flex items-center justify-between">
          <h2 className="text-[12px] font-bold uppercase tracking-wide text-t2">
            Recent Transactions
          </h2>
          {transactions.length > 5 && (
            <button
              onClick={() => setShowAll((v) => !v)}
              className="flex items-center gap-0.5 text-[11px] font-bold text-gold"
            >
              {showAll ? 'Show Less' : 'See All'} <ChevronRight size={12} />
            </button>
          )}
        </div>
        <div className="mt-2 overflow-hidden rounded-xl border border-cardBorder bg-card">
          {transactions.length === 0 && (
            <div className="px-4 py-8 text-center">
              <Banknote size={22} className="mx-auto text-t3" />
              <p className="mt-2 text-[12px] font-semibold text-t2">No transactions yet</p>
              <p className="mt-1 text-[10px] text-t3">
                Deposits, trades and payouts will appear here
              </p>
            </div>
          )}
          {shown.map((tx) => {
            const meta = TX_META[tx.type] || TX_META.TRADE;
            const amt = txAmount(tx);
            return (
              <div
                key={tx.id}
                className="flex items-center gap-3 border-b border-cardBorder/60 px-3 py-2.5 last:border-b-0"
              >
                <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${meta.cls}`}>
                  <meta.Icon size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-t1">{tx.title}</div>
                  <div className="tabular text-[9px] text-t3">
                    {dateDM(tx.at)} · {timeHM(tx.at)} · Bal {'\u20B9'}
                    {fmtINR(tx.balanceAfter != null ? tx.balanceAfter : 0)}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`tabular text-[12px] font-extrabold ${amt.cls}`}>{amt.text}</span>
                  <span className="rounded bg-bull/10 px-1.5 py-0.5 text-[8px] font-bold text-bull">
                    Success
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-center text-[9.5px] leading-relaxed text-t3">
          Simulated funds only — no real deposits, withdrawals or payouts.
        </p>
      </div>

      {/* quick deposit / quick withdraw sheet */}
      <Sheet
        open={!!sheet}
        onClose={() => setSheet(null)}
        title={sheet?.mode === 'deposit' ? 'Quick Deposit' : 'Quick Withdraw'}
      >
        {sheet && (
          <div className="anim-in">
            <div className="flex items-center justify-between">
              <span className="tabular text-[12px] font-semibold text-t2">
                {sheet.account === 'DEMO' ? 'Demo Account' : 'Real Account'} · Bal {'\u20B9'}
                {fmtINR(accounts[sheet.account].balance)}
              </span>
              <span className="rounded border border-cardBorder bg-elevated px-1.5 py-0.5 text-[9px] font-bold text-t3">
                {sheet.account === 'DEMO' ? 'DEMO' : 'REAL'}
              </span>
            </div>

            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))}
              inputMode="numeric"
              placeholder="Enter amount"
              className="tabular mt-3 w-full rounded-xl border border-cardBorder bg-elevated px-3 py-3 text-center text-[20px] font-extrabold text-t1 outline-none placeholder:font-normal placeholder:text-t3 focus:border-bull/50"
            />

            <div className="mt-3 flex gap-2">
              {PRESETS.map((v) => (
                <button
                  key={v}
                  onClick={() => setAmount(String(v))}
                  className={`tabular flex-1 rounded-lg border py-1.5 text-[11px] font-bold ${
                    Number(amount) === v
                      ? 'border-bull/60 bg-bull/10 text-bull'
                      : 'border-cardBorder bg-card text-t2'
                  }`}
                >
                  {'\u20B9'}
                  {v.toLocaleString('en-IN')}
                </button>
              ))}
            </div>

            <div className="mt-3 text-[10px] font-bold uppercase tracking-wide text-t3">Method</div>
            <div className="mt-1.5 flex gap-2">
              {(sheet.mode === 'deposit' ? DEP_METHODS : WD_METHODS).map((m) => (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-lg border py-2 text-[11px] font-bold ${
                    method === m
                      ? 'border-bull/60 bg-bull/10 text-bull'
                      : 'border-cardBorder bg-card text-t2'
                  }`}
                >
                  {m === 'UPI' ? (
                    <Smartphone size={12} />
                  ) : m === 'Bank' ? (
                    <Landmark size={12} />
                  ) : (
                    <Banknote size={12} />
                  )}
                  {m}
                  {method === m && <Check size={11} />}
                </button>
              ))}
            </div>

            <button
              onClick={submit}
              disabled={!Number(amount)}
              className="mt-4 w-full rounded-xl bg-bull py-3 text-[14px] font-extrabold text-[#04150D] disabled:opacity-40 active:scale-[0.98]"
            >
              {sheet.mode === 'deposit' ? 'Deposit Now' : 'Withdraw Now'}
            </button>
            <p className="mt-2 text-center text-[10px] text-t3">
              Demo app — funds are virtual and update instantly
            </p>
          </div>
        )}
      </Sheet>
    </div>
  );
}
