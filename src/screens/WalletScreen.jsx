import React, { useState } from 'react';
import {
  Banknote,
  Bitcoin,
  Check,
  CreditCard,
  Landmark,
  Minus,
  Plus,
  ShieldAlert,
  Smartphone,
  TrendingDown,
  Trophy,
  Zap
} from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';
import { dateDM, signed, timeHM } from '../utils/format.js';
import Sheet from '../components/Sheet.jsx';

const QUICK_DEPOSIT = [1000, 5000, 10000];

const METHODS = [
  { id: 'upi', label: 'UPI', desc: 'Instant · demo', Icon: Smartphone },
  { id: 'bank', label: 'Bank Transfer', desc: '1-2 days · demo', Icon: Landmark },
  { id: 'card', label: 'Debit / Credit Card', desc: 'Instant · demo', Icon: CreditCard },
  { id: 'crypto', label: 'Crypto (USDT)', desc: 'On-chain · demo', Icon: Bitcoin }
];

const TX_META = {
  DEPOSIT: { Icon: Banknote, cls: 'text-bull bg-bull/10' },
  WITHDRAW: { Icon: Banknote, cls: 'text-bear bg-bear/10' },
  TRADE: { Icon: Zap, cls: 'text-gold bg-gold/10' },
  TP_HIT: { Icon: Trophy, cls: 'text-bull bg-bull/10' },
  SL_HIT: { Icon: TrendingDown, cls: 'text-bear bg-bear/10' },
  CASHOUT: { Icon: Check, cls: 'text-gold bg-gold/10' }
};

