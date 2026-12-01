import { Candle } from '../src/types/priceAction';

export interface OfflineScenario {
  id: string;
  name: string;
  symbol: string;
  timeframe: string;
  precision: number;
  summary: string;
  candles: Candle[];
}

function makeSeeded(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return function () {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildScenarioCandles(
  count: number,
  startPrice: number,
  stepFn: (i: number, prevClose: number, rand: () => number) => {
    drift: number;
    volatility: number;
    bodyBias: number;
    volBase: number;
  },
  precision: number,
  seed: number,
  timePrefix: string
): Candle[] {
  const rand = makeSeeded(seed);
  const candles: Candle[] = [];
  let prevClose = startPrice;

  for (let i = 0; i < count; i++) {
    const cfg = stepFn(i, prevClose, rand);
    const open = prevClose + (rand() - 0.5) * cfg.volatility * 0.16;
    const bodyMove = cfg.drift + (rand() - 0.5) * cfg.volatility * 0.65;
    const close = Math.max(0.05, open + bodyMove);
    const upperWick =
      cfg.volatility * (0.14 + rand() * (cfg.bodyBias < 0 ? 0.52 : 0.28));
    const lowerWick =
      cfg.volatility * (0.14 + rand() * (cfg.bodyBias > 0 ? 0.52 : 0.28));
    const high = Math.max(open, close) + upperWick;
    const low = Math.max(0.01, Math.min(open, close) - lowerWick);
    const volume = Math.round(cfg.volBase * (0.75 + rand() * 0.65));

    const month = 1 + Math.floor(i / 22);
    const day = 1 + (i % 22);
    const mm = month < 10 ? '0' + month : '' + month;
    const dd = day < 10 ? '0' + day : '' + day;

    candles.push({
      index: i,
      time: timePrefix + '-' + mm + '-' + dd,
      open: Number(open.toFixed(precision)),
      high: Number(high.toFixed(precision)),
      low: Number(low.toFixed(precision)),
      close: Number(close.toFixed(precision)),
      volume,
    });
    prevClose = close;
  }

  return candles;
}

export function getOfflineScenarios(): OfflineScenario[] {
  const bearChannel = buildScenarioCandles(
    86,
    1.185,
    function (i) {
      if (i < 16) {
        return { drift: -0.0005, volatility: 0.008, bodyBias: 0, volBase: 1400 };
      }
      if (i >= 28 && i <= 33) {
        return { drift: 0.0028, volatility: 0.009, bodyBias: 1, volBase: 1200 };
      }
      if (i >= 52 && i <= 57) {
        return { drift: 0.0024, volatility: 0.0095, bodyBias: 1, volBase: 1250 };
      }
      if (i >= 72 && i <= 75) {
        return { drift: 0.0018, volatility: 0.0085, bodyBias: 1, volBase: 1150 };
      }
      return { drift: -0.0034, volatility: 0.0105, bodyBias: -1, volBase: 1750 };
    },
    4,
    1024,
    '2026'
  );

  const bullTrend = buildScenarioCandles(
    86,
    142.0,
    function (i) {
      if (i < 12) {
        return { drift: 0.15, volatility: 1.6, bodyBias: 0, volBase: 2400 };
      }
      if (i >= 12 && i <= 22) {
        return { drift: 1.55, volatility: 1.9, bodyBias: 1, volBase: 3600 };
      }
      if ((i >= 29 && i <= 33) || (i >= 54 && i <= 58)) {
        return { drift: -0.95, volatility: 1.65, bodyBias: -1, volBase: 2100 };
      }
      if (i >= 70 && i <= 73) {
        return { drift: -0.65, volatility: 1.5, bodyBias: -1, volBase: 1950 };
      }
      return { drift: 0.92, volatility: 1.7, bodyBias: 1, volBase: 2800 };
    },
    2,
    2048,
    '2026'
  );

  const wedgeMtr = buildScenarioCandles(
    86,
    58.5,
    function (i) {
      if (i < 18) {
        return { drift: -0.48, volatility: 0.82, bodyBias: -1, volBase: 2600 };
      }
      if (i >= 18 && i <= 24) {
        return { drift: 0.34, volatility: 0.72, bodyBias: 1, volBase: 2100 };
      }
      if (i >= 25 && i <= 36) {
        return { drift: -0.36, volatility: 0.76, bodyBias: -1, volBase: 2400 };
      }
      if (i >= 37 && i <= 42) {
        return { drift: 0.32, volatility: 0.7, bodyBias: 1, volBase: 2000 };
      }
      if (i >= 43 && i <= 51) {
        return { drift: -0.22, volatility: 0.68, bodyBias: -1, volBase: 2200 };
      }
      if (i >= 52 && i <= 63) {
        return { drift: 0.62, volatility: 0.88, bodyBias: 1, volBase: 3400 };
      }
      if (i >= 64 && i <= 70) {
        return { drift: -0.28, volatility: 0.65, bodyBias: -1, volBase: 1900 };
      }
      return { drift: 0.56, volatility: 0.85, bodyBias: 1, volBase: 3100 };
    },
    2,
    4096,
    '2026'
  );

  const tradingRange = buildScenarioCandles(
    86,
    310.0,
    function (i) {
      const phase = i % 24;
      if (phase < 10) {
        return { drift: 1.45, volatility: 3.1, bodyBias: 1, volBase: 2300 };
      }
      if (phase === 10 || phase === 11) {
        return { drift: -0.2, volatility: 4.2, bodyBias: -1, volBase: 3100 };
      }
      if (phase < 22) {
        return { drift: -1.42, volatility: 3.1, bodyBias: -1, volBase: 2300 };
      }
      return { drift: 0.25, volatility: 4.0, bodyBias: 1, volBase: 3000 };
    },
    2,
    8192,
    '2026'
  );

  return [
    {
      id: 'bear-channel',
      name: '空头趋势通道',
      symbol: 'BEAR-CH',
      timeframe: '日K 教学样本',
      precision: 4,
      summary: '对应 16 行量化融合标准空头通道：持续运行于 20EMA 下方，含 L1/L2 顺势反弹卖点。',
      candles: bearChannel,
    },
    {
      id: 'bull-trend',
      name: '多头突破与H2',
      symbol: 'BULL-H2',
      timeframe: '日K 教学样本',
      precision: 2,
      summary: '强突破后转入多头通道，回踩 20EMA 形成高一/高二二次顺势入场架构。',
      candles: bullTrend,
    },
    {
      id: 'wedge-mtr',
      name: '楔形底与MTR反转',
      symbol: 'WEDGE-MTR',
      timeframe: '日K 教学样本',
      precision: 2,
      summary: '空头三推递减构筑楔形底，突破 20EMA 后回踩不破前低确立更高低点反转（HL MTR）。',
      candles: wedgeMtr,
    },
    {
      id: 'trading-range',
      name: '交易区间与假突破',
      symbol: 'RANGE-80',
      timeframe: '日K 教学样本',
      precision: 2,
      summary: '展示 Al Brooks 80% 突破失败惯性：区间边缘假突破反转与高抛低吸结构。',
      candles: tradingRange,
    },
  ];
}
