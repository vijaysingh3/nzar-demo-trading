import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  PAYOUT,
  TICK_MS,
  TICKS_PER_CANDLE,
  fmt,
  getSnapshot,
  subscribe
} from '../data/marketDataSource.js';
import { livePnl } from '../context/NzarContext.jsx';

const GUTTER = 68; // right price-axis gutter in px
const AXIS_H = 20; // bottom time-axis height in px
const PAD_L = 12; // left inset so the first timestamp never clips
const DOT_HIT_R = 28; // tap hit-test radius around an entry dot

const UP = '#00C875';
const DOWN = '#FF3B5C';
const GOLD = '#F5B700';
const MUTED = '#6B7280';

const pad2 = (n) => String(n).padStart(2, '0');

// Candles carry a tick index, not wall time — derive a plausible clock for
// the bottom axis: newest candle = now, every older candle one candle
// interval (TICK_MS × TICKS_PER_CANDLE) further back.
function candleClock(t, lastT, now) {
  return now - (lastT - t) * TICK_MS * TICKS_PER_CANDLE;
}

function fmtClock(ms) {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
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

// Dashed level line + a colored pill riding its left end.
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

// Custom canvas candlestick chart.
//  - drag to pan (15–90 visible candles), pinch or scroll to zoom
//  - "LIVE" snap-back button when scrolled away from the newest candle
//  - one glowing entry dot per active trade on this symbol; tapping a dot
//    toggles its dashed TP/SL levels + compact info card, tapping empty
//    chart space hides them
//  - dashed H/V grid with a bottom HH:mm time axis
export default function FloatableCandleChart({ symbolId, orders = [], autoSelectId = null }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const viewRef = useRef({ end: -1, count: 32 });
  const liveRef = useRef(true);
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

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [isLive, setIsLive] = useState(true);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [, setFrame] = useState(0); // forces overlay text refresh on each tick

  symbolIdRef.current = symbolId;
  ordersRef.current = orders;
  sizeRef.current = size;
  selectedIdRef.current = selectedOrderId;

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

    const snap = getSnapshot(symbolIdRef.current);
    const candles = snap.candles;
    if (candles.length < 2) return;
    const lastT = candles[candles.length - 1].t;

    const view = viewRef.current;
    if (liveRef.current) view.end = lastT;
    view.count = Math.min(90, Math.max(15, view.count));
    view.end = Math.min(lastT, Math.max(view.count - 1, view.end));
    if (view.end >= lastT) {
      liveRef.current = true;
      view.end = lastT;
    }

    const firstT = candles[0].t;
    const endIdx = Math.max(0, Math.min(candles.length - 1, Math.round(view.end) - firstT));
    const startIdx = Math.max(0, endIdx - view.count + 1);
    const visible = candles.slice(startIdx, endIdx + 1);
    if (!visible.length) return;

    const ords = ordersRef.current || [];
    const sel = ords.find((o) => o.id === selectedIdRef.current) || null;

    // ---- Y scale — ALWAYS includes every active order's tp/sl/entry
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
    const span = maxP - minP || maxP * 0.001;
    const yMax = maxP + span * 0.12; // 12% padding
    const yMin = minP - span * 0.12;

    const plotW = W - GUTTER;
    const plotH = H - AXIS_H;
    const yOf = (p) => plotH - ((p - yMin) / (yMax - yMin)) * plotH;
    const cw = (plotW - PAD_L) / view.count;
    const xOf = (t) => plotW - (view.end - t) * cw - cw / 2;
    const dec = snap.sym.decimals;
    const fmtP = (p) => fmt(p, dec);

    // ---- horizontal major/minor dashed grid + right price labels
    ctx.font = '10px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const gy = Math.round((plotH / 4) * i) + 0.5;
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
      ctx.fillText(fmtP(yMin + ((plotH - gy) / plotH) * (yMax - yMin)), plotW + 6, gy);
      if (i < 4) {
        const my = Math.round(gy + plotH / 8) + 0.5;
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(31,41,55,0.25)';
        ctx.beginPath();
        ctx.moveTo(PAD_L, my);
        ctx.lineTo(plotW, my);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // ---- vertical dashed time grid + bottom HH:mm labels
    const now = Date.now();
    const stepT = Math.max(1, Math.round(view.count / 5));
    ctx.textAlign = 'center';
    for (
      let t = Math.ceil((view.end - view.count + 1) / stepT) * stepT;
      t <= view.end;
      t += stepT
    ) {
      const gx = Math.round(xOf(t)) + 0.5;
      if (gx < PAD_L + 8 || gx > plotW - 4) continue;
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(31,41,55,0.40)';
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = MUTED;
      ctx.fillText(fmtClock(candleClock(t, lastT, now)), gx, plotH + AXIS_H / 2);
    }
    ctx.strokeStyle = 'rgba(31,41,55,0.6)';
    ctx.beginPath();
    ctx.moveTo(PAD_L, plotH + 0.5);
    ctx.lineTo(plotW, plotH + 0.5);
    ctx.stroke();

    // ---- candles
    const bw = Math.max(1.5, cw * 0.62);
    visible.forEach((c) => {
      const cx = xOf(c.t);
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

    // ---- current price dashed line + gold price tag in the gutter
    const yCur = yOf(snap.price);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(245,183,0,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAD_L, yCur);
    ctx.lineTo(plotW, yCur);
    ctx.stroke();
    ctx.setLineDash([]);
    const tagTxt = fmtP(snap.price);
    const tw = Math.min(ctx.measureText(tagTxt).width + 12, GUTTER - 4);
    ctx.fillStyle = GOLD;
    rrect(ctx, plotW + 2, yCur - 9, tw, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#0B0F14';
    ctx.textAlign = 'left';
    ctx.fillText(tagTxt, plotW + 8, yCur + 0.5);

    // ---- one glowing entry dot per active trade on this symbol
    dotsRef.current = [];
    selDotRef.current = null;
    ords.forEach((o) => {
      const ey = yOf(o.entry);
      const oCandle = candles.find((c) => c.t === o.openT);
      let cx = oCandle ? xOf(oCandle.t) : -1;
      // trade older than the visible window → pin gracefully at the left edge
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

      // pill tag next to the dot: • ₹100 Call
      const txt = `\u2022 \u20B9${o.invested} ${o.dir === 'CALL' ? 'Call' : 'Put'}`;
      ctx.font = 'bold 10px Inter, system-ui, sans-serif';
      const pwid = ctx.measureText(txt).width + 12;
      let px = cx + 10;
      if (px + pwid > plotW - 2) px = Math.max(PAD_L, cx - 10 - pwid);
      const py = ey - 22 < 4 ? ey + 10 : ey - 22;
      ctx.fillStyle = 'rgba(11,15,20,0.88)';
      rrect(ctx, px, py, pwid, 16, 8);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, px + 6, py + 8.5);

      dotsRef.current.push({ id: o.id, x: cx, y: ey });
      if (isSel) selDotRef.current = { x: cx, y: ey };
    });

    // ---- dashed TP/SL levels + pills for the selected order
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
  }, [size, symbolId, orders, selectedOrderId, scheduleDraw]);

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

  // wheel zoom (desktop) — needs a non-passive native listener
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e) => {
      e.preventDefault();
      const step = e.deltaY > 0 ? 3 : -3;
      viewRef.current.count = Math.min(90, Math.max(15, viewRef.current.count + step));
      scheduleDraw();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [scheduleDraw]);

  const snapToLive = () => {
    const snap = getSnapshot(symbolIdRef.current);
    viewRef.current.end = snap.candles[snap.candles.length - 1].t;
    liveRef.current = true;
    setIsLive(true);
    scheduleDraw();
  };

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
        count: viewRef.current.count
      };
    }
    dragRef.current = { x: pt.x, moved: 0 };
  };

  const onPointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    const pt = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    pointersRef.current.set(e.pointerId, pt);

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [a, b] = [...pointersRef.current.values()];
      const dist = Math.max(20, Math.abs(a.x - b.x));
      const ratio = dist / pinchRef.current.dist;
      viewRef.current.count = Math.round(
        Math.min(90, Math.max(15, pinchRef.current.count / ratio))
      );
      scheduleDraw();
      return;
    }

    if (pointersRef.current.size === 1 && dragRef.current) {
      const dx = pt.x - dragRef.current.x;
      dragRef.current.x = pt.x;
      dragRef.current.moved += Math.abs(dx);
      if (dx !== 0) {
        const cw = (sizeRef.current.w - GUTTER - PAD_L) / viewRef.current.count;
        const snap = getSnapshot(symbolIdRef.current);
        const lastT = snap.candles[snap.candles.length - 1].t;
        const newEnd = Math.min(
          lastT,
          Math.max(viewRef.current.count - 1, viewRef.current.end - dx / cw)
        );
        viewRef.current.end = newEnd;
        const live = newEnd >= lastT;
        liveRef.current = live;
        setIsLive(live);
        scheduleDraw();
      }
    }
  };

  const onPointerUp = (e) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (dragRef.current && dragRef.current.moved < 6) {
      // tap (not drag) — dot-specific hit-testing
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
    if (pointersRef.current.size === 0) dragRef.current = null;
  };

  const snapNow = getSnapshot(symbolId);
  const sel = (orders || []).find((o) => o.id === selectedOrderId) || null;
  const pnl = sel ? livePnl(sel, snapNow.price) : 0;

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
      {!isLive && (
        <button
          onClick={snapToLive}
          className="absolute right-[80px] z-10 flex items-center gap-1 rounded-full border border-gold/50 bg-[#0B0F14]/90 px-3 py-1.5 text-[11px] font-bold text-gold active:scale-95"
          style={{ bottom: AXIS_H + 8 }}
        >
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-gold" />
          LIVE
          <ChevronRight size={12} />
        </button>
      )}
      <div className="pointer-events-none absolute left-2 top-2 text-[9px] text-t3">
        drag · pinch/scroll to zoom
      </div>
    </div>
  );
}
