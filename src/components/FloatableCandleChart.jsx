import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { fmt, getSnapshot, subscribe } from '../data/marketDataSource.js';
import { livePnl } from '../context/NzarContext.jsx';

const GUTTER = 68; // right price-axis gutter in px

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

function drawLevel(ctx, yv, plotW, color, label, text) {
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, yv);
  ctx.lineTo(plotW, yv);
  ctx.stroke();
  ctx.setLineDash([]);
  const txt = `${label} ${text}`;
  const w = ctx.measureText(txt).width + 10;
  ctx.fillStyle = color;
  rrect(ctx, 4, yv - 8, w, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#0B0F14';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, 9, yv + 0.5);
}

// Custom canvas candlestick chart.
//  - drag to pan (15-90 visible candles), pinch or scroll to zoom
//  - "LIVE" snap-back button when scrolled away from the newest candle
//  - glowing gold entry dot + dashed entry line for the active order
//  - tap the chart to toggle TP/SL dashed levels and the info card
export default function FloatableCandleChart({ symbolId, order }) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const viewRef = useRef({ end: -1, count: 32 });
  const liveRef = useRef(true);
  const linesRef = useRef(false);
  const dragRef = useRef(null);
  const pinchRef = useRef(null);
  const rafRef = useRef(0);
  const pointersRef = useRef(new Map());
  const sizeRef = useRef({ w: 0, h: 0 });
  const symbolIdRef = useRef(symbolId);
  const orderRef = useRef(order);

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [isLive, setIsLive] = useState(true);
  const [showLines, setShowLines] = useState(false);
  const [, setFrame] = useState(0); // forces overlay text refresh on each tick

  linesRef.current = showLines;
  orderRef.current = order;
  symbolIdRef.current = symbolId;
  sizeRef.current = size;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const { w: W, h: H } = sizeRef.current;
    if (!canvas || W < 40 || H < 40) return;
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

    const ord = orderRef.current;
    let minP = Infinity;
    let maxP = -Infinity;
    visible.forEach((c) => {
      if (c.l < minP) minP = c.l;
      if (c.h > maxP) maxP = c.h;
    });
    if (linesRef.current && ord) {
      [ord.tp, ord.sl, ord.entry].forEach((p) => {
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      });
    }
    const span = maxP - minP || maxP * 0.001;
    const yMax = maxP + span * 0.12; // 12% padding
    const yMin = minP - span * 0.12;
    const yOf = (p) => H - ((p - yMin) / (yMax - yMin)) * H;

    const plotW = W - GUTTER;
    const cw = plotW / view.count;
    const bw = Math.max(1.5, cw * 0.62);
    const dec = snap.sym.decimals;
    const fmtP = (p) => fmt(p, dec);

    // grid + right axis labels
    ctx.font = '10px Inter, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
      const gy = Math.round((H / 4) * i) + 0.5;
      const gp = yMin + ((H - gy) / H) * (yMax - yMin);
      ctx.strokeStyle = 'rgba(31,41,55,0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(plotW, gy);
      ctx.stroke();
      ctx.fillStyle = '#6B7280';
      ctx.textAlign = 'left';
      ctx.fillText(fmtP(gp), plotW + 6, gy);
    }

    // candles
    visible.forEach((c) => {
      const cx = plotW - (view.end - c.t) * cw - cw / 2;
      const col = c.c >= c.o ? '#00C875' : '#FF3B5C';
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

    // current price dashed line + gold price tag
    const yCur = yOf(snap.price);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(245,183,0,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, yCur);
    ctx.lineTo(plotW, yCur);
    ctx.stroke();
    ctx.setLineDash([]);
    const tagTxt = fmtP(snap.price);
    const tw = Math.min(ctx.measureText(tagTxt).width + 12, GUTTER - 4);
    ctx.fillStyle = '#F5B700';
    rrect(ctx, plotW + 2, yCur - 9, tw, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#0B0F14';
    ctx.textAlign = 'left';
    ctx.fillText(tagTxt, plotW + 8, yCur + 0.5);

    // active order overlays
    if (ord) {
      const oy = yOf(ord.entry);
      const oCandle = candles.find((c) => c.t === ord.openT);
      if (oCandle) {
        const cx = plotW - (view.end - oCandle.t) * cw - cw / 2;
        if (cx >= -cw && cx <= plotW) {
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = 'rgba(245,183,0,0.8)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(Math.max(0, cx), oy);
          ctx.lineTo(plotW, oy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.save();
          ctx.shadowColor = '#F5B700';
          ctx.shadowBlur = 14;
          ctx.fillStyle = '#F5B700';
          ctx.beginPath();
          ctx.arc(cx, oy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          ctx.fillStyle = '#0B0F14';
          ctx.beginPath();
          ctx.arc(cx, oy, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (linesRef.current) {
        drawLevel(ctx, yOf(ord.tp), plotW, '#00C875', 'TP', fmtP(ord.tp));
        drawLevel(ctx, yOf(ord.sl), plotW, '#FF3B5C', 'SL', fmtP(ord.sl));
      }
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
  }, [size, symbolId, order, showLines, scheduleDraw]);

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
    canvasRef.current.setPointerCapture(e.pointerId);
    const pt = { x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY };
    pointersRef.current.set(e.pointerId, pt);
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()];
      pinchRef.current = { dist: Math.max(20, Math.abs(a.x - b.x)), count: viewRef.current.count };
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
        const cw = (sizeRef.current.w - GUTTER) / viewRef.current.count;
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
      setShowLines((v) => !v); // tap toggles TP/SL levels
    }
    if (pointersRef.current.size === 0) dragRef.current = null;
  };

  const snapNow = getSnapshot(symbolId);
  const overlayPnl = order ? livePnl(order, snapNow.price) : 0;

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
      {order && showLines && (
        <div className="pointer-events-none absolute left-2 top-2 rounded-xl border border-cardBorder bg-[#0B0F14]/95 px-3 py-2 text-[10px] leading-[1.7] shadow-lg">
          <div className="flex items-center gap-1.5">
            <span className={`font-extrabold ${order.dir === 'CALL' ? 'text-bull' : 'text-bear'}`}>
              {order.dir}
            </span>
            <span className="font-bold text-t1">{order.label}</span>
            <span className="text-t3">
              {'\u20B9'}
              {order.invested}
            </span>
          </div>
          <div className="text-bull">
            TP {fmt(order.tp, order.decimals)} · +{'\u20B9'}
            {(order.invested * 0.85).toFixed(2)}
          </div>
          <div className="text-bear">
            SL {fmt(order.sl, order.decimals)} · -{'\u20B9'}
            {order.invested.toFixed(2)}
          </div>
          <div className={overlayPnl >= 0 ? 'font-bold text-bull' : 'font-bold text-bear'}>
            Live {overlayPnl >= 0 ? '+' : '-'}{'\u20B9'}
            {Math.abs(overlayPnl).toFixed(2)} (
            {((overlayPnl / order.invested) * 100).toFixed(1)}%)
          </div>
          <div className="text-t3">tap chart to hide lines</div>
        </div>
      )}
      {!isLive && (
        <button
          onClick={snapToLive}
          className="absolute bottom-3 right-[80px] z-10 flex items-center gap-1 rounded-full border border-gold/50 bg-[#0B0F14]/90 px-3 py-1.5 text-[11px] font-bold text-gold active:scale-95"
        >
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-gold" />
          LIVE
          <ChevronRight size={12} />
        </button>
      )}
      <div className="pointer-events-none absolute bottom-2 left-2 text-[9px] text-t3">
        drag · pinch/scroll to zoom
      </div>
    </div>
  );
}
