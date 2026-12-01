import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AiPriceActionRequest,
  buildBrooksAnalysisPrompt,
  parseAiAnalysisReport,
  validateAiAnalysisRequest,
} from './aiAnalysis';

function makeValidRequest(): AiPriceActionRequest {
  const candles = Array.from({ length: 10 }, (_, idx) => ({
    barNumber: idx + 1,
    time: `2026-04-${String(idx + 1).padStart(2, '0')}`,
    open: 1400 + idx * 5,
    high: 1412 + idx * 5,
    low: 1395 + idx * 5,
    close: 1408 + idx * 5,
    volume: 200000 + idx * 10000,
    ema20: 1398 + idx * 4,
    anatomyZh: '多头趋势棒',
  }));

  return {
    symbol: '600519.SS',
    stockName: '贵州茅台',
    currency: 'CNY',
    intervalLabel: '日K',
    pricePrecision: 2,
    activeIndex: 9,
    totalBars: 10,
    atr: 22.5,
    activeCandle: candles[9],
    activeAnatomy: {
      labelZh: '多头趋势棒',
      labelEn: 'Bull Trend Bar',
      noteZh: '高位强势收盘，多头主导。',
      bodyRatio: 0.68,
      closePosition: 0.85,
      upperTailRatio: 0.12,
      lowerTailRatio: 0.2,
      emaDistanceAtr: 0.92,
      isTrendBar: true,
      isReversalBar: false,
      isClimax: false,
      isInside: false,
      isOutside: false,
    },
    hud: {
      overallSignal: '买入',
      trendScore: 71.5,
      momentumScore: 68.0,
      volatilityScore: 44.2,
      structureScore: 76.0,
      winRateScore: 62.5,
      volumeScore: 55.1,
      bullProb: 62.5,
      bearProb: 37.5,
      currentTrend: '看涨 (温和)',
      signalQuality: '高',
      marketState: '窄幅多头通道',
      currentBias: '偏多看涨',
      riskLevel: '正常',
      suggestedAction: '做多',
      alwaysIn: 'AIL',
      alwaysInLabelZh: '始终持多 (AIL)',
      activePatternSummary: 'H2 双段回调买点',
      tradersEquation: {
        probabilityPct: 62.5,
        rewardRiskRatio: 1.8,
        expectedValueR: 0.75,
        tradeStyle: '波段持有',
        entryPrice: 1458,
        stopPrice: 1432,
        targetPrice: 1505,
      },
    },
    recentCandles: candles,
    recentSignals: [
      {
        barNumber: 9,
        nameZh: 'H2 双段回调买点',
        direction: 'bull',
        category: 'trend',
        entryPrice: 1455,
        stopPrice: 1430,
        targetPrice: 1500,
        reasonZh: '多头趋势中回踩 20EMA 后形成高二信号棒。',
      },
    ],
    magnets: [{ labelZh: '20 EMA 均线', price: 1434 }],
  };
}

test('validateAiAnalysisRequest accepts valid causal stock payload', () => {
  const req = makeValidRequest();
  const res = validateAiAnalysisRequest(req);
  assert.equal(res.ok, true);
});

test('validateAiAnalysisRequest rejects malformed or oversized payloads', () => {
  assert.equal(validateAiAnalysisRequest(null).ok, false);
  assert.equal(validateAiAnalysisRequest({ symbol: '' }).ok, false);

  const tooFew = makeValidRequest();
  tooFew.recentCandles = tooFew.recentCandles.slice(0, 2);
  assert.equal(validateAiAnalysisRequest(tooFew).ok, false);

  const badPrice = makeValidRequest();
  badPrice.recentCandles[0].close = -10;
  assert.equal(validateAiAnalysisRequest(badPrice).ok, false);
});

test('buildBrooksAnalysisPrompt includes stock metadata, HUD, signals, and recent bars', () => {
  const req = makeValidRequest();
  const prompt = buildBrooksAnalysisPrompt(req);
  assert.match(prompt, /贵州茅台 \(600519\.SS\)/);
  assert.match(prompt, /Always-In：始终持多 \(AIL\)/);
  assert.match(prompt, /H2 双段回调买点/);
  assert.match(prompt, /#10 \(2026-04-10\)/);
});

test('parseAiAnalysisReport parses structured JSON and strips code fences', () => {
  const raw = '```json\n' + JSON.stringify({
    headlineZh: '窄幅多头通道中的顺势回调买点',
    marketContextZh: '当前处于始终持多阶段，价格稳居 20EMA 上方。',
    trendAndReversalZh: '趋势动量健康，暂无明显顶部反转结构。',
    keyPatternCommentaryZh: 'Bar #9 触发 H2 双段回调买点，Bar #10 强阳线确认跟随。',
    tradePlan: {
      bias: '做多',
      setupTypeZh: 'H2 顺势回调',
      entryZoneZh: '1453 - 1458',
      stopLossZh: '1430 下方',
      targetZoneZh: '1500 - 1505',
      tradersEquationNoteZh: '胜率约 60%+，盈亏比 1.8R，符合波段持仓等式。',
    },
    riskWarningsZh: ['避免远离 20EMA 时追高', '若连续出现长上影十字星需防范转入交易区间'],
    invalidationZh: '有效跌破 1430 关键波段低点且收大阴线，多头延续观点失效。',
  }) + '\n```';

  const parsed = parseAiAnalysisReport(raw);
  assert.equal(parsed.tradePlan.bias, '做多');
  assert.equal(parsed.riskWarningsZh.length, 2);
  assert.match(parsed.invalidationZh, /1430/);
});

test('parseAiAnalysisReport throws on invalid JSON or missing required fields', () => {
  assert.throws(() => parseAiAnalysisReport('not json'));
  assert.throws(() => parseAiAnalysisReport(JSON.stringify({ headlineZh: 'only headline' })));
});
