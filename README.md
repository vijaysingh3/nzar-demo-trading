# Nzar — Demo Flash Trading App

**Live demo:** https://vijaysingh3.github.io/nzar-demo-trading/

Nzar is a mobile-first **demo flash-trading simulator**. It streams live
XAU/USD (gold) and BTC/USD prices from the FCS WebSocket feed and live Binance
Spot market data for 7 crypto pairs, renders a fully interactive candlestick
chart, and lets you place short CALL/PUT "flash trades" with virtual money — no
real funds, no sign-up, everything stays in your browser.

> **Educational demo only.** Gold and BTC/USD prices come from the FCS public
> feed (gold falls back to a simulated random walk if FCS is offline). Other
> crypto prices come from Binance's public market feed. Nothing in this app is
> financial advice.

## Features

- **Flash Trade engine** — CALL/PUT positions of ₹10–₹500 with TP/SL auto-set at
  ±0.08% from entry. Trades close **only on Auto TP (+85% profit)** or
  **Auto SL (−100%)** — no manual cashout, no time limit.
- **Dual accounts** — a fully independent Demo account (₹50,000) and Real account
  (₹4,250 — also simulated), switchable instantly from the Trade screen, with
  separate orders, stats and transaction ledgers per account.
- **9 assets** — XAU/USD (gold) and BTC/USD on the **live FCS WebSocket** feed
  (free demo key; gold falls back to the simulated 0.9 s walk only when FCS is
  offline), plus ETH, SOL, BNB, XRP, DOGE, ADA and AVAX on **live Binance Spot**
  data (REST history + WebSocket stream), all with 85% payout. Binance crypto
  stays frozen at the last real price when offline — no fake fallback.
- **Custom canvas candlestick chart** — drag to pan, pinch or scroll to zoom
  (15–90 visible candles), right-side price axis with live gold price tag, dashed
  H/V grid with a bottom HH:mm time axis, one glowing entry dot per active trade
  (the newest trade auto-opens its TP/SL lines), dot-specific tap hit-testing and a
  floating info card. A **LIVE** button snaps back to the newest candle.
- **Markets watchlist** — search with a clear button, category pills
  (All / Gold / Crypto), mode sub-tabs, distinct coloured coin badges, star
  favourites and live canvas sparklines.
- **Orders** — • Active / Closed History tabs filtered by the active account,
  animated SL→TP progress bars with live % markers, Entry / Target TP / SL
  readouts, Auto TP & SL status pills and an order details bottom sheet.
- **Wallet** — dual balance cards with **Quick Deposit / Quick Withdraw** bottom
  sheets and a full transaction history with an accurate `balanceAfter` per row.
- **Profile** — user card with 3-column dynamic stats (Total Trades, Win Rate,
  Trader Rank), a menu (Account & Security, KYC, Analytics, Support…) and a
  one-tap **Reset Demo Data** with confirmation.
- **Persistence** — both accounts, orders, transactions and favourites are stored
  in `localStorage` (`nzar_demo_v2`), so your session survives a refresh.

## Tech stack

React 18 · Vite 5 · Tailwind CSS 3 · lucide-react · HTML5 Canvas
(no chart library — the candlestick chart and sparklines are custom drawn)
· FCS WebSocket (gold + BTC/USD) · Binance public market data (crypto)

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
    ├── data/marketDataSource.js # live feed: FCS gold/BTC + Binance crypto
    ├── context/NzarContext.jsx  # dual accounts, localStorage, auto TP/SL engine
    ├── utils/format.js          # money/time helpers
    ├── components
    │   ├── FloatableCandleChart.jsx  # canvas chart: pan/zoom/dots/TP-SL
    │   ├── Sparkline.jsx             # canvas sparkline
    │   ├── BottomNav.jsx             # 5-tab navigation
    │   └── Sheet.jsx                 # bottom sheet wrapper
    └── screens
        ├── TradeScreen.jsx    # zero-scroll trade screen (chart + CALL/PUT)
        ├── MarketsScreen.jsx  # search, categories, badges, sparklines
        ├── OrdersScreen.jsx   # active/closed + order details
        ├── WalletScreen.jsx   # dual balances, quick sheets, transactions
        └── ProfileScreen.jsx  # user card, stats, menu, reset
```

The whole app talks to the price feed only through `src/data/marketDataSource.js`.
Gold (XAU/USD) and BTC/USD use the FCS WebSocket feed (free public demo key;
the key from the API test file was rejected, so the demo key is used). Gold
switches to the local simulator only when FCS is offline. The other 7 crypto
pairs use live Binance Spot data (public, keyless endpoints). Screens never
touch the feed directly, so the source can be swapped without changing any
screen.

## License

[MIT](./LICENSE) © 2026 Vijay Singh
