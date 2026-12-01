import { analyzePriceAction } from '../src/engine/priceActionEngine';
import { parseOhlcvCsv } from '../src/engine/csvParser';
import { Candle, ChartOverlays, PatternCategory, PatternSignal, PriceActionAnalysis } from '../src/types/priceAction';
import { buildAiAnalysisRequest, buildBrooksAnalysisPrompt } from '../src/utils/aiAnalysis';
import { getOfflineScenarios, OfflineScenario } from './scenarios';

interface XhsAiModel {
  generateText(opts: {
    messages: Array<{ role: string; content: string }>;
    max_output_tokens?: number;
    temperature?: number;
  }): Promise<{
    request_id?: string;
    choices?: Array<{ message?: { content?: string } }>;
  }>;
}

interface XhsMiniToolApi {
  getLaunchOptions?: () => Promise<{ miniToolEnv?: { buildVersion?: number | string } }>;
  setStorage?: (opts: { key: string; data: string }) => Promise<{ errMsg?: string }>;
  getStorage?: (opts: { key: string }) => Promise<{ data?: string | null }>;
  writeTempFile?: (opts: { data: string }) => Promise<{ filePath?: string }>;
  saveImageToPhotosAlbum?: (opts: { filePath: string }) => Promise<{ errMsg?: string }>;
}

interface XhsGlobal {
  launchOptions?: { miniToolEnv?: { buildVersion?: number | string } };
  miniTool?: XhsMiniToolApi;
  AI?: {
    createModel: (modelName: string) => XhsAiModel;
  };
}

declare global {
  interface Window {
    xhs?: XhsGlobal;
  }
}

type ViewId = 'chart' | 'equation' | 'handbook';
type DockTabId = 'signals' | 'anatomy' | 'magnets' | 'ai';

const HANDBOOK_ITEMS = [
  {
    title: 'H1 / H2 顺势回调买点',
    tag: '第04章 · 多头顺势',
    scenarioId: 'bull-trend',
    desc: '多头趋势回调中，首次突破前一根K线高点为 H1，二次回踩 20EMA 后再度突破高点为高胜率 H2 买点。',
  },
  {
    title: 'L1 / L2 顺势反弹卖点',
    tag: '第04章 · 空头顺势',
    scenarioId: 'bear-channel',
    desc: '空头趋势反弹受阻于 20EMA 附近，二次下破前一根低点形成 L2 卖点，是空头通道中的核心做空架构。',
  },
  {
    title: '楔形三推反转 (Wedge)',
    tag: '第05章 · 动能衰竭',
    scenarioId: 'wedge-mtr',
    desc: '趋势沿同一方向走出三段递减推力后往往触发至少两段式反向回调（TBTL），是辨识反转起点的重要结构。',
  },
  {
    title: '主要趋势反转 (MTR)',
    tag: '第05章 · 结构逆转',
    scenarioId: 'wedge-mtr',
    desc: '先有效突破原趋势线与 20EMA，再回测原极值形成更高低点（HL）或次高点（LH），盈亏比可达 2R 以上。',
  },
  {
    title: '交易区间 80% 突破失败',
    tag: '第06章 · 区间博弈',
    scenarioId: 'trading-range',
    desc: '在横盘交易区间内，约 80% 的突破尝试最终会回归区间内部；应在边缘寻找假突破反做，避免中部追单。',
  },
  {
    title: 'Always-In 市场周期思维',
    tag: '第02章 · 趋势框架',
    scenarioId: 'bear-channel',
    desc: '时刻自问“若必须持仓，此刻应持多还是持空”：区分强突破、窄通道、宽通道与交易区间，顺大势择时入场。',
  },
];

function supportsFlexGap(): boolean {
  if (!document.body) return false;
  const flex = document.createElement('div');
  flex.style.position = 'absolute';
  flex.style.visibility = 'hidden';
  flex.style.display = 'flex';
  flex.style.flexDirection = 'column';
  flex.style.rowGap = '1px';
  flex.appendChild(document.createElement('div'));
  flex.appendChild(document.createElement('div'));
  document.body.appendChild(flex);
  const ok = flex.scrollHeight === 1;
  if (flex.parentNode) flex.parentNode.removeChild(flex);
  return ok;
}

function getClientVersion(buildVersion: unknown): number {
  return Math.floor((Number(buildVersion) || 0) / 1000);
}

async function getBuildVersion(): Promise<number> {
  const xhs = window.xhs;
  const syncVer =
    xhs && xhs.launchOptions && xhs.launchOptions.miniToolEnv
      ? Number(xhs.launchOptions.miniToolEnv.buildVersion) || 0
      : 0;
  if (syncVer) return syncVer;
  const miniTool = xhs && xhs.miniTool;
  if (!miniTool || typeof miniTool.getLaunchOptions !== 'function') return 0;
  try {
    const opts = await miniTool.getLaunchOptions();
    return Number(opts && opts.miniToolEnv && opts.miniToolEnv.buildVersion) || 0;
  } catch {
    return 0;
  }
}

async function readXhsStorage(key: string): Promise<string | null> {
  const buildVer = await getBuildVersion();
  const miniTool = window.xhs && window.xhs.miniTool;
  if (getClientVersion(buildVer) < 9460 || !miniTool || typeof miniTool.getStorage !== 'function') {
    return null;
  }
  try {
    const res = await miniTool.getStorage({ key });
    return res && typeof res.data === 'string' ? res.data : null;
  } catch {
    return null;
  }
}

