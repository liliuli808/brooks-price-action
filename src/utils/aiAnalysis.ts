import type {
  BarAnatomy,
  Candle,
  FusionHudMetrics,
  MagnetLevel,
  PatternSignal,
  PriceActionAnalysis,
} from '../types/priceAction.ts';

export interface AiAnalysisCandleSummary {
  barNumber: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  ema20: number;
  anatomyZh: string;
}

export interface AiAnalysisSignalSummary {
  barNumber: number;
  nameZh: string;
  direction: 'bull' | 'bear';
  category: 'trend' | 'reversal' | 'range';
  entryPrice: number;
  stopPrice: number;
  targetPrice: number;
  reasonZh: string;
}

export interface AiAnalysisMagnetSummary {
  labelZh: string;
  price: number;
}

export interface AiPriceActionRequest {
  symbol: string;
  stockName: string;
  currency: string;
  intervalLabel: string;
  pricePrecision: number;
  activeIndex: number;
  totalBars: number;
  atr: number;
  activeCandle: AiAnalysisCandleSummary;
  activeAnatomy: {
    labelZh: string;
    labelEn: string;
    noteZh: string;
    bodyRatio: number;
    closePosition: number;
    upperTailRatio: number;
    lowerTailRatio: number;
    emaDistanceAtr: number;
    isTrendBar: boolean;
    isReversalBar: boolean;
    isClimax: boolean;
    isInside: boolean;
    isOutside: boolean;
  };
  hud: {
    overallSignal: string;
    trendScore: number;
    momentumScore: number;
    volatilityScore: number;
    structureScore: number;
    winRateScore: number;
    volumeScore: number;
    bullProb: number;
    bearProb: number;
    currentTrend: string;
    signalQuality: string;
    marketState: string;
    currentBias: string;
    riskLevel: string;
    suggestedAction: string;
    alwaysIn: 'AIL' | 'AIS' | 'TR';
    alwaysInLabelZh: string;
    activePatternSummary: string;
    tradersEquation: {
      probabilityPct: number;
      rewardRiskRatio: number;
      expectedValueR: number;
      tradeStyle: string;
      entryPrice: number;
      stopPrice: number;
      targetPrice: number;
    };
  };
  recentCandles: AiAnalysisCandleSummary[];
  recentSignals: AiAnalysisSignalSummary[];
  magnets: AiAnalysisMagnetSummary[];
}

export interface AiTradePlan {
  bias: '做多' | '做空' | '高抛低吸' | '观望等待';
  setupTypeZh: string;
  entryZoneZh: string;
  stopLossZh: string;
  targetZoneZh: string;
  tradersEquationNoteZh: string;
}

export interface AiPriceActionReport {
  headlineZh: string;
  marketContextZh: string;
  trendAndReversalZh: string;
  keyPatternCommentaryZh: string;
  tradePlan: AiTradePlan;
  riskWarningsZh: string[];
  invalidationZh: string;
}

