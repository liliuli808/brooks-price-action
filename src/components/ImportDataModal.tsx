import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Candle } from '../types/priceAction';
import { parseOhlcvCsv, SAMPLE_CSV_TEMPLATE } from '../engine/csvParser';
import {
  ALLOWED_INTERVALS,
  INTERVAL_LABELS,
  normalizeStockSymbol,
  StockInterval,
} from '../utils/stockSymbol';

interface ImportDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadLiveStock: (symbol: string, interval: StockInterval, name?: string) => void;
  onImportCsvStock: (payload: {
    symbol: string;
    name: string;
    candles: Candle[];
    precision: number;
  }) => void;
}

export const ImportDataModal: React.FC<ImportDataModalProps> = ({
  isOpen,
  onClose,
  onLoadLiveStock,
  onImportCsvStock,
}) => {
  const [mode, setMode] = useState<'ticker' | 'csv'>('ticker');
  const [tickerInput, setTickerInput] = useState('002134');
  const [tickerInterval, setTickerInterval] = useState<StockInterval>('1d');

  const [csvName, setCsvName] = useState('自选个股复盘');
  const [csvSymbol, setCsvSymbol] = useState('CUSTOM');
  const [csvText, setCsvText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleLoadSampleCsv = () => {
    const lines = ['date,open,high,low,close,volume'];
    let p = 18.2;
    for (let i = 0; i < 42; i++) {
      const wave = i < 16 ? 0.14 : i < 24 ? -0.09 : 0.16;
      const open = p;
      const close = Number((open + wave + ((i % 3) - 1) * 0.06).toFixed(2));
      const high = Number((Math.max(open, close) + 0.11).toFixed(2));
      const low = Number((Math.min(open, close) - 0.1).toFixed(2));
      lines.push(
        `2026-10-${String((i % 28) + 1).padStart(2, '0')},${open.toFixed(2)},${high.toFixed(2)},${low.toFixed(2)},${close.toFixed(2)},${42000 + i * 950}`
      );
      p = close;
    }
    setCsvText(lines.join('\n'));
    setErrorMsg(null);
  };

  const handleTickerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const norm = normalizeStockSymbol(tickerInput);
    if (!norm) {
      setErrorMsg('股票代码格式无效，请输入 6 位 A 股代码（如 600519、002134）、港股代码（如 00700）或美股代码（如 NVDA、AAPL）。');
      return;
    }
    setErrorMsg(null);
    onLoadLiveStock(norm, tickerInterval);
    onClose();
  };

  const handleCsvSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = parseOhlcvCsv(csvText);
    if (res.error || !res.candles) {
      setErrorMsg(res.error ?? 'CSV 解析失败，请检查格式。');
      return;
    }

    const samplePrice = res.candles[res.candles.length - 1].close;
    const precision = samplePrice < 5 ? 3 : 2;

    onImportCsvStock({
      symbol: csvSymbol.trim().toUpperCase() || 'CUSTOM',
      name: csvName.trim() || '导入个股数据',
      candles: res.candles,
      precision,
    });
    setErrorMsg(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-modal-title"
    >
      <div className="w-full max-w-xl bg-[#161B23] border border-[#2E3540] rounded-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#252B35]">
          <h2 id="import-modal-title" className="text-sm font-semibold text-[#E6EDF3]">
            股票行情直连 / 导入导出 K 线 CSV
          </h2>
          <button
            type="button"
            aria-label="关闭导入窗口"
            onClick={onClose}
            className="p-1 text-[#8B95A5] hover:text-[#E6EDF3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#252B35] pb-3">
            <button
              type="button"
              onClick={() => {
                setMode('ticker');
                setErrorMsg(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'ticker'
                  ? 'bg-[#252D3A] text-[#E6EDF3]'
                  : 'text-[#8B95A5] hover:text-[#D6DCE5]'
              }`}
            >
              A股 / 港股 / 美股代码直连
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('csv');
                setErrorMsg(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'csv'
                  ? 'bg-[#252D3A] text-[#E6EDF3]'
                  : 'text-[#8B95A5] hover:text-[#D6DCE5]'
              }`}
            >
              粘贴股票 OHLCV CSV
            </button>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 bg-[#2B181C] border border-[#6E2D35] rounded text-xs text-[#F4A0A0]"
            >
              {errorMsg}
            </div>
          )}

          {mode === 'ticker' ? (
            <form onSubmit={handleTickerSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="modal-ticker-input" className="block text-xs text-[#9BA6B5] mb-1.5">
                    股票代码（自动识别沪深港美）
                  </label>
                  <input
                    id="modal-ticker-input"
                    type="text"
                    value={tickerInput}
                    onChange={(e) => {
                      setTickerInput(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="例如：600519、002134、300750、00700、NVDA"
                    className="w-full bg-[#10141A] border border-[#2C3440] rounded px-3 py-2 font-mono-num text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
                  />
                </div>
                <div>
                  <label htmlFor="modal-interval-select" className="block text-xs text-[#9BA6B5] mb-1.5">
                    分析周期
                  </label>
                  <select
                    id="modal-interval-select"
                    value={tickerInterval}
                    onChange={(e) => setTickerInterval(e.target.value as StockInterval)}
                    className="w-full bg-[#10141A] border border-[#2C3440] rounded px-3 py-2 text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
                  >
                    {ALLOWED_INTERVALS.map((iv) => (
                      <option key={iv} value={iv}>
                        {INTERVAL_LABELS[iv]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="text-xs text-[#8B95A5] leading-relaxed">
                支持沪市 A 股（6开头自动补 .SS）、深市/创业板（0/3开头自动补 .SZ）、港股（5位代码自动补 .HK）及全部美股/ETF 代码，实时拉取真实历史裸 K 进行 Al Brooks 结构分析。
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs text-[#9BA6B5] hover:text-[#E6EDF3] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#4C9AFF] text-[#0A111C] rounded hover:bg-[#66AAFF] transition-colors cursor-pointer whitespace-nowrap"
                >
                  拉取个股K线并分析
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleCsvSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="csv-stock-name" className="block text-xs text-[#9BA6B5] mb-1.5">
                    股票名称
                  </label>
                  <input
                    id="csv-stock-name"
                    type="text"
                    value={csvName}
                    onChange={(e) => setCsvName(e.target.value)}
                    className="w-full bg-[#10141A] border border-[#2C3440] rounded px-3 py-2 text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
                  />
                </div>
                <div>
                  <label htmlFor="csv-stock-code" className="block text-xs text-[#9BA6B5] mb-1.5">
                    股票代码
                  </label>
                  <input
                    id="csv-stock-code"
                    type="text"
                    value={csvSymbol}
                    onChange={(e) => setCsvSymbol(e.target.value)}
                    className="w-full bg-[#10141A] border border-[#2C3440] rounded px-3 py-2 font-mono-num text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="csv-raw-input" className="text-xs text-[#9BA6B5]">
                    OHLCV 数据（支持通达信/同花顺/TradingView 导出的 CSV，至少 25 根 K 线）
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadSampleCsv}
                    className="text-xs text-[#5DA3FA] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    填入42根示例CSV
                  </button>
                </div>
                <textarea
                  id="csv-raw-input"
                  rows={7}
                  value={csvText}
                  onChange={(e) => {
                    setCsvText(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={SAMPLE_CSV_TEMPLATE}
                  className="w-full bg-[#10141A] border border-[#2C3440] rounded p-3 font-mono-num text-xs text-[#D6DCE5] focus:outline-none focus:border-[#4C9AFF]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs text-[#9BA6B5] hover:text-[#E6EDF3] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium bg-[#2EB89B] text-[#0B1210] rounded hover:bg-[#38C9AA] transition-colors cursor-pointer whitespace-nowrap"
                >
                  解析并载入图表
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
