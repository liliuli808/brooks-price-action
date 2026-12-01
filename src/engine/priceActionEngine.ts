import {
  AlwaysInState,
  BarAnatomy,
  BarClassification,
  BiasZh,
  Candle,
  FusionHudMetrics,
  MagnetLevel,
  MarketStructure,
  MeasuredMoveProjection,
  OverallSignalZh,
  PatternSignal,
  PriceActionAnalysis,
  RiskLevelZh,
  SignalQualityZh,
  SuggestedActionZh,
  SwingPoint,
  TradingRangeBox,
  TradersEquationResult,
  TrendLineSegment,
} from '../types/priceAction';

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

export function computeEMA(values: number[], period = 20): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const ema: number[] = new Array(values.length);
  ema[0] = values[0];
  for (let i = 1; i < values.length; i++) {
    ema[i] = values[i] * k + ema[i - 1] * (1 - k);
  }
  return ema;
}

export function computeATR(candles: Candle[], period = 14): number[] {
  if (candles.length === 0) return [];
  const trs: number[] = new Array(candles.length);
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (i === 0) {
      trs[i] = Math.max(c.high - c.low, 1e-8);
    } else {
      const prevClose = candles[i - 1].close;
      trs[i] = Math.max(
        c.high - c.low,
        Math.abs(c.high - prevClose),
        Math.abs(c.low - prevClose),
        1e-8
      );
    }
  }

  const atr: number[] = new Array(candles.length);
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    if (i < period) {
      sum += trs[i];
      atr[i] = sum / (i + 1);
    } else {
      atr[i] = (atr[i - 1] * (period - 1) + trs[i]) / period;
    }
  }
  return atr;
}

export function analyzeBarAnatomy(
  candles: Candle[],
  ema20: number[],
  atr14: number[]
): BarAnatomy[] {
  return candles.map((c, i) => {
    const range = Math.max(c.high - c.low, 1e-8);
    const body = Math.abs(c.close - c.open);
    const bodyRatio = clamp(body / range, 0, 1);
    const upperTail = c.high - Math.max(c.open, c.close);
    const lowerTail = Math.min(c.open, c.close) - c.low;
    const upperTailRatio = clamp(upperTail / range, 0, 1);
    const lowerTailRatio = clamp(lowerTail / range, 0, 1);
    const closePosition = clamp((c.close - c.low) / range, 0, 1);
    const direction: 'bull' | 'bear' | 'neutral' =
      c.close > c.open ? 'bull' : c.close < c.open ? 'bear' : 'neutral';

    const prev = i > 0 ? candles[i - 1] : null;
    const isInside = prev !== null && c.high <= prev.high && c.low >= prev.low;
    const isOutside = prev !== null && c.high > prev.high && c.low < prev.low;
    const isDoji = bodyRatio < 0.24;
    const isTrendBar = bodyRatio >= 0.56 && (closePosition >= 0.72 || closePosition <= 0.28);

    const atr = Math.max(atr14[i] || range, 1e-8);
    const emaDistanceAtr = (c.close - (ema20[i] ?? c.close)) / atr;
    const isClimax = range >= atr * 1.75 && bodyRatio >= 0.58;

    // Al Brooks Reversal Bar: noticeable tail rejecting the extreme + close in opposite third
    const recentLow = i >= 3 ? Math.min(...candles.slice(i - 3, i).map((x) => x.low)) : c.low;
    const recentHigh = i >= 3 ? Math.max(...candles.slice(i - 3, i).map((x) => x.high)) : c.high;

    const isBullReversal =
      lowerTailRatio >= 0.34 &&
      closePosition >= 0.62 &&
      c.low <= recentLow * 1.0015 &&
      direction !== 'bear';
    const isBearReversal =
      upperTailRatio >= 0.34 &&
      closePosition <= 0.38 &&
      c.high >= recentHigh * 0.9985 &&
      direction !== 'bull';
    const isReversalBar = isBullReversal || isBearReversal;

    let classification: BarClassification;
    let labelZh: string;
    let labelEn: string;
    let noteZh: string;

    if (isBullReversal) {
      classification = 'bull_reversal';
      labelZh = '多头反转棒';
      labelEn = 'Bull Reversal Bar';
      noteZh = '下影线拒绝低点并收于高位，空头动能受阻，潜在看涨信号棒。';
    } else if (isBearReversal) {
      classification = 'bear_reversal';
      labelZh = '空头反转棒';
      labelEn = 'Bear Reversal Bar';
      noteZh = '上影线拒绝高点并收于低位，多头冲高回落，潜在看跌信号棒。';
    } else if (isOutside) {
      classification = 'outside';
      labelZh = direction === 'bull' ? '多头外包棒' : '空头外包棒';
      labelEn = 'Outside Bar';
      noteZh = '高低点同时吞没前一根K线，多空剧烈换手，留意后续方向确认。';
    } else if (isInside) {
      classification = 'inside';
      labelZh = '内包棒';
      labelEn = 'Inside Bar';
      noteZh = '振幅收敛于前一根K线内部，代表蓄势与突破模式（Breakout Mode）。';
    } else if (isDoji) {
      classification = 'doji';
      labelZh = '十字星';
      labelEn = 'Doji Bar';
      noteZh = '实体占比不足24%，多空短暂均衡，视为单根K线级别的微型交易区间。';
    } else if (isTrendBar && direction === 'bull') {
      classification = 'bull_trend';
      labelZh = isClimax ? '多头高潮趋势棒' : '多头趋势棒';
      labelEn = isClimax ? 'Bull Climax Bar' : 'Bull Trend Bar';
      noteZh = isClimax
        ? '超宽实体大幅拉升，需警惕短期买盘耗尽（Buying Climax）或真空加速。'
        : '实体饱满且收于高位，买盘单边控盘，强化偏多背景。';
    } else if (isTrendBar && direction === 'bear') {
      classification = 'bear_trend';
      labelZh = isClimax ? '空头高潮趋势棒' : '空头趋势棒';
      labelEn = isClimax ? 'Bear Climax Bar' : 'Bear Trend Bar';
      noteZh = isClimax
        ? '超宽阴线急速下挫，需警惕卖盘宣泄（Selling Climax）后的反弹测试。'
        : '实体饱满且收于低位，卖盘单边控盘，强化偏空背景。';
    } else {
      classification = direction === 'bull' ? 'bull_trend' : 'bear_trend';
      labelZh = direction === 'bull' ? '普通阳线' : '普通阴线';
      labelEn = direction === 'bull' ? 'Bull Bar' : 'Bear Bar';
      noteZh = '常规推进K线，结合20EMA位置与相邻结构判断是否构成回调计数。';
    }

    return {
      index: i,
      classification,
      labelZh,
      labelEn,
      direction,
      range,
      body,
      bodyRatio,
      upperTailRatio,
      lowerTailRatio,
      closePosition,
      isInside,
      isOutside,
      isDoji,
      isTrendBar,
      isReversalBar,
      isClimax,
      emaDistanceAtr,
      noteZh,
    };
  });
}