export interface AiPriceActionResponse {
  report: AiPriceActionReport;
  model: string;
  generatedAt: string;
  symbol: string;
  barIndex: number;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isNonEmptyStr(v: unknown, maxLen: number): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

export function buildAiAnalysisRequest(params: {
  symbol: string;
  stockName: string;
  currency: string;
  intervalLabel: string;
  pricePrecision: number;
  analysis: PriceActionAnalysis;
}): AiPriceActionRequest {
  const { symbol, stockName, currency, intervalLabel, pricePrecision, analysis } = params;
  const activeIdx = analysis.hud.barIndex;
  const candles: Candle[] = analysis.candles;
  const anatomies: BarAnatomy[] = analysis.anatomies;
  const ema20Arr = analysis.structure.ema20;
  const atr = analysis.structure.atr14[activeIdx] || 0.01;

  const startIdx = Math.max(0, activeIdx - 27);
  const recentCandles: AiAnalysisCandleSummary[] = [];
  for (let i = startIdx; i <= activeIdx; i++) {
    const c = candles[i];
    const a = anatomies[i];
    recentCandles.push({
      barNumber: i + 1,
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
      ema20: Number((ema20Arr[i] ?? c.close).toFixed(pricePrecision)),
      anatomyZh: a?.labelZh ?? '常规K线',
    });
  }

  const activeBar = recentCandles[recentCandles.length - 1];
  const actAnat = anatomies[activeIdx];
  const hud: FusionHudMetrics = analysis.hud;

  const recentSignals: AiAnalysisSignalSummary[] = analysis.signals
    .filter((s: PatternSignal) => s.barIndex <= activeIdx)
    .slice(-10)
    .map((s) => ({
      barNumber: s.barIndex + 1,
      nameZh: s.nameZh,
      direction: s.direction,
      category: s.category,
      entryPrice: s.entryPrice,
      stopPrice: s.stopPrice,
      targetPrice: s.targetPrice,
      reasonZh: s.reasonZh,
    }));

  const magnets: AiAnalysisMagnetSummary[] = analysis.structure.magnets
    .slice(0, 8)
    .map((m: MagnetLevel) => ({
      labelZh: m.labelZh,
      price: m.price,
    }));

  return {
    symbol,
    stockName,
    currency,
    intervalLabel,
    pricePrecision,
    activeIndex: activeIdx,
    totalBars: candles.length,
    atr,
    activeCandle: activeBar,
    activeAnatomy: {
      labelZh: actAnat.labelZh,
      labelEn: actAnat.labelEn,
      noteZh: actAnat.noteZh,
      bodyRatio: Number(actAnat.bodyRatio.toFixed(3)),
      closePosition: Number(actAnat.closePosition.toFixed(3)),
      upperTailRatio: Number(actAnat.upperTailRatio.toFixed(3)),
      lowerTailRatio: Number(actAnat.lowerTailRatio.toFixed(3)),
      emaDistanceAtr: Number(actAnat.emaDistanceAtr.toFixed(2)),
      isTrendBar: actAnat.isTrendBar,
      isReversalBar: actAnat.isReversalBar,
      isClimax: actAnat.isClimax,
      isInside: actAnat.isInside,
      isOutside: actAnat.isOutside,
    },
    hud: {
      overallSignal: hud.overallSignal,
      trendScore: hud.trendScore,
      momentumScore: hud.momentumScore,
      volatilityScore: hud.volatilityScore,
      structureScore: hud.structureScore,
      winRateScore: hud.winRateScore,
      volumeScore: hud.volumeScore,
      bullProb: hud.bullProb,
      bearProb: hud.bearProb,
      currentTrend: hud.currentTrend,
      signalQuality: hud.signalQuality,
      marketState: hud.marketState,
      currentBias: hud.currentBias,
      riskLevel: hud.riskLevel,
      suggestedAction: hud.suggestedAction,
      alwaysIn: hud.alwaysIn,
      alwaysInLabelZh: hud.alwaysInLabelZh,
      activePatternSummary: hud.activePatternSummary,
      tradersEquation: {
        probabilityPct: hud.tradersEquation.winProb,
        rewardRiskRatio: hud.tradersEquation.rewardRiskRatio,
        expectedValueR: hud.tradersEquation.expectedValueR,
        tradeStyle: hud.tradersEquation.tradeStyle,
        entryPrice: hud.tradersEquation.entryPrice,
        stopPrice: hud.tradersEquation.stopPrice,
        targetPrice: hud.tradersEquation.targetPrice,
      },
    },
    recentCandles,
    recentSignals,
    magnets,
  };
}

export function validateAiAnalysisRequest(
  input: unknown
): { ok: true; value: AiPriceActionRequest } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: '请求体必须为 JSON 对象。' };
  }
  const obj = input as Record<string, unknown>;

  if (!isNonEmptyStr(obj.symbol, 24)) {
    return { ok: false, error: '缺少有效的股票代码 symbol。' };
  }
  if (!isNonEmptyStr(obj.stockName, 60)) {
    return { ok: false, error: '缺少有效的股票名称 stockName。' };
  }
  if (!isNonEmptyStr(obj.currency, 12) || !isNonEmptyStr(obj.intervalLabel, 24)) {
    return { ok: false, error: '缺少币种或周期参数。' };
  }
  if (
    !isFiniteNum(obj.pricePrecision) ||
    obj.pricePrecision < 0 ||
    obj.pricePrecision > 6 ||
    !isFiniteNum(obj.activeIndex) ||
    obj.activeIndex < 0 ||
    !isFiniteNum(obj.totalBars) ||
    obj.totalBars < 5 ||
    !isFiniteNum(obj.atr) ||
    obj.atr < 0
  ) {
    return { ok: false, error: 'K线索引或精度参数无效。' };
  }

  if (!Array.isArray(obj.recentCandles) || obj.recentCandles.length < 5 || obj.recentCandles.length > 40) {
    return { ok: false, error: 'K线序列数量需在 5 至 40 根之间。' };
  }

  for (const c of obj.recentCandles) {
    if (!c || typeof c !== 'object') {
      return { ok: false, error: 'K线数组包含非法项。' };
    }
    const bar = c as Record<string, unknown>;
    if (
      !isFiniteNum(bar.barNumber) ||
      !isNonEmptyStr(bar.time, 32) ||
      !isFiniteNum(bar.open) ||
      !isFiniteNum(bar.high) ||
      !isFiniteNum(bar.low) ||
      !isFiniteNum(bar.close) ||
      !isFiniteNum(bar.ema20) ||
      bar.open <= 0 ||
      bar.high <= 0 ||
      bar.low <= 0 ||
      bar.close <= 0
    ) {
      return { ok: false, error: 'K线 OHLC 或 20EMA 数值异常。' };
    }
  }

  if (!obj.activeCandle || typeof obj.activeCandle !== 'object') {
    return { ok: false, error: '缺少当前分析K线数据。' };
  }
  if (!obj.activeAnatomy || typeof obj.activeAnatomy !== 'object') {
    return { ok: false, error: '缺少当前K线解剖数据。' };
  }
  if (!obj.hud || typeof obj.hud !== 'object') {
    return { ok: false, error: '缺少量化趋势融合面板数据。' };
  }
  if (!Array.isArray(obj.recentSignals) || obj.recentSignals.length > 15) {
    return { ok: false, error: '识别信号数组格式或数量无效。' };
  }
  if (!Array.isArray(obj.magnets) || obj.magnets.length > 12) {
    return { ok: false, error: '磁吸位数组格式或数量无效。' };
  }

  return { ok: true, value: obj as unknown as AiPriceActionRequest };
}