async function writeXhsStorage(key: string, value: unknown): Promise<boolean> {
  const buildVer = await getBuildVersion();
  const miniTool = window.xhs && window.xhs.miniTool;
  if (getClientVersion(buildVer) < 9460 || !miniTool || typeof miniTool.setStorage !== 'function') {
    return false;
  }
  try {
    const serialized = JSON.stringify(value);
    const res = await miniTool.setStorage({ key, data: serialized });
    return Boolean(res && res.errMsg === 'setStorage:ok');
  } catch {
    return false;
  }
}

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function boot(): void {
  if (supportsFlexGap()) {
    document.documentElement.classList.add('supports-flex-gap');
  }

  function syncAppHeight(): void {
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    if (vh > 0) {
      document.documentElement.style.setProperty('--app-height', Math.round(vh) + 'px');
    }
  }
  syncAppHeight();
  window.addEventListener('resize', syncAppHeight);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncAppHeight);
  }

  const scenarios = getOfflineScenarios();
  let currentScenario: OfflineScenario = scenarios[0];
  let activeIndex = currentScenario.candles.length - 1;
  let maskFutureBars = false;
  let isPlaying = false;
  let replayTimer: number | null = null;
  let cnColorScheme = false;
  let visibleCount = 62;
  let viewOffset = 0; // bars shifted left from end
  let activeView: ViewId = 'chart';
  let activeDockTab: DockTabId = 'signals';
  let signalFilter: 'all' | PatternCategory = 'all';

  let aiLoading = false;
  let aiOutputText = '';
  let aiErrorText = '';
  let aiGeneratedBar = -1;
  let aiGeneratedSymbol = '';

  const overlays: ChartOverlays = {
    ema20: true,
    patterns: true,
    channels: true,
    ranges: true,
    measuredMoves: true,
    barNumbers: false,
  };

  let currentAnalysis: PriceActionAnalysis = analyzePriceAction(currentScenario.candles, activeIndex);

  // DOM References
  const statusEl = document.getElementById('startup-status');
  const chartCard = document.getElementById('chart-card');
  const canvasWrap = document.getElementById('canvas-wrap');
  const canvas = document.getElementById('kline-canvas') as HTMLCanvasElement | null;
  const chartSymbolEl = document.getElementById('chart-symbol');
  const chartTfEl = document.getElementById('chart-timeframe');
  const chartOhlcEl = document.getElementById('chart-ohlc');
  const replaySlider = document.getElementById('replay-slider') as HTMLInputElement | null;
  const replayCounter = document.getElementById('replay-counter');
  const playReplayBtn = document.getElementById('play-replay-btn');
  const maskFutureCb = document.getElementById('mask-future-cb') as HTMLInputElement | null;
  const colorSchemeBtn = document.getElementById('color-scheme-btn');
  const saveChartBtn = document.getElementById('save-chart-btn');
  const hudHeadLeft = document.getElementById('hud-head-left');
  const hudHeadRight = document.getElementById('hud-head-right');
  const hudTbody = document.getElementById('hud-tbody');
  const alwaysInEl = document.getElementById('always-in-label');
  const verdictSummaryEl = document.getElementById('verdict-summary');
  const hudEvEl = document.getElementById('hud-ev-val');
  const hudEntryEl = document.getElementById('hud-entry');
  const hudStopEl = document.getElementById('hud-stop');
  const hudTargetEl = document.getElementById('hud-target');
  const hudBarMetaEl = document.getElementById('hud-bar-meta');
  const dockBodyEl = document.getElementById('dock-body');
  const signalFiltersEl = document.getElementById('signal-filters');
  const tabSignalsBtn = document.getElementById('tab-signals');
  const tabAnatomyBtn = document.getElementById('tab-anatomy');

  const csvModal = document.getElementById('csv-modal');
  const csvNameInput = document.getElementById('csv-name-input') as HTMLInputElement | null;
  const csvTextarea = document.getElementById('csv-textarea') as HTMLTextAreaElement | null;
  const csvErrorEl = document.getElementById('csv-error');

  // Show native album save button only if container supports it
  const miniToolApi = window.xhs && window.xhs.miniTool;
  if (saveChartBtn && miniToolApi && typeof miniToolApi.saveImageToPhotosAlbum === 'function') {
    saveChartBtn.hidden = false;
  }

  function stopReplay(): void {
    isPlaying = false;
    if (replayTimer !== null) {
      window.clearInterval(replayTimer);
      replayTimer = null;
    }
    if (playReplayBtn) {
      playReplayBtn.textContent = '逐根复盘';
    }
  }

  function recomputeAnalysis(): void {
    currentAnalysis = analyzePriceAction(currentScenario.candles, activeIndex);
  }

  function getBullColor(): string {
    return cnColorScheme ? '#e85656' : '#32b89a';
  }

  function getBearColor(): string {
    return cnColorScheme ? '#32b89a' : '#e85656';
  }

  function getVisibleSlice(): { startIdx: number; endIdx: number } {
    const maxEnd = maskFutureBars ? activeIndex : currentScenario.candles.length - 1;
    const endIdx = Math.max(20, Math.min(maxEnd, maxEnd - viewOffset));
    const startIdx = Math.max(0, endIdx - visibleCount + 1);
    return { startIdx, endIdx };
  }

  function drawChart(): void {
    if (!canvas || !canvasWrap) return;
    const rect = canvasWrap.getBoundingClientRect();
    const cssW = Math.max(260, Math.floor(rect.width));
    const cssH = Math.max(240, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#0f131a';
    ctx.fillRect(0, 0, cssW, cssH);

    const padL = 8;
    const padR = 58;
    const padT = 16;
    const padB = 24;
    const plotW = Math.max(120, cssW - padL - padR);
    const plotH = Math.max(120, cssH - padT - padB);

    const candles = currentAnalysis.candles;
    const ema20 = currentAnalysis.structure.ema20;
    const slice = getVisibleSlice();
    const startIdx = slice.startIdx;
    const endIdx = slice.endIdx;
    const count = Math.max(1, endIdx - startIdx + 1);

    let minP = Infinity;
    let maxP = -Infinity;
    for (let i = startIdx; i <= endIdx; i++) {
      const c = candles[i];
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (overlays.ema20 && ema20[i]) {
        if (ema20[i] < minP) minP = ema20[i];
        if (ema20[i] > maxP) maxP = ema20[i];
      }
    }
    const padPrice = (maxP - minP || 1) * 0.1;
    minP -= padPrice;
    maxP += padPrice;

    const xOf = function (idx: number): number {
      return padL + ((idx - startIdx + 0.5) / count) * plotW;
    };
    const yOf = function (price: number): number {
      return padT + ((maxP - price) / (maxP - minP || 1)) * plotH;
    };

    // Grid lines & right price axis
    ctx.strokeStyle = '#1c222d';
    ctx.lineWidth = 1;
    ctx.font = '10px Menlo, Consolas, monospace';
    ctx.fillStyle = '#7e8896';
    ctx.textAlign = 'left';
    const prec = currentScenario.precision;

    for (let g = 0; g <= 4; g++) {
      const y = padT + (plotH * g) / 4;
      const pVal = maxP - ((maxP - minP) * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.fillText(pVal.toFixed(prec), padL + plotW + 5, y + 3);
    }

    // Trading ranges overlay
    if (overlays.ranges) {
      const ranges = currentAnalysis.structure.tradingRanges;
      for (let r = 0; r < ranges.length; r++) {
        const tr = ranges[r];
        if (tr.endIndex < startIdx || tr.startIndex > endIdx) continue;
        const rx1 = xOf(Math.max(startIdx, tr.startIndex));
        const rx2 = xOf(Math.min(endIdx, tr.endIndex));
        const ry1 = yOf(tr.high);
        const ry2 = yOf(tr.low);
        ctx.fillStyle = 'rgba(76, 154, 255, 0.06)';
        ctx.fillRect(rx1, ry1, Math.max(4, rx2 - rx1), Math.max(4, ry2 - ry1));
        ctx.strokeStyle = 'rgba(76, 154, 255, 0.35)';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(rx1, ry1, Math.max(4, rx2 - rx1), Math.max(4, ry2 - ry1));
        ctx.setLineDash([]);
      }
    }

    // Trendlines & channels overlay
    if (overlays.channels) {
      const tls = currentAnalysis.structure.trendLines;
      for (let t = 0; t < tls.length; t++) {
        const tl = tls[t];
        if (tl.endIndex < startIdx || tl.startIndex > endIdx) continue;
        ctx.strokeStyle = tl.direction === 'bull' ? 'rgba(50, 184, 154, 0.55)' : 'rgba(232, 86, 86, 0.55)';
        ctx.lineWidth = 1.25;
        ctx.setLineDash(tl.kind === 'channel' ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(xOf(tl.startIndex), yOf(tl.startPrice));
        ctx.lineTo(xOf(Math.min(endIdx, tl.endIndex)), yOf(tl.endPrice));
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Measured Move target line
    if (overlays.measuredMoves) {
      const mms = currentAnalysis.structure.measuredMoves;
      for (let m = 0; m < mms.length; m++) {
        const mm = mms[m];
        if (mm.targetPrice < minP || mm.targetPrice > maxP) continue;
        const my = yOf(mm.targetPrice);
        ctx.strokeStyle = 'rgba(224, 164, 59, 0.65)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(xOf(Math.max(startIdx, mm.breakoutIndex)), my);
        ctx.lineTo(padL + plotW, my);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Active bar column highlight
    if (activeIndex >= startIdx && activeIndex <= endIdx) {
      const ax = xOf(activeIndex);
      ctx.strokeStyle = 'rgba(93, 163, 250, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, padT);
      ctx.lineTo(ax, padT + plotH);
      ctx.stroke();
    }

    // Candlesticks
    const stepPx = plotW / count;
    const bodyW = Math.max(2, Math.min(10, Math.floor(stepPx * 0.65)));
    const bullColor = getBullColor();
    const bearColor = getBearColor();

    for (let i = startIdx; i <= endIdx; i++) {
      const c = candles[i];
      const cx = xOf(i);
      const isBull = c.close >= c.open;
      const color = isBull ? bullColor : bearColor;
      const alpha = !maskFutureBars && i > activeIndex ? 0.35 : 1;

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, yOf(c.high));
      ctx.lineTo(cx, yOf(c.low));
      ctx.stroke();

      const yOpen = yOf(c.open);
      const yClose = yOf(c.close);
      const top = Math.min(yOpen, yClose);
      const h = Math.max(1.5, Math.abs(yClose - yOpen));
      ctx.fillStyle = color;
      ctx.fillRect(cx - bodyW / 2, top, bodyW, h);
    }
    ctx.globalAlpha = 1;

    // 20 EMA line
    if (overlays.ema20) {
      ctx.strokeStyle = '#e0a43b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let started = false;
      for (let i = startIdx; i <= endIdx; i++) {
        const val = ema20[i];
        if (!Number.isFinite(val)) continue;
        const x = xOf(i);
        const y = yOf(val);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    // Pattern labels (simple collision avoidance)
    if (overlays.patterns) {
      const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
      const visSigs = currentAnalysis.signals.filter(function (s) {
        return s.barIndex >= startIdx && s.barIndex <= Math.min(endIdx, activeIndex);
      });
      ctx.font = '10px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      for (let k = 0; k < visSigs.length; k++) {
        const s = visSigs[k];
        const bar = candles[s.barIndex];
        const cx = xOf(s.barIndex);
        const label = s.shortTag;
        const tw = Math.ceil(ctx.measureText(label).width) + 8;
        const th = 16;
        let lx = Math.max(padL + 2, Math.min(padL + plotW - tw - 2, cx - tw / 2));
        let ly = s.direction === 'bull' ? yOf(bar.low) + 6 : yOf(bar.high) - th - 6;

        for (let tries = 0; tries < 5; tries++) {
          let overlaps = false;
          for (let p = 0; p < placed.length; p++) {
            const box = placed[p];
            if (lx < box.x + box.w + 2 && lx + tw + 2 > box.x && ly < box.y + box.h + 2 && ly + th + 2 > box.y) {
              overlaps = true;
              break;
            }
          }
          if (!overlaps) break;
          ly += s.direction === 'bull' ? th + 3 : -(th + 3);
        }
        if (ly < padT) ly = padT;
        if (ly + th > padT + plotH) ly = padT + plotH - th;
        placed.push({ x: lx, y: ly, w: tw, h: th });

        ctx.fillStyle = s.direction === 'bull' ? 'rgba(20, 46, 40, 0.92)' : 'rgba(54, 22, 26, 0.92)';
        ctx.strokeStyle = s.direction === 'bull' ? '#32b89a' : '#e85656';
        ctx.lineWidth = 1;
        ctx.fillRect(lx, ly, tw, th);
        ctx.strokeRect(lx, ly, tw, th);
        ctx.fillStyle = s.direction === 'bull' ? '#7ce5cc' : '#ff9f9f';
        ctx.textAlign = 'left';
        ctx.fillText(label, lx + 4, ly + 11.5);
      }
    }

    // Active Close Price Tag on right axis
    const actBar = candles[activeIndex];
    if (actBar) {
      const py = yOf(actBar.close);
      ctx.fillStyle = actBar.close >= actBar.open ? bullColor : bearColor;
      ctx.fillRect(padL + plotW + 1, py - 8, padR - 2, 16);
      ctx.fillStyle = '#0e1116';
      ctx.font = 'bold 10px Menlo, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(actBar.close.toFixed(prec), padL + plotW + 4, py + 3.5);
    }

    // X-axis date ticks (adaptive spacing, avoid edge clipping)
    const maxTicks = Math.max(3, Math.floor(plotW / 86));
    const stepTick = Math.max(1, Math.floor(count / maxTicks));
    ctx.fillStyle = '#7e8896';
    ctx.font = '10px Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    for (let i = startIdx; i <= endIdx; i += stepTick) {
      const tx = xOf(i);
      if (tx < padL + 30 || tx > padL + plotW - 30) continue;
      ctx.fillText(candles[i].time, tx, cssH - 7);
    }

    ctx.restore();
  }

  function renderHud(): void {
    const hud = currentAnalysis.hud;
    const prec = currentScenario.precision;
    const atrDec = prec >= 4 ? 4 : prec >= 2 ? 3 : 2;

    if (hudHeadLeft) hudHeadLeft.textContent = currentScenario.name;
    if (hudHeadRight) hudHeadRight.textContent = currentScenario.symbol;

    const signalTone =
      hud.overallSignal === '强烈买入' || hud.overallSignal === '买入'
        ? 'tone-bull'
        : hud.overallSignal === '强烈卖出' || hud.overallSignal === '卖出'
        ? 'tone-bear'
        : 'tone-neutral';
    const trendTone = hud.trendScore >= 58 ? 'tone-bull' : hud.trendScore <= 42 ? 'tone-bear' : 'tone-neutral';
    const momTone = hud.momentumScore >= 58 ? 'tone-bull' : hud.momentumScore <= 42 ? 'tone-bear' : 'tone-neutral';
    const structTone = hud.structureScore >= 72 ? 'tone-bull' : hud.structureScore <= 45 ? 'tone-bear' : 'tone-neutral';
    const biasTone = hud.currentBias === '偏多看涨' ? 'tone-bull' : hud.currentBias === '偏空看跌' ? 'tone-bear' : 'tone-neutral';
    const actTone = hud.suggestedAction === '做多' ? 'tone-bull' : hud.suggestedAction === '做空' ? 'tone-bear' : 'tone-neutral';
    const riskTone =
      hud.riskLevel === '极高'
        ? 'tone-bear'
        : hud.riskLevel === '偏高'
        ? 'tone-warn'
        : hud.riskLevel === '低'
        ? 'tone-bull'
        : 'tone-neutral';
    const qualTone =
      hud.signalQuality === '极高' || hud.signalQuality === '高'
        ? 'tone-bull'
        : hud.signalQuality === '低'
        ? 'tone-bear'
        : 'tone-neutral';

    const rows = [
      { k: '综合信号', v: hud.overallSignal, cls: signalTone },
      { k: '趋势评分', v: hud.trendScore.toFixed(1), cls: trendTone + ' mono' },
      { k: '动量评分', v: hud.momentumScore.toFixed(1), cls: momTone + ' mono' },
      { k: '波动率评分', v: hud.volatilityScore.toFixed(1), cls: 'tone-neutral mono' },
      { k: '结构评分', v: hud.structureScore.toFixed(1), cls: structTone + ' mono' },
      { k: '胜率/概率评分', v: hud.winRateScore.toFixed(1) + '%', cls: 'tone-neutral mono' },
      { k: '成交量评分', v: hud.volumeScore.toFixed(1), cls: 'tone-neutral mono' },
      { k: 'ATR 波动值', v: hud.atrValue.toFixed(atrDec), cls: 'tone-neutral mono' },
      { k: '看涨概率 %', v: hud.bullProb.toFixed(1) + '%', cls: 'tone-bull mono' },
      { k: '看跌概率 %', v: hud.bearProb.toFixed(1) + '%', cls: 'tone-bear mono' },
      { k: '当前趋势', v: hud.currentTrend, cls: trendTone },
      { k: '信号质量', v: hud.signalQuality, cls: qualTone },
      { k: '市场状态', v: hud.marketState, cls: 'tone-neutral' },
      { k: '当前偏向', v: hud.currentBias, cls: biasTone },
      { k: '风险等级', v: hud.riskLevel, cls: riskTone },
      { k: '建议方向', v: hud.suggestedAction, cls: actTone },
    ];

    if (hudTbody) {
      const frag = document.createDocumentFragment();
      for (let i = 0; i < rows.length; i++) {
        const tr = document.createElement('tr');
        tr.appendChild(createEl('td', '', rows[i].k));
        tr.appendChild(createEl('td', rows[i].cls, rows[i].v));
        frag.appendChild(tr);
      }
      hudTbody.textContent = '';
      hudTbody.appendChild(frag);
    }

    const te = hud.tradersEquation;
    if (alwaysInEl) {
      alwaysInEl.textContent = hud.alwaysInLabelZh;
      alwaysInEl.className =
        'mono verdict-ai-tag ' +
        (hud.alwaysIn === 'AIL' ? 'tone-bull' : hud.alwaysIn === 'AIS' ? 'tone-bear' : 'tone-neutral');
    }
    if (verdictSummaryEl) {
      verdictSummaryEl.textContent = hud.activePatternSummary + '。' + te.summaryZh;
    }
    if (hudEvEl) {
      hudEvEl.textContent =
        (te.expectedValueR >= 0 ? '+' : '') + te.expectedValueR.toFixed(2) + 'R · ' + te.tradeStyle;
      hudEvEl.className = 'mono ' + (te.isPositive ? 'tone-bull' : 'tone-warn');
    }
    if (hudEntryEl) hudEntryEl.textContent = te.entryPrice.toFixed(prec);
    if (hudStopEl) hudStopEl.textContent = te.stopPrice.toFixed(prec);
    if (hudTargetEl) hudTargetEl.textContent = te.targetPrice.toFixed(prec);

    const activeBar = currentAnalysis.candles[hud.barIndex];
    if (hudBarMetaEl && activeBar) {
      hudBarMetaEl.textContent =
        'Bar #' + (hud.barIndex + 1) + '/' + currentAnalysis.candles.length + ' · ' + activeBar.time;
    }
  }

  function renderDock(): void {
    if (!dockBodyEl) return;
    const prec = currentScenario.precision;
    const causalSignals = currentAnalysis.signals.filter(function (s) {
      return s.barIndex <= activeIndex;
    });

    if (tabSignalsBtn) {
      tabSignalsBtn.textContent = '识别信号 (' + causalSignals.length + ')';
    }
    if (tabAnatomyBtn) {
      tabAnatomyBtn.textContent = '逐根解剖 (#' + (activeIndex + 1) + ')';
    }
    if (signalFiltersEl) {
      signalFiltersEl.hidden = activeDockTab !== 'signals';
    }

    dockBodyEl.textContent = '';

    if (activeDockTab === 'signals') {
      const filtered = causalSignals
        .filter(function (s) {
          return signalFilter === 'all' || s.category === signalFilter;
        })
        .slice()
        .reverse();

      if (filtered.length === 0) {
        dockBodyEl.appendChild(
          createEl('p', 'muted-note', '截至当前 K 线暂无该分类的触发形态，可拖动复盘滑块或切换「全部」。')
        );
        return;
      }

      const table = createEl('table', 'sig-table');
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      ['K线', '价格行为形态', '方向', '参考入场', '保护止损', '测量目标', '依据'].forEach(function (h) {
        htr.appendChild(createEl('th', '', h));
      });
      thead.appendChild(htr);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      filtered.forEach(function (sig: PatternSignal) {
        const tr = createEl('tr', sig.barIndex === activeIndex ? 'is-current' : '');
        const tdIdx = document.createElement('td');
        const jumpBtn = createEl('button', 'sig-jump-btn mono', '#' + (sig.barIndex + 1));
        jumpBtn.type = 'button';
        jumpBtn.addEventListener('click', function () {
          stopReplay();
          activeIndex = sig.barIndex;
          viewOffset = 0;
          refreshAll();
        });
        tdIdx.appendChild(jumpBtn);
        tr.appendChild(tdIdx);
        tr.appendChild(createEl('td', '', sig.nameZh));
        tr.appendChild(
          createEl(
            'td',
            sig.direction === 'bull' ? 'tone-bull' : 'tone-bear',
            sig.direction === 'bull' ? '看涨做多' : '看跌做空'
          )
        );
        tr.appendChild(createEl('td', 'mono', sig.entryPrice.toFixed(prec)));
        tr.appendChild(createEl('td', 'mono tone-bear', sig.stopPrice.toFixed(prec)));
        tr.appendChild(createEl('td', 'mono tone-bull', sig.targetPrice.toFixed(prec)));
        tr.appendChild(createEl('td', '', sig.reasonZh));
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      dockBodyEl.appendChild(table);
      return;
    }

    if (activeDockTab === 'anatomy') {
      const bar = currentAnalysis.candles[activeIndex];
      const anat = currentAnalysis.anatomies[activeIndex];
      const atr = currentAnalysis.structure.atr14[activeIndex] || 0.01;
      const head = createEl('p', 'verdict-text', anat.labelZh + '（' + anat.labelEn + '）：' + anat.noteZh);
      head.style.marginBottom = '10px';
      dockBodyEl.appendChild(head);

      const grid = createEl('div', 'info-grid');
      const tiles = [
        { k: '实体占比', v: (anat.bodyRatio * 100).toFixed(1) + '%' },
        { k: '收盘相对位置', v: (anat.closePosition * 100).toFixed(0) + '%' },
        {
          k: '上 / 下影线比',
          v: (anat.upperTailRatio * 100).toFixed(0) + '% / ' + (anat.lowerTailRatio * 100).toFixed(0) + '%',
        },
        {
          k: '距 20EMA / 振幅',
          v:
            (anat.emaDistanceAtr >= 0 ? '+' : '') +
            anat.emaDistanceAtr.toFixed(2) +
            ' ATR · ' +
            (anat.range / Math.max(atr, 1e-8)).toFixed(2) +
            '×ATR',
        },
      ];
      tiles.forEach(function (t) {
        const tile = createEl('div', 'info-tile');
        tile.appendChild(createEl('div', 'tiny-label', t.k));
        tile.appendChild(createEl('div', 'info-tile-val mono', t.v));
        grid.appendChild(tile);
      });
      dockBodyEl.appendChild(grid);
      dockBodyEl.appendChild(
        createEl('div', 'tiny-label mono', '时间 ' + bar.time + ' · 成交量 ' + bar.volume)
      );
      return;
    }

    if (activeDockTab === 'magnets') {
      const bar = currentAnalysis.candles[activeIndex];
      const atr = currentAnalysis.structure.atr14[activeIndex] || 0.01;
      const grid = createEl('div', 'info-grid');
      currentAnalysis.structure.magnets.forEach(function (m) {
        const diff = m.price - bar.close;
        const pct = bar.close > 0 ? (diff / bar.close) * 100 : 0;
        const atrDist = diff / Math.max(atr, 1e-8);
        const tile = createEl('div', 'info-tile');
        tile.appendChild(createEl('div', 'tiny-label', m.labelZh));
        tile.appendChild(createEl('div', 'info-tile-val mono', m.price.toFixed(prec)));
        tile.appendChild(
          createEl(
            'div',
            'tiny-label mono ' + (diff >= 0 ? 'tone-bull' : 'tone-bear'),
            '距现价 ' +
              (diff >= 0 ? '+' : '') +
              pct.toFixed(2) +
              '% (' +
              (atrDist >= 0 ? '+' : '') +
              atrDist.toFixed(1) +
              ' ATR)'
          )
        );
        grid.appendChild(tile);
      });
      dockBodyEl.appendChild(grid);
      return;
    }

    // AI Tab (uses platform window.xhs.AI when running in Xiaohongshu App container)
    const box = createEl('div', 'ai-panel-box');
    const head = createEl('div', 'ai-panel-head');
    head.appendChild(
      createEl(
        'div',
        'verdict-text',
        'AI 盘面深度解读 · ' + currentScenario.name + ' · Bar #' + (activeIndex + 1)
      )
    );
    const runBtn = createEl(
      'button',
      'action-btn',
      aiLoading ? 'AI 研判中...' : aiOutputText ? '重新解读当前K线' : '调用容器 AI 解读'
    );
    runBtn.type = 'button';
    runBtn.disabled = aiLoading;
    runBtn.addEventListener('click', function () {
      void runPlatformAiAnalysis();
    });
    head.appendChild(runBtn);
    box.appendChild(head);

    if (aiOutputText && (aiGeneratedBar !== activeIndex || aiGeneratedSymbol !== currentScenario.symbol)) {
      box.appendChild(
        createEl(
          'p',
          'tiny-label tone-warn',
          '当前解读对应 ' + aiGeneratedSymbol + ' Bar #' + (aiGeneratedBar + 1) + '，点击上方按钮可更新至当前K线。'
        )
      );
    }

    if (aiErrorText) {
      box.appendChild(createEl('div', 'alert-box', aiErrorText));
    }

    if (aiOutputText) {
      box.appendChild(createEl('div', 'ai-output', aiOutputText));
    } else if (!aiLoading && !aiErrorText) {
      const hasXhsAi = Boolean(window.xhs && window.xhs.AI && typeof window.xhs.AI.createModel === 'function');
      box.appendChild(
        createEl(
          'p',
          'muted-note',
          hasXhsAi
            ? '已检测到小红书容器 AI 能力，点击右上角按钮将提交截至当前 K 线的真实结构与 16 项融合指标，生成 Al Brooks 深度解读（内测能力需 appId 加白）。'
            : '当前环境未注入小红书容器 window.xhs.AI 能力。请在小红书 App 内打开本小工具并完成内测加白后使用 AI 解读；核心裸K形态识别、16项融合评分与交易者等式均可完全离线运行。'
        )
      );
    }

    dockBodyEl.appendChild(box);
  }

  async function runPlatformAiAnalysis(): Promise<void> {
    if (aiLoading) return;
    activeDockTab = 'ai';
    syncDockTabsUi();

    const ai = window.xhs && window.xhs.AI;
    if (!ai || typeof ai.createModel !== 'function') {
      aiErrorText = '当前环境未注入小红书容器 AI 能力（window.xhs.AI），请在支持该能力的小红书 App 中打开。';
      renderDock();
      return;
    }

    aiLoading = true;
    aiErrorText = '';
    renderDock();

    try {
      const reqPayload = buildAiAnalysisRequest({
        symbol: currentScenario.symbol,
        stockName: currentScenario.name,
        currency: 'CNY',
        intervalLabel: currentScenario.timeframe,
        pricePrecision: currentScenario.precision,
        analysis: currentAnalysis,
      });
      const promptText = buildBrooksAnalysisPrompt(reqPayload).slice(0, 9500);
      const model = ai.createModel('deepseek-v4-flash');
      const result = await model.generateText({
        messages: [
          {
            role: 'system',
            content:
              '你是精通 Al Brooks 裸K价格行为学的盘面分析师。请用精炼中文分段输出：1) Always-In 与市场周期定性；2) 趋势延续与反转点研判；3) 关键形态与当前K线解读；4) 参考入场/止损/目标位及失效条件；5) 两条风控纪律提示。严格基于给定报价，不编造价格，仅供技术学习参考。',
          },
          { role: 'user', content: promptText },
        ],
        max_output_tokens: 900,
        temperature: 0.4,
      });

      const content =
        result &&
        result.choices &&
        result.choices[0] &&
        result.choices[0].message &&
        typeof result.choices[0].message.content === 'string'
          ? result.choices[0].message.content.trim()
          : '';

      if (!content) {
        aiErrorText = '容器 AI 未返回有效文本内容，请稍后重试。';
      } else {
        aiOutputText = content;
        aiGeneratedBar = activeIndex;
        aiGeneratedSymbol = currentScenario.symbol;
      }
    } catch (err) {
      const msg = err && typeof err === 'object' && 'errMsg' in err ? String((err as { errMsg: unknown }).errMsg) : String(err);
      if (msg.indexOf('AI_NOT_ALLOWED') !== -1) {
        aiErrorText = '当前小工具尚未开通平台 AI 内测白名单（AI_NOT_ALLOWED），核心离线价格行为分析仍可正常使用。';
      } else if (msg.indexOf('AI_QUOTA_EXCEEDED') !== -1) {
        aiErrorText = '今日平台 AI 调用次数已达上限（AI_QUOTA_EXCEEDED），请明日再试。';
      } else if (msg.indexOf('AI_CONTENT_BLOCKED') !== -1) {
        aiErrorText = '内容未通过安全审核（AI_CONTENT_BLOCKED），请更换场景或 K 线后重试。';
      } else {
        aiErrorText = 'AI 盘面解读调用失败：' + msg;
      }
    } finally {
      aiLoading = false;
      renderDock();
    }
  }

  function renderTopMeta(): void {
    const c = currentAnalysis.candles[activeIndex];
    const prec = currentScenario.precision;
    if (chartSymbolEl) {
      chartSymbolEl.textContent = currentScenario.name + ' · ' + currentScenario.symbol;
    }
    if (chartTfEl) {
      chartTfEl.textContent = currentScenario.timeframe;
    }
    if (chartOhlcEl && c) {
      chartOhlcEl.textContent =
        c.time +
        '  O:' +
        c.open.toFixed(prec) +
        ' H:' +
        c.high.toFixed(prec) +
        ' L:' +
        c.low.toFixed(prec) +
        ' C:' +
        c.close.toFixed(prec);
    }
    if (replaySlider) {
      replaySlider.min = '20';
      replaySlider.max = String(Math.max(20, currentScenario.candles.length - 1));
      replaySlider.value = String(activeIndex);
    }
    if (replayCounter) {
      replayCounter.textContent = '#' + (activeIndex + 1) + ' / ' + currentScenario.candles.length;
    }
  }

  function syncDockTabsUi(): void {
    const tabs = document.querySelectorAll('.dock-tab');
    for (let i = 0; i < tabs.length; i++) {
      const btn = tabs[i] as HTMLElement;
      const isMatch = btn.getAttribute('data-dock') === activeDockTab;
      if (isMatch) btn.classList.add('is-active');
      else btn.classList.remove('is-active');
    }
  }

  function refreshAll(): void {
    recomputeAnalysis();
    renderTopMeta();
    drawChart();
    renderHud();
    renderDock();
  }

  function switchScenario(scenario: OfflineScenario): void {
    stopReplay();
    currentScenario = scenario;
    activeIndex = scenario.candles.length - 1;
    maskFutureBars = false;
    viewOffset = 0;
    visibleCount = Math.min(62, scenario.candles.length);
    if (maskFutureCb) maskFutureCb.checked = false;
    aiOutputText = '';
    aiErrorText = '';

    const chips = document.querySelectorAll('#scenario-list .chip-btn');
    for (let i = 0; i < chips.length; i++) {
      const el = chips[i] as HTMLElement;
      if (el.getAttribute('data-scenario') === scenario.id) el.classList.add('is-active');
      else el.classList.remove('is-active');
    }

    switchView('chart');
    refreshAll();
  }

  function switchView(viewId: ViewId): void {
    activeView = viewId;
    const views: ViewId[] = ['chart', 'equation', 'handbook'];
    views.forEach(function (v) {
      const sec = document.getElementById('view-' + v);
      if (sec) sec.hidden = v !== viewId;
    });
    const navBtns = document.querySelectorAll('.main-nav .nav-btn[data-view]');
    for (let i = 0; i < navBtns.length; i++) {
      const btn = navBtns[i] as HTMLElement;
      if (btn.getAttribute('data-view') === viewId) btn.classList.add('is-active');
      else btn.classList.remove('is-active');
    }
    if (viewId === 'chart') {
      window.setTimeout(drawChart, 20);
    }
    if (viewId === 'equation') {
      updateEquationUi();
    }
  }

  // Trader's Equation Calculator
  const eqProbInput = document.getElementById('eq-prob') as HTMLInputElement | null;
  const eqRrInput = document.getElementById('eq-rr') as HTMLInputElement | null;
  const eqRiskInput = document.getElementById('eq-risk') as HTMLInputElement | null;
  const eqProbVal = document.getElementById('eq-prob-val');
  const eqRrVal = document.getElementById('eq-rr-val');
  const eqRiskVal = document.getElementById('eq-risk-val');
  const eqResultR = document.getElementById('eq-result-r');
  const eqResultMoney = document.getElementById('eq-result-money');
  const eqVerdict = document.getElementById('eq-verdict');
  const eqBreakeven = document.getElementById('eq-breakeven');

  function updateEquationUi(): void {
    const pPct = eqProbInput ? Number(eqProbInput.value) : 60;
    const rr = eqRrInput ? Number(eqRrInput.value) : 1.8;
    const riskMoney = eqRiskInput ? Number(eqRiskInput.value) : 500;
    const p = pPct / 100;
    const evR = p * rr - (1 - p);
    const evMoney = evR * riskMoney;
    const minWin = (1 / (1 + rr)) * 100;

    if (eqProbVal) eqProbVal.textContent = pPct.toFixed(0) + '%';
    if (eqRrVal) eqRrVal.textContent = rr.toFixed(2) + 'R';
    if (eqRiskVal) eqRiskVal.textContent = String(riskMoney);
    if (eqResultR) {
      eqResultR.textContent = (evR >= 0 ? '+' : '') + evR.toFixed(2) + 'R';
      eqResultR.className = 'eq-big mono ' + (evR > 0.1 ? 'tone-bull' : evR >= 0 ? 'tone-warn' : 'tone-bear');
    }
    if (eqResultMoney) {
      eqResultMoney.textContent =
        '预期单笔净收益：' + (evMoney >= 0 ? '+' : '') + Math.round(evMoney) + ' 元';
    }
    if (eqVerdict) {
      eqVerdict.textContent =
        evR > 0.15
          ? '正数学期望架构：满足 Al Brooks 交易者等式准入条件，可按波段或顺势回调执行。'
          : evR >= 0
          ? '边际期望偏薄：扣除手续费与滑点后优势有限，建议等待二次入场（H2/L2）提高胜率。'
          : '负数学期望：长期执行将导致亏损，应放弃该笔入场或重新调整止损与目标位。';
    }
    if (eqBreakeven) {
      eqBreakeven.textContent = '盈亏平衡所需最低胜率：' + minWin.toFixed(1) + '%';
    }
  }

  // Render Handbook
  const hbGrid = document.getElementById('handbook-grid');
  if (hbGrid) {
    HANDBOOK_ITEMS.forEach(function (item) {
      const card = createEl('div', 'hb-card');
      card.appendChild(createEl('div', 'hb-title', item.title));
      card.appendChild(createEl('div', 'hb-tag', item.tag));
      card.appendChild(createEl('p', 'hb-desc', item.desc));
      const goBtn = createEl('button', 'ctrl-btn', '加载示例盘面 →');
      goBtn.type = 'button';
      goBtn.addEventListener('click', function () {
        const target = scenarios.find(function (s) {
          return s.id === item.scenarioId;
        });
        if (target) switchScenario(target);
      });
      card.appendChild(goBtn);
      hbGrid.appendChild(card);
    });
  }

  // Bind Navigation
  const navBtns = document.querySelectorAll('.main-nav .nav-btn[data-view]');
  for (let i = 0; i < navBtns.length; i++) {
    navBtns[i].addEventListener('click', function (ev) {
      const target = ev.currentTarget as HTMLElement;
      const v = target.getAttribute('data-view') as ViewId | null;
      if (v) switchView(v);
    });
  }

  // Scenario Switcher
  const scenarioBtns = document.querySelectorAll('#scenario-list .chip-btn');
  for (let i = 0; i < scenarioBtns.length; i++) {
    scenarioBtns[i].addEventListener('click', function (ev) {
      const id = (ev.currentTarget as HTMLElement).getAttribute('data-scenario');
      const found = scenarios.find(function (s) {
        return s.id === id;
      });
      if (found) switchScenario(found);
    });
  }

  // Overlay Toggles
  const overlayBtns = document.querySelectorAll('#overlay-controls .toggle-btn[data-overlay]');
  for (let i = 0; i < overlayBtns.length; i++) {
    overlayBtns[i].addEventListener('click', function (ev) {
      const btn = ev.currentTarget as HTMLElement;
      const key = btn.getAttribute('data-overlay') as keyof ChartOverlays | null;
      if (!key) return;
      overlays[key] = !overlays[key];
      if (overlays[key]) btn.classList.add('is-on');
      else btn.classList.remove('is-on');
      drawChart();
    });
  }

  if (colorSchemeBtn) {
    colorSchemeBtn.addEventListener('click', function () {
      cnColorScheme = !cnColorScheme;
      colorSchemeBtn.textContent = cnColorScheme ? '红涨绿跌' : '绿涨红跌';
      if (cnColorScheme) colorSchemeBtn.classList.add('is-on');
      else colorSchemeBtn.classList.remove('is-on');
      drawChart();
      void writeXhsStorage('al_brooks_cn_colors', cnColorScheme);
    });
  }

  // Native Save Chart Image to Album
  if (saveChartBtn) {
    saveChartBtn.addEventListener('click', async function () {
      const api = window.xhs && window.xhs.miniTool;
      if (!canvas || !api || typeof api.saveImageToPhotosAlbum !== 'function') return;
      saveChartBtn.textContent = '保存中...';
      try {
        const dataUrl = canvas.toDataURL('image/png');
        let filePath = dataUrl;
        if (typeof api.writeTempFile === 'function') {
          const tmp = await api.writeTempFile({ data: dataUrl });
          if (tmp && tmp.filePath) filePath = tmp.filePath;
        }
        await api.saveImageToPhotosAlbum({ filePath });
        if (statusEl) statusEl.textContent = 'K线图快照已保存至系统相册。';
      } catch {
        if (statusEl) statusEl.textContent = '保存相册未完成，请检查小红书相册权限后重试。';
      } finally {
        saveChartBtn.textContent = '保存K线图';
      }
    });
  }

  // Canvas Pointer/Touch Tap to Select Bar
  if (canvas) {
    const selectFromClientX = function (clientX: number): void {
      const rect = canvas.getBoundingClientRect();
      const relX = clientX - rect.left - 8;
      const plotW = Math.max(120, rect.width - 8 - 58);
      if (relX < 0 || relX > plotW) return;
      const slice = getVisibleSlice();
      const count = Math.max(1, slice.endIdx - slice.startIdx + 1);
      const picked = Math.round(slice.startIdx + (relX / plotW) * count - 0.5);
      const clamped = Math.max(20, Math.min(slice.endIdx, picked));
      if (clamped !== activeIndex) {
        stopReplay();
        activeIndex = clamped;
        refreshAll();
      }
    };
    canvas.addEventListener('pointerdown', function (ev) {
      selectFromClientX(ev.clientX);
    });
  }

  // Zoom controls
  const zoomInBtn = document.getElementById('zoom-in-btn');
  const zoomOutBtn = document.getElementById('zoom-out-btn');
  const zoomResetBtn = document.getElementById('zoom-reset-btn');
  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', function () {
      visibleCount = Math.max(24, Math.round(visibleCount * 0.78));
      drawChart();
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', function () {
      visibleCount = Math.min(currentScenario.candles.length, Math.round(visibleCount * 1.25));
      drawChart();
    });
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener('click', function () {
      visibleCount = Math.min(62, currentScenario.candles.length);
      viewOffset = 0;
      drawChart();
    });
  }

  // Replay Controls
  const prevBarBtn = document.getElementById('prev-bar-btn');
  const nextBarBtn = document.getElementById('next-bar-btn');
  const latestBarBtn = document.getElementById('latest-bar-btn');

  if (prevBarBtn) {
    prevBarBtn.addEventListener('click', function () {
      stopReplay();
      activeIndex = Math.max(20, activeIndex - 1);
      refreshAll();
    });
  }
  if (nextBarBtn) {
    nextBarBtn.addEventListener('click', function () {
      stopReplay();
      activeIndex = Math.min(currentScenario.candles.length - 1, activeIndex + 1);
      refreshAll();
    });
  }
  if (latestBarBtn) {
    latestBarBtn.addEventListener('click', function () {
      stopReplay();
      maskFutureBars = false;
      if (maskFutureCb) maskFutureCb.checked = false;
      activeIndex = currentScenario.candles.length - 1;
      viewOffset = 0;
      refreshAll();
    });
  }
  if (playReplayBtn) {
    playReplayBtn.addEventListener('click', function () {
      if (isPlaying) {
        stopReplay();
        return;
      }
      maskFutureBars = true;
      if (maskFutureCb) maskFutureCb.checked = true;
      if (activeIndex >= currentScenario.candles.length - 1) {
        activeIndex = Math.max(25, Math.floor(currentScenario.candles.length * 0.55));
      }
      isPlaying = true;
      playReplayBtn.textContent = '暂停复盘';
      refreshAll();
      replayTimer = window.setInterval(function () {
        if (activeIndex >= currentScenario.candles.length - 1) {
          stopReplay();
          return;
        }
        activeIndex += 1;
        refreshAll();
      }, 650);
    });
  }
  if (replaySlider) {
    replaySlider.addEventListener('input', function () {
      stopReplay();
      activeIndex = Number(replaySlider.value);
      refreshAll();
    });
  }
  if (maskFutureCb) {
    maskFutureCb.addEventListener('change', function () {
      maskFutureBars = maskFutureCb.checked;
      drawChart();
    });
  }

  // Dock tabs & signal filters
  const dockTabBtns = document.querySelectorAll('.dock-tab');
  for (let i = 0; i < dockTabBtns.length; i++) {
    dockTabBtns[i].addEventListener('click', function (ev) {
      const t = (ev.currentTarget as HTMLElement).getAttribute('data-dock') as DockTabId | null;
      if (!t) return;
      activeDockTab = t;
      syncDockTabsUi();
      renderDock();
    });
  }

  const filterBtns = document.querySelectorAll('#signal-filters .mini-filter');
  for (let i = 0; i < filterBtns.length; i++) {
    filterBtns[i].addEventListener('click', function (ev) {
      const f = (ev.currentTarget as HTMLElement).getAttribute('data-filter') as 'all' | PatternCategory | null;
      if (!f) return;
      signalFilter = f;
      for (let j = 0; j < filterBtns.length; j++) {
        const b = filterBtns[j] as HTMLElement;
        if (b.getAttribute('data-filter') === f) b.classList.add('is-active');
        else b.classList.remove('is-active');
      }
      renderDock();
    });
  }

  // HUD quick links
  const hudAiBtn = document.getElementById('hud-ai-btn');
  if (hudAiBtn) {
    hudAiBtn.addEventListener('click', function () {
      activeDockTab = 'ai';
      syncDockTabsUi();
      renderDock();
      const dock = document.getElementById('dock-card');
      if (dock && typeof dock.scrollIntoView === 'function') {
        dock.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      void runPlatformAiAnalysis();
    });
  }

  const openEqLink = document.getElementById('open-eq-link');
  if (openEqLink) {
    openEqLink.addEventListener('click', function () {
      switchView('equation');
    });
  }
  const eqBackBtn = document.getElementById('eq-back-btn');
  if (eqBackBtn) eqBackBtn.addEventListener('click', function () { switchView('chart'); });
  const hbBackBtn = document.getElementById('hb-back-btn');
  if (hbBackBtn) hbBackBtn.addEventListener('click', function () { switchView('chart'); });

  if (eqProbInput) eqProbInput.addEventListener('input', updateEquationUi);
  if (eqRrInput) eqRrInput.addEventListener('input', updateEquationUi);
  if (eqRiskInput) eqRiskInput.addEventListener('input', updateEquationUi);
  const eqSyncBtn = document.getElementById('eq-sync-btn');
  if (eqSyncBtn) {
    eqSyncBtn.addEventListener('click', function () {
      const te = currentAnalysis.hud.tradersEquation;
      if (eqProbInput) eqProbInput.value = String(Math.round(te.winProb));
      if (eqRrInput) eqRrInput.value = String(Math.min(4, Math.max(0.5, te.rewardRiskRatio)));
      updateEquationUi();
    });
  }

  // CSV Modal
  const openCsvBtn = document.getElementById('open-csv-btn');
  const closeCsvBtn = document.getElementById('close-csv-btn');
  const fillSampleCsvBtn = document.getElementById('fill-sample-csv-btn');
  const submitCsvBtn = document.getElementById('submit-csv-btn');

  if (openCsvBtn && csvModal) {
    openCsvBtn.addEventListener('click', function () {
      if (csvErrorEl) csvErrorEl.hidden = true;
      csvModal.hidden = false;
    });
  }
  if (closeCsvBtn && csvModal) {
    closeCsvBtn.addEventListener('click', function () {
      csvModal.hidden = true;
    });
  }
  if (fillSampleCsvBtn && csvTextarea) {
    fillSampleCsvBtn.addEventListener('click', function () {
      const sample = scenarios[1].candles.slice(0, 45);
      const lines = ['time,open,high,low,close,volume'];
      sample.forEach(function (c) {
        lines.push([c.time, c.open, c.high, c.low, c.close, c.volume].join(','));
      });
      csvTextarea.value = lines.join('\n');
    });
  }
  if (submitCsvBtn && csvTextarea && csvModal) {
    submitCsvBtn.addEventListener('click', function () {
      const res = parseOhlcvCsv(csvTextarea.value);
      if (res.error || !res.candles) {
        if (csvErrorEl) {
          csvErrorEl.textContent = res.error || 'CSV 格式无效';
          csvErrorEl.hidden = false;
        }
        return;
      }
      const name = (csvNameInput && csvNameInput.value.trim()) || '自定义标的';
      const lastClose = res.candles[res.candles.length - 1].close;
      const prec = lastClose < 5 ? 4 : 2;
      const customScenario: OfflineScenario = {
        id: 'custom-csv',
        name: name,
        symbol: 'CSV',
        timeframe: '离线导入 (' + res.candles.length + '根)',
        precision: prec,
        summary: '用户离线导入的自定义 OHLCV 行情数据。',
        candles: res.candles,
      };
      csvModal.hidden = true;
      switchScenario(customScenario);
    });
  }

  // Pause replay timer when page is hidden
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && isPlaying) {
      stopReplay();
    }
  });

  window.addEventListener('resize', function () {
    if (activeView === 'chart') drawChart();
  });

  // Restore user color preference from XHS Storage (9.46+ only, no localStorage fallback)
  void readXhsStorage('al_brooks_cn_colors').then(function (raw) {
    if (raw === 'true') {
      cnColorScheme = true;
      if (colorSchemeBtn) {
        colorSchemeBtn.textContent = '红涨绿跌';
        colorSchemeBtn.classList.add('is-on');
      }
      drawChart();
    }
  });

  // Initial render
  refreshAll();
  updateEquationUi();
  if (chartCard) chartCard.setAttribute('aria-busy', 'false');
  if (statusEl) {
    statusEl.textContent =
      '离线裸K价格行为引擎已就绪 · 点击 K 线或拖动滑块可逐根复盘（支持粘贴 CSV 导入自定义个股）';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
