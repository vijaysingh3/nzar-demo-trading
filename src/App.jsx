import React from 'react';
import { NzarProvider, useNzar } from './context/NzarContext.jsx';
import TradeScreen from './screens/TradeScreen.jsx';
import MarketsScreen from './screens/MarketsScreen.jsx';
import OrdersScreen from './screens/OrdersScreen.jsx';
import WalletScreen from './screens/WalletScreen.jsx';
import ProfileScreen from './screens/ProfileScreen.jsx';
import BottomNav from './components/BottomNav.jsx';

const TOAST_STYLES = {
  win: 'border-bull/40 bg-[#0B2318] text-bull',
  loss: 'border-bear/40 bg-[#2B0D14] text-bear',
  warn: 'border-gold/40 bg-[#2A2208] text-gold',
  info: 'border-cardBorder bg-elevated text-t1'
};

const SCREENS = {
  trade: TradeScreen,
  markets: MarketsScreen,
  orders: OrdersScreen,
  wallet: WalletScreen,
  profile: ProfileScreen
};

function Screen() {
  const { activeTab, toast } = useNzar();
  const Current = SCREENS[activeTab] || TradeScreen;
  return (
    <>
      <main className="relative min-h-0 flex-1">
        <Current />
      </main>
      {toast && (
        <div
          key={toast.id}
          className="pointer-events-none absolute left-1/2 top-3 z-50 -translate-x-1/2 fade-in"
        >
          <div
            className={`whitespace-nowrap rounded-xl border px-4 py-2 text-[12px] font-semibold shadow-lg ${
              TOAST_STYLES[toast.kind] || TOAST_STYLES.info
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <NzarProvider>
      <div className="flex h-[100dvh] w-full justify-center bg-[#05070B]">
        <div className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden border-x border-cardBorder bg-bg">
          <Screen />
          <BottomNav />
        </div>
      </div>
    </NzarProvider>
  );
}
