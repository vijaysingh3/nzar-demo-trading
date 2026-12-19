import React from 'react';
import { Activity, ClipboardList, User, Wallet, Zap } from 'lucide-react';
import { useNzar } from '../context/NzarContext.jsx';

const TABS = [
  { id: 'trade', label: 'Trade', Icon: Zap },
  { id: 'markets', label: 'Markets', Icon: Activity },
  { id: 'orders', label: 'Orders', Icon: ClipboardList },
  { id: 'wallet', label: 'Wallet', Icon: Wallet },
  { id: 'profile', label: 'Profile', Icon: User }
];

export default function BottomNav() {
  const { activeTab, setActiveTab, orders } = useNzar();
  const activeCount = orders.filter((o) => o.status === 'ACTIVE').length;

  return (
    <nav className="flex h-[62px] shrink-0 items-center justify-around border-t border-cardBorder bg-nav">
      {TABS.map(({ id, label, Icon }) => {
        const on = activeTab === id;
        return (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className="relative flex w-[68px] flex-col items-center gap-1 pt-1.5"
          >
            <Icon size={20} className={on ? 'text-gold' : 'text-t3'} />
            <span className={`text-[9.5px] font-semibold ${on ? 'text-gold' : 'text-t3'}`}>
              {label}
            </span>
            {id === 'orders' && activeCount > 0 && (
              <span className="absolute right-2 top-0 grid h-[16px] min-w-[16px] place-items-center rounded-full bg-gold px-1 text-[9px] font-extrabold text-[#0B0F14]">
                {activeCount}
              </span>
            )}
            {on && <span className="absolute -top-px h-[2px] w-7 rounded-full bg-gold" />}
          </button>
        );
      })}
    </nav>
  );
}
