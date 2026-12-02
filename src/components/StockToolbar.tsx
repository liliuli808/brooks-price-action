import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { ChartOverlays } from '../types/priceAction';
import {
  ALLOWED_INTERVALS,
  INTERVAL_LABELS,
  normalizeStockSymbol,
  POPULAR_STOCKS,
  StockInterval,
  StockSearchResult,
} from '../utils/stockSymbol';
import { searchStocks } from '../services/stockApi';

interface StockToolbarProps {
  activeSymbol: string;
  activeName: string;
  activeInterval: StockInterval;
  loading: boolean;
  overlays: ChartOverlays;
  cnColorScheme: boolean;
  onSelectStock: (symbol: string, name?: string) => void;
  onSelectInterval: (interval: StockInterval) => void;
  onRefresh: () => void;
  onToggleOverlay: (key: keyof ChartOverlays) => void;
  onSetColorScheme: (cnMode: boolean) => void;
}

export const StockToolbar: React.FC<StockToolbarProps> = ({
  activeSymbol,
  activeName,
  activeInterval,
  loading,
  overlays,
  cnColorScheme,
  onSelectStock,
  onSelectInterval,
  onRefresh,
  onToggleOverlay,
  onSetColorScheme,
}) => {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<StockSearchResult[]>(
    POPULAR_STOCKS.map((p) => ({
      symbol: p.symbol,
      name: p.name,
      market: p.market,
      exchange: p.market,
    }))
  );
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults(
        POPULAR_STOCKS.map((p) => ({
          symbol: p.symbol,
          name: p.name,
          market: p.market,
          exchange: p.market,
        }))
      );
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const list = await searchStocks(trimmed);
        if (!cancelled) setResults(list);
      } catch {
        if (!cancelled) {
          const direct = normalizeStockSymbol(trimmed);
          setResults(
            direct
              ? [{ symbol: direct, name: direct, market: '直连查询', exchange: '' }]
              : []
          );
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const handleSubmitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    const qLower = trimmed.toLowerCase();
    const normalized = normalizeStockSymbol(trimmed);

    // 1. Direct valid stock code (e.g. 002134, 600519, 00700, NVDA, AAPL)
    if (normalized) {
      const exactPreset = POPULAR_STOCKS.find((p) => p.symbol === normalized);
      const exactResult = results.find((r) => r.symbol === normalized);
      onSelectStock(normalized, exactPreset?.name ?? exactResult?.name);
      setQuery('');
      setDropdownOpen(false);
      return;
    }

    // 2. Chinese name or partial query: check matching current results first
    const matchedLocal = results.find(
      (r) =>
        r.name.toLowerCase().includes(qLower) ||
        r.symbol.toLowerCase().includes(qLower)
    );
    if (matchedLocal && !searching) {
      onSelectStock(matchedLocal.symbol, matchedLocal.name);
      setQuery('');
      setDropdownOpen(false);
      return;
    }

    // 3. Fetch immediately if debounce hasn't settled yet
    try {
      const fresh = await searchStocks(trimmed);
      if (fresh.length > 0) {
        onSelectStock(fresh[0].symbol, fresh[0].name);
        setQuery('');
        setDropdownOpen(false);
      }
    } catch {
      // keep dropdown open for user feedback
    }
  };

  return (
    <div className="space-y-2.5 bg-[#141820] border border-[#282F3A] rounded-md px-3 sm:px-3.5 py-2.5">
      {/* Row 1: Live Stock Search + Timeframe Selector + Refresh */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          <div ref={searchBoxRef} className="relative w-full sm:w-[320px]">
            <form onSubmit={handleSubmitSearch} className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-[#7E8896] absolute left-2.5 pointer-events-none" />
              <label htmlFor="stock-search-input" className="sr-only">
                搜索A股、港股或美股代码或名称
              </label>
              <input
                id="stock-search-input"
                type="text"
                value={query}
                onFocus={() => setDropdownOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                placeholder="输入股票代码或中文名（如 600519、宁德时代、NVDA）"
                className="w-full bg-[#0E1218] border border-[#2E3643] rounded pl-8 pr-14 py-1.5 text-xs text-[#E6EDF3] placeholder:text-[#667080] focus:outline-none focus:border-[#4C9AFF]"
              />
              <button
                type="submit"
                className="absolute right-1 px-2 py-1 text-[11px] font-medium bg-[#1E2633] hover:bg-[#283344] text-[#D6DCE5] rounded cursor-pointer whitespace-nowrap"
              >
                分析
              </button>
            </form>

            {dropdownOpen && (
              <div
                role="listbox"
                aria-label="股票搜索结果"
                className="absolute left-0 right-0 top-full mt-1 z-40 bg-[#161B23] border border-[#2F3744] rounded-md shadow-xl max-h-72 overflow-y-auto"
              >
                {searching ? (
                  <div className="px-3 py-3 text-xs text-[#8B95A5]">正在检索全市场股票...</div>
                ) : results.length === 0 ? (
                  <div className="px-3 py-3 text-xs text-[#8B95A5]">
                    未找到匹配股票，可直接输入 6 位 A 股代码（如 600519）或美股代码（如 AAPL）。
                  </div>
                ) : (
                  results.map((item) => (
                    <button
                      key={item.symbol}
                      type="button"
                      role="option"
                      aria-selected={item.symbol === activeSymbol}
                      onClick={() => {
                        onSelectStock(item.symbol, item.name);
                        setQuery('');
                        setDropdownOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#202734] border-b border-[#212732] last:border-b-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num font-semibold text-[#E6EDF3] shrink-0">
                          {item.symbol}
                        </span>
                        <span className="text-[#B2BCC8] truncate">{item.name}</span>
                      </div>
                      <span className="text-[11px] text-[#7E8896] shrink-0 whitespace-nowrap">
                        {item.market}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="hidden xl:flex items-center gap-2 text-xs text-[#8B95A5]">
            <span className="text-[#E6EDF3] font-medium">{activeName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num">{activeSymbol}</span>
          </div>
        </div>

        {/* Period Switcher + Refresh */}
        <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
          <div
            role="group"
            aria-label="K线周期选择"
            className="flex items-center gap-0.5 bg-[#0E1218] border border-[#2A313D] rounded p-0.5 text-xs"
          >
            {ALLOWED_INTERVALS.map((iv) => (
              <button
                key={iv}
                type="button"
                aria-pressed={activeInterval === iv}
                onClick={() => onSelectInterval(iv)}
                className={`px-2 sm:px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeInterval === iv
                    ? 'bg-[#252E3D] text-[#E6EDF3] font-medium'
                    : 'text-[#8B95A5] hover:text-[#D6DCE5]'
                }`}
              >
                {INTERVAL_LABELS[iv]}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            aria-label="刷新最新股票行情"
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-[#1B222D] hover:bg-[#242D3C] border border-[#2E3643] rounded text-[#D6DCE5] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新</span>
          </button>
        </div>
      </div>

      {/* Row 2: Quick Popular A-Share / HK / US Stock Strip + Overlays */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#222832]">
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 text-xs">
          <span className="text-[#7E8896] whitespace-nowrap shrink-0 mr-1">热门个股:</span>
          {POPULAR_STOCKS.map((stock) => {
            const isActive = stock.symbol === activeSymbol;
            return (
              <button
                key={stock.symbol}
                type="button"
                onClick={() => onSelectStock(stock.symbol, stock.name)}
                className={`px-2.5 py-1 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  isActive
                    ? 'bg-[#232D3D] border-[#4C9AFF]/70 text-[#E6EDF3] font-medium'
                    : 'bg-[#10141B] border-[#242B35] text-[#9BA6B5] hover:text-[#E6EDF3] hover:border-[#343E4F]'
                }`}
              >
                {stock.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {(
            [
              { key: 'ema20', label: '20 EMA' },
              { key: 'patterns', label: '形态标注' },
              { key: 'channels', label: '趋势通道' },
              { key: 'ranges', label: '交易区间' },
              { key: 'measuredMoves', label: '测量移动' },
              { key: 'barNumbers', label: 'K线编号' },
            ] as const
          ).map((ov) => (
            <button
              key={ov.key}
              type="button"
              aria-pressed={overlays[ov.key]}
              onClick={() => onToggleOverlay(ov.key)}
              className={`px-2 py-1 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                overlays[ov.key]
                  ? 'bg-[#212936] border-[#3B485E] text-[#E6EDF3] font-medium'
                  : 'bg-transparent border-[#242B35] text-[#7E8896] hover:text-[#C4CBD4]'
              }`}
            >
              {ov.label}
            </button>
          ))}
          <div
            role="group"
            aria-label="涨跌配色切换"
            className="inline-flex items-center bg-[#0E1218] border border-[#2C3442] rounded p-0.5 text-xs shrink-0"
          >
            <button
              type="button"
              aria-pressed={cnColorScheme}
              onClick={() => onSetColorScheme(true)}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                cnColorScheme
                  ? 'bg-[#281E22] text-[#F06262] font-medium'
                  : 'text-[#7E8896] hover:text-[#C4CBD4]'
              }`}
            >
              红涨绿跌
            </button>
            <button
              type="button"
              aria-pressed={!cnColorScheme}
              onClick={() => onSetColorScheme(false)}
              className={`px-2 py-0.5 rounded transition-colors whitespace-nowrap cursor-pointer ${
                !cnColorScheme
                  ? 'bg-[#162724] text-[#32B89A] font-medium'
                  : 'text-[#7E8896] hover:text-[#C4CBD4]'
              }`}
            >
              绿涨红跌
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
