import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Banknote,
  Check,
  ChevronRight,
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

// ---- dual balance card ----------------------------------------------------
// allowWithdraw is true ONLY for the Real account — virtual demo funds can
// never be withdrawn, so the Demo card has a single Deposit button.
function BalanceCard({ title, accountKey, balance, isActive, allowWithdraw = false, onAction }) {
  return (
    <div
      className={`mt-3 rounded-2xl border p-4 ${
        isActive ? 'border-gold/40 bg-elevated' : 'border-cardBorder bg-card'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-[12px] font-semibold text-t2">{title}</span>
        {isActive && (
          <span className="rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[8px] font-extrabold text-gold">
            ACTIVE
          </span>
        )}
      </div>
      <div className="tabular mt-1 text-[26px] font-extrabold leading-tight text-t1">
        {'\u20B9'}
        {fmtINR(balance)}
      </div>
      <div className="mt-3 flex gap-3">
        <button
          onClick={() => onAction('deposit', accountKey)}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-bull py-2.5 text-[13px] font-extrabold text-[#04150D] active:scale-[0.98]"
        >
          <ArrowDownToLine size={15} />
          Deposit
        </button>
        {allowWithdraw && (
          <button
            onClick={() => onAction('withdraw', accountKey)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-cardBorder bg-card py-2.5 text-[13px] font-bold text-t1 active:scale-[0.98]"
          >
            <ArrowUpFromLine size={15} />
            Withdraw
          </button>
        )}
      </div>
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
        {/* card 1 — real account (Deposit + Withdraw) */}
        <BalanceCard
          title="Real Account Balance"
          accountKey="REAL"
          balance={accounts.REAL.balance}
          isActive={accountType === 'REAL'}
          allowWithdraw
          onAction={openSheet}
        />

        {/* card 2 — demo account (virtual funds — Deposit only) */}
        <BalanceCard
          title="Demo Account Balance"
          accountKey="DEMO"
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
