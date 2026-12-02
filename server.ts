import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  getRangeForInterval,
  inferCurrencyFromSymbol,
  inferPricePrecision,
  isValidInterval,
  mapEastMoneyToSymbol,
  normalizeStockSymbol,
  POPULAR_STOCKS,
} from './src/utils/stockSymbol.ts';
import type { StockInterval, StockSearchResult } from './src/utils/stockSymbol.ts';
import {
  buildBrooksAnalysisPrompt,
  parseAiAnalysisReport,
  validateAiAnalysisRequest,
} from './src/utils/aiAnalysis.ts';
import type { Candle } from './src/types/priceAction.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface StockKlinePayload {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
  interval: StockInterval;
  regularMarketPrice: number;
  previousClose: number;
  changePercent: number;
  pricePrecision: number;
  fetchedAt: string;
  candles: Candle[];
}

// Simple bounded in-memory cache (45s TTL) to avoid hammering upstream quote endpoints
const klineCache = new Map<string, { expiresAt: number; data: StockKlinePayload }>();
const CACHE_TTL_MS = 45_000;

function formatBarTime(unixSeconds: number, interval: StockInterval): string {
  const dt = new Date(unixSeconds * 1000);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  if (interval === '1d' || interval === '1wk') {
    return `${yyyy}-${mm}-${dd}`;
  }
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const mi = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}

async function fetchJsonWithTimeout(url: string, headers: Record<string, string>, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      headers,
      signal: controller.signal,
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooKline(
  symbol: string,
  interval: StockInterval
): Promise<StockKlinePayload> {
  const range = getRangeForInterval(interval);
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let lastError: Error | null = null;

  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(
        symbol
      )}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;
      const json = (await fetchJsonWithTimeout(url, {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'application/json',
      })) as {
        chart?: {
          result?: Array<{
            meta?: {
              symbol?: string;
              shortName?: string;
              longName?: string;
              currency?: string;
              exchangeName?: string;
              regularMarketPrice?: number;
              chartPreviousClose?: number;
              previousClose?: number;
            };
            timestamp?: number[];
            indicators?: {
              quote?: Array<{
                open?: Array<number | null>;
                high?: Array<number | null>;
                low?: Array<number | null>;
                close?: Array<number | null>;
                volume?: Array<number | null>;
              }>;
            };
          }>;
          error?: { description?: string };
        };
      };

      const result = json.chart?.result?.[0];
      if (!result || !Array.isArray(result.timestamp) || !result.indicators?.quote?.[0]) {
        throw new Error(json.chart?.error?.description || '未找到该股票的K线数据');
      }

      const timestamps = result.timestamp;
      const quote = result.indicators.quote[0];
      const opens = quote.open ?? [];
      const highs = quote.high ?? [];
      const lows = quote.low ?? [];
      const closes = quote.close ?? [];
      const volumes = quote.volume ?? [];

      const rawCandles: Candle[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        const o = opens[i];
        const h = highs[i];
        const l = lows[i];
        const c = closes[i];
        if (
          o === null ||
          o === undefined ||
          h === null ||
          h === undefined ||
          l === null ||
          l === undefined ||
          c === null ||
          c === undefined ||
          !Number.isFinite(o) ||
          !Number.isFinite(h) ||
          !Number.isFinite(l) ||
          !Number.isFinite(c) ||
          o <= 0 ||
          h <= 0 ||
          l <= 0 ||
          c <= 0
        ) {
          continue;
        }
        const safeHigh = Math.max(h, o, c);
        const safeLow = Math.min(l, o, c);
        const vol = volumes[i];
        rawCandles.push({
          index: rawCandles.length,
          time: formatBarTime(timestamps[i], interval),
          open: o,
          high: safeHigh,
          low: safeLow,
          close: c,
          volume: typeof vol === 'number' && Number.isFinite(vol) && vol >= 0 ? vol : 0,
        });
      }

      // Keep the most recent 130 bars for crisp chart readability & fast Al Brooks structure detection
      const trimmed = rawCandles.slice(-130).map((bar, idx) => ({ ...bar, index: idx }));
      if (trimmed.length < 25) {
        throw new Error(`有效K线数量不足（当前 ${trimmed.length} 根），请尝试切换为「日K」或「周K」。`);
      }

      const lastBar = trimmed[trimmed.length - 1];
      const prevBar = trimmed[trimmed.length - 2];
      const meta = result.meta ?? {};
      const preset = POPULAR_STOCKS.find((p) => p.symbol === symbol);
      const regularPrice =
        typeof meta.regularMarketPrice === 'number' && Number.isFinite(meta.regularMarketPrice)
          ? meta.regularMarketPrice
          : lastBar.close;
      const prevClose = prevBar?.close || meta.previousClose || meta.chartPreviousClose || regularPrice;
      const changePercent = prevClose > 0 ? ((lastBar.close - prevClose) / prevClose) * 100 : 0;
      const precision = preset?.precision ?? inferPricePrecision(symbol, regularPrice);

      return {
        symbol,
        name: preset?.name || meta.shortName || meta.longName || symbol,
        currency: inferCurrencyFromSymbol(symbol, meta.currency || preset?.currency),
        exchange: preset?.market || meta.exchangeName || '',
        interval,
        regularMarketPrice: Number(lastBar.close.toFixed(precision)),
        previousClose: Number(prevClose.toFixed(precision)),
        changePercent: Number(changePercent.toFixed(2)),
        pricePrecision: precision,
        fetchedAt: new Date().toISOString(),
        candles: trimmed.map((b) => ({
          ...b,
          open: Number(b.open.toFixed(precision)),
          high: Number(b.high.toFixed(precision)),
          low: Number(b.low.toFixed(precision)),
          close: Number(b.close.toFixed(precision)),
        })),
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('行情请求失败');
    }
  }

  throw lastError ?? new Error('无法拉取该股票历史行情数据');
}