export function detectSwings(candles: Candle[], left = 3, right = 3): SwingPoint[] {
  const swings: SwingPoint[] = [];
  for (let i = left; i < candles.length - right; i++) {
    let isHigh = true;
    let isLow = true;
    const h = candles[i].high;
    const l = candles[i].low;
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;
      if (candles[j].high > h) isHigh = false;
      if (candles[j].low < l) isLow = false;
    }
    if (isHigh) {
      swings.push({ barIndex: i, price: h, kind: 'high' });
    }
    if (isLow) {
      swings.push({ barIndex: i, price: l, kind: 'low' });
    }
  }
  return swings;
}

function estimateAlwaysInAt(
  candles: Candle[],
  ema20: number[],
  atr14: number[],
  index: number
): AlwaysInState {
  if (index < 6) return 'TR';
  const start = Math.max(0, index - 9);
  let aboveEma = 0;
  let belowEma = 0;
  let bullBodies = 0;
  let bearBodies = 0;
  for (let i = start; i <= index; i++) {
    const c = candles[i];
    if (c.close > ema20[i]) aboveEma++;
    else if (c.close < ema20[i]) belowEma++;
    if (c.close > c.open) bullBodies++;
    else if (c.close < c.open) bearBodies++;
  }
  const slope = (ema20[index] - ema20[Math.max(0, index - 6)]) / Math.max(atr14[index], 1e-8);
  const netMove = (candles[index].close - candles[start].close) / Math.max(atr14[index], 1e-8);

  if (aboveEma >= 7 && slope > 0.22 && netMove > 0.7 && bullBodies >= 5) return 'AIL';
  if (belowEma >= 7 && slope < -0.22 && netMove < -0.7 && bearBodies >= 5) return 'AIS';
  return 'TR';
}

