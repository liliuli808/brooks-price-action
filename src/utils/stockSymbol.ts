export type StockInterval = '15m' | '60m' | '1d' | '1wk';

export interface StockSearchResult {
  symbol: string;
  name: string;
  market: string;
  exchange: string;
}

export interface StockPreset {
  symbol: string;
  name: string;
  market: '沪A' | '深A' | '港股' | '美股';
  currency: string;
  precision: number;
  noteZh: string;
}

export const POPULAR_STOCKS: StockPreset[] = [
  {
    symbol: '600519.SS',
    name: '贵州茅台',
    market: '沪A',
    currency: 'CNY',
    precision: 2,
    noteZh: 'A股核心蓝筹，趋势与交易区间结构清晰',
  },
  {
    symbol: '002134.SZ',
    name: '天津普林',
    market: '深A',
    currency: 'CNY',
    precision: 2,
    noteZh: '笔记第11章实盘对照案例标的',
  },
  {
    symbol: '300750.SZ',
    name: '宁德时代',
    market: '深A',
    currency: 'CNY',
    precision: 2,
    noteZh: '创业板权重，波段突破与二次回调典型标的',
  },
  {
    symbol: '002594.SZ',
    name: '比亚迪',
    market: '深A',
    currency: 'CNY',
    precision: 2,
    noteZh: '大盘成长趋势通道与楔形回调代表',
  },
  {
    symbol: '0700.HK',
    name: '腾讯控股',
    market: '港股',
    currency: 'HKD',
    precision: 2,
    noteZh: '港股核心科技权重，流动性极佳',
  },
  {
    symbol: 'NVDA',
    name: '英伟达',
    market: '美股',
    currency: 'USD',
    precision: 2,
    noteZh: '美股强趋势突破与高潮回调典范',
  },
  {
    symbol: 'AAPL',
    name: '苹果',
    market: '美股',
    currency: 'USD',
    precision: 2,
    noteZh: '经典均线 20EMA 通道与 H2/L2 结构',
  },
  {
    symbol: 'TSLA',
    name: '特斯拉',
    market: '美股',
    currency: 'USD',
    precision: 2,
    noteZh: '高波动高潮与主要趋势反转 MTR 频发标的',
  },
  {
    symbol: 'SPY',
    name: '标普500 ETF',
    market: '美股',
    currency: 'USD',
    precision: 2,
    noteZh: 'Al Brooks 原著最核心的 E-mini/标普价格行为锚定标的',
  },
];

export const ALLOWED_INTERVALS: readonly StockInterval[] = ['15m', '60m', '1d', '1wk'];

export const INTERVAL_LABELS: Record<StockInterval, string> = {
  '15m': '15分',
  '60m': '60分',
  '1d': '日K',
  '1wk': '周K',
};

const SAFE_SYMBOL_RE = /^[A-Z0-9.\-^]{1,18}$/;

/**
 * Normalizes user-entered stock codes into Yahoo-compatible ticker format and rejects unsafe strings.
 * Examples:
 * - "600519" -> "600519.SS"
 * - "sh600519" -> "600519.SS"
 * - "002134" / "sz002134" / "300750" -> "002134.SZ" / "300750.SZ"
 * - "00700" / "0700.hk" -> "0700.HK"
 * - "nvda" -> "NVDA"
 */