export function buildBrooksAnalysisPrompt(req: AiPriceActionRequest): string {
  const p = req.pricePrecision;
  const fmt = (n: number) => n.toFixed(p);

  const candleLines = req.recentCandles
    .map(
      (c) =>
        `#${c.barNumber} (${c.time}) O:${fmt(c.open)} H:${fmt(c.high)} L:${fmt(c.low)} C:${fmt(
          c.close
        )} EMA20:${fmt(c.ema20)} Vol:${Math.round(c.volume)} [${c.anatomyZh}]`
    )
    .join('\n');

  const signalLines =
    req.recentSignals.length > 0
      ? req.recentSignals
          .map(
            (s) =>
              `- Bar #${s.barNumber} ${s.nameZh} (${s.direction === 'bull' ? '看涨' : '看跌'}) 入场:${fmt(
                s.entryPrice
              )} 止损:${fmt(s.stopPrice)} 目标:${fmt(s.targetPrice)} | ${s.reasonZh}`
          )
          .join('\n')
      : '- 近期暂无明确规则形态触发';

  const magnetLines =
    req.magnets.length > 0
      ? req.magnets.map((m) => `${m.labelZh}: ${fmt(m.price)}`).join('；')
      : '暂无显著磁吸位';

  const te = req.hud.tradersEquation;

  return [
    `标的：${req.stockName} (${req.symbol}) | 周期：${req.intervalLabel} | 计价币种：${req.currency}`,
    `当前复盘位置：Bar #${req.activeIndex + 1} / ${req.totalBars} (${req.activeCandle.time}) | 当前收盘：${fmt(
      req.activeCandle.close
    )} | ATR(14)：${req.atr.toFixed(Math.max(2, p))}`,
    '',
    '【1. 量化融合指标（截至当前K线）】',
    `综合信号：${req.hud.overallSignal} | 市场周期：${req.hud.marketState} | Always-In：${req.hud.alwaysInLabelZh} (${req.hud.alwaysIn})`,
    `趋势评分：${req.hud.trendScore.toFixed(1)} | 动量评分：${req.hud.momentumScore.toFixed(
      1
    )} | 结构评分：${req.hud.structureScore.toFixed(1)} | 波动率评分：${req.hud.volatilityScore.toFixed(
      1
    )} | 成交量评分：${req.hud.volumeScore.toFixed(1)}`,
    `看涨概率：${req.hud.bullProb.toFixed(1)}% vs 看跌概率：${req.hud.bearProb.toFixed(
      1
    )}% | 信号质量：${req.hud.signalQuality} | 风险等级：${req.hud.riskLevel} | 建议方向：${req.hud.suggestedAction}`,
    `规则引擎交易者等式：胜率 ${te.probabilityPct.toFixed(1)}%，盈亏比 ${te.rewardRiskRatio.toFixed(
      2
    )}R，期望值 ${te.expectedValueR >= 0 ? '+' : ''}${te.expectedValueR.toFixed(2)}R (${te.tradeStyle})，参考入场 ${fmt(
      te.entryPrice
    )} / 止损 ${fmt(te.stopPrice)} / 目标 ${fmt(te.targetPrice)}`,
    '',
    '【2. 当前K线解剖】',
    `定性：${req.activeAnatomy.labelZh} (${req.activeAnatomy.labelEn})`,
    `实体占比 ${(req.activeAnatomy.bodyRatio * 100).toFixed(1)}%，收盘相对位置 ${(
      req.activeAnatomy.closePosition * 100
    ).toFixed(0)}%，上/下影线比 ${(req.activeAnatomy.upperTailRatio * 100).toFixed(0)}% / ${(
      req.activeAnatomy.lowerTailRatio * 100
    ).toFixed(0)}%，距20EMA ${req.activeAnatomy.emaDistanceAtr >= 0 ? '+' : ''}${req.activeAnatomy.emaDistanceAtr} ATR`,
    `备注：${req.activeAnatomy.noteZh}`,
    '',
    '【3. 近期识别到的 Al Brooks 形态信号】',
    signalLines,
    '',
    '【4. 关键磁吸位与测量位】',
    magnetLines,
    '',
    `【5. 最近 ${req.recentCandles.length} 根裸K序列（按时间顺序，仅含当前及历史数据）】`,
    candleLines,
    '',
    '请严格基于以上真实历史价格数据与 Al Brooks 裸K价格行为体系，输出结构化 JSON 深度盘面解读。所有价格区间必须严格对应上述真实报价，不得编造不存在的价格或未来行情。',
  ].join('\n');
}

