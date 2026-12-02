import { Candle } from '../types/priceAction';
import { StockInterval, StockSearchResult } from '../utils/stockSymbol';
import { AiPriceActionRequest, AiPriceActionResponse } from '../utils/aiAnalysis';

export interface StockKlineResponse {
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

export async function searchStocks(query: string): Promise<StockSearchResult[]> {
  const resp = await fetch(`/api/stocks/search?q=${encodeURIComponent(query)}`);
  const json = (await resp.json()) as { results?: StockSearchResult[]; error?: string };
  if (!resp.ok) {
    throw new Error(json.error || '股票搜索失败');
  }
  return json.results ?? [];
}

export async function fetchStockKline(
  symbol: string,
  interval: StockInterval,
  preferredName?: string
): Promise<StockKlineResponse> {
  const params = new URLSearchParams({ symbol, interval });
  if (preferredName) params.set('name', preferredName);
  const resp = await fetch(`/api/stocks/kline?${params.toString()}`);
  const json = (await resp.json()) as StockKlineResponse & { error?: string };
  if (!resp.ok) {
    throw new Error(json.error || '获取股票K线失败');
  }
  return json;
}

export interface AppCapabilities {
  aiEnabled: boolean;
}

export async function fetchAppCapabilities(): Promise<AppCapabilities> {
  try {
    const resp = await fetch('/api/stocks/capabilities');
    if (!resp.ok) return { aiEnabled: false };
    const json = (await resp.json()) as Partial<AppCapabilities>;
    return { aiEnabled: Boolean(json.aiEnabled) };
  } catch {
    return { aiEnabled: false };
  }
}

export async function requestAiPriceActionAnalysis(
  payload: AiPriceActionRequest
): Promise<AiPriceActionResponse> {
  const resp = await fetch('/api/stocks/ai-analysis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = (await resp.json()) as Partial<AiPriceActionResponse> & { error?: string };
  if (!resp.ok || !json.report) {
    throw new Error(json.error || 'AI 盘面解读请求失败，请稍后重试。');
  }
  return json as AiPriceActionResponse;
}