export default function WalletScreen() {
  const { balance, transactions, deposit, withdraw } = useNzar();
  const [depOpen, setDepOpen] = useState(false);
  const [wdOpen, setWdOpen] = useState(false);
  const [depAmount, setDepAmount] = useState('');
  const [wdAmount, setWdAmount] = useState('');
  const [method, setMethod] = useState('upi');

  const doDeposit = () => {
    if (deposit(Number(depAmount))) {
      setDepOpen(false);
      setDepAmount('');
    }
  };

  const doWithdraw = () => {
    if (withdraw(Number(wdAmount))) {
      setWdOpen(false);
      setWdAmount('');
    }
  };

  return (
    <div className="absolute inset-0 flex flex-col">
      <header className="shrink-0 border-b border-cardBorder px-4 pb-3 pt-4">
        <h1 className="text-[17px] font-extrabold text-t1">Wallet</h1>
      </header>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        {/* balance card */}
        <div className="mt-3 rounded-2xl border border-gold/25 bg-elevated p-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-t2">Demo Balance</span>
            <span className="rounded border border-gold/40 bg-gold/10 px-1.5 py-0.5 text-[9px] font-extrabold text-gold">
              VIRTUAL
            </span>
          </div>
          <div className="tabular mt-1 text-[30px] font-extrabold text-t1">
            {'\u20B9'}
            {balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 flex items-center gap-1 text-[10px] text-t3">
            <ShieldAlert size={11} />
            Virtual money only — no real deposits or payouts
          </div>
          <div className="mt-3 flex gap-3">
            <button
              onClick={() => setDepOpen(true)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-bull py-2.5 text-[13px] font-extrabold text-[#04150D] active:scale-[0.98]"
            >
              <Plus size={15} />
              Deposit
            </button>
            <button
              onClick={() => setWdOpen(true)}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-cardBorder bg-card py-2.5 text-[13px] font-bold text-t1 active:scale-[0.98]"
            >
              <Minus size={15} />
              Withdraw
            </button>
          </div>
        </div>

        {/* payment methods */}
        <h2 className="mt-5 text-[12px] font-bold uppercase tracking-wide text-t2">
          Payment Methods
        </h2>
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          {METHODS.map(({ id, label, desc, Icon }) => (
            <button
              key={id}
              onClick={() => {
                setMethod(id);
                setDepOpen(true);
              }}
              className={`rounded-xl border p-3 text-left active:scale-[0.98] ${
                method === id ? 'border-gold/50 bg-gold/5' : 'border-cardBorder bg-card'
              }`}
            >
              <Icon size={17} className={method === id ? 'text-gold' : 'text-t2'} />
              <div className="mt-2 text-[12px] font-bold text-t1">{label}</div>
              <div className="text-[9px] text-t3">{desc}</div>
            </button>
          ))}
        </div>

        {/* transactions */}
        <h2 className="mt-5 text-[12px] font-bold uppercase tracking-wide text-t2">
          Transactions
        </h2>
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
          {transactions.map((tx) => {
            const meta = TX_META[tx.type] || TX_META.TRADE;
            return (
              <div
                key={tx.id}
                className="flex items-center gap-3 border-b border-cardBorder/60 px-3 py-2.5 last:border-b-0"
              >
                <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${meta.cls}`}>
                  <meta.Icon size={15} />
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[12px] font-semibold text-t1">{tx.note}</div>
                  <div className="text-[9px] text-t3">
                    {dateDM(tx.at)} · {timeHM(tx.at)} · Bal {'\u20B9'}
                    {Math.max(0, tx.balanceAfter != null ? tx.balanceAfter : 0).toLocaleString('en-IN')}
                  </div>
                </div>
                <div
                  className={`tabular ml-auto text-[12px] font-extrabold ${
                    tx.amount >= 0 ? 'text-bull' : 'text-bear'
                  }`}
                >
                  {signed(tx.amount)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* deposit sheet */}
      <Sheet open={depOpen} onClose={() => setDepOpen(false)} title="Deposit Demo Funds">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {QUICK_DEPOSIT.map((v) => (
            <button
              key={v}
              onClick={() => setDepAmount(String(v))}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                Number(depAmount) === v
                  ? 'border-gold/60 bg-gold/10 text-gold'
                  : 'border-cardBorder bg-card text-t2'
              }`}
            >
              {'\u20B9'}
              {v.toLocaleString('en-IN')}
            </button>
          ))}
        </div>
        <input
          value={depAmount}
          onChange={(e) => setDepAmount(e.target.value.replace(/[^0-9]/g, ''))}
          inputMode="numeric"
          placeholder="Enter amount"
          className="tabular mt-3 w-full rounded-xl border border-cardBorder bg-elevated px-3 py-3 text-[15px] font-bold text-t1 outline-none placeholder:font-normal placeholder:text-t3 focus:border-gold/50"
        />
        <div className="mt-3 space-y-1.5">
          {METHODS.map(({ id, label, desc, Icon }) => (
            <button
              key={id}
              onClick={() => setMethod(id)}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left ${
                method === id ? 'border-gold/60 bg-gold/5' : 'border-cardBorder bg-card'
              }`}
            >
              <Icon size={16} className={method === id ? 'text-gold' : 'text-t2'} />
              <div>
                <div className="text-[12px] font-bold text-t1">{label}</div>
                <div className="text-[9px] text-t3">{desc}</div>
              </div>
              {method === id && <Check size={15} className="ml-auto text-gold" />}
            </button>
          ))}
        </div>
        <button
          onClick={doDeposit}
          disabled={!Number(depAmount)}
          className="mt-4 w-full rounded-xl bg-gold py-3 text-[14px] font-extrabold text-[#0B0F14] disabled:opacity-40 active:scale-[0.98]"
        >
          Add Demo Funds
        </button>
        <p className="mt-2 text-center text-[10px] text-t3">
          Demo app — funds are virtual and instantly credited
        </p>
      </Sheet>

      {/* withdraw sheet */}
      <Sheet open={wdOpen} onClose={() => setWdOpen(false)} title="Withdraw (Demo)">
        <input
          value={wdAmount}
          onChange={(e) => setWdAmount(e.target.value.replace(/[^0-9]/g, ''))}
          inputMode="numeric"
          placeholder="Enter amount"
          className="tabular w-full rounded-xl border border-cardBorder bg-elevated px-3 py-3 text-[15px] font-bold text-t1 outline-none placeholder:font-normal placeholder:text-t3 focus:border-gold/50"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[10px] text-t3">
            Available {'\u20B9'}
            {balance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <button
            onClick={() => setWdAmount(String(Math.floor(balance)))}
            className="rounded-lg border border-cardBorder bg-card px-2.5 py-1 text-[10px] font-bold text-gold"
          >
            MAX
          </button>
        </div>
        <button
          onClick={doWithdraw}
          disabled={!Number(wdAmount)}
          className="mt-4 w-full rounded-xl border border-cardBorder bg-card py-3 text-[14px] font-bold text-t1 disabled:opacity-40 active:scale-[0.98]"
        >
          Withdraw Demo Funds
        </button>
        <p className="mt-2 text-center text-[10px] text-t3">
          Demo app — nothing leaves the app, balance is simply reduced
        </p>
      </Sheet>
    </div>
  );
}
