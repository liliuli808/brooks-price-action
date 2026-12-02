import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarAnatomy,
  Candle,
  ChartOverlays,
  MarketStructure,
  PatternSignal,
} from '../types/priceAction';
import { getMarketColors } from '../utils/colorScheme';

interface CandlestickChartProps {
  candles: Candle[];
  anatomies: BarAnatomy[];
  signals: PatternSignal[];
  structure: MarketStructure;
  overlays: ChartOverlays;
  activeIndex: number;
  maskFutureBars: boolean;
  pricePrecision: number;
  symbol: string;
  stockName: string;
  marketLabel: string;
  timeframe: string;
  cnColorScheme: boolean;
  onSelectBar: (barIndex: number) => void;
}

const EMA_COLOR = '#4C9AFF';
const GRID_COLOR = '#1D222B';
const AXIS_TEXT_COLOR = '#7E8896';

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  candles,
  anatomies,
  signals,
  structure,
  overlays,
  activeIndex,
  maskFutureBars,
  pricePrecision,
  symbol,
  stockName,
  marketLabel,
  timeframe,
  cnColorScheme,
  onSelectBar,
}) => {
  const palette = getMarketColors(cnColorScheme);
  const BULL_COLOR = palette.bullHex;
  const BEAR_COLOR = palette.bearHex;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 920, height: 470 });
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState(72);
  const [rightEdgeIndex, setRightEdgeIndex] = useState(candles.length - 1);
  const dragStateRef = useRef<{ dragging: boolean; startX: number; startRight: number }>({
    dragging: false,
    startX: 0,
    startRight: candles.length - 1,
  });

  // Reset viewport gracefully when dataset changes
  useEffect(() => {
    setVisibleCount(Math.min(78, Math.max(40, candles.length)));
    setRightEdgeIndex(candles.length - 1);
    setHoverIndex(null);
  }, [candles]);

  // Keep activeIndex visible when stepping replay or clicking a signal
  useEffect(() => {
    const endIdx = maskFutureBars ? activeIndex : rightEdgeIndex;
    const startIdx = Math.max(0, endIdx - visibleCount + 1);
    if (maskFutureBars) {
      setRightEdgeIndex(activeIndex);
    } else if (activeIndex < startIdx || activeIndex > endIdx) {
      const targetRight = Math.min(
        candles.length - 1,
        Math.max(visibleCount - 1, activeIndex + Math.floor(visibleCount * 0.25))
      );
      setRightEdgeIndex(targetRight);
    }
  }, [activeIndex, maskFutureBars, candles.length, visibleCount]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(260, Math.floor(entry.contentRect.width));
        const h = Math.max(280, Math.floor(entry.contentRect.height));
        setSize({ width: w, height: h });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const displayedMaxIndex = maskFutureBars ? activeIndex : candles.length - 1;
  const clampedRight = Math.min(
    displayedMaxIndex,
    Math.max(Math.min(displayedMaxIndex, 18), rightEdgeIndex)
  );
  const startIndex = Math.max(0, clampedRight - visibleCount + 1);
  const visibleSlice = useMemo(
    () => candles.slice(startIndex, clampedRight + 1),
    [candles, startIndex, clampedRight]
  );

  const inspectedIndex = hoverIndex ?? activeIndex;
  const inspectedCandle = candles[Math.min(inspectedIndex, candles.length - 1)];
  const inspectedAnatomy = anatomies[Math.min(inspectedIndex, anatomies.length - 1)];
  const inspectedEma = structure.ema20[Math.min(inspectedIndex, structure.ema20.length - 1)];

  // Chart layout metrics
  const isNarrow = size.width < 480;
  const padLeft = isNarrow ? 8 : 14;
  const padRight = isNarrow ? 60 : 68;
  const padTop = 26;
  const padBottom = 26;
  const plotWidth = Math.max(100, size.width - padLeft - padRight);
  const plotHeight = Math.max(140, size.height - padTop - padBottom);
  const pricePlotHeight = plotHeight * 0.84;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || visibleSlice.length === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);

    // Background
    ctx.fillStyle = '#11151B';
    ctx.fillRect(0, 0, size.width, size.height);

    // Price scale bounds
    let minPrice = Infinity;
    let maxPrice = -Infinity;
    let maxVol = 1;
    for (let i = startIndex; i <= clampedRight; i++) {
      const c = candles[i];
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
      if (overlays.ema20 && structure.ema20[i] !== undefined) {
        if (structure.ema20[i] < minPrice) minPrice = structure.ema20[i];
        if (structure.ema20[i] > maxPrice) maxPrice = structure.ema20[i];
      }
      if (c.volume > maxVol) maxVol = c.volume;
    }

    const priceSpan = Math.max(maxPrice - minPrice, 1e-6);
    const pricePad = priceSpan * 0.12;
    const scaleMin = minPrice - pricePad;
    const scaleMax = maxPrice + pricePad;
    const totalSpan = scaleMax - scaleMin;

    const slots = Math.max(visibleSlice.length, 1);
    const barStep = plotWidth / slots;
    const bodyWidth = Math.max(2, Math.min(13, barStep * 0.64));

    const xOf = (globalIdx: number) =>
      padLeft + (globalIdx - startIndex + 0.5) * barStep;
    const yOf = (price: number) =>
      padTop + ((scaleMax - price) / totalSpan) * pricePlotHeight;

    // 1. Subtle horizontal grid + right price scale labels
    const gridLevels = 6;
    ctx.font = isNarrow
      ? '10px "JetBrains Mono", monospace'
      : '11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let g = 0; g <= gridLevels; g++) {
      const frac = g / gridLevels;
      const y = Math.round(padTop + frac * pricePlotHeight) + 0.5;
      const pVal = scaleMax - frac * totalSpan;
      ctx.strokeStyle = GRID_COLOR;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(size.width - padRight, y);
      ctx.stroke();

      ctx.fillStyle = AXIS_TEXT_COLOR;
      ctx.fillText(pVal.toFixed(pricePrecision), size.width - padRight + (isNarrow ? 5 : 7), y);
    }

    // Vertical time axis ticks (adapts cleanly to narrow mobile width)
    const maxTicks = Math.max(3, Math.floor(plotWidth / 86));
    const tickStride = Math.max(2, Math.ceil(slots / maxTicks));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = startIndex; i <= clampedRight; i += tickStride) {
      const x = Math.round(xOf(i)) + 0.5;
      if (x < padLeft + 24 || x > size.width - padRight - 24) continue;
      ctx.strokeStyle = '#171C24';
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, padTop + plotHeight);
      ctx.stroke();

      ctx.fillStyle = AXIS_TEXT_COLOR;
      const label = candles[i].time.split(' ').pop() || candles[i].time;
      ctx.fillText(label, x, padTop + plotHeight + 7);
    }

    // 2. Trading Range zones (overlay)
    if (overlays.ranges) {
      for (const box of structure.tradingRanges) {
        if (box.endIndex < startIndex || box.startIndex > clampedRight) continue;
        const x1 = Math.max(padLeft, xOf(Math.max(box.startIndex, startIndex)) - barStep * 0.5);
        const x2 = Math.min(
          size.width - padRight,
          xOf(Math.min(box.endIndex, clampedRight)) + barStep * 0.5
        );
        const yTop = yOf(box.high);
        const yBot = yOf(box.low);
        const yMid = yOf(box.midpoint);

        ctx.fillStyle = 'rgba(76, 154, 255, 0.06)';
        ctx.fillRect(x1, yTop, Math.max(4, x2 - x1), Math.max(4, yBot - yTop));

        ctx.strokeStyle = 'rgba(76, 154, 255, 0.28)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.strokeRect(x1, yTop, Math.max(4, x2 - x1), Math.max(4, yBot - yTop));

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.beginPath();
        ctx.moveTo(x1, yMid);
        ctx.lineTo(x2, yMid);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 3. Trendlines & Channels (overlay)
    if (overlays.channels) {
      for (const line of structure.trendLines) {
        if (line.endIndex < startIndex || line.startIndex > clampedRight) continue;
        const x1 = xOf(line.startIndex);
        const y1 = yOf(line.startPrice);
        const clampedEnd = Math.min(line.endIndex, clampedRight);
        const ratio =
          line.endIndex > line.startIndex
            ? (clampedEnd - line.startIndex) / (line.endIndex - line.startIndex)
            : 1;
        const endPrice = line.startPrice + (line.endPrice - line.startPrice) * ratio;
        const x2 = xOf(clampedEnd);
        const y2 = yOf(endPrice);

        ctx.save();
        ctx.beginPath();
        ctx.rect(padLeft, padTop, plotWidth, pricePlotHeight);
        ctx.clip();

        ctx.strokeStyle =
          line.direction === 'bull' ? palette.bullLineRgba : palette.bearLineRgba;
        ctx.lineWidth = line.kind === 'trendline' ? 1.4 : 1.1;
        ctx.setLineDash(line.kind === 'channel' ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Measured Move Target Lines (AB = CD)
    if (overlays.measuredMoves) {
      for (const mm of structure.measuredMoves) {
        if (mm.breakoutIndex > clampedRight) continue;
        const yTgt = yOf(mm.targetPrice);
        if (yTgt < padTop || yTgt > padTop + pricePlotHeight) continue;
        const xStart = Math.max(padLeft, xOf(mm.breakoutIndex));

        ctx.strokeStyle = 'rgba(224, 164, 59, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(xStart, yTgt);
        ctx.lineTo(size.width - padRight, yTgt);
        ctx.stroke();
        ctx.setLineDash([]);

        const mmText = `MM ${mm.targetPrice.toFixed(pricePrecision)}`;
        ctx.font = '600 10px "JetBrains Mono", "Noto Sans SC", sans-serif';
        const mmW = ctx.measureText(mmText).width + 10;
        const mmH = 16;
        const mmX = size.width - padRight - mmW - 4;
        const mmY = Math.max(padTop + 2, Math.min(padTop + pricePlotHeight - mmH - 2, yTgt - mmH - 3));
        ctx.fillStyle = 'rgba(17, 21, 27, 0.92)';
        ctx.strokeStyle = 'rgba(224, 164, 59, 0.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(mmX, mmY, mmW, mmH, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#E0A43B';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mmText, mmX + mmW / 2, mmY + mmH / 2 + 0.5);
      }
    }

    // 5. Volume Histogram (subtle bottom band)
    const volBaseY = padTop + plotHeight;
    const volMaxHeight = plotHeight * 0.14;
    for (let i = startIndex; i <= clampedRight; i++) {
      const c = candles[i];
      const x = xOf(i);
      const vh = (c.volume / maxVol) * volMaxHeight;
      const isBull = c.close >= c.open;
      ctx.fillStyle = isBull ? palette.bullVolRgba : palette.bearVolRgba;
      ctx.fillRect(x - bodyWidth / 2, volBaseY - vh, bodyWidth, vh);
    }

    // 6. Bare-K Candlesticks
    for (let i = startIndex; i <= clampedRight; i++) {
      const c = candles[i];
      const x = Math.round(xOf(i)) + 0.5;
      const yHigh = yOf(c.high);
      const yLow = yOf(c.low);
      const yOpen = yOf(c.open);
      const yClose = yOf(c.close);
      const isBull = c.close >= c.open;
      const color = isBull ? BULL_COLOR : BEAR_COLOR;

      // Dim bars beyond activeIndex if replay isn't masking them
      const isFuture = !maskFutureBars && i > activeIndex;
      ctx.globalAlpha = isFuture ? 0.35 : 1;

      // Active bar column highlight
      if (i === activeIndex) {
        ctx.fillStyle = 'rgba(76, 154, 255, 0.08)';
        ctx.fillRect(x - barStep * 0.5, padTop, barStep, plotHeight);
      }

      // Wick
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, yHigh);
      ctx.lineTo(x, yLow);
      ctx.stroke();

      // Body
      const bodyTop = Math.min(yOpen, yClose);
      const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
      ctx.fillStyle = color;
      ctx.fillRect(x - bodyWidth / 2, bodyTop, bodyWidth, bodyH);

      // Optional Al Brooks Bar Numbering (every 5th bar)
      if (overlays.barNumbers && (i + 1) % 5 === 0) {
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#5F6978';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(String(i + 1), x, yLow + 4);
      }
    }
    ctx.globalAlpha = 1;

    // 7. Al Brooks Sole Indicator: 20 EMA
    if (overlays.ema20) {
      ctx.strokeStyle = EMA_COLOR;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      for (let i = startIndex; i <= clampedRight; i++) {
        const x = xOf(i);
        const y = yOf(structure.ema20[i]);
        if (i === startIndex) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // 8. Detected Al Brooks Pattern Markers (non-overlapping vertical placement)
    if (overlays.patterns) {
      const visibleSignals = signals.filter(
        (s) => s.barIndex >= startIndex && s.barIndex <= clampedRight && (!maskFutureBars || s.barIndex <= activeIndex)
      );
      const placedLabels: Array<{ x: number; y: number; w: number }> = [];

      ctx.font = '600 10px "Noto Sans SC", "JetBrains Mono", sans-serif';
      for (const sig of visibleSignals) {
        const c = candles[sig.barIndex];
        const x = xOf(sig.barIndex);
        const isBull = sig.direction === 'bull';
        const isSelected = sig.barIndex === activeIndex;
        const text = sig.shortTag;
        const textW = ctx.measureText(text).width + 10;
        const tagH = 17;

        let y = isBull ? yOf(c.low) + 19 : yOf(c.high) - 19;
        // Multi-pass iterative collision resolver so nearby tags never overlap
        const collides = (candY: number) =>
          placedLabels.some(
            (prev) =>
              Math.abs(prev.x - x) < (prev.w + textW) * 0.54 + 4 &&
              Math.abs(prev.y - candY) < tagH + 4
          );

        let attempts = 0;
        while (collides(y) && attempts < 6) {
          y += isBull ? tagH + 5 : -(tagH + 5);
          attempts++;
        }
        // If pushed past canvas edge, flip to opposite side of candle
        if (y < padTop + 12 || y > padTop + pricePlotHeight - 12) {
          y = isBull ? yOf(c.high) - 19 : yOf(c.low) + 19;
          let flipAttempts = 0;
          while (collides(y) && flipAttempts < 4) {
            y += isBull ? -(tagH + 5) : tagH + 5;
            flipAttempts++;
          }
        }
        y = Math.max(padTop + 11, Math.min(padTop + pricePlotHeight - 11, y));
        const clampedX = Math.max(
          padLeft + textW / 2 + 2,
          Math.min(size.width - padRight - textW / 2 - 2, x)
        );
        placedLabels.push({ x: clampedX, y, w: textW });

        const accent =
          sig.category === 'range'
            ? '#E0A43B'
            : isBull
            ? BULL_COLOR
            : BEAR_COLOR;

        // Stem line from bar extreme to label
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const anchorY = y > yOf(c.low) ? yOf(c.low) + 2 : yOf(c.high) - 2;
        const targetStemY = y > anchorY ? y - tagH / 2 : y + tagH / 2;
        ctx.moveTo(x, anchorY);
        ctx.lineTo(clampedX, targetStemY);
        ctx.stroke();
        ctx.globalAlpha = 1;

        // Crisp rectangular marker tag
        ctx.fillStyle = isSelected ? accent : '#161B23';
        ctx.strokeStyle = accent;
        ctx.lineWidth = isSelected ? 1.5 : 1;
        const rx = clampedX - textW / 2;
        const ry = y - tagH / 2;
        ctx.beginPath();
        ctx.roundRect(rx, ry, textW, tagH, 3);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isSelected ? '#0E1116' : accent;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, clampedX, y + 0.5);
      }
    }

    // 9. Active Close Price Line on Right Axis
    const activeBar = candles[Math.min(activeIndex, clampedRight)];
    if (activeBar) {
      const yCur = yOf(activeBar.close);
      const curColor = activeBar.close >= activeBar.open ? BULL_COLOR : BEAR_COLOR;
      ctx.strokeStyle = curColor;
      ctx.globalAlpha = 0.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(padLeft, yCur);
      ctx.lineTo(size.width - padRight, yCur);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;

      ctx.fillStyle = curColor;
      ctx.fillRect(size.width - padRight + 1, yCur - 9, padRight - 2, 18);
      ctx.fillStyle = '#0E1116';
      ctx.font = isNarrow
        ? '600 10px "JetBrains Mono", monospace'
        : '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(activeBar.close.toFixed(pricePrecision), size.width - padRight + (isNarrow ? 4 : 6), yCur);
    }

    // 10. Interactive Hover Crosshair
    if (hoverIndex !== null && hoverIndex >= startIndex && hoverIndex <= clampedRight) {
      const hx = Math.round(xOf(hoverIndex)) + 0.5;
      const hy = Math.round(yOf(candles[hoverIndex].close)) + 0.5;
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(hx, padTop);
      ctx.lineTo(hx, padTop + plotHeight);
      ctx.moveTo(padLeft, hy);
      ctx.lineTo(size.width - padRight, hy);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Right axis vertical divider
    ctx.strokeStyle = '#252B35';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size.width - padRight + 0.5, 0);
    ctx.lineTo(size.width - padRight + 0.5, size.height);
    ctx.stroke();
  }, [
    candles,
    signals,
    structure,
    overlays,
    activeIndex,
    hoverIndex,
    maskFutureBars,
    size,
    startIndex,
    clampedRight,
    visibleSlice,
    pricePrecision,
    plotWidth,
    plotHeight,
    pricePlotHeight,
    BULL_COLOR,
    BEAR_COLOR,
    cnColorScheme,
  ]);

  const indexFromClientX = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return activeIndex;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const slots = Math.max(visibleSlice.length, 1);
    const barStep = plotWidth / slots;
    const localIdx = Math.floor((x - padLeft) / barStep);
    return Math.max(startIndex, Math.min(clampedRight, startIndex + localIdx));
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.dragging) {
      const dx = e.clientX - dragStateRef.current.startX;
      const barStep = plotWidth / Math.max(visibleSlice.length, 1);
      const shiftBars = Math.round(dx / Math.max(barStep, 4));
      const nextRight = Math.min(
        displayedMaxIndex,
        Math.max(Math.min(displayedMaxIndex, 18), dragStateRef.current.startRight - shiftBars)
      );
      setRightEdgeIndex(nextRight);
      return;
    }
    setHoverIndex(indexFromClientX(e.clientX));
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startRight: clampedRight,
    };
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const moved = Math.abs(e.clientX - dragStateRef.current.startX);
    dragStateRef.current.dragging = false;
    if (moved < 5) {
      const clickedIdx = indexFromClientX(e.clientX);
      onSelectBar(clickedIdx);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length !== 1) return;
    dragStateRef.current = {
      dragging: true,
      startX: e.touches[0].clientX,
      startRight: clampedRight,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - dragStateRef.current.startX;
    if (Math.abs(dx) < 6) return;
    const barStep = plotWidth / Math.max(visibleSlice.length, 1);
    const shiftBars = Math.round(dx / Math.max(barStep, 4));
    const nextRight = Math.min(
      displayedMaxIndex,
      Math.max(Math.min(displayedMaxIndex, 18), dragStateRef.current.startRight - shiftBars)
    );
    setRightEdgeIndex(nextRight);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const touch = e.changedTouches[0];
    const moved = touch ? Math.abs(touch.clientX - dragStateRef.current.startX) : 99;
    dragStateRef.current.dragging = false;
    if (touch && moved < 8) {
      onSelectBar(indexFromClientX(touch.clientX));
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 8 : -8;
    setVisibleCount((prev) => Math.max(24, Math.min(candles.length, prev + delta)));
  };

  const barChangePct =
    inspectedCandle && inspectedCandle.open > 0
      ? ((inspectedCandle.close - inspectedCandle.open) / inspectedCandle.open) * 100
      : 0;

  return (
    <div
      className="flex flex-col bg-[#11151B] border border-[#2B313B] rounded-md overflow-hidden"
      data-testid="chart-container"
      data-active-bar={activeIndex}
      data-signal-count={signals.length}
    >
      {/* Inline OHLCV & Bar Anatomy Status Strip (Zero Pills, Clean Unboxed Metadata) */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2 border-b border-[#222832] bg-[#141820] text-xs">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-[#E6EDF3] whitespace-nowrap">
            {stockName} <span className="font-mono-num text-[#9BA6B5] font-normal">{symbol}</span> · {marketLabel} · {timeframe}
          </span>
          {inspectedCandle && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-num text-[11px] text-[#9BA6B5]">
              <span>
                开 <strong className="text-[#D6DCE5] font-medium">{inspectedCandle.open.toFixed(pricePrecision)}</strong>
              </span>
              <span>
                高 <strong className="text-[#D6DCE5] font-medium">{inspectedCandle.high.toFixed(pricePrecision)}</strong>
              </span>
              <span>
                低 <strong className="text-[#D6DCE5] font-medium">{inspectedCandle.low.toFixed(pricePrecision)}</strong>
              </span>
              <span>
                收{' '}
                <strong
                  className="font-medium"
                  style={{
                    color: inspectedCandle.close >= inspectedCandle.open ? BULL_COLOR : BEAR_COLOR,
                  }}
                >
                  {inspectedCandle.close.toFixed(pricePrecision)} ({barChangePct >= 0 ? '+' : ''}
                  {barChangePct.toFixed(2)}%)
                </strong>
              </span>
              <span className="text-[#5DA3FA]">
                20EMA {inspectedEma?.toFixed(pricePrecision)}
              </span>
            </div>
          )}
        </div>

        {inspectedAnatomy && (
          <div className="flex items-center gap-2 text-[11px] text-[#9BA6B5] whitespace-nowrap">
            <span className="font-mono-num">Bar #{inspectedAnatomy.index + 1}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                inspectedAnatomy.direction === 'bull'
                  ? `${palette.bullTextClass} font-medium`
                  : inspectedAnatomy.direction === 'bear'
                  ? `${palette.bearTextClass} font-medium`
                  : 'text-[#D6DCE5] font-medium'
              }
            >
              {inspectedAnatomy.labelZh}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">
              实体 {(inspectedAnatomy.bodyRatio * 100).toFixed(0)}%
            </span>
          </div>
        )}
      </div>

      {/* Main High-DPI Candlestick Canvas */}
      <div ref={containerRef} className="relative w-full h-[330px] sm:h-[465px] select-none touch-pan-y">
        <canvas
          ref={canvasRef}
          data-testid="price-action-canvas"
          aria-label={`${symbol} ${timeframe} Al Brooks 裸K价格行为图表`}
          className="block w-full h-full cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            dragStateRef.current.dragging = false;
            setHoverIndex(null);
          }}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onWheel={handleWheel}
        />

        {/* Quiet Zoom Controls in Bottom-Left of Canvas */}
        <div className="absolute bottom-8 left-3 flex items-center gap-1 bg-[#161B23]/90 border border-[#2B313B] rounded px-1 py-0.5 text-[11px]">
          <button
            type="button"
            aria-label="放大K线"
            onClick={() => setVisibleCount((prev) => Math.max(24, prev - 14))}
            className="px-1.5 py-0.5 text-[#9BA6B5] hover:text-[#E6EDF3] cursor-pointer"
          >
            +
          </button>
          <span className="text-[#3C4554]" aria-hidden="true">|</span>
          <button
            type="button"
            aria-label="缩小K线"
            onClick={() => setVisibleCount((prev) => Math.min(candles.length, prev + 14))}
            className="px-1.5 py-0.5 text-[#9BA6B5] hover:text-[#E6EDF3] cursor-pointer"
          >
            −
          </button>
          <span className="text-[#3C4554]" aria-hidden="true">|</span>
          <button
            type="button"
            aria-label="重置图表视野"
            onClick={() => {
              setVisibleCount(Math.min(78, candles.length));
              setRightEdgeIndex(displayedMaxIndex);
            }}
            className="px-1.5 py-0.5 text-[#9BA6B5] hover:text-[#E6EDF3] cursor-pointer whitespace-nowrap"
          >
            重置
          </button>
        </div>
      </div>
    </div>
  );
};