async function searchStocksCombined(query: string): Promise<StockSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const results: StockSearchResult[] = [];
  const seen = new Set<string>();
  const pushUnique = (item: StockSearchResult | null) => {
    if (!item || seen.has(item.symbol)) return;
    seen.add(item.symbol);
    results.push(item);
  };

  // Match local popular presets first for instant response
  const qLower = trimmed.toLowerCase();
  for (const p of POPULAR_STOCKS) {
    if (
      p.symbol.toLowerCase().includes(qLower) ||
      p.name.toLowerCase().includes(qLower)
    ) {
      pushUnique({
        symbol: p.symbol,
        name: p.name,
        market: p.market,
        exchange: p.market,
      });
    }
  }

  // Parallel lookup: EastMoney (Chinese names & A/HK/US codes) + Yahoo Finance (global tickers)
  const [emRes, yhRes] = await Promise.allSettled([
    fetchJsonWithTimeout(
      `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(
        trimmed
      )}&type=14&count=8`,
      { 'User-Agent': 'Mozilla/5.0' },
      5000
    ) as Promise<{
      QuotationCodeTable?: {
        Data?: Array<{
          Code?: string;
          Name?: string;
          MktNum?: string;
          SecurityTypeName?: string;
          Classify?: string;
        }>;
      };
    }>,
    fetchJsonWithTimeout(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        trimmed
      )}&quotesCount=8&newsCount=0`,
      { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
      5000
    ) as Promise<{
      quotes?: Array<{
        symbol?: string;
        shortname?: string;
        longname?: string;
        exchDisp?: string;
        quoteType?: string;
      }>;
    }>,
  ]);

  if (emRes.status === 'fulfilled' && Array.isArray(emRes.value?.QuotationCodeTable?.Data)) {
    for (const item of emRes.value.QuotationCodeTable.Data) {
      pushUnique(mapEastMoneyToSymbol(item));
    }
  }

  if (yhRes.status === 'fulfilled' && Array.isArray(yhRes.value?.quotes)) {
    for (const q of yhRes.value.quotes) {
      if (!q.symbol) continue;
      if (q.quoteType && !['EQUITY', 'ETF', 'INDEX'].includes(q.quoteType)) continue;
      const norm = normalizeStockSymbol(q.symbol);
      if (!norm) continue;
      pushUnique({
        symbol: norm,
        name: q.shortname || q.longname || norm,
        market: q.exchDisp || '美股/全球',
        exchange: q.exchDisp || '',
      });
    }
  }

  // Direct symbol fallback if user typed an exact valid code
  const direct = normalizeStockSymbol(trimmed);
  if (direct && !seen.has(direct)) {
    pushUnique({
      symbol: direct,
      name: direct,
      market: direct.endsWith('.SS')
        ? '沪A'
        : direct.endsWith('.SZ')
        ? '深A'
        : direct.endsWith('.HK')
        ? '港股'
        : '美股',
      exchange: '',
    });
  }

  return results.slice(0, 10);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // 1. Live Stock Search API (A-shares Chinese names/codes, HK, US)
  app.get('/api/stocks/search', async (req, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q : '';
    const cleaned = rawQ.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 40);
    if (!cleaned) {
      res.json({
        results: POPULAR_STOCKS.map((p) => ({
          symbol: p.symbol,
          name: p.name,
          market: p.market,
          exchange: p.market,
        })),
      });
      return;
    }

    try {
      const results = await searchStocksCombined(cleaned);
      res.json({ results });
    } catch {
      res.status(502).json({ error: '股票搜索服务暂时不可用，请直接输入股票代码（如 600519、002134、NVDA）。' });
    }
  });

  // 2. Live Stock OHLCV K-Line API
  app.get('/api/stocks/kline', async (req, res) => {
    const rawSymbol = typeof req.query.symbol === 'string' ? req.query.symbol : '';
    const rawInterval = typeof req.query.interval === 'string' ? req.query.interval : '1d';
    const rawName =
      typeof req.query.name === 'string'
        ? req.query.name.replace(/[\x00-\x1F\x7F]/g, '').trim().slice(0, 40)
        : '';

    const symbol = normalizeStockSymbol(rawSymbol);
    if (!symbol) {
      res.status(400).json({ error: '无效的股票代码，请输入如 600519、002134、0700.HK 或 AAPL。' });
      return;
    }

    const interval: StockInterval = isValidInterval(rawInterval) ? rawInterval : '1d';
    const cacheKey = `${symbol}::${interval}`;
    const cached = klineCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      const payload = rawName ? { ...cached.data, name: rawName } : cached.data;
      res.json(payload);
      return;
    }

    try {
      const data = await fetchYahooKline(symbol, interval);
      // Keep cache bounded to 100 entries
      if (klineCache.size > 100) {
        const firstKey = klineCache.keys().next().value;
        if (firstKey) klineCache.delete(firstKey);
      }
      klineCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data });
      res.json(rawName && !POPULAR_STOCKS.some((p) => p.symbol === symbol) ? { ...data, name: rawName } : data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '拉取股票行情失败';
      res.status(502).json({ error: `${symbol} (${interval}) 行情拉取失败：${msg}` });
    }
  });

  // 3. Server-Side Gemini AI Deep Al Brooks Price Action Analysis API
  const AI_MODEL = 'gemini-4-hydrogen';
  const BROOKS_SYSTEM_INSTRUCTION = [
    '你是一位精通 Al Brooks 裸K价格行为学（Price Action：趋势、交易区间、反转三部曲及 Always-In 方法论）的机构盘面分析师。',
    '任务：根据用户提供的个股真实历史 K 线序列、20EMA 距离、ATR、量化融合指标、单根 K 线解剖与识别形态，输出专业、客观、可落地的中文裸K深度盘面解读。',
    '核心分析纪律：',
    '1. 严格区分市场周期（强突破、窄幅通道、宽幅通道、交易区间）与 Always-In 方向（AIL/AIS/TR）。',
    '2. 在交易区间内牢记 80% 突破尝试倾向失败，强调低买高卖与警惕区间中部追单；在强趋势中优先寻找 H1/H2 或 L1/L2 顺势回调，而非过早逆势抄底摸顶。',
    '3. 反转点判断必须结合主要趋势反转（MTR：破趋势线 + 回测极值）、楔形三推（Wedge）或买/卖高潮后的二次信号确认。',
    '4. 所有参考入场区、保护止损位、测量目标区和失效条件必须严格基于给定真实报价，严禁编造不存在的价格。',
    '5. 语气冷静克制、直击盘面结构，每个分析段落控制在 2-4 句精炼中文，绝不输出空泛免责废话。',
  ].join('\n');

  const BROOKS_REPORT_SCHEMA = {
    type: Type.OBJECT,
    properties: {
      headlineZh: {
        type: Type.STRING,
        description: '一句话核心盘面结论（12-26字中文，概括当前市场周期与关键结构）',
      },
      marketContextZh: {
        type: Type.STRING,
        description: '市场周期四阶段与 Always-In（始终持多/持空/区间）定性分析（2-3句）',
      },
      trendAndReversalZh: {
        type: Type.STRING,
        description: '趋势动能、与 20EMA 关系、以及当前是否存在有效反转点（MTR/楔形/高潮）的深度研判（2-4句）',
      },
      keyPatternCommentaryZh: {
        type: Type.STRING,
        description: '对近期识别到的价格行为形态与当前 K 线实体/影线/收盘位置的逐条解读（2-4句）',
      },
      tradePlan: {
        type: Type.OBJECT,
        properties: {
          bias: {
            type: Type.STRING,
            description: '仅限以下四选一：做多、做空、高抛低吸、观望等待',
          },
          setupTypeZh: {
            type: Type.STRING,
            description: '核心交易架构名称，如 H2顺势回调 / MTR顶部反转 / 区间边缘反转 / 等待突破确认',
          },
          entryZoneZh: {
            type: Type.STRING,
            description: '基于真实报价的参考入场价格区间或触发条件（简明扼要）',
          },
          stopLossZh: {
            type: Type.STRING,
            description: '基于结构或信号棒极值的保护止损位置（带具体价格）',
          },
          targetZoneZh: {
            type: Type.STRING,
            description: '基于磁吸位或等距测量移动（Measured Move）的目标区间（带具体价格）',
          },
          tradersEquationNoteZh: {
            type: Type.STRING,
            description: '结合胜率与盈亏比的交易者等式评估（波段持有或剥头皮建议，1-2句）',
          },
        },
        required: [
          'bias',
          'setupTypeZh',
          'entryZoneZh',
          'stopLossZh',
          'targetZoneZh',
          'tradersEquationNoteZh',
        ],
      },
      riskWarningsZh: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: '2-3 条具体的 Al Brooks 实战纪律与风控警示',
      },
      invalidationZh: {
        type: Type.STRING,
        description: '明确的价格失效条件：价格突破或跌破哪个具体点位即推翻当前判断（1-2句）',
      },
    },
    required: [
      'headlineZh',
      'marketContextZh',
      'trendAndReversalZh',
      'keyPatternCommentaryZh',
      'tradePlan',
      'riskWarningsZh',
      'invalidationZh',
    ],
  };

  let sharedGeminiClient: GoogleGenAI | null = null;
  let cachedApiKey: string | undefined;

  function getGeminiClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return null;
    }
    if (!sharedGeminiClient || cachedApiKey !== apiKey) {
      sharedGeminiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      cachedApiKey = apiKey;
    }
    return sharedGeminiClient;
  }

  app.get('/api/stocks/capabilities', (_req, res) => {
    res.json({
      aiEnabled: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/stocks/ai-analysis', async (req, res) => {
    const validated = validateAiAnalysisRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: '当前版本暂未开放 AI 深度解读服务，核心裸K形态识别、16项融合评分与交易者等式均可正常使用。',
      });
      return;
    }

    const prompt = buildBrooksAnalysisPrompt(validated.value);
    const maxAttempts = 2;
    let lastErr: unknown = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: AI_MODEL,
          contents: prompt,
          config: {
            systemInstruction: BROOKS_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: BROOKS_REPORT_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const rawText = response.text;
        if (!rawText) {
          throw new Error('AI 未返回有效分析文本');
        }

        const report = parseAiAnalysisReport(rawText);
        res.json({
          report,
          model: AI_MODEL,
          generatedAt: new Date().toISOString(),
          symbol: validated.value.symbol,
          barIndex: validated.value.activeIndex,
        });
        return;
      } catch (err) {
        lastErr = err;
        const status =
          typeof err === 'object' && err !== null && 'status' in err
            ? Number((err as { status?: unknown }).status)
            : 0;
        const isTransient = status === 500 || status === 502 || status === 503 || status === 504;
        if (attempt < maxAttempts && isTransient) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
        break;
      }
    }

    const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'AI 服务请求失败');
    const upper = errMsg.toUpperCase();
    if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
      res.status(403).json({
        error: 'AI 盘面解读服务鉴权失败，请稍后再试。',
      });
      return;
    }
    if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
      res.status(429).json({
        error: '当前 AI 解读请求较频繁，请稍后再试。',
      });
      return;
    }
    res.status(502).json({
      error: `AI 盘面解读生成失败：${errMsg}`,
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Stock Price Action server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