const VALID_BIASES = new Set(['做多', '做空', '高抛低吸', '观望等待']);

export function parseAiAnalysisReport(rawText: string): AiPriceActionReport {
  const trimmed = rawText.trim();
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('AI 返回内容不是有效的 JSON 结构');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('AI 返回内容结构异常');
  }

  const obj = parsed as Record<string, unknown>;
  const tradePlan = obj.tradePlan as Record<string, unknown> | undefined;

  if (
    typeof obj.headlineZh !== 'string' ||
    !obj.headlineZh.trim() ||
    typeof obj.marketContextZh !== 'string' ||
    !obj.marketContextZh.trim() ||
    typeof obj.trendAndReversalZh !== 'string' ||
    !obj.trendAndReversalZh.trim() ||
    typeof obj.keyPatternCommentaryZh !== 'string' ||
    !obj.keyPatternCommentaryZh.trim() ||
    typeof obj.invalidationZh !== 'string' ||
    !obj.invalidationZh.trim() ||
    !tradePlan ||
    typeof tradePlan !== 'object'
  ) {
    throw new Error('AI 分析报告缺少关键结构字段');
  }

  const rawBias = typeof tradePlan.bias === 'string' ? tradePlan.bias.trim() : '观望等待';
  const safeBias = (VALID_BIASES.has(rawBias) ? rawBias : '观望等待') as AiTradePlan['bias'];

  const warnings = Array.isArray(obj.riskWarningsZh)
    ? obj.riskWarningsZh
        .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        .slice(0, 5)
    : [];

  return {
    headlineZh: obj.headlineZh.trim(),
    marketContextZh: obj.marketContextZh.trim(),
    trendAndReversalZh: obj.trendAndReversalZh.trim(),
    keyPatternCommentaryZh: obj.keyPatternCommentaryZh.trim(),
    tradePlan: {
      bias: safeBias,
      setupTypeZh:
        typeof tradePlan.setupTypeZh === 'string' && tradePlan.setupTypeZh.trim()
          ? tradePlan.setupTypeZh.trim()
          : '等待明确信号棒确认',
      entryZoneZh:
        typeof tradePlan.entryZoneZh === 'string' && tradePlan.entryZoneZh.trim()
          ? tradePlan.entryZoneZh.trim()
          : '等待突破或回调确认',
      stopLossZh:
        typeof tradePlan.stopLossZh === 'string' && tradePlan.stopLossZh.trim()
          ? tradePlan.stopLossZh.trim()
          : '置于信号棒或波段极值外侧',
      targetZoneZh:
        typeof tradePlan.targetZoneZh === 'string' && tradePlan.targetZoneZh.trim()
          ? tradePlan.targetZoneZh.trim()
          : '前高/前低及等距测量位',
      tradersEquationNoteZh:
        typeof tradePlan.tradersEquationNoteZh === 'string' && tradePlan.tradersEquationNoteZh.trim()
          ? tradePlan.tradersEquationNoteZh.trim()
          : '需满足正向交易者等式后再入场。',
    },
    riskWarningsZh:
      warnings.length > 0
        ? warnings
        : ['注意交易区间内 80% 突破尝试倾向失败，避免在区间中部追单。'],
    invalidationZh: obj.invalidationZh.trim(),
  };
}