export function detectPatterns(
  candles: Candle[],
  anatomies: BarAnatomy[],
  ema20: number[],
  atr14: number[],
  swings: SwingPoint[]
): PatternSignal[] {
  const signals: PatternSignal[] = [];
  const lastSignalIndexByType = new Map<string, number>();

  const canEmit = (key: string, idx: number, minGap = 5): boolean => {
    const prev = lastSignalIndexByType.get(key);
    if (prev !== undefined && idx - prev < minGap) return false;
    lastSignalIndexByType.set(key, idx);
    return true;
  };

  let bullPullbackCount = 0;
  let bearPullbackCount = 0;
  let inBullPullback = false;
  let inBearPullback = false;

  for (let i = 10; i < candles.length; i++) {
    const c = candles[i];
    const prev = candles[i - 1];
    const a = anatomies[i];
    const atr = Math.max(atr14[i], 1e-8);
    const ema = ema20[i];
    const emaSlope = (ema - ema20[i - 5]) / atr;
    const alwaysIn = estimateAlwaysInAt(candles, ema20, atr14, i - 1);

    const recent12 = candles.slice(Math.max(0, i - 12), i);
    const recent12High = Math.max(...recent12.map((x) => x.high));
    const recent12Low = Math.min(...recent12.map((x) => x.low));

    // 1. High 1 / High 2 (Bull Trend Pullback Entry)
    if (emaSlope > 0.14 && (alwaysIn === 'AIL' || c.close > ema - 0.5 * atr)) {
      if (c.low < prev.low || c.close < c.open) {
        inBullPullback = true;
      }
      const brokePriorHigh =
        inBullPullback &&
        c.high > prev.high &&
        c.close > c.open &&
        a.closePosition >= 0.58 &&
        c.low <= ema + 1.15 * atr;

      if (brokePriorHigh) {
        bullPullbackCount = Math.min(bullPullbackCount + 1, 2);
        inBullPullback = false;
        const type = bullPullbackCount >= 2 ? 'H2' : 'H1';
        if (canEmit(type, i, 7)) {
          const entry = c.high;
          const stop = Math.min(c.low, prev.low) - atr * 0.2;
          const risk = Math.max(entry - stop, atr * 0.6);
          signals.push({
            id: `${type}-${i}`,
            barIndex: i,
            type,
            category: 'trend',
            direction: 'bull',
            shortTag: type,
            nameZh: type === 'H2' ? 'High 2 二次顺势做多' : 'High 1 首次回调做多',
            nameEn: type === 'H2' ? 'High 2 Bull Flag' : 'High 1 Pullback',
            confidence: type === 'H2' ? 76 : 64,
            entryPrice: entry,
            stopPrice: stop,
            targetPrice: entry + risk * (type === 'H2' ? 2.0 : 1.5),
            reasonZh:
              type === 'H2'
                ? '多头趋势完成两段ABC回调并在20EMA附近上破前一根高点，高胜率二次入场。'
                : '强劲上升趋势首次回调企稳并突破前高，顺势接多信号。',
            chapterRef: '第04章 · 顺势交易',
          });
        }
        if (bullPullbackCount >= 2) bullPullbackCount = 0;
      }
    } else if (emaSlope < -0.1) {
      bullPullbackCount = 0;
      inBullPullback = false;
    }

    // 2. Low 1 / Low 2 (Bear Trend Pullback Entry)
    if (emaSlope < -0.14 && (alwaysIn === 'AIS' || c.close < ema + 0.5 * atr)) {
      if (c.high > prev.high || c.close > c.open) {
        inBearPullback = true;
      }
      const brokePriorLow =
        inBearPullback &&
        c.low < prev.low &&
        c.close < c.open &&
        a.closePosition <= 0.42 &&
        c.high >= ema - 1.15 * atr;

      if (brokePriorLow) {
        bearPullbackCount = Math.min(bearPullbackCount + 1, 2);
        inBearPullback = false;
        const type = bearPullbackCount >= 2 ? 'L2' : 'L1';
        if (canEmit(type, i, 7)) {
          const entry = c.low;
          const stop = Math.max(c.high, prev.high) + atr * 0.2;
          const risk = Math.max(stop - entry, atr * 0.6);
          signals.push({
            id: `${type}-${i}`,
            barIndex: i,
            type,
            category: 'trend',
            direction: 'bear',
            shortTag: type,
            nameZh: type === 'L2' ? 'Low 2 二次顺势做空' : 'Low 1 首次反弹做空',
            nameEn: type === 'L2' ? 'Low 2 Bear Flag' : 'Low 1 Pullback',
            confidence: type === 'L2' ? 78 : 66,
            entryPrice: entry,
            stopPrice: stop,
            targetPrice: entry - risk * (type === 'L2' ? 2.0 : 1.5),
            reasonZh:
              type === 'L2'
                ? '空头趋势两段反弹受阻于20EMA后下破前低，经典的二次入场做空信号。'
                : '急跌后的首次反抽受阻并跌破前一根低点，顺势跟空点位。',
            chapterRef: '第04章 · 顺势交易',
          });
        }
        if (bearPullbackCount >= 2) bearPullbackCount = 0;
      }
    } else if (emaSlope > 0.1) {
      bearPullbackCount = 0;
      inBearPullback = false;
    }

    // 3. Strong Breakout (2 consecutive strong trend bars breaking recent range)
    const prevA = anatomies[i - 1];
    if (
      a.isTrendBar &&
      prevA.isTrendBar &&
      a.direction === 'bull' &&
      prevA.direction === 'bull' &&
      c.close > recent12High &&
      canEmit('BREAKOUT_BULL', i, 10)
    ) {
      const stop = Math.min(c.low, prev.low) - atr * 0.25;
      const risk = Math.max(c.close - stop, atr * 0.8);
      signals.push({
        id: `BO-BULL-${i}`,
        barIndex: i,
        type: 'BREAKOUT_BULL',
        category: 'trend',
        direction: 'bull',
        shortTag: 'BO↑',
        nameZh: '强多头突破 (Spike)',
        nameEn: 'Bull Breakout Spike',
        confidence: 74,
        entryPrice: c.close,
        stopPrice: stop,
        targetPrice: c.close + risk * 1.8,
        reasonZh: '连续两根实体饱满的多头趋势棒放量突破近12根K线高点，确立Always-In Long。',
        chapterRef: '第04章 · 突破入场',
      });
    } else if (
      a.isTrendBar &&
      prevA.isTrendBar &&
      a.direction === 'bear' &&
      prevA.direction === 'bear' &&
      c.close < recent12Low &&
      canEmit('BREAKOUT_BEAR', i, 10)
    ) {
      const stop = Math.max(c.high, prev.high) + atr * 0.25;
      const risk = Math.max(stop - c.close, atr * 0.8);
      signals.push({
        id: `BO-BEAR-${i}`,
        barIndex: i,
        type: 'BREAKOUT_BEAR',
        category: 'trend',
        direction: 'bear',
        shortTag: 'BO↓',
        nameZh: '强空头突破 (Spike)',
        nameEn: 'Bear Breakout Spike',
        confidence: 75,
        entryPrice: c.close,
        stopPrice: stop,
        targetPrice: c.close - risk * 1.8,
        reasonZh: '连续两根实体饱满的空头趋势棒跌破前低支撑，空头主导市场节奏。',
        chapterRef: '第04章 · 突破入场',
      });
    }

    // 4. Failed Breakout (Reversal Trap at Range Extreme)
    if (i >= 18) {
      const boxSlice = candles.slice(i - 18, i - 2);
      const boxHigh = Math.max(...boxSlice.map((x) => x.high));
      const boxLow = Math.min(...boxSlice.map((x) => x.low));
      const boxHeight = boxHigh - boxLow;

      // Bearish Failed Breakout (bull trap above range)
      if (
        boxHeight > atr * 1.5 &&
        (prev.high > boxHigh || c.high > boxHigh) &&
        c.close < boxHigh - boxHeight * 0.08 &&
        c.close < c.open &&
        a.closePosition <= 0.38 &&
        canEmit('FAILED_BO_TOP', i, 10)
      ) {
        const stop = Math.max(c.high, prev.high) + atr * 0.2;
        signals.push({
          id: `FB-TOP-${i}`,
          barIndex: i,
          type: 'FAILED_BO_TOP',
          category: 'range',
          direction: 'bear',
          shortTag: 'FB顶',
          nameZh: '顶部失败突破 (多头陷阱)',
          nameEn: 'Failed Bull Breakout',
          confidence: 73,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: boxLow + boxHeight * 0.25,
          reasonZh: '向上刺破区间上沿后迅速被拉回并收出看跌K线，80%区间突破易失败的经典反做点。',
          chapterRef: '第05/06章 · 失败突破',
        });
      }

      // Bullish Failed Breakout (bear trap below range)
      if (
        boxHeight > atr * 1.5 &&
        (prev.low < boxLow || c.low < boxLow) &&
        c.close > boxLow + boxHeight * 0.08 &&
        c.close > c.open &&
        a.closePosition >= 0.62 &&
        canEmit('FAILED_BO_BOTTOM', i, 10)
      ) {
        const stop = Math.min(c.low, prev.low) - atr * 0.2;
        signals.push({
          id: `FB-BOT-${i}`,
          barIndex: i,
          type: 'FAILED_BO_BOTTOM',
          category: 'range',
          direction: 'bull',
          shortTag: 'FB底',
          nameZh: '底部失败突破 (空头陷阱)',
          nameEn: 'Failed Bear Breakout',
          confidence: 73,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: boxHigh - boxHeight * 0.25,
          reasonZh: '向下假跌破区间下沿后迅速收回并收于高位，诱空止损单触发后的高盈亏比多点。',
          chapterRef: '第05/06章 · 失败突破',
        });
      }
    }

    // 5. Micro Double Top / Micro Double Bottom
    if (i >= 4) {
      const lookbackBars = [candles[i - 1], candles[i - 2]];
      const matchedHigh = lookbackBars.find(
        (b) => Math.abs(b.high - c.high) <= atr * 0.16 && c.high >= recent12High * 0.996
      );
      if (
        matchedHigh &&
        c.close < c.open &&
        a.closePosition <= 0.36 &&
        a.emaDistanceAtr > 0.3 &&
        canEmit('MICRO_DT', i, 9)
      ) {
        const stop = Math.max(c.high, matchedHigh.high) + atr * 0.2;
        const risk = Math.max(stop - c.close, atr * 0.6);
        signals.push({
          id: `MDT-${i}`,
          barIndex: i,
          type: 'MICRO_DT',
          category: 'reversal',
          direction: 'bear',
          shortTag: '微双顶',
          nameZh: '微型双顶 (Micro DT)',
          nameEn: 'Micro Double Top',
          confidence: 65,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: c.close - risk * 1.8,
          reasonZh: '相邻K线在阻力高位形成几乎等高的两次测试并收跌，买盘在顶部受阻。',
          chapterRef: '第05章 · 反转交易',
        });
      }

      const matchedLow = lookbackBars.find(
        (b) => Math.abs(b.low - c.low) <= atr * 0.16 && c.low <= recent12Low * 1.004
      );
      if (
        matchedLow &&
        c.close > c.open &&
        a.closePosition >= 0.64 &&
        a.emaDistanceAtr < -0.3 &&
        canEmit('MICRO_DB', i, 9)
      ) {
        const stop = Math.min(c.low, matchedLow.low) - atr * 0.2;
        const risk = Math.max(c.close - stop, atr * 0.6);
        signals.push({
          id: `MDB-${i}`,
          barIndex: i,
          type: 'MICRO_DB',
          category: 'reversal',
          direction: 'bull',
          shortTag: '微双底',
          nameZh: '微型双底 (Micro DB)',
          nameEn: 'Micro Double Bottom',
          confidence: 65,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: c.close + risk * 1.8,
          reasonZh: '相邻K线在低位两次精准测试同一支撑并收阳，空头下推失败。',
          chapterRef: '第05章 · 反转交易',
        });
      }
    }

    // 6. Climax Exhaustion Warning
    if (a.isClimax && Math.abs(a.emaDistanceAtr) >= 2.0) {
      if (a.direction === 'bull' && canEmit('CLIMAX_BUY', i, 12)) {
        signals.push({
          id: `CLX-B-${i}`,
          barIndex: i,
          type: 'CLIMAX_BUY',
          category: 'reversal',
          direction: 'bear',
          shortTag: '买高潮',
          nameZh: '买入高潮预警 (Buying Climax)',
          nameEn: 'Buying Climax',
          confidence: 62,
          entryPrice: c.low,
          stopPrice: c.high + atr * 0.3,
          targetPrice: ema,
          reasonZh: '远离20EMA逾2倍ATR的超大阳线，属于情绪宣泄高潮，切忌盲目追高，防范TBTL回调。',
          chapterRef: '第02章 · 高潮与真空',
        });
      } else if (a.direction === 'bear' && canEmit('CLIMAX_SELL', i, 12)) {
        signals.push({
          id: `CLX-S-${i}`,
          barIndex: i,
          type: 'CLIMAX_SELL',
          category: 'reversal',
          direction: 'bull',
          shortTag: '卖高潮',
          nameZh: '卖出高潮预警 (Selling Climax)',
          nameEn: 'Selling Climax',
          confidence: 62,
          entryPrice: c.high,
          stopPrice: c.low - atr * 0.3,
          targetPrice: ema,
          reasonZh: '远离20EMA逾2倍ATR的恐慌急跌大阴线，往往临近阶段性卖盘枯竭，留意止跌信号棒。',
          chapterRef: '第02章 · 高潮与真空',
        });
      }
    }

    // 7. ii Breakout Mode (Two consecutive Inside Bars)
    if (i >= 2 && a.isInside && anatomies[i - 1].isInside && canEmit('II_BREAKOUT', i, 10)) {
      const dir = emaSlope >= 0 ? 'bull' : 'bear';
      const entry = dir === 'bull' ? c.high : c.low;
      const stop = dir === 'bull' ? c.low - atr * 0.15 : c.high + atr * 0.15;
      const risk = Math.max(Math.abs(entry - stop), atr * 0.45);
      signals.push({
        id: `II-${i}`,
        barIndex: i,
        type: 'II_BREAKOUT',
        category: 'range',
        direction: dir,
        shortTag: 'ii',
        nameZh: '双内包棒突破模式 (ii)',
        nameEn: 'ii Breakout Mode',
        confidence: 68,
        entryPrice: entry,
        stopPrice: stop,
        targetPrice: dir === 'bull' ? entry + risk * 2.0 : entry - risk * 2.0,
        reasonZh: '连续两根内包棒极致压缩波动，市场处于突破前夜，顺主趋势方向挂止损单入场。',
        chapterRef: '第01/06章 · 内包棒',
      });
    }
  }

  // 8. Structural Multi-Bar Patterns from Swings: Wedge (3 Pushes) & Major Trend Reversal (MTR)
  const swingHighs = swings.filter((s) => s.kind === 'high');
  const swingLows = swings.filter((s) => s.kind === 'low');

  for (let k = 2; k < swingHighs.length; k++) {
    const p1 = swingHighs[k - 2];
    const p2 = swingHighs[k - 1];
    const p3 = swingHighs[k];
    if (
      p3.barIndex - p1.barIndex <= 48 &&
      p2.price > p1.price &&
      p3.price > p2.price
    ) {
      const gain1 = p2.price - p1.price;
      const gain2 = p3.price - p2.price;
      // Three pushes with decelerating upside momentum = Wedge Top
      if (gain2 <= gain1 * 1.15 && canEmit('WEDGE_TOP', p3.barIndex, 14)) {
        const barIdx = Math.min(p3.barIndex + 1, candles.length - 1);
        const c = candles[barIdx];
        const atr = Math.max(atr14[barIdx], 1e-8);
        const stop = p3.price + atr * 0.25;
        const risk = Math.max(stop - c.close, atr * 0.8);
        signals.push({
          id: `WEDGE-TOP-${barIdx}`,
          barIndex: barIdx,
          type: 'WEDGE_TOP',
          category: 'reversal',
          direction: 'bear',
          shortTag: '楔形顶',
          nameZh: '三推楔形顶反转 (Wedge Top)',
          nameEn: 'Wedge Top Reversal',
          confidence: 79,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: c.close - risk * 2.2,
          reasonZh: '多头连续三推创新高但推升斜率衰减，动能衰竭信号明确，预期至少两段向下回调（TBTL）。',
          chapterRef: '第05章 · 楔形三推衰竭',
        });
      }
    }

    // Major Trend Reversal Top (Lower High after Higher High + EMA break)
    if (
      p3.barIndex - p2.barIndex >= 5 &&
      p3.barIndex - p2.barIndex <= 32 &&
      p2.price > p1.price &&
      p3.price < p2.price &&
      p3.price > p1.price * 0.985
    ) {
      const betweenSlice = candles.slice(p2.barIndex, p3.barIndex);
      const brokeEma = betweenSlice.some((x, offset) => x.close < ema20[p2.barIndex + offset]);
      if (brokeEma && canEmit('MTR_TOP', p3.barIndex, 16)) {
        const barIdx = Math.min(p3.barIndex + 1, candles.length - 1);
        const c = candles[barIdx];
        const atr = Math.max(atr14[barIdx], 1e-8);
        const stop = p3.price + atr * 0.25;
        const risk = Math.max(stop - c.close, atr * 0.9);
        signals.push({
          id: `MTR-TOP-${barIdx}`,
          barIndex: barIdx,
          type: 'MTR_TOP',
          category: 'reversal',
          direction: 'bear',
          shortTag: 'MTR顶',
          nameZh: '主要趋势反转·做空 (LH MTR)',
          nameEn: 'Lower High Major Trend Reversal',
          confidence: 82,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: c.close - risk * 2.4,
          reasonZh: '先跌破上升趋势线/20EMA，随后二次测试前高形成次高点（Lower High），具备高盈亏比波段做空条件。',
          chapterRef: '第05章 · 主要趋势反转',
        });
      }
    }
  }

  for (let k = 2; k < swingLows.length; k++) {
    const p1 = swingLows[k - 2];
    const p2 = swingLows[k - 1];
    const p3 = swingLows[k];
    if (
      p3.barIndex - p1.barIndex <= 48 &&
      p2.price < p1.price &&
      p3.price < p2.price
    ) {
      const drop1 = p1.price - p2.price;
      const drop2 = p2.price - p3.price;
      if (drop2 <= drop1 * 1.15 && canEmit('WEDGE_BOTTOM', p3.barIndex, 14)) {
        const barIdx = Math.min(p3.barIndex + 1, candles.length - 1);
        const c = candles[barIdx];
        const atr = Math.max(atr14[barIdx], 1e-8);
        const stop = p3.price - atr * 0.25;
        const risk = Math.max(c.close - stop, atr * 0.8);
        signals.push({
          id: `WEDGE-BOT-${barIdx}`,
          barIndex: barIdx,
          type: 'WEDGE_BOTTOM',
          category: 'reversal',
          direction: 'bull',
          shortTag: '楔形底',
          nameZh: '三推楔形底反转 (Wedge Bottom)',
          nameEn: 'Wedge Bottom Reversal',
          confidence: 80,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: c.close + risk * 2.2,
          reasonZh: '空头三段下推创新低但下跌幅度递减，卖压衰竭，看涨两段式反弹至通道起点。',
          chapterRef: '第05章 · 楔形三推衰竭',
        });
      }
    }

    // Major Trend Reversal Bottom (Higher Low after Lower Low + EMA break)
    if (
      p3.barIndex - p2.barIndex >= 5 &&
      p3.barIndex - p2.barIndex <= 32 &&
      p2.price < p1.price &&
      p3.price > p2.price &&
      p3.price < p1.price * 1.015
    ) {
      const betweenSlice = candles.slice(p2.barIndex, p3.barIndex);
      const brokeEma = betweenSlice.some((x, offset) => x.close > ema20[p2.barIndex + offset]);
      if (brokeEma && canEmit('MTR_BOTTOM', p3.barIndex, 16)) {
        const barIdx = Math.min(p3.barIndex + 1, candles.length - 1);
        const c = candles[barIdx];
        const atr = Math.max(atr14[barIdx], 1e-8);
        const stop = p3.price - atr * 0.25;
        const risk = Math.max(c.close - stop, atr * 0.9);
        signals.push({
          id: `MTR-BOT-${barIdx}`,
          barIndex: barIdx,
          type: 'MTR_BOTTOM',
          category: 'reversal',
          direction: 'bull',
          shortTag: 'MTR底',
          nameZh: '主要趋势反转·做多 (HL MTR)',
          nameEn: 'Higher Low Major Trend Reversal',
          confidence: 82,
          entryPrice: c.close,
          stopPrice: stop,
          targetPrice: c.close + risk * 2.4,
          reasonZh: '突破下降趋势线与20EMA后回踩不破前低，构筑更高低点（Higher Low），结构反转确立。',
          chapterRef: '第05章 · 主要趋势反转',
        });
      }
    }
  }

  return signals.sort((a, b) => a.barIndex - b.barIndex);
}

