export interface Candle {
  index: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type BarClassification =
  | 'bull_trend'
  | 'bear_trend'
  | 'bull_reversal'
  | 'bear_reversal'
  | 'doji'
  | 'inside'
  | 'outside';

export interface BarAnatomy {
  index: number;
  classification: BarClassification;
  labelZh: string;
  labelEn: string;
  direction: 'bull' | 'bear' | 'neutral';
  range: number;
  body: number;
  bodyRatio: number;
  upperTailRatio: number;
  lowerTailRatio: number;
  closePosition: number; // 0 = at low, 1 = at high
  isInside: boolean;
  isOutside: boolean;
  isDoji: boolean;
  isTrendBar: boolean;
  isReversalBar: boolean;
  isClimax: boolean;
  emaDistanceAtr: number;
  noteZh: string;
}

export type PatternType =
  | 'H1'
  | 'H2'
  | 'L1'
  | 'L2'
  | 'WEDGE_TOP'
  | 'WEDGE_BOTTOM'
  | 'MTR_TOP'
  | 'MTR_BOTTOM'
  | 'FAILED_BO_TOP'
  | 'FAILED_BO_BOTTOM'
  | 'MICRO_DT'
  | 'MICRO_DB'
  | 'CLIMAX_BUY'
  | 'CLIMAX_SELL'
  | 'BREAKOUT_BULL'
  | 'BREAKOUT_BEAR'
  | 'REVERSAL_BAR_BULL'
  | 'REVERSAL_BAR_BEAR'
  | 'II_BREAKOUT';

export type PatternCategory = 'trend' | 'reversal' | 'range';

export interface PatternSignal {
  id: string;
  barIndex: number;
  type: PatternType;
  category: PatternCategory;
  direction: 'bull' | 'bear';
  shortTag: string;
  nameZh: string;
  nameEn: string;
  confidence: number; // 0 - 100
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  reasonZh: string;
  chapterRef: string;
}

export interface SwingPoint {
  barIndex: number;
  price: number;
  kind: 'high' | 'low';
}

export interface TrendLineSegment {
  id: string;
  kind: 'trendline' | 'channel';
  direction: 'bull' | 'bear';
  startIndex: number;
  startPrice: number;
  endIndex: number;
  endPrice: number;
}

export interface TradingRangeBox {
  id: string;
  startIndex: number;
  endIndex: number;
  high: number;
  low: number;
  midpoint: number;
}

export interface MeasuredMoveProjection {
  id: string;
  direction: 'bull' | 'bear';
  startIndex: number;
  breakoutIndex: number;
  legStartPrice: number;
  legMidPrice: number;
  targetPrice: number;
  labelZh: string;
}

export interface MagnetLevel {
  id: string;
  price: number;
  labelZh: string;
  kind: 'ema' | 'swing_high' | 'swing_low' | 'range_mid' | 'measured_move';
}

export interface MarketStructure {
  ema20: number[];
  atr14: number[];
  swings: SwingPoint[];
  trendLines: TrendLineSegment[];
  tradingRanges: TradingRangeBox[];
  measuredMoves: MeasuredMoveProjection[];
  magnets: MagnetLevel[];
}

export type OverallSignalZh = '强烈买入' | '买入' | '观望' | '卖出' | '强烈卖出';
export type SignalQualityZh = '极高' | '高' | '中' | '低';
export type BiasZh = '偏多看涨' | '偏空看跌' | '中性观望';
export type RiskLevelZh = '低' | '正常' | '偏高' | '极高';
export type SuggestedActionZh = '做多' | '做空' | '高抛低吸' | '空仓观望';
export type AlwaysInState = 'AIL' | 'AIS' | 'TR';

export interface TradersEquationResult {
  winProb: number; // 0 - 100
  rewardRiskRatio: number; // e.g., 1.8
  expectedValueR: number; // e.g., +0.42R
  isPositive: boolean;
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  riskDistance: number;
  rewardDistance: number;
  tradeStyle: '波段 Swing' | '剥头皮 Scalp' | '区间反做 Fade';
  summaryZh: string;
}

export interface FusionHudMetrics {
  barIndex: number;
  overallSignal: OverallSignalZh;
  trendScore: number; // 0 - 100 (higher = stronger bull trend, lower = stronger bear trend)
  momentumScore: number; // 0 - 100
  volatilityScore: number; // 0 - 100
  structureScore: number; // 0 - 100 (structural clarity / alignment quality)
  winRateScore: number; // 0 - 100 %
  volumeScore: number; // 0 - 100
  atrValue: number;
  bullProb: number; // 0 - 100 %
  bearProb: number; // 0 - 100 %
  currentTrend: string;
  signalQuality: SignalQualityZh;
  marketState: string;
  currentBias: BiasZh;
  riskLevel: RiskLevelZh;
  suggestedAction: SuggestedActionZh;
  alwaysIn: AlwaysInState;
  alwaysInLabelZh: string;
  activePatternSummary: string;
  tradersEquation: TradersEquationResult;
}

export interface PriceActionAnalysis {
  candles: Candle[];
  anatomies: BarAnatomy[];
  signals: PatternSignal[];
  structure: MarketStructure;
  hud: FusionHudMetrics;
}

export interface MarketScenario {
  id: string;
  symbol: string;
  timeframe: string;
  titleZh: string;
  subtitleZh: string;
  chapterTag: string;
  pricePrecision: number;
  defaultFocusIndex?: number;
  candles: Candle[];
}

export interface ChartOverlays {
  ema20: boolean;
  patterns: boolean;
  channels: boolean;
  ranges: boolean;
  measuredMoves: boolean;
  barNumbers: boolean;
}
