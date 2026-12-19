import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  DEFAULT_TF,
  PAYOUT,
  TIMEFRAMES,
  fmt,
  getSnapshot,
  isCryptoSymbol,
  setActiveStream,
  subscribe
} from '../data/marketDataSource.js';
import { livePnl, TP_PCT } from '../context/NzarContext.jsx';

const GUTTER = 68; // right price-axis gutter in px
const AXIS_H = 20; // bottom time-axis height in px
const PAD_L = 12; // left inset so the first timestamp never clips
const PAD_T = 18; // top inset so the topmost price label never clips
const DOT_HIT_R = 28; // tap hit-test radius around an entry dot

const UP = '#00C875';
const DOWN = '#FF3B5C';
const GOLD = '#F5B700';
const MUTED = '#6B7280';

// Real-time TP/SL preview line styles — translucent, so they stay visually
// distinct from the bright/solid TP/SL lines of a selected active order.
const TP_LINE = 'rgba(0, 200, 117, 0.40)';
const TP_FILL = 'rgba(0, 200, 117, 0.18)';
const TP_TEXT = 'rgba(0, 200, 117, 0.90)';
const SL_LINE = 'rgba(255, 59, 92, 0.40)';
const SL_FILL = 'rgba(255, 59, 92, 0.18)';
const SL_TEXT = 'rgba(255, 59, 92, 0.90)';

// viewport moved away from the auto-fit default → show the "Live ▸" button
const isOffView = (v) => v.panX !== 0 || Math.abs(v.panY) > 1e-9 || v.zoomY !== 1;

const pad2 = (n) => String(n).padStart(2, '0');

// Bottom-axis clock for the active timeframe: candles carry wall-clock
// bucket-start timestamps — HH:mm:ss on the second timeframes, HH:mm on 1M/5M.
function fmtClock(ms, withSecs) {
  const d = new Date(ms);
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return withSecs ? `${hm}:${pad2(d.getSeconds())}` : hm;
}

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Solid dashed level + pill for a SELECTED order's TP/SL (bright, on top).
function drawLevel(ctx, x0, x1, yv, color, txt, pillDy = 0) {
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x0, yv);
  ctx.lineTo(x1, yv);
  ctx.stroke();
  ctx.setLineDash([]);
  const w = ctx.measureText(txt).width + 12;
  ctx.fillStyle = color;
  rrect(ctx, x0 + 4, yv - 8 + pillDy, w, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#0B0F14';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, x0 + 10, yv + 0.5 + pillDy);
}

// Translucent dashed level + translucent pill for the live TP/SL preview.
function drawPreviewLevel(ctx, x0, x1, yv, lineCol, fillCol, textCol, txt, pillDy = 0) {
  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = lineCol;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x0, yv);
  ctx.lineTo(x1, yv);
  ctx.stroke();
  ctx.setLineDash([]);
  const w = ctx.measureText(txt).width + 12;
  ctx.fillStyle = fillCol;
  rrect(ctx, x0 + 4, yv - 8 + pillDy, w, 16, 4);
  ctx.fill();
  ctx.fillStyle = textCol;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, x0 + 10, yv + 0.5 + pillDy);
}