export function detectMarketStructure(
  candles: Candle[],
  ema20: number[],
  atr14: number[],
  swings: SwingPoint[]
): MarketStructure {
  const trendLines: TrendLineSegment[] = [];
  const tradingRanges: TradingRangeBox[] = [];
  const measuredMoves: MeasuredMoveProjection[] = [];
  const magnets: MagnetLevel[] = [];

  const n = candles.length;
  if (n < 15) {
    return { ema20, atr14, swings, trendLines, tradingRanges, measuredMoves, magnets };
  }

  // Construct active trendline & parallel channel from recent swings
  const recentHighs = swings.filter((s) => s.kind === 'high' && s.barIndex >= n - 75);
  const recentLows = swings.filter((s) => s.kind === 'low' && s.barIndex >= n - 75);

  if (recentHighs.length >= 2) {
    const h1 = recentHighs[recentHighs.length - 2];
    const h2 = recentHighs[recentHighs.length - 1];
    if (h2.barIndex > h1.barIndex) {
      const slope = (h2.price - h1.price) / (h2.barIndex - h1.barIndex);
      const endIdx = n - 1;
      const projectedEnd = h2.price + slope * (endIdx - h2.barIndex);
      trendLines.push({
        id: 'tl-upper',
        kind: slope < 0 ? 'trendline' : 'channel',
        direction: slope < 0 ? 'bear' : 'bull',
        startIndex: h1.barIndex,
        startPrice: h1.price,
        endIndex: endIdx,
        endPrice: projectedEnd,
      });
    }
  }

  if (recentLows.length >= 2) {
    const l1 = recentLows[recentLows.length - 2];
    const l2 = recentLows[recentLows.length - 1];
    if (l2.barIndex > l1.barIndex) {
      const slope = (l2.price - l1.price) / (l2.barIndex - l1.barIndex);
      const endIdx = n - 1;
      const projectedEnd = l2.price + slope * (endIdx - l2.barIndex);
      trendLines.push({
        id: 'tl-lower',
        kind: slope > 0 ? 'trendline' : 'channel',
        direction: slope > 0 ? 'bull' : 'bear',
        startIndex: l1.barIndex,
        startPrice: l1.price,
        endIndex: endIdx,
        endPrice: projectedEnd,
      });
    }
  }

  // Detect a prominent Trading Range window where price overlaps significantly without net drift
  const windowSize = 24;
  for (let start = 10; start <= n - windowSize; start += 14) {
    const slice = candles.slice(start, start + windowSize);
    const high = Math.max(...slice.map((c) => c.high));
    const low = Math.min(...slice.map((c) => c.low));
    const netDrift = Math.abs(slice[slice.length - 1].close - slice[0].open);
    const avgAtr = atr14[start + windowSize - 1] || 1;
    let emaCrosses = 0;
    for (let j = start + 1; j < start + windowSize; j++) {
      const prevAbove = candles[j - 1].close >= ema20[j - 1];
      const currAbove = candles[j].close >= ema20[j];
      if (prevAbove !== currAbove) emaCrosses++;
    }
    if (high - low > avgAtr * 2.2 && netDrift < (high - low) * 0.36 && emaCrosses >= 2) {
      tradingRanges.push({
        id: `tr-${start}`,
        startIndex: start,
        endIndex: start + windowSize - 1,
        high,
        low,
        midpoint: (high + low) / 2,
      });
    }
  }

  // Compute AB = CD Measured Move projection from the most recent strong impulse leg
  const lookbackStart = Math.max(0, n - 45);
  let maxLegRatio = 0;
  let bestMove: MeasuredMoveProjection | null = null;
  for (let i = lookbackStart; i < n - 6; i++) {
    const legEnd = i + 5;
    const diff = candles[legEnd].close - candles[i].open;
    const ratio = Math.abs(diff) / Math.max(atr14[legEnd], 1e-8);
    if (ratio > maxLegRatio && ratio >= 2.2) {
      maxLegRatio = ratio;
      const dir = diff > 0 ? 'bull' : 'bear';
      const legStartPrice = dir === 'bull' ? candles[i].low : candles[i].high;
      const legMidPrice = dir === 'bull' ? candles[legEnd].high : candles[legEnd].low;
      const targetPrice = legMidPrice + (legMidPrice - legStartPrice);
      bestMove = {
        id: `mm-${i}`,
        direction: dir,
        startIndex: i,
        breakoutIndex: legEnd,
        legStartPrice,
        legMidPrice,
        targetPrice,
        labelZh: dir === 'bull' ? 'MM 测量上涨目标 (AB=CD)' : 'MM 测量下跌目标 (AB=CD)',
      };
    }
  }
  if (bestMove) measuredMoves.push(bestMove);

  // Key Magnets (20 EMA, last swing high/low, active MM target)
  const lastIdx = n - 1;
  magnets.push({
    id: 'mag-ema',
    price: ema20[lastIdx],
    labelZh: '20 EMA 均线磁吸位',
    kind: 'ema',
  });
  if (recentHighs.length > 0) {
    const sh = recentHighs[recentHighs.length - 1];
    magnets.push({
      id: 'mag-sh',
      price: sh.price,
      labelZh: '前波段高点阻力',
      kind: 'swing_high',
    });
  }
  if (recentLows.length > 0) {
    const sl = recentLows[recentLows.length - 1];
    magnets.push({
      id: 'mag-sl',
      price: sl.price,
      labelZh: '前波段低点支撑',
      kind: 'swing_low',
    });
  }
  if (bestMove) {
    magnets.push({
      id: 'mag-mm',
      price: bestMove.targetPrice,
      labelZh: 'AB=CD 测量移动目标',
      kind: 'measured_move',
    });
  }

  return {
    ema20,
    atr14,
    swings,
    trendLines,
    tradingRanges,
    measuredMoves,
    magnets,
  };
}

