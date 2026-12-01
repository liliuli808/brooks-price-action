import { Candle } from '../types/priceAction';

export interface CsvParseResult {
  candles?: Candle[];
  error?: string;
}

/**
 * Parses OHLCV CSV text (supports optional header, comma/tab/semicolon delimiters).
 * Expected column order: time,open,high,low,close[,volume] OR open,high,low,close[,volume]
 */
export function parseOhlcvCsv(rawText: string): CsvParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { error: '请输入或粘贴 OHLCV 格式的 CSV K线数据。' };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 25) {
    return {
      error: `数据行数不足（当前 ${lines.length} 行），Al Brooks 20EMA 与结构分析至少需要 25 根 K 线。`,
    };
  }

  const firstTokens = lines[0].split(/[,\t;]+/).map((t) => t.trim().toLowerCase());
  const hasHeader =
    firstTokens.some((t) =>
      ['open', 'high', 'low', 'close', 'time', 'date', '开盘', '收盘'].includes(t)
    ) || isNaN(Number(firstTokens[firstTokens.length - 1]));

  const dataLines = hasHeader ? lines.slice(1) : lines;
  if (dataLines.length < 25) {
    return { error: '有效 K 线数据不足 25 根，请补充更多历史数据。' };
  }

  const candles: Candle[] = [];

  for (let i = 0; i < dataLines.length; i++) {
    const cols = dataLines[i].split(/[,\t;]+/).map((c) => c.trim());
    if (cols.length < 4) {
      return { error: `第 ${i + 1} 行字段数量不足（需至少包含 O,H,L,C 四列）。` };
    }

    // Detect if column 0 is a timestamp/label or numeric open price
    let time: string;
    let open: number;
    let high: number;
    let low: number;
    let close: number;
    let volume: number;

    const firstIsNumber = !isNaN(Number(cols[0])) && cols[0] !== '';
    const hasTimeCol = !firstIsNumber || cols.length >= 6;

    if (hasTimeCol && cols.length >= 5) {
      time = cols[0];
      open = Number(cols[1]);
      high = Number(cols[2]);
      low = Number(cols[3]);
      close = Number(cols[4]);
      volume = cols[5] !== undefined && cols[5] !== '' ? Number(cols[5]) : 1000;
    } else {
      time = `Bar ${i + 1}`;
      open = Number(cols[0]);
      high = Number(cols[1]);
      low = Number(cols[2]);
      close = Number(cols[3]);
      volume = cols[4] !== undefined && cols[4] !== '' ? Number(cols[4]) : 1000;
    }

    if ([open, high, low, close].some((v) => !Number.isFinite(v) || v <= 0)) {
      return { error: `第 ${i + 1} 行存在无效或非正数价格，请检查格式。` };
    }
    if (high < Math.max(open, close) || low > Math.min(open, close) || high < low) {
      return {
        error: `第 ${i + 1} 行高低价逻辑异常（要求 High ≥ max(Open,Close) 且 Low ≤ min(Open,Close)）。`,
      };
    }

    candles.push({
      index: i,
      time,
      open,
      high,
      low,
      close,
      volume: Number.isFinite(volume) && volume >= 0 ? volume : 1000,
    });
  }

  return { candles };
}

export const SAMPLE_CSV_TEMPLATE = `time,open,high,low,close,volume
09:30,100.20,101.10,99.80,100.90,1420
09:45,100.90,101.85,100.65,101.70,1680
10:00,101.70,102.40,101.40,102.25,1890`;