// True 2D free-floating canvas candlestick chart.
//  - compact timeframe selector (1S / 5S / 1M / 5M) at the top-left; candles
//    come from the market engine bucketed by wall-clock time per timeframe,
//    so switching is instant and never resets live price or active trades
//  - viewport state: panX (candle offset, history + future right margin),
//    panY (vertical price offset in price units), visibleCandles (15–90,
//    horizontal zoom) and zoomY (vertical scale 0.4–3.0)
//  - single-pointer drag pans freely in BOTH axes (up/down/left/right and
//    diagonally); pinch / mouse-wheel zooms horizontally; dragging the
//    right price-axis gutter stretches/compresses the vertical scale (zoomY)
//  - a compact "Live ▸" button appears whenever panX/panY/zoomY leave the
//    auto-fit default and resets them all in one tap
//  - real-time translucent TP/SL preview lines follow the live price on
//    every tick (even with no active order), using the same TP_PCT offset
//    as the Flash Trade engine
//  - one clean glowing circular entry dot per active trade (no text tags);
//    tapping a dot toggles its solid TP/SL levels + compact info card,
//    tapping empty chart space hides them
//  - the 1S timeframe renders as a sleek continuous area line chart
//    (silver-blue line + vertical gradient fill) instead of candlesticks
//  - a pulsing white live-price beat dot rides the gold dashed live price
//    line on EVERY timeframe (rAF heartbeat loop, ~1.4s per beat)
export default function FloatableCandleChart({ symbolId, orders = [], autoSelectId = null }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const viewRef = useRef({ panX: 0, panY: 0, visibleCandles: 32, zoomY: 1 });
  const scaleRef = useRef({ yMin: 0, yMax: 1, plotH: 1, cw: 8 }); // last drawn scale
  const dragRef = useRef(null);
  const pinchRef = useRef(null);
  const rafRef = useRef(0);
  const pointersRef = useRef(new Map());
  const sizeRef = useRef({ w: 0, h: 0 });
  const symbolIdRef = useRef(symbolId);
  const ordersRef = useRef(orders);
  const selectedIdRef = useRef(null);
  const dotsRef = useRef([]); // {id,x,y} per active order, filled during draw
  const selDotRef = useRef(null); // canvas coords of the selected dot
  const phaseRef = useRef(0); // beat-dot heartbeat phase 0..1 (~1.4s cycle)

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [isOff, setIsOff] = useState(false); // show "Live ▸" reset button
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [tfKey, setTfKey] = useState(DEFAULT_TF); // active timeframe ('5S')
  const [, setFrame] = useState(0); // forces overlay text refresh on each tick

  const tfRef = useRef(tfKey);
  symbolIdRef.current = symbolId;
  ordersRef.current = orders;
  sizeRef.current = size;
  selectedIdRef.current = selectedOrderId;
  tfRef.current = tfKey;

  // A freshly placed trade auto-opens its TP/SL levels immediately.
  useEffect(() => {
    if (autoSelectId) setSelectedOrderId(autoSelectId);
  }, [autoSelectId]);

  // Switching symbol hides the previous selection.
  useEffect(() => {
    setSelectedOrderId(null);
  }, [symbolId]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const { w: W, h: H } = sizeRef.current;
    if (!canvas || W < 40 || H < 60) return;
    const dpr = window.devicePixelRatio || 1;
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const snap = getSnapshot(symbolIdRef.current, tfRef.current);
    const tf = TIMEFRAMES[tfRef.current] || TIMEFRAMES[DEFAULT_TF];
    const tfMs = tf.ms;
    const candles = snap.candles;
    // crypto with no real data yet (loading / offline) → nothing to draw
    if (candles.length < 2 || snap.price == null) return;
    const lastIdx = candles.length - 1;
    const firstT = candles[0].t;
    const lastT = candles[lastIdx].t;

    // ---- 2D viewport in candle-INDEX space: right edge = newest index +
    // panX (panX > 0 → panned left into the future right margin,
    // panX < 0 → back in history) — index space keeps candle spacing uniform
    // across timeframes even when wall-clock buckets have gaps
    const view = viewRef.current;
    view.visibleCandles = Math.min(90, Math.max(15, Math.round(view.visibleCandles)));
    const endI = lastIdx + view.panX;
    const endIdx = Math.max(0, Math.min(lastIdx, Math.round(endI)));
    const startIdx = Math.max(0, endIdx - view.visibleCandles + 1);
    const visible = candles.slice(startIdx, endIdx + 1);
    if (!visible.length) return;

    const ords = ordersRef.current || [];
    const sel = ords.find((o) => o.id === selectedIdRef.current) || null;

    // ---- real-time TP/SL preview around the LIVE price (Flash Trade offset)
    const livePrice = snap.price;
    const liveTp = livePrice * (1 + TP_PCT);
    const liveSl = livePrice * (1 - TP_PCT);

    // ---- Y scale: visible candles + every active order's tp/sl/entry.
    // In auto-fit vertical mode (panY === 0) the live preview levels are
    // always included so both lines stay visible on screen.
    let minP = Infinity;
    let maxP = -Infinity;
    visible.forEach((c) => {
      if (c.l < minP) minP = c.l;
      if (c.h > maxP) maxP = c.h;
    });
    ords.forEach((o) => {
      [o.tp, o.sl, o.entry].forEach((p) => {
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      });
    });
    if (Math.abs(view.panY) < 1e-9) {
      [liveTp, liveSl].forEach((p) => {
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      });
    }
    if (!isFinite(minP) || !isFinite(maxP)) return;
    const span = maxP - minP || maxP * 0.001;
    const autoCenter = (maxP + minP) / 2;
    const half = (span / 2) * 1.12 / view.zoomY; // 12% padding, vertical zoom
    const yMin = autoCenter + view.panY - half;
    const yMax = autoCenter + view.panY + half;

    const plotW = W - GUTTER;
    const plotH = H - AXIS_H;
    const yOf = (p) => PAD_T + (1 - (p - yMin) / (yMax - yMin)) * (plotH - PAD_T);
    const cw = (plotW - PAD_L) / view.visibleCandles;
    const xOf = (i) => plotW - (endI - i) * cw - cw / 2;
    scaleRef.current = { yMin, yMax, plotH, cw };
    const dec = snap.sym.decimals;
    const fmtP = (p) => fmt(p, dec);

    // ---- horizontal major/minor dashed grid + right price labels
    ctx.font = '10px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const gy = Math.round(PAD_T + ((plotH - PAD_T) / 4) * i) + 0.5;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(31,41,55,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(PAD_L, gy);
      ctx.lineTo(plotW, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = MUTED;
      ctx.textAlign = 'left';
      ctx.fillText(
        fmtP(yMax - ((gy - PAD_T) / (plotH - PAD_T)) * (yMax - yMin)),
        plotW + 6,
        gy
      );
      if (i < 4) {
        const my = Math.round(gy + (plotH - PAD_T) / 8) + 0.5;
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(31,41,55,0.25)';
        ctx.beginPath();
        ctx.moveTo(PAD_L, my);
        ctx.lineTo(plotW, my);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // ---- vertical dashed time grid + bottom clock labels
    // (HH:mm:ss on 1S/5S, HH:mm on 1M/5M; future-margin buckets extrapolate)
    const stepN = Math.max(1, Math.round(view.visibleCandles / 5));
    ctx.textAlign = 'center';
    for (
      let i = Math.ceil((endI - view.visibleCandles + 1) / stepN) * stepN;
      i <= endI;
      i += stepN
    ) {
      const gx = Math.round(xOf(i)) + 0.5;
      if (gx < PAD_L + 8 || gx > plotW - 4) continue;
      const t =
        i > lastIdx
          ? lastT + (i - lastIdx) * tfMs
          : i < 0
            ? firstT + i * tfMs
            : candles[i].t;
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(31,41,55,0.40)';
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = MUTED;
      ctx.fillText(fmtClock(t, tf.secs), gx, plotH + AXIS_H / 2);
    }
    ctx.strokeStyle = 'rgba(31,41,55,0.6)';
    ctx.beginPath();
    ctx.moveTo(PAD_L, plotH + 0.5);
    ctx.lineTo(plotW, plotH + 0.5);
    ctx.stroke();

    // ---- price series: 1S → sleek continuous area line chart (no
    // candlesticks); 5S / 1M / 5M → classic bullish/bearish candlesticks
    if (tfRef.current === '1S') {
      const pts = [];
      for (let i = startIdx; i <= endIdx; i++) {
        pts.push([xOf(i), yOf(candles[i].c)]);
      }
      if (pts.length >= 2) {
        // area fill: vertical gradient starting right under the line and
        // fading cleanly to transparent at the bottom of the plot area
        let topY = Infinity;
        pts.forEach(([, py]) => {
          if (py < topY) topY = py;
        });
        const grad = ctx.createLinearGradient(0, topY, 0, plotH);
        grad.addColorStop(0, 'rgba(100, 149, 237, 0.28)');
        grad.addColorStop(1, 'rgba(11, 15, 20, 0.0)');
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.lineTo(pts[pts.length - 1][0], plotH);
        ctx.lineTo(pts[0][0], plotH);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();
        // crisp light silver-blue line across the visible closes
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.strokeStyle = 'rgba(186, 214, 247, 0.92)';
        ctx.lineWidth = 1.8;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    } else {
      const bw = Math.max(1.5, cw * 0.62);
      visible.forEach((c, vi) => {
        const cx = xOf(startIdx + vi);
        const col = c.c >= c.o ? UP : DOWN;
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, yOf(c.h));
        ctx.lineTo(cx, yOf(c.l));
        ctx.stroke();
        const yo = yOf(c.o);
        const yc = yOf(c.c);
        ctx.fillRect(cx - bw / 2, Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo)));
      });
    }

    // ---- real-time translucent TP/SL preview lines (move with live price)
    const tpPY = yOf(liveTp);
    const slPY = yOf(liveSl);
    const pvPct = Math.round(PAYOUT * 100);
    const pvNear = Math.abs(tpPY - slPY) < 20;
    ctx.font = 'bold 10px Inter, system-ui, sans-serif';
    drawPreviewLevel(
      ctx,
      PAD_L,
      plotW,
      tpPY,
      TP_LINE,
      TP_FILL,
      TP_TEXT,
      `TP +${pvPct}% \u00B7 ${fmtP(liveTp)}`
    );
    drawPreviewLevel(
      ctx,
      PAD_L,
      plotW,
      slPY,
      SL_LINE,
      SL_FILL,
      SL_TEXT,
      `SL -100% \u00B7 ${fmtP(liveSl)}`,
      pvNear ? 12 : 0
    );

    // ---- current price dashed line + gold price tag in the gutter
    const yCur = yOf(livePrice);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(245,183,0,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_L, yCur);
    ctx.lineTo(plotW, yCur);
    ctx.stroke();
    ctx.setLineDash([]);
    const tagTxt = fmtP(livePrice);
    const tw = Math.min(ctx.measureText(tagTxt).width + 12, GUTTER - 4);
    ctx.fillStyle = GOLD;
    rrect(ctx, plotW + 2, yCur - 9, tw, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#0B0F14';
    ctx.textAlign = 'left';
    ctx.fillText(tagTxt, plotW + 8, yCur + 0.5);

    // ---- pulsing live-price beat dot at the live candle's center x,
    // horizontally aligned with the gold dashed live price line (in 1S it
    // sits at the live right tip of the area line). Drawn before the
    // entry dots so active trades always stay on top of it, and never
    // included in dotsRef hit-testing.
    {
      const bx = xOf(lastIdx);
      if (bx >= PAD_L && bx <= plotW) {
        const bp = phaseRef.current; // 0..1, one heartbeat every ~1.4s
        // expanding outer pulse ring: radius 5→14px, alpha 0.45→0
        ctx.beginPath();
        ctx.arc(bx, yCur, 5 + 9 * bp, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.45 * (1 - bp)).toFixed(4)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        // soft static glow halo
        ctx.beginPath();
        ctx.arc(bx, yCur, 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(219, 234, 254, 0.25)';
        ctx.fill();
        // bright solid core with a subtle glow
        ctx.save();
        ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
        ctx.shadowBlur = 6;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(bx, yCur, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // ---- one clean glowing circular entry dot per active trade (no tags)
    dotsRef.current = [];
    selDotRef.current = null;
    ords.forEach((o) => {
      const ey = yOf(o.entry);
      // entry timestamp → this timeframe's candle bucket
      const bucket = Math.floor(o.openT / tfMs) * tfMs;
      let oIdx = -1;
      for (let i = lastIdx; i >= 0; i--) {
        if (candles[i].t === bucket) {
          oIdx = i;
          break;
        }
        if (candles[i].t < bucket) break; // buckets are time-ordered
      }
      let cx = oIdx >= 0 ? xOf(oIdx) : -1;
      // trade older than the visible window / unknown bucket → pin gracefully
      if (cx < PAD_L) cx = PAD_L + 6;
      const col = o.dir === 'CALL' ? UP : DOWN;
      const isSel = !!sel && sel.id === o.id;

      // dashed entry line from the dot to the newest candle
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(Math.max(PAD_L, cx), ey);
      ctx.lineTo(plotW, ey);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      // glow dot (bigger + stronger glow when selected)
      ctx.save();
      ctx.shadowColor = col;
      ctx.shadowBlur = isSel ? 16 : 10;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, ey, isSel ? 5.5 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#0B0F14';
      ctx.beginPath();
      ctx.arc(cx, ey, isSel ? 2.2 : 1.8, 0, Math.PI * 2);
      ctx.fill();

      dotsRef.current.push({ id: o.id, x: cx, y: ey });
      if (isSel) selDotRef.current = { x: cx, y: ey };
    });

    // ---- solid dashed TP/SL levels + pills for the selected order
    if (sel) {
      const tpY = yOf(sel.tp);
      const slY = yOf(sel.sl);
      const pct = Math.round(PAYOUT * 100);
      const near = Math.abs(tpY - slY) < 20;
      drawLevel(ctx, PAD_L, plotW, tpY, UP, `\u25B2 TP +${pct}% @ ${fmtP(sel.tp)}`);
      drawLevel(ctx, PAD_L, plotW, slY, DOWN, `\u25BC SL -100% @ ${fmtP(sel.sl)}`, near ? 12 : 0);
    }
  }, []);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      draw();
    });
  }, [draw]);

  // subscribe to the market engine — redraw + refresh overlays every tick
  useEffect(() => {
    const unsub = subscribe(() => {
      scheduleDraw();
      setFrame((f) => (f + 1) % 1000000);
    });
    return unsub;
  }, [scheduleDraw]);

  // redraw when anything reactive changes
  useEffect(() => {
    scheduleDraw();
  }, [size, symbolId, orders, selectedOrderId, tfKey, scheduleDraw]);

  // live beat dot heartbeat — smooth rAF pulse loop (~1.4s per beat) that
  // redraws every frame; cancelled on unmount and auto-paused by the
  // browser while the tab is hidden. The phase advances ONLY while the
  // feed is live, so a frozen offline crypto chart keeps its beat dot
  // cleanly paused on the last real candle (gold always pulses).
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      if (getSnapshot(symbolIdRef.current, tfRef.current).isLive) {
        phaseRef.current = (phaseRef.current + (now - last) / 1400) % 1;
      }
      last = now;
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [draw]);

  // keep the canvas sized to its wrapper
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // mouse-wheel zoom (desktop) — needs a non-passive native listener
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e) => {
      e.preventDefault();
      const step = e.deltaY > 0 ? 3 : -3;
      viewRef.current.visibleCandles = Math.min(
        90,
        Math.max(15, viewRef.current.visibleCandles + step)
      );
      scheduleDraw();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [scheduleDraw]);

  // keep panX within [oldest history, future right margin]
  const clampPan = () => {
    const view = viewRef.current;
    const cs = getSnapshot(symbolIdRef.current, tfRef.current).candles;
    if (!cs.length) return;
    const lastIdx = cs.length - 1;
    const futureMax = Math.round(view.visibleCandles * 0.8);
    const end = Math.min(lastIdx + futureMax, Math.max(4, lastIdx + view.panX));
    view.panX = end - lastIdx;
  };

  const snapToLive = () => {
    const view = viewRef.current;
    view.panX = 0;
    view.panY = 0;
    view.zoomY = 1;
    setIsOff(false);
    scheduleDraw();
  };

  // switch timeframe — the engine already aggregates every timeframe live,
  // so this only swaps the series; the viewport keeps its position
  const selectTf = (tf) => {
    if (tf === tfRef.current) return;
    tfRef.current = tf;
    setTfKey(tf);
    scheduleDraw();
  };

  // sync the active chart stream — crypto gets a dynamic @aggTrade feed on
  // the shared Binance socket; gold needs no stream (local SIM ticks)
  useEffect(() => {
    setActiveStream(symbolId, tfKey);
  }, [symbolId, tfKey]);

  const onPointerDown = (e) => {
    try {
      canvasRef.current.setPointerCapture(e.pointerId);
    } catch {
      // synthetic / unsupported pointer — dragging still works via events
    }
    const pt = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    pointersRef.current.set(e.pointerId, pt);
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = {
        dist: Math.max(20, Math.abs(a.x - b.x)),
        count: viewRef.current.visibleCandles
      };
    }
    // pointer starting inside the right price-axis gutter → zoomY stretch
    dragRef.current = {
      x: pt.x,
      y: pt.y,
      moved: 0,
      gutter: pt.x > sizeRef.current.w - GUTTER
    };
  };

  const onPointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    const pt = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    const prev = pointersRef.current.get(e.pointerId);
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    pointersRef.current.set(e.pointerId, pt);

    if (pointersRef.current.size === 2 && pinchRef.current) {
      // pinch → horizontal zoom (visibleCandles)
      const [a, b] = [...pointersRef.current.values()];
      const dist = Math.max(20, Math.abs(a.x - b.x));
      const ratio = dist / pinchRef.current.dist;
      viewRef.current.visibleCandles = Math.round(
        Math.min(90, Math.max(15, pinchRef.current.count / ratio))
      );
      scheduleDraw();
      return;
    }

    if (pointersRef.current.size === 1 && dragRef.current) {
      const drag = dragRef.current;
      drag.x = pt.x;
      drag.y = pt.y;
      drag.moved += Math.abs(dx) + Math.abs(dy);

      if (drag.gutter) {
        // vertical drag on the price axis → stretch/compress candle height
        viewRef.current.zoomY = Math.min(
          3,
          Math.max(0.4, viewRef.current.zoomY * (1 + dy / 250))
        );
      } else {
        // free 2D pan: left/right across history + future margin AND
        // up/down in price (dy → price units via visiblePriceRange/plotH)
        const view = viewRef.current;
        const { yMin, yMax, plotH, cw } = scaleRef.current;
        view.panX -= dx / cw;
        if (plotH > 0) view.panY += dy * ((yMax - yMin) / plotH);
        clampPan();
      }
      setIsOff(isOffView(viewRef.current));
      scheduleDraw();
    }
  };

  const onPointerUp = (e) => {
    const wasMulti = pointersRef.current.size >= 2;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    // tap (not drag, not part of a pinch) — dot-specific hit-testing
    if (!wasMulti && dragRef.current && dragRef.current.moved < 6) {
      const pt = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
      let hit = null;
      for (const d of dotsRef.current) {
        if (Math.hypot(d.x - pt.x, d.y - pt.y) <= DOT_HIT_R) {
          hit = d;
          break;
        }
      }
      // tapping a dot toggles its TP/SL lines + info card;
      // tapping empty chart space hides them
      setSelectedOrderId((prev) => (hit ? (prev === hit.id ? null : hit.id) : null));
    }

    // a pointer left a pinch — re-anchor the remaining one so the view
    // does not jump, and make sure it cannot fire a tap
    if (pointersRef.current.size === 1 && dragRef.current) {
      const [rp] = [...pointersRef.current.values()];
      dragRef.current = { x: rp.x, y: rp.y, moved: 99, gutter: false };
    }
    if (pointersRef.current.size === 0) dragRef.current = null;
  };

  const snapNow = getSnapshot(symbolId, tfKey);
  const sel = (orders || []).find((o) => o.id === selectedOrderId) || null;
  // offline crypto → fall back to entry so the floating card never shows NaN
  const pnl = sel ? livePnl(sel, snapNow.price != null ? snapNow.price : sel.entry) : 0;

  // position the floating info card near the selected dot
  const cardW = 156;
  let cardLeft = 8;
  let cardTop = 8;
  if (sel && selDotRef.current) {
    const d = selDotRef.current;
    const { w: W, h: H } = sizeRef.current;
    const flip = d.x + 14 + cardW > W - GUTTER;
    cardLeft = Math.max(
      4,
      Math.min(flip ? d.x - 14 - cardW : d.x + 14, Math.max(4, W - cardW - 6))
    );
    cardTop = Math.max(6, Math.min(d.y - 16, H - 108));
  }

  return (
    <div ref={wrapRef} className="relative h-full w-full select-none">
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />

      {/* compact timeframe selector (top-left) — never reaches the canvas */}
      <div
        className="absolute left-2 top-2 z-20 flex gap-1"
        onPointerDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {Object.keys(TIMEFRAMES).map((k) => {
          const active = k === tfKey;
          return (
            <button
              key={k}
              onClick={() => selectTf(k)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium active:scale-95 ${
                active ? 'text-gold' : 'text-[#9CA3AF]'
              }`}
              style={
                active
                  ? { borderColor: '#F5B700', background: 'rgba(245, 183, 0, 0.14)' }
                  : { borderColor: '#1F2937', background: '#1A222E' }
              }
            >
              {k}
            </button>
          );
        })}
      </div>

      {/* crypto-only overlays: top-right feed badge when not LIVE */}
      {isCryptoSymbol(symbolId) && snapNow.feedStatus !== 'LIVE' && (
        <div
          className={`absolute right-2 top-2 z-20 rounded-full border px-2.5 py-1 text-[9.5px] font-extrabold ${
            snapNow.feedStatus === 'OFFLINE'
              ? 'border-bear/50 bg-bear/15 text-bear'
              : 'border-gold/40 bg-gold/10 text-gold'
          }`}
        >
          {snapNow.feedStatus === 'OFFLINE'
            ? 'Offline · Frozen'
            : snapNow.feedStatus === 'CONNECTING'
              ? 'Connecting...'
              : 'Reconnecting...'}
        </div>
      )}

      {/* crypto-only: empty buffer → non-blocking centered message */}
      {isCryptoSymbol(symbolId) && snapNow.candles.length < 2 && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <span className="rounded-xl border border-cardBorder bg-[#0B0F14]/90 px-3.5 py-2.5 text-[11.5px] font-semibold text-t3">
            {snapNow.feedStatus === 'OFFLINE'
              ? 'Please connect with internet'
              : 'Loading live Binance candles...'}
          </span>
        </div>
      )}

      {sel && (
        <div
          className="pointer-events-none absolute z-10 w-[156px] rounded-xl border border-cardBorder bg-[#0B0F14]/95 px-2.5 py-2 text-[9.5px] leading-[1.55] shadow-lg anim-in"
          style={{ left: cardLeft, top: cardTop }}
        >
          <div className="font-extrabold text-gold">#{sel.id}</div>
          <div className="text-t2">
            {sel.label} · {sel.dir === 'CALL' ? 'Call' : 'Put'} · {'\u20B9'}
            {sel.invested}
          </div>
          <div className="tabular text-t1">Entry {fmt(sel.entry, sel.decimals)}</div>
          <div className={`tabular font-bold ${pnl >= 0 ? 'text-bull' : 'text-bear'}`}>
            Live P&amp;L {pnl >= 0 ? '+' : '-'}
            {'\u20B9'}
            {Math.abs(pnl).toFixed(2)} ({((pnl / sel.invested) * 100).toFixed(1)}%)
          </div>
          <div className="text-t3">Tap dot to hide</div>
        </div>
      )}
      {isOff && (
        <button
          onClick={snapToLive}
          className="absolute z-10 flex items-center gap-1 rounded-full border border-gold/50 bg-[#0B0F14]/90 px-3 py-1.5 text-[11px] font-bold text-gold active:scale-95"
          style={{ right: GUTTER + 8, bottom: AXIS_H + 8 }}
        >
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-gold" />
          Live
          <ChevronRight size={12} />
        </button>
      )}
    </div>
  );
}