/**
 * Causal 16-row Fusion HUD calculation strictly up to `upToIndex` (zero lookahead).
 * Maps Al Brooks Price Action principles onto the 16 quantitative rows from the user's reference table.
 */
export function computeFusionHud(
  candles: Candle[],
  anatomies: BarAnatomy[],
  signals: PatternSignal[],
  ema20: number[],
  atr14: number[],
  swings: SwingPoint[],
  upToIndex: number
): FusionHudMetrics {
  const idx = clamp(upToIndex, 0, candles.length - 1);
  const c = candles[idx];
  const atr = Math.max(atr14[idx] || 0.0001, 1e-8);
  const ema = ema20[idx] ?? c.close;

  // 1. Trend Score (0 = Extreme Bearish, 50 = Neutral Range, 100 = Extreme Bullish)
  const lookback = Math.min(idx, 18);
  const emaSlopeAtr =
    lookback >= 5 ? (ema - ema20[idx - Math.min(idx, 8)]) / atr : 0;
  const distEmaAtr = (c.close - ema) / atr;

  let barsAboveEma = 0;
  const emaWindow = Math.min(idx + 1, 14);
  for (let i = idx - emaWindow + 1; i <= idx; i++) {
    if (candles[i].close > ema20[i]) barsAboveEma++;
  }
  const emaPositionRatio = barsAboveEma / Math.max(emaWindow, 1); // 0..1

  const rawTrend =
    50 +
    clamp(emaSlopeAtr * 9.5, -20, 20) +
    clamp(distEmaAtr * 4.5, -10, 10) +
    (emaPositionRatio - 0.5) * 20;
  const trendScore = roundTo(clamp(rawTrend, 10, 90), 1);

  // 2. Momentum Score (0 = Strong Bear Momentum, 50 = Balanced, 100 = Strong Bull Momentum)
  const momWindow = Math.min(idx + 1, 6);
  let weightedBodySum = 0;
  let weightTotal = 0;
  for (let k = 0; k < momWindow; k++) {
    const bi = idx - k;
    const bar = candles[bi];
    const an = anatomies[bi];
    const weight = momWindow - k;
    const signedBody = ((bar.close - bar.open) / atr) * (0.65 + an.bodyRatio * 0.7);
    weightedBodySum += signedBody * weight;
    weightTotal += weight;
  }
  const avgSignedMomentum = weightedBodySum / Math.max(weightTotal, 1);
  const momentumScore = roundTo(clamp(50 + avgSignedMomentum * 28, 12, 88), 1);

  // 3. Volatility Score (ATR percentile relative to recent 45 bars)
  const volStart = Math.max(0, idx - 44);
  const atrSlice = atr14.slice(volStart, idx + 1);
  const minAtr = Math.min(...atrSlice);
  const maxAtr = Math.max(...atrSlice);
  const relVol = maxAtr > minAtr ? (atr - minAtr) / (maxAtr - minAtr) : 0.5;
  const currentBarRangeRatio = (c.high - c.low) / atr;
  const volatilityScore = roundTo(
    clamp(relVol * 65 + clamp(currentBarRangeRatio * 18, 5, 35), 8, 96),
    1
  );

  // 4. Structure Score (0 - 100): How clean the Al Brooks structure is (swing HH/HL or LH/LL alignment + low bar overlap)
  const causalSwings = swings.filter((s) => s.barIndex <= idx - 2);
  const cHighs = causalSwings.filter((s) => s.kind === 'high').slice(-3);
  const cLows = causalSwings.filter((s) => s.kind === 'low').slice(-3);

  let swingAlignment = 0;
  if (cHighs.length >= 2) {
    const hDiff = cHighs[cHighs.length - 1].price - cHighs[cHighs.length - 2].price;
    if ((trendScore >= 50 && hDiff > 0) || (trendScore < 50 && hDiff < 0)) {
      swingAlignment += 18;
    }
  }
  if (cLows.length >= 2) {
    const lDiff = cLows[cLows.length - 1].price - cLows[cLows.length - 2].price;
    if ((trendScore >= 50 && lDiff > 0) || (trendScore < 50 && lDiff < 0)) {
      swingAlignment += 18;
    }
  }

  // Overlap check across last 8 bars (less overlap = cleaner trend channel; high overlap = barbwire)
  let overlapSum = 0;
  let overlapCount = 0;
  for (let i = Math.max(1, idx - 7); i <= idx; i++) {
    const curr = candles[i];
    const prev = candles[i - 1];
    const overlap = Math.max(0, Math.min(curr.high, prev.high) - Math.max(curr.low, prev.low));
    const union = Math.max(curr.high, prev.high) - Math.min(curr.low, prev.low);
    overlapSum += union > 0 ? overlap / union : 0.5;
    overlapCount++;
  }
  const avgOverlap = overlapCount > 0 ? overlapSum / overlapCount : 0.5;
  const trendClarity = Math.abs(trendScore - 50) * 0.55;
  const overlapClarity = (1 - avgOverlap) * 42;
  const recentSignals = signals.filter((s) => s.barIndex <= idx && idx - s.barIndex <= 6);
  const signalBonus = recentSignals.length > 0 ? 12 : 0;

  const structureScore = roundTo(
    clamp(32 + swingAlignment + trendClarity * 0.65 + overlapClarity * 0.65 + signalBonus, 24, 96),
    1
  );

  // 5. Volume Score (current 3-bar volume vs 20-bar average volume)
  const volAvgStart = Math.max(0, idx - 19);
  const avgVol20 =
    candles.slice(volAvgStart, idx + 1).reduce((acc, x) => acc + x.volume, 0) /
    Math.max(idx - volAvgStart + 1, 1);
  const recentVol3 =
    candles.slice(Math.max(0, idx - 2), idx + 1).reduce((acc, x) => acc + x.volume, 0) /
    Math.min(idx + 1, 3);
  const volumeScore = roundTo(clamp((recentVol3 / Math.max(avgVol20, 1)) * 46, 12, 98), 1);

  // 6. Directional Probability (Bull % vs Bear %) — calibrated to Al Brooks' realistic 40% - 75% bands
  const latestSignal = recentSignals.length > 0 ? recentSignals[recentSignals.length - 1] : null;
  let signalNudge = 0;
  if (latestSignal) {
    const decay = 1 - (idx - latestSignal.barIndex) / 8;
    signalNudge = (latestSignal.direction === 'bull' ? 1 : -1) * 9.5 * decay;
  }

  const directionalComposite =
    (trendScore - 50) * 0.52 +
    (momentumScore - 50) * 0.36 +
    signalNudge;

  const bullProb = roundTo(clamp(50 + directionalComposite * 0.62, 22, 78), 1);
  const bearProb = roundTo(100 - bullProb, 1);
  const winRateScore = roundTo(Math.max(bullProb, bearProb), 1);

  // 7. Always-In & Market Cycle State
  const isBarbwire = avgOverlap >= 0.62 && Math.abs(trendScore - 50) < 12;
  const isClimaxNow = anatomies[idx].isClimax && Math.abs(anatomies[idx].emaDistanceAtr) >= 2.0;
  const isTightChannel = avgOverlap < 0.42 && Math.abs(trendScore - 50) >= 24;
  const isSpike = Math.abs(momentumScore - 50) >= 28 && Math.abs(trendScore - 50) >= 22;

  let marketState = '标准趋势';
  if (isClimaxNow) {
    marketState = '高潮衰竭 (Climax)';
  } else if (isBarbwire) {
    marketState = '铁丝网/紧区间';
  } else if (Math.abs(trendScore - 50) < 11) {
    marketState = '交易区间 (TR)';
  } else if (isSpike) {
    marketState = '强突破趋势 (Spike)';
  } else if (isTightChannel) {
    marketState = '窄通道趋势';
  } else if (Math.abs(trendScore - 50) < 20) {
    marketState = '宽通道趋势';
  }

  let alwaysIn: AlwaysInState = 'TR';
  let alwaysInLabelZh = '区间双向博弈 (TR)';
  let currentBias: BiasZh = '中性观望';
  if (bullProb >= 56.5) {
    alwaysIn = 'AIL';
    alwaysInLabelZh = 'Always-In Long (只做多)';
    currentBias = '偏多看涨';
  } else if (bearProb >= 56.5) {
    alwaysIn = 'AIS';
    alwaysInLabelZh = 'Always-In Short (只做空)';
    currentBias = '偏空看跌';
  }

  // 8. Current Trend Description
  let currentTrend = '震荡整理';
  if (trendScore <= 24) currentTrend = '看跌 (强劲)';
  else if (trendScore <= 38) currentTrend = '看跌 (延续)';
  else if (trendScore < 46) currentTrend = '偏空 (弱势)';
  else if (trendScore <= 54) currentTrend = '横盘震荡';
  else if (trendScore < 62) currentTrend = '偏多 (试探)';
  else if (trendScore < 76) currentTrend = '看涨 (稳健)';
  else currentTrend = '看涨 (强劲)';

  // 9. Overall Signal & Suggested Action
  let overallSignal: OverallSignalZh = '观望';
  let suggestedAction: SuggestedActionZh = '空仓观望';
  if (bullProb >= 68 && structureScore >= 65) {
    overallSignal = '强烈买入';
    suggestedAction = '做多';
  } else if (bullProb >= 57.5) {
    overallSignal = '买入';
    suggestedAction = '做多';
  } else if (bearProb >= 68 && structureScore >= 65) {
    overallSignal = '强烈卖出';
    suggestedAction = '做空';
  } else if (bearProb >= 57.5) {
    overallSignal = '卖出';
    suggestedAction = '做空';
  } else if (marketState === '交易区间 (TR)') {
    overallSignal = '观望';
    suggestedAction = '高抛低吸';
  }

  // 10. Signal Quality
  let signalQuality: SignalQualityZh = '中';
  if (structureScore >= 82 && winRateScore >= 66 && !isBarbwire) {
    signalQuality = '极高';
  } else if (structureScore >= 72 && winRateScore >= 60 && !isBarbwire) {
    signalQuality = '高';
  } else if (isBarbwire || winRateScore < 54) {
    signalQuality = '低';
  }

  // 11. Risk Level
  let riskLevel: RiskLevelZh = '正常';
  if (isClimaxNow || volatilityScore >= 82) {
    riskLevel = '极高';
  } else if (isBarbwire || volatilityScore >= 66) {
    riskLevel = '偏高';
  } else if (volatilityScore <= 34 && structureScore >= 72) {
    riskLevel = '低';
  }

  // 12. Trader's Equation: EV = P * Reward - (1 - P) * Risk
  let entryPrice = c.close;
  let stopPrice =
    alwaysIn === 'AIS' ? c.high + atr * 1.1 : c.low - atr * 1.1;
  let targetPrice =
    alwaysIn === 'AIS' ? c.close - atr * 2.1 : c.close + atr * 2.1;

  if (latestSignal) {
    entryPrice = latestSignal.entryPrice;
    stopPrice = latestSignal.stopPrice;
    targetPrice = latestSignal.targetPrice;
  } else if (alwaysIn === 'TR') {
    const recent15 = candles.slice(Math.max(0, idx - 15), idx + 1);
    const rHigh = Math.max(...recent15.map((x) => x.high));
    const rLow = Math.min(...recent15.map((x) => x.low));
    const nearTop = c.close > (rHigh + rLow) / 2;
    entryPrice = c.close;
    stopPrice = nearTop ? rHigh + atr * 0.4 : rLow - atr * 0.4;
    targetPrice = nearTop ? rLow + (rHigh - rLow) * 0.2 : rHigh - (rHigh - rLow) * 0.2;
  }

  const riskDistance = Math.max(Math.abs(entryPrice - stopPrice), atr * 0.35);
  const rewardDistance = Math.max(Math.abs(targetPrice - entryPrice), atr * 0.4);
  const rewardRiskRatio = roundTo(rewardDistance / riskDistance, 2);
  const p = winRateScore / 100;
  const expectedValueR = roundTo(p * rewardRiskRatio - (1 - p) * 1, 2);
  const isPositive = expectedValueR > 0.1;

  const tradeStyle: TradersEquationResult['tradeStyle'] =
    alwaysIn === 'TR'
      ? '区间反做 Fade'
      : rewardRiskRatio >= 1.75
      ? '波段 Swing'
      : '剥头皮 Scalp';

  const summaryZh = isPositive
    ? `正数学期望 (+${expectedValueR.toFixed(2)}R)：胜率 ${winRateScore.toFixed(1)}% × 盈亏比 ${rewardRiskRatio.toFixed(2)}，满足 Al Brooks 交易者等式准入条件。`
    : `期望偏弱 (${expectedValueR.toFixed(2)}R)：当前盈亏比或胜率不足以覆盖摩擦成本，建议等待二次入场（H2/L2）或更优止损位。`;

  const activePatternSummary = latestSignal
    ? `${latestSignal.nameZh}（第 ${latestSignal.barIndex + 1} 根K线 · ${latestSignal.chapterRef}）`
    : `${anatomies[idx].labelZh} · ${marketState}`;

  return {
    barIndex: idx,
    overallSignal,
    trendScore,
    momentumScore,
    volatilityScore,
    structureScore,
    winRateScore,
    volumeScore,
    atrValue: atr,
    bullProb,
    bearProb,
    currentTrend,
    signalQuality,
    marketState,
    currentBias,
    riskLevel,
    suggestedAction,
    alwaysIn,
    alwaysInLabelZh,
    activePatternSummary,
    tradersEquation: {
      winProb: winRateScore,
      rewardRiskRatio,
      expectedValueR,
      isPositive,
      entryPrice,
      stopPrice,
      targetPrice,
      riskDistance,
      rewardDistance,
      tradeStyle,
      summaryZh,
    },
  };
}

export function analyzePriceAction(
  candles: Candle[],
  activeIndex?: number
): PriceActionAnalysis {
  const closes = candles.map((c) => c.close);
  const ema20 = computeEMA(closes, 20);
  const atr14 = computeATR(candles, 14);
  const anatomies = analyzeBarAnatomy(candles, ema20, atr14);
  const swings = detectSwings(candles, 3, 3);
  const signals = detectPatterns(candles, anatomies, ema20, atr14, swings);
  const structure = detectMarketStructure(candles, ema20, atr14, swings);
  const targetIdx =
    activeIndex !== undefined ? clamp(activeIndex, 0, Math.max(0, candles.length - 1)) : candles.length - 1;
  const hud = computeFusionHud(candles, anatomies, signals, ema20, atr14, swings, targetIdx);

  return {
    candles,
    anatomies,
    signals,
    structure,
    hud,
  };
}
