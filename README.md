# Nzar — Demo Flash Trading App

**Live demo:** https://vijaysingh3.github.io/nzar-demo-trading/

Nzar is a mobile-first **demo flash-trading simulator**. It streams a simulated live
price feed for gold (XAU/USD) and 8 crypto pairs, renders a fully interactive
candlestick chart, and lets you place short CALL/PUT "flash trades" with virtual
money — no real funds, no sign-up, everything stays in your browser.

> **Educational demo only.** Prices are simulated random-walk data, not real market
> prices. Nothing in this app is financial advice.

## Features

- **Flash Trade engine** — CALL/PUT positions of ₹10–₹500 with TP/SL auto-set at
  ±0.08% from entry. TP hit pays **+85% profit**, SL hit loses the invested amount,
  and **Instant Cashout** closes a running trade at its live P&L.
- **9 assets** — XAU/USD (gold) plus BTC, ETH, SOL, BNB, XRP, DOGE, ADA and AVAX
  (all 85% payout) on a simulated feed: 1 tick every 0.9 s, a new candle every 6 ticks.
- **Custom canvas candlestick chart** — drag to pan, pinch or scroll to zoom
  (15–90 visible candles), right-side price axis with live gold price tag, glowing
  entry marker for the active trade, and tap-to-toggle TP/SL dashed levels with an
  info card. A **LIVE** button snaps back to the newest candle.
- **Markets watchlist** — search, category chips (All / Crypto / Metals / Favorites),
  star favourites and live canvas sparklines.
- **Orders** — Active/Closed tabs, SL→TP progress bars, order details sheet with
  every field (entry, TP, SL, close price, credited amount, timestamps).
- **Demo wallet** — starts at ₹50,000 virtual. Deposits, withdrawals, payment-method
  cards and a full transaction history.
- **Profile** — win rate, net P&L, volume, best trade, and a one-tap
  **Reset Demo Data** with confirmation.
- **Persistence** — orders, wallet, transactions and favourites are stored in
  `localStorage`, so your session survives a refresh.

## Tech stack

React 18 · Vite 5 · Tailwind CSS 3 · lucide-react · HTML5 Canvas
(no chart library — the candlestick chart and sparklines are custom drawn)

## Run locally

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # production build in dist/
npm run preview   # serve the production build locally
```

## Deploy

The production build is published to **GitHub Pages** from the `gh-pages` branch
(`base: './'` in `vite.config.js` keeps asset URLs relative, so the build works
from the repo sub-path). `vercel.json` is also included if you ever want to host
it on Vercel instead.

## Project structure

```
├── index.html
├── vite.config.js
├── tailwind.config.js
└── src
    ├── App.jsx                  # phone frame + tab routing + toasts
    ├── main.jsx
    ├── index.css                # Tailwind + animations
    ├── data/marketDataSource.js # simulated live feed engine (swappable)
    ├── context/NzarContext.jsx  # state, localStorage, TP/SL engine, wallet
    ├── utils/format.js          # money/time helpers
    ├── components
    │   ├── FloatableCandleChart.jsx  # canvas chart: pan/zoom/overlays
    │   ├── ActiveOrderCard.jsx       # live P&L + progress + cashout
    │   ├── Sparkline.jsx             # canvas sparkline
    │   ├── BottomNav.jsx             # 5-tab navigation
    │   └── Sheet.jsx                 # bottom sheet wrapper
    └── screens
        ├── TradeScreen.jsx    # header, asset selector, chart, CALL/PUT
        ├── MarketsScreen.jsx  # search, categories, sparklines
        ├── OrdersScreen.jsx   # active/closed + order details
        ├── WalletScreen.jsx   # balance, deposit/withdraw, transactions
        └── ProfileScreen.jsx  # stats, about, reset
```

The whole app talks to the price feed only through `src/data/marketDataSource.js`,
so the simulator can later be swapped for a real feed (e.g. a Binance WebSocket
adapter) without touching any screen.

## License

[MIT](./LICENSE) © 2026 Vijay Singh
