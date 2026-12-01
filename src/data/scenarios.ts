import { Candle, MarketScenario } from '../types/priceAction';

// Deterministic Mulberry32 PRNG so every scenario renders identically across sessions and tests
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PhaseSpec {
  bars: number;
  drift: number; // per-bar mean price change
  volatility: number; // typical bar range scale
  bodyBias?: number; // 0.3..0.85
  volumeScale?: number;
  customBars?: Record<
    number,
    {
      openOffset?: number;
      bodyDelta: number;
      upperWick: number;
      lowerWick: number;
      volMult?: number;
    }
  >;
}

function buildScenarioCandles(
  startPrice: number,
  seed: number,
  stepMinutes: number,
  phases: PhaseSpec[],
  decimals: number
): Candle[] {
  const rng = createRng(seed);
  const candles: Candle[] = [];
  let price = startPrice;
  const baseTime = new Date(Date.UTC(2026, 10, 28, 1, 0, 0));

  const fmt = (v: number) => Number(v.toFixed(decimals));
  let idx = 0;

  for (const phase of phases) {
    for (let b = 0; b < phase.bars; b++) {
      const ts = new Date(baseTime.getTime() + idx * stepMinutes * 60_000);
      const mm = String(ts.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(ts.getUTCDate()).padStart(2, '0');
      const hh = String(ts.getUTCHours()).padStart(2, '0');
      const min = String(ts.getUTCMinutes()).padStart(2, '0');
      const timeLabel = `${mm}-${dd} ${hh}:${min}`;

      const custom = phase.customBars?.[b];
      let open = price;
      let close: number;
      let high: number;
      let low: number;
      let volMult = phase.volumeScale ?? 1;

      if (custom) {
        open = price + (custom.openOffset ?? 0);
        close = open + custom.bodyDelta;
        high = Math.max(open, close) + Math.max(custom.upperWick, 0);
        low = Math.min(open, close) - Math.max(custom.lowerWick, 0);
        volMult *= custom.volMult ?? 1.2;
      } else {
        const noise = (rng() - 0.5) * 1.45 * phase.volatility;
        const bodyBias = phase.bodyBias ?? 0.56;
        const bodyDelta = phase.drift + noise * bodyBias;
        close = Math.max(open + bodyDelta, startPrice * 0.2);
        const upperWick = rng() * phase.volatility * (bodyDelta > 0 ? 0.35 : 0.6);
        const lowerWick = rng() * phase.volatility * (bodyDelta < 0 ? 0.35 : 0.6);
        high = Math.max(open, close) + upperWick;
        low = Math.min(open, close) - lowerWick;
      }

      const volume = Math.round((850 + rng() * 950) * volMult);
      candles.push({
        index: idx,
        time: timeLabel,
        open: fmt(open),
        high: fmt(high),
        low: fmt(low),
        close: fmt(close),
        volume,
      });

      price = close;
      idx++;
    }
  }

  return candles;
}

// Scenario 1: Bear Spike -> Tight Bear Channel -> Low 2 Short Continuation (Mirrors reference HUD: Bearish Strong / Sell)
const bearChannelCandles = buildScenarioCandles(
  1.86,
  4012,
  15,
  [
    // Initial small top trading range
    { bars: 18, drift: 0.001, volatility: 0.012, bodyBias: 0.45, volumeScale: 0.9 },
    // Bull trap failed breakout
    {
      bars: 6,
      drift: -0.004,
      volatility: 0.014,
      customBars: {
        1: { bodyDelta: 0.018, upperWick: 0.006, lowerWick: 0.003, volMult: 1.4 },
        2: { bodyDelta: -0.022, upperWick: 0.012, lowerWick: 0.002, volMult: 1.7 },
        3: { bodyDelta: -0.016, upperWick: 0.003, lowerWick: 0.003, volMult: 1.5 },
      },
    },
    // Strong Bear Breakout Spike
    {
      bars: 12,
      drift: -0.011,
      volatility: 0.013,
      bodyBias: 0.72,
      volumeScale: 1.45,
      customBars: {
        2: { bodyDelta: -0.019, upperWick: 0.002, lowerWick: 0.002, volMult: 1.8 },
        3: { bodyDelta: -0.021, upperWick: 0.002, lowerWick: 0.003, volMult: 1.9 },
      },
    },
    // 2-Leg ABC Pullback to 20EMA -> Low 2 Short
    {
      bars: 10,
      drift: 0.005,
      volatility: 0.011,
      bodyBias: 0.45,
      volumeScale: 0.85,
      customBars: {
        4: { bodyDelta: -0.009, upperWick: 0.004, lowerWick: 0.002 },
        6: { bodyDelta: 0.011, upperWick: 0.006, lowerWick: 0.002 },
        7: { bodyDelta: -0.014, upperWick: 0.008, lowerWick: 0.002, volMult: 1.5 },
        8: { bodyDelta: -0.015, upperWick: 0.002, lowerWick: 0.002, volMult: 1.6 },
      },
    },
    // Bear Channel Leg 2
    { bars: 18, drift: -0.0075, volatility: 0.012, bodyBias: 0.65, volumeScale: 1.15 },
    // Second 2-Leg Bear Flag -> Low 2 Short continuation right near current edge
    {
      bars: 14,
      drift: 0.0035,
      volatility: 0.011,
      bodyBias: 0.42,
      volumeScale: 0.9,
      customBars: {
        4: { bodyDelta: -0.008, upperWick: 0.005, lowerWick: 0.003 },
        6: { bodyDelta: 0.009, upperWick: 0.006, lowerWick: 0.002 },
        8: { bodyDelta: -0.014, upperWick: 0.007, lowerWick: 0.002, volMult: 1.45 },
        9: { bodyDelta: -0.015, upperWick: 0.003, lowerWick: 0.002, volMult: 1.55 },
        11: { bodyDelta: -0.013, upperWick: 0.003, lowerWick: 0.002, volMult: 1.4 },
        12: { bodyDelta: -0.014, upperWick: 0.002, lowerWick: 0.003, volMult: 1.5 },
        13: { bodyDelta: -0.012, upperWick: 0.003, lowerWick: 0.002, volMult: 1.35 },
      },
    },
    // Fresh steady bear trend continuation to close
    {
      bars: 18,
      drift: -0.0065,
      volatility: 0.011,
      bodyBias: 0.68,
      volumeScale: 1.15,
      customBars: {
        14: { bodyDelta: 0.007, upperWick: 0.006, lowerWick: 0.002 },
        15: { bodyDelta: -0.013, upperWick: 0.006, lowerWick: 0.002, volMult: 1.3 },
        16: { bodyDelta: -0.012, upperWick: 0.002, lowerWick: 0.002, volMult: 1.25 },
        17: { bodyDelta: -0.011, upperWick: 0.003, lowerWick: 0.002, volMult: 1.18 },
      },
    },
  ],
  4
);

// Scenario 2: Bull Spike -> Channel -> High 2 Bull Flag Pullbacks (Classic Trend Following)
const bullTrendCandles = buildScenarioCandles(
  3210,
  7821,
  15,
  [
    { bars: 18, drift: -2.2, volatility: 18, bodyBias: 0.45, volumeScale: 0.9 },
    // Bull Breakout Spike
    {
      bars: 12,
      drift: 16,
      volatility: 19,
      bodyBias: 0.76,
      volumeScale: 1.6,
      customBars: {
        2: { bodyDelta: 26, upperWick: 3, lowerWick: 4, volMult: 1.9 },
        3: { bodyDelta: 28, upperWick: 4, lowerWick: 3, volMult: 2.0 },
      },
    },
    // First High 2 ABC Pullback to 20EMA
    {
      bars: 14,
      drift: -5.5,
      volatility: 16,
      bodyBias: 0.48,
      volumeScale: 0.85,
      customBars: {
        5: { bodyDelta: 12, upperWick: 4, lowerWick: 6 },
        8: { bodyDelta: -11, upperWick: 3, lowerWick: 9 },
        9: { bodyDelta: 19, upperWick: 3, lowerWick: 10, volMult: 1.55 },
        10: { bodyDelta: 21, upperWick: 4, lowerWick: 3, volMult: 1.65 },
      },
    },
    // Bull Channel Advancement
    { bars: 22, drift: 9.5, volatility: 18, bodyBias: 0.66, volumeScale: 1.2 },
    // Second High 2 Pullback + ii Breakout Mode
    {
      bars: 16,
      drift: -3.5,
      volatility: 15,
      bodyBias: 0.45,
      volumeScale: 0.9,
      customBars: {
        5: { bodyDelta: 10, upperWick: 3, lowerWick: 5 },
        7: { bodyDelta: -12, upperWick: 4, lowerWick: 8 },
        8: { bodyDelta: 3, upperWick: 2, lowerWick: 2 },
        9: { bodyDelta: 2, upperWick: 1.5, lowerWick: 1.5 },
        10: { bodyDelta: 22, upperWick: 3, lowerWick: 4, volMult: 1.75 },
        11: { bodyDelta: 20, upperWick: 3, lowerWick: 3, volMult: 1.65 },
      },
    },
    {
      bars: 18,
      drift: 10.2,
      volatility: 17,
      bodyBias: 0.7,
      volumeScale: 1.3,
      customBars: {
        15: { bodyDelta: 18, upperWick: 3, lowerWick: 5, volMult: 1.4 },
        16: { bodyDelta: 17, upperWick: 3, lowerWick: 3, volMult: 1.45 },
        17: { bodyDelta: 15, upperWick: 2, lowerWick: 4, volMult: 1.35 },
      },
    },
  ],
  2
);

// Scenario 3: Wedge Bottom (3 Pushes Down) -> Major Trend Reversal (HL MTR)
const wedgeBottomMtrCandles = buildScenarioCandles(
  96400,
  5519,
  60,
  [
    // Bear leg 1 (Push 1)
    { bars: 18, drift: -260, volatility: 380, bodyBias: 0.68, volumeScale: 1.25 },
    // Pullback 1
    { bars: 9, drift: 190, volatility: 310, bodyBias: 0.5, volumeScale: 0.85 },
    // Bear leg 2 (Push 2 - new low)
    { bars: 14, drift: -220, volatility: 340, bodyBias: 0.62, volumeScale: 1.2 },
    // Pullback 2
    { bars: 8, drift: 165, volatility: 290, bodyBias: 0.48, volumeScale: 0.85 },
    // Bear leg 3 (Push 3 - smaller drop = Wedge Bottom + Selling Climax + Bull Reversal Bar)
    {
      bars: 12,
      drift: -120,
      volatility: 320,
      bodyBias: 0.55,
      volumeScale: 1.35,
      customBars: {
        7: { bodyDelta: -490, upperWick: 60, lowerWick: 180, volMult: 2.1 },
        8: { bodyDelta: 340, upperWick: 70, lowerWick: 380, volMult: 1.9 },
        9: { bodyDelta: 410, upperWick: 60, lowerWick: 80, volMult: 1.8 },
      },
    },
    // Trendline & 20EMA Breakout
    { bars: 12, drift: 260, volatility: 310, bodyBias: 0.68, volumeScale: 1.35 },
    // Test of Low -> Higher Low MTR Bottom
    {
      bars: 12,
      drift: -115,
      volatility: 260,
      bodyBias: 0.46,
      volumeScale: 0.9,
      customBars: {
        7: { bodyDelta: -140, upperWick: 50, lowerWick: 210 },
        8: { bodyDelta: 290, upperWick: 60, lowerWick: 240, volMult: 1.65 },
        9: { bodyDelta: 330, upperWick: 55, lowerWick: 65, volMult: 1.75 },
      },
    },
    // New Bull Swing Launch
    { bars: 17, drift: 245, volatility: 300, bodyBias: 0.68, volumeScale: 1.35 },
  ],
  1
);

// Scenario 4: Trading Range (Buy Low / Sell High + Failed Breakouts Top & Bottom)
const tradingRangeCandles = buildScenarioCandles(
  192.5,
  9104,
  15,
  [
    // Approach into range
    { bars: 14, drift: 0.35, volatility: 1.1, bodyBias: 0.55, volumeScale: 1.0 },
    // Sideways upper test & Failed Bull Breakout
    {
      bars: 16,
      drift: -0.18,
      volatility: 1.15,
      bodyBias: 0.44,
      volumeScale: 0.95,
      customBars: {
        4: { bodyDelta: 1.85, upperWick: 0.65, lowerWick: 0.25, volMult: 1.45 },
        5: { bodyDelta: -2.2, upperWick: 0.9, lowerWick: 0.2, volMult: 1.7 },
      },
    },
    // Decline to Range Low & Failed Bear Breakout
    {
      bars: 18,
      drift: -0.12,
      volatility: 1.1,
      bodyBias: 0.46,
      volumeScale: 0.95,
      customBars: {
        11: { bodyDelta: -1.7, upperWick: 0.25, lowerWick: 0.6, volMult: 1.4 },
        12: { bodyDelta: 2.15, upperWick: 0.2, lowerWick: 0.95, volMult: 1.75 },
      },
    },
    // Rally back to Range Top & Micro Double Top
    {
      bars: 18,
      drift: 0.24,
      volatility: 1.05,
      bodyBias: 0.5,
      volumeScale: 0.95,
      customBars: {
        14: { bodyDelta: 1.1, upperWick: 0.55, lowerWick: 0.2 },
        15: { bodyDelta: -1.35, upperWick: 0.62, lowerWick: 0.25, volMult: 1.5 },
      },
    },
    // Return to midpoint & tight barbwire chop
    {
      bars: 20,
      drift: -0.06,
      volatility: 0.95,
      bodyBias: 0.36,
      volumeScale: 0.85,
      customBars: {
        10: { bodyDelta: -1.5, upperWick: 0.3, lowerWick: 0.7 },
        11: { bodyDelta: 1.75, upperWick: 0.25, lowerWick: 0.85, volMult: 1.5 },
      },
    },
    { bars: 14, drift: 0.04, volatility: 0.88, bodyBias: 0.34, volumeScale: 0.82 },
  ],
  2
);

// Scenario 5: Top Buying Climax -> Wedge Top -> Major Trend Reversal Short (Inspired by Ch.10/11 Case Study)
const climaxWedgeTopCandles = buildScenarioCandles(
  16.4,
  3347,
  60,
  [
    // Push 1 Up
    { bars: 18, drift: 0.14, volatility: 0.22, bodyBias: 0.64, volumeScale: 1.15 },
    // Pullback 1
    { bars: 8, drift: -0.1, volatility: 0.18, bodyBias: 0.45, volumeScale: 0.85 },
    // Push 2 Up
    { bars: 14, drift: 0.13, volatility: 0.22, bodyBias: 0.62, volumeScale: 1.2 },
    // Pullback 2
    { bars: 7, drift: -0.09, volatility: 0.17, bodyBias: 0.44, volumeScale: 0.85 },
    // Push 3 Up -> Buying Climax & Wedge Top Reversal
    {
      bars: 12,
      drift: 0.08,
      volatility: 0.24,
      bodyBias: 0.58,
      volumeScale: 1.5,
      customBars: {
        6: { bodyDelta: 0.54, upperWick: 0.12, lowerWick: 0.05, volMult: 2.3 },
        7: { bodyDelta: -0.44, upperWick: 0.38, lowerWick: 0.06, volMult: 2.1 },
        8: { bodyDelta: -0.36, upperWick: 0.08, lowerWick: 0.05, volMult: 1.8 },
      },
    },
    // Break below 20EMA
    { bars: 12, drift: -0.16, volatility: 0.21, bodyBias: 0.68, volumeScale: 1.35 },
    // Lower High Test (MTR Top)
    {
      bars: 12,
      drift: 0.07,
      volatility: 0.18,
      bodyBias: 0.45,
      volumeScale: 0.9,
      customBars: {
        7: { bodyDelta: 0.12, upperWick: 0.22, lowerWick: 0.05 },
        8: { bodyDelta: -0.28, upperWick: 0.18, lowerWick: 0.04, volMult: 1.65 },
        9: { bodyDelta: -0.31, upperWick: 0.05, lowerWick: 0.05, volMult: 1.75 },
      },
    },
    // Bear Swing Follow-through
    { bars: 17, drift: -0.15, volatility: 0.2, bodyBias: 0.68, volumeScale: 1.35 },
  ],
  2
);

export const MARKET_SCENARIOS: MarketScenario[] = [
  {
    id: 'bear-channel-l2',
    symbol: 'OP/USDT',
    timeframe: '15m',
    titleZh: '空头通道与 Low2 顺势做空',
    subtitleZh: '假突破诱多 → 强空头突破 (Spike) → 两波回调 L2 延续下跌',
    chapterTag: '第02/04章 · 趋势与二次入场',
    pricePrecision: 4,
    candles: bearChannelCandles,
  },
  {
    id: 'bull-trend-h2',
    symbol: 'ETH/USDT',
    timeframe: '15m',
    titleZh: '多头突破与 High2 回调入场',
    subtitleZh: '强突破确立 Always-In Long → 20EMA 回踩 H2/ii 顺势接多',
    chapterTag: '第04章 · 顺势回调编号',
    pricePrecision: 2,
    candles: bullTrendCandles,
  },
  {
    id: 'wedge-bottom-mtr',
    symbol: 'BTC/USDT',
    timeframe: '1H',
    titleZh: '底部三推楔形与 MTR 反转',
    subtitleZh: '卖盘高潮三推衰竭 → 突破20EMA → 次低点 HL 主要趋势反转',
    chapterTag: '第05章 · 楔形与主要趋势反转',
    pricePrecision: 1,
    candles: wedgeBottomMtrCandles,
  },
  {
    id: 'trading-range-fb',
    symbol: 'SOL/USDT',
    timeframe: '15m',
    titleZh: '交易区间失败突破 (高抛低吸)',
    subtitleZh: '区间上沿多头陷阱 FB顶 → 下沿空头陷阱 FB底 → 磁吸中轴回归',
    chapterTag: '第06章 · 交易区间与失败突破',
    pricePrecision: 2,
    candles: tradingRangeCandles,
  },
  {
    id: 'climax-wedge-top',
    symbol: 'SZ002134 复盘模型',
    timeframe: '1H',
    titleZh: '买入高潮与顶部楔形 MTR 急跌',
    subtitleZh: '加速远离20EMA高潮衰竭 → 跌破趋势线 → 次高点 LH 破位',
    chapterTag: '第10/11章 · 完整生命周期复盘',
    pricePrecision: 2,
    candles: climaxWedgeTopCandles,
  },
];