export function normalizeStockSymbol(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || cleaned.length > 18) return null;

  // Handle sh600519 / sz002134 prefixes
  const shMatch = cleaned.match(/^SH(\d{6})$/);
  if (shMatch) return `${shMatch[1]}.SS`;
  const szMatch = cleaned.match(/^SZ(\d{6})$/);
  if (szMatch) return `${szMatch[1]}.SZ`;

  // Pure 6-digit A-share code
  if (/^\d{6}$/.test(cleaned)) {
    if (cleaned.startsWith('6') || cleaned.startsWith('5')) {
      return `${cleaned}.SS`;
    }
    if (cleaned.startsWith('0') || cleaned.startsWith('3') || cleaned.startsWith('1')) {
      return `${cleaned}.SZ`;
    }
    if (cleaned.startsWith('8') || cleaned.startsWith('4') || cleaned.startsWith('9')) {
      return `${cleaned}.BJ`;
    }
  }

  // Pure 5-digit HK stock code (e.g. 00700 -> 0700.HK)
  if (/^\d{5}$/.test(cleaned)) {
    const trimmedLeadingZero = cleaned.startsWith('0') ? cleaned.slice(1) : cleaned;
    return `${trimmedLeadingZero}.HK`;
  }

  if (!SAFE_SYMBOL_RE.test(cleaned)) {
    return null;
  }

  return cleaned;
}

export function isValidInterval(value: string): value is StockInterval {
  return (ALLOWED_INTERVALS as readonly string[]).includes(value);
}

/**
 * Maps EastMoney Suggest record to a Yahoo-compatible symbol.
 */
export function mapEastMoneyToSymbol(item: {
  Code?: string;
  Name?: string;
  MktNum?: string;
  SecurityTypeName?: string;
  Classify?: string;
}): StockSearchResult | null {
  const code = (item.Code ?? '').trim().toUpperCase();
  const name = (item.Name ?? '').trim();
  const mkt = String(item.MktNum ?? '');
  const marketLabel = (item.SecurityTypeName ?? '').trim() || item.Classify || '股票';

  if (!code || !name) return null;

  let symbol: string | null = null;
  let exchange = marketLabel;

  if (mkt === '1' && /^\d{6}$/.test(code)) {
    symbol = `${code}.SS`;
    exchange = '上交所';
  } else if (mkt === '0' && /^\d{6}$/.test(code)) {
    symbol = `${code}.SZ`;
    exchange = '深交所';
  } else if (mkt === '116' && /^\d{4,5}$/.test(code)) {
    symbol = `${code.length === 5 && code.startsWith('0') ? code.slice(1) : code}.HK`;
    exchange = '港交所';
  } else if ((mkt === '105' || mkt === '106' || mkt === '107') && /^[A-Z0-9.\-]{1,10}$/.test(code)) {
    symbol = code;
    exchange = '美股';
  }

  if (!symbol || !SAFE_SYMBOL_RE.test(symbol)) return null;

  return {
    symbol,
    name,
    market: marketLabel,
    exchange,
  };
}

export function getRangeForInterval(interval: StockInterval): string {
  switch (interval) {
    case '15m':
      return '1mo';
    case '60m':
      return '2mo';
    case '1d':
      return '6mo';
    case '1wk':
      return '2y';
  }
}

export function inferPricePrecision(symbol: string, lastPrice: number): number {
  if (symbol.endsWith('.SS') || symbol.endsWith('.SZ') || symbol.endsWith('.BJ') || symbol.endsWith('.HK')) {
    return lastPrice < 5 ? 3 : 2;
  }
  if (lastPrice < 2) return 4;
  if (lastPrice < 20) return 3;
  return 2;
}

export function isAShareSymbol(symbol: string): boolean {
  const upper = symbol.trim().toUpperCase();
  return upper.endsWith('.SS') || upper.endsWith('.SZ') || upper.endsWith('.BJ');
}

export function inferCurrencyFromSymbol(symbol: string, rawCurrency?: string): string {
  const upper = symbol.trim().toUpperCase();
  if (isAShareSymbol(upper)) return 'CNY';
  if (upper.endsWith('.HK')) return 'HKD';
  const cleaned = (rawCurrency ?? '').trim().toUpperCase();
  if (cleaned) return cleaned;
  return 'USD';
}

export function formatIntervalLoadingLabel(interval: StockInterval): string {
  switch (interval) {
    case '15m':
      return '15分钟K线';
    case '60m':
      return '60分钟K线';
    case '1d':
      return '日K线';
    case '1wk':
      return '周K线';
  }
}
