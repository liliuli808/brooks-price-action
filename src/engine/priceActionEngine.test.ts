import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePriceAction,
  computeATR,
  computeEMA,
  computeFusionHud,
} from './priceActionEngine';
import { parseOhlcvCsv } from './csvParser';
import { MARKET_SCENARIOS } from '../data/scenarios';
import { Candle } from '../types/priceAction';

test('computeEMA tracks exponential moving average accurately', () => {
  const vals = [10, 10, 10, 10, 10, 20];
  const ema = computeEMA(vals, 3);
  assert.equal(ema.length, vals.length);
  assert.equal(ema[0], 10);
  assert.equal(ema[4], 10);
  // k = 2/(3+1) = 0.5 -> 20*0.5 + 10*0.5 = 15
  assert.equal(ema[5], 15);
});

test('computeATR handles true range including price gaps', () => {
  const candles: Candle[] = [
    { index: 0, time: 't0', open: 100, high: 105, low: 95, close: 100, volume: 100 },
    // Gap up: prevClose=100, low=110, high=115 -> TR = 115 - 100 = 15
    { index: 1, time: 't1', open: 112, high: 115, low: 110, close: 114, volume: 100 },
  ];
  const atr = computeATR(candles, 14);
  assert.equal(atr[0], 10);
  assert.equal(atr[1], 12.5);
});

test('bear channel scenario yields bearish sell HUD matching trend direction', () => {
  const scenario = MARKET_SCENARIOS.find((s) => s.id === 'bear-channel-l2')!;
  const analysis = analyzePriceAction(scenario.candles);
  assert.equal(analysis.candles.length, scenario.candles.length);
  assert.ok(analysis.hud.bearProb > 55, `Expected bearProb > 55, got ${analysis.hud.bearProb}`);
  assert.equal(
    analysis.hud.bullProb + analysis.hud.bearProb,
    100,
    'Bull and bear probabilities must sum to 100'
  );
  assert.ok(
    analysis.hud.overallSignal === '卖出' || analysis.hud.overallSignal === '强烈卖出',
    `Expected bearish signal, got ${analysis.hud.overallSignal}`
  );
  assert.equal(analysis.hud.currentBias, '偏空看跌');
  assert.equal(analysis.hud.suggestedAction, '做空');
  assert.ok(analysis.signals.length >= 3, 'Expected multiple detected price action signals');
});

test('bull trend scenario yields bullish buy HUD and H1/H2/BO signals', () => {
  const scenario = MARKET_SCENARIOS.find((s) => s.id === 'bull-trend-h2')!;
  const analysis = analyzePriceAction(scenario.candles);
  assert.ok(analysis.hud.bullProb > 55, `Expected bullProb > 55, got ${analysis.hud.bullProb}`);
  assert.ok(
    analysis.hud.overallSignal === '买入' || analysis.hud.overallSignal === '强烈买入',
    `Expected bullish signal, got ${analysis.hud.overallSignal}`
  );
  assert.equal(analysis.hud.currentBias, '偏多看涨');
  const hasBullSignal = analysis.signals.some((s) => s.direction === 'bull');
  assert.equal(hasBullSignal, true);
});

test('wedge bottom and climax top scenarios detect reversal patterns', () => {
  const wedgeBot = MARKET_SCENARIOS.find((s) => s.id === 'wedge-bottom-mtr')!;
  const analysisBot = analyzePriceAction(wedgeBot.candles);
  assert.ok(
    analysisBot.signals.some((s) => s.category === 'reversal' || s.type === 'WEDGE_BOTTOM' || s.type === 'MTR_BOTTOM'),
    'Expected reversal pattern in wedge-bottom-mtr scenario'
  );

  const wedgeTop = MARKET_SCENARIOS.find((s) => s.id === 'climax-wedge-top')!;
  const analysisTop = analyzePriceAction(wedgeTop.candles);
  assert.ok(
    analysisTop.signals.some((s) => s.category === 'reversal'),
    'Expected reversal pattern in climax-wedge-top scenario'
  );
});

test('computeFusionHud is strictly causal (zero lookahead when inspecting earlier bars)', () => {
  const scenario = MARKET_SCENARIOS[0];
  const full = analyzePriceAction(scenario.candles, 55);

  const truncated = scenario.candles.slice(0, 56);
  const partial = analyzePriceAction(truncated, 55);

  assert.equal(full.hud.trendScore, partial.hud.trendScore);
  assert.equal(full.hud.momentumScore, partial.hud.momentumScore);
  assert.equal(full.hud.volatilityScore, partial.hud.volatilityScore);
  assert.equal(full.hud.volumeScore, partial.hud.volumeScore);
  assert.equal(full.hud.atrValue, partial.hud.atrValue);
});

test('Trader Equation computes expected value R accurately', () => {
  const scenario = MARKET_SCENARIOS[0];
  const analysis = analyzePriceAction(scenario.candles);
  const te = analysis.hud.tradersEquation;
  assert.ok(te.riskDistance > 0);
  assert.ok(te.rewardDistance > 0);
  const expected =
    Math.round(((te.winProb / 100) * te.rewardRiskRatio - (1 - te.winProb / 100)) * 100) / 100;
  assert.ok(Math.abs(te.expectedValueR - expected) <= 0.02);
});

test('parseOhlcvCsv validates bad inputs and parses valid OHLCV rows', () => {
  const emptyRes = parseOhlcvCsv('');
  assert.ok(emptyRes.error);

  const shortRes = parseOhlcvCsv('time,open,high,low,close\n1,10,11,9,10.5');
  assert.ok(shortRes.error);

  const rows = ['time,open,high,low,close,volume'];
  for (let i = 0; i < 30; i++) {
    const o = 100 + i * 0.5;
    rows.push(`T${i},${o},${o + 1},${o - 0.5},${o + 0.6},${1000 + i * 10}`);
  }
  const okRes = parseOhlcvCsv(rows.join('\n'));
  assert.equal(okRes.error, undefined);
  assert.equal(okRes.candles?.length, 30);

  // Invalid high < close
  rows[5] = 'T4,102,101,100,103,1000';
  const badHigh = parseOhlcvCsv(rows.join('\n'));
  assert.ok(badHigh.error);
});
