import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { analyzePriceAction } from './engine/priceActionEngine';
import { Candle, ChartOverlays } from './types/priceAction';
import {
  formatIntervalLoadingLabel,
  INTERVAL_LABELS,
  POPULAR_STOCKS,
  StockInterval,
} from './utils/stockSymbol';
import { AiPriceActionReport, buildAiAnalysisRequest } from './utils/aiAnalysis';
import {
  fetchAppCapabilities,
  fetchStockKline,
  requestAiPriceActionAnalysis,
  StockKlineResponse,
} from './services/stockApi';
import { CandlestickChart } from './components/CandlestickChart';
import { FusionHudPanel } from './components/FusionHudPanel';
import { DockTab, SignalAndAnatomyDock } from './components/SignalAndAnatomyDock';
import { TradersEquationView } from './components/TradersEquationView';
import { HandbookView } from './components/HandbookView';
import { ImportDataModal } from './components/ImportDataModal';
import { StockToolbar } from './components/StockToolbar';

type AppView = 'chart' | 'equation' | 'handbook';

interface PendingLoad {
  symbol: string;
  name?: string;
  interval: StockInterval;
}

export default function App() {
  const [activeSymbol, setActiveSymbol] = useState<string>(POPULAR_STOCKS[0].symbol);
  const [preferredName, setPreferredName] = useState<string>(POPULAR_STOCKS[0].name);
  const [activeInterval, setActiveInterval] = useState<StockInterval>('1d');
  const [activeView, setActiveView] = useState<AppView>('chart');
  const [importOpen, setImportOpen] = useState(false);

  const [stockData, setStockData] = useState<StockKlineResponse | null>(null);
  const [pendingLoad, setPendingLoad] = useState<PendingLoad | null>({
    symbol: POPULAR_STOCKS[0].symbol,
    name: POPULAR_STOCKS[0].name,
    interval: '1d',
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [maskFutureBars, setMaskFutureBars] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  // Default to A-share Red Up / Green Down convention
  const [cnColorScheme, setCnColorScheme] = useState<boolean>(true);
  const [overlays, setOverlays] = useState<ChartOverlays>({
    ema20: true,
    patterns: true,
    channels: true,
    ranges: true,
    measuredMoves: true,
    barNumbers: false,
  });

  const [aiEnabled, setAiEnabled] = useState<boolean>(false);
  const [dockTab, setDockTab] = useState<DockTab>('signals');
  const [aiReport, setAiReport] = useState<AiPriceActionReport | null>(null);
  const [aiReportMeta, setAiReportMeta] = useState<{
    symbol: string;
    intervalLabel: string;
    barIndex: number;
    generatedAt: string;
    model: string;
  } | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const aiReqIdRef = useRef<number>(0);
  const klineReqIdRef = useRef<number>(0);

  // Detect server capabilities (whether AI analysis is configured in this deployment)
  useEffect(() => {
    let active = true;
    void fetchAppCapabilities().then((caps) => {
      if (active) setAiEnabled(caps.aiEnabled);
    });
    return () => {
      active = false;
    };
  }, []);

  const loadStock = useCallback(
    async (symbol: string, interval: StockInterval, nameHint?: string) => {
      const reqId = ++klineReqIdRef.current;
      setPendingLoad({ symbol, name: nameHint, interval });
      setLoading(true);
      setErrorMsg(null);
      setIsPlaying(false);
      setMaskFutureBars(false);
      aiReqIdRef.current += 1;
      setAiLoading(false);
      setAiError(null);
      setAiReport(null);
      setAiReportMeta(null);
      try {
        const res = await fetchStockKline(symbol, interval, nameHint);
        if (klineReqIdRef.current !== reqId) return;
        setStockData(res);
        setActiveSymbol(res.symbol);
        setPreferredName(res.name);
        setActiveInterval(res.interval);
        setActiveIndex(res.candles.length - 1);
      } catch (err) {
        if (klineReqIdRef.current !== reqId) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : '拉取股票行情失败，请稍后重试或切换为日K周期。'
        );
      } finally {
        if (klineReqIdRef.current === reqId) {
          setLoading(false);
          setPendingLoad(null);
        }
      }
    },
    []
  );

  // Initial load: real 600519.SS (贵州茅台) Daily K-line
  useEffect(() => {
    void loadStock(POPULAR_STOCKS[0].symbol, '1d', POPULAR_STOCKS[0].name);
  }, [loadStock]);

  // Bar-by-Bar Replay Auto-Step timer
  useEffect(() => {
    if (!isPlaying || !stockData) return;
    const total = stockData.candles.length;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => {
        if (prev >= total - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying, stockData]);

  const analysis = useMemo(() => {
    if (!stockData || stockData.candles.length === 0) return null;
    return analyzePriceAction(stockData.candles, activeIndex);
  }, [stockData, activeIndex]);

  const toggleOverlay = (key: keyof ChartOverlays) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectStock = (symbol: string, name?: string) => {
    setActiveView('chart');
    void loadStock(symbol, activeInterval, name);
  };

  const handleSelectInterval = (interval: StockInterval) => {
    const targetSymbol = pendingLoad?.symbol ?? stockData?.symbol ?? activeSymbol;
    const targetName = pendingLoad?.name ?? stockData?.name ?? preferredName;
    setActiveInterval(interval);
    void loadStock(targetSymbol, interval, targetName);
  };

  const handleImportCsvStock = (payload: {
    symbol: string;
    name: string;
    candles: Candle[];
    precision: number;
  }) => {
    klineReqIdRef.current += 1;
    const last = payload.candles[payload.candles.length - 1];
    const prev = payload.candles[payload.candles.length - 2] ?? last;
    const changePct = prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : 0;
    const imported: StockKlineResponse = {
      symbol: payload.symbol,
      name: payload.name,
      currency: 'CNY',
      exchange: 'CSV导入',
      interval: '1d',
      regularMarketPrice: last.close,
      previousClose: prev.close,
      changePercent: Number(changePct.toFixed(2)),
      pricePrecision: payload.precision,
      fetchedAt: new Date().toISOString(),
      candles: payload.candles,
    };
    setLoading(false);
    setPendingLoad(null);
    setErrorMsg(null);
    setStockData(imported);
    setActiveSymbol(imported.symbol);
    setPreferredName(imported.name);
    setActiveInterval('1d');
    setActiveIndex(imported.candles.length - 1);
    setIsPlaying(false);
    setMaskFutureBars(false);
    aiReqIdRef.current += 1;
    setAiLoading(false);
    setAiError(null);
    setAiReport(null);
    setAiReportMeta(null);
    setActiveView('chart');
  };

  const handleRunAiAnalysis = useCallback(async () => {
    if (!stockData || !analysis || !aiEnabled) return;
    const reqId = ++aiReqIdRef.current;
    const intervalLabel = INTERVAL_LABELS[stockData.interval];
    setDockTab('ai');
    setAiLoading(true);
    setAiError(null);

    try {
      const payload = buildAiAnalysisRequest({
        symbol: stockData.symbol,
        stockName: stockData.name,
        currency: stockData.currency,
        intervalLabel,
        pricePrecision: stockData.pricePrecision,
        analysis,
      });
      const res = await requestAiPriceActionAnalysis(payload);
      if (aiReqIdRef.current !== reqId) return;
      setAiReport(res.report);
      setAiReportMeta({
        symbol: res.symbol,
        intervalLabel,
        barIndex: res.barIndex,
        generatedAt: res.generatedAt,
        model: res.model,
      });
    } catch (err) {
      if (aiReqIdRef.current !== reqId) return;
      setAiError(
        err instanceof Error ? err.message : 'AI 盘面解读生成失败，请稍后重试。'
      );
    } finally {
      if (aiReqIdRef.current === reqId) {
        setAiLoading(false);
      }
    }
  }, [stockData, analysis, aiEnabled]);

  const handleTriggerAiFromHud = useCallback(() => {
    if (!aiEnabled) return;
    setDockTab('ai');
    window.setTimeout(() => {
      dockRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    void handleRunAiAnalysis();
  }, [handleRunAiAnalysis, aiEnabled]);

  const handleStartReplayFromMiddle = () => {
    if (!stockData) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    setMaskFutureBars(true);
    if (activeIndex >= stockData.candles.length - 1) {
      setActiveIndex(Math.max(25, Math.floor(stockData.candles.length * 0.55)));
    }
    setIsPlaying(true);
  };

  // Always keep displayed name & symbol strictly paired (never mix old name with new ticker)
  const displaySymbol = stockData?.symbol ?? pendingLoad?.symbol ?? activeSymbol;
  const displayName = stockData?.name ?? pendingLoad?.name ?? preferredName;
  const loadingTargetLabel = pendingLoad
    ? pendingLoad.name && pendingLoad.name !== pendingLoad.symbol
      ? `${pendingLoad.name}（${pendingLoad.symbol}）`
      : pendingLoad.symbol
    : displayName;
  const loadingIntervalText = formatIntervalLoadingLabel(
    pendingLoad?.interval ?? activeInterval
  );

  const activeCandle = analysis ? analysis.candles[analysis.hud.barIndex] : null;
  const activeAnatomy = analysis ? analysis.anatomies[analysis.hud.barIndex] : null;
  const activeAtr = analysis ? analysis.structure.atr14[analysis.hud.barIndex] || 0.01 : 0.01;

  return (
    <div className="min-h-screen flex flex-col bg-[#0E1116] text-[#E6EDF3]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 h-12 sm:h-14 px-3 sm:px-4 lg:px-6 bg-[#11151C]/95 backdrop-blur border-b border-[#242A34] flex items-center justify-between gap-2 sm:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveView('chart');
          }}
          className="text-[13px] sm:text-[15px] font-bold tracking-tight text-[#E6EDF3] whitespace-nowrap shrink-0"
        >
          <span className="sm:hidden">裸K分析</span>
          <span className="hidden sm:inline">Al Brooks 个股价格行为分析</span>
        </a>

        <nav aria-label="主功能导航" className="flex items-center gap-3 sm:gap-6 text-xs sm:text-sm">
          {(
            [
              { id: 'chart', label: '个股分析' },
              { id: 'equation', label: '交易者等式' },
              { id: 'handbook', label: '形态图鉴' },
            ] as const
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveView(nav.id)}
              className={`py-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeView === nav.id
                  ? 'text-[#E6EDF3] border-[#4C9AFF]'
                  : 'text-[#8B95A5] border-transparent hover:text-[#D6DCE5]'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium bg-[#1D2430] hover:bg-[#273142] border border-[#323C4D] text-[#E6EDF3] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            代码/CSV
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 w-full max-w-[1520px] mx-auto px-2.5 sm:px-4 lg:px-6 py-3 sm:py-4 overflow-x-hidden">
        {activeView === 'chart' && (
          <div className="space-y-3 sm:space-y-3.5">
            <StockToolbar
              activeSymbol={displaySymbol}
              activeName={displayName}
              activeInterval={pendingLoad?.interval ?? activeInterval}
              loading={loading}
              overlays={overlays}
              cnColorScheme={cnColorScheme}
              onSelectStock={handleSelectStock}
              onSelectInterval={handleSelectInterval}
              onRefresh={() => void loadStock(displaySymbol, activeInterval, displayName)}
              onToggleOverlay={toggleOverlay}
              onSetColorScheme={setCnColorScheme}
            />

            {errorMsg && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 bg-[#26161A] border border-[#6E2D35] rounded-md text-xs text-[#F4A0A0]"
              >
                <span className="leading-relaxed">{errorMsg}</span>
                <div className="flex items-center gap-2">
                  {activeInterval !== '1d' && (
                    <button
                      type="button"
                      onClick={() => handleSelectInterval('1d')}
                      className="px-3 py-1 bg-[#382127] hover:bg-[#4A2B33] text-[#FDE2E2] rounded cursor-pointer whitespace-nowrap"
                    >
                      切换为日K
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void loadStock(displaySymbol, activeInterval, displayName)}
                    className="px-3 py-1 bg-[#382127] hover:bg-[#4A2B33] text-[#FDE2E2] rounded cursor-pointer whitespace-nowrap"
                  >
                    重试拉取
                  </button>
                </div>
              </div>
            )}

            {/* Loading Skeleton on initial load */}
            {loading && !analysis ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-9 bg-[#141820] border border-[#2B313B] rounded-md h-[360px] sm:h-[540px] px-4 flex items-center justify-center text-center text-xs text-[#8B95A5]">
                  正在拉取 {loadingTargetLabel} {loadingIntervalText}并计算 Al Brooks 价格行为结构...
                </div>
                <div className="lg:col-span-3 bg-[#181C22] border border-[#2E3540] rounded-md h-[420px] sm:h-[540px] p-4 space-y-2.5">
                  {Array.from({ length: 14 }).map((_, i) => (
                    <div key={i} className="h-6 bg-[#202630] rounded animate-pulse" />
                  ))}
                </div>
              </div>
            ) : analysis && stockData && activeCandle && activeAnatomy ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-start">
                <div className="lg:col-span-9 space-y-3 sm:space-y-3.5 min-w-0">
                  <div className="relative">
                    {loading && (
                      <div className="absolute top-12 right-3 sm:right-20 z-20 px-2.5 py-1 bg-[#161B23]/95 border border-[#323C4D] rounded text-[11px] text-[#B2BCC8] shadow-lg max-w-[calc(100%-24px)] truncate">
                        正在加载 {loadingTargetLabel} {loadingIntervalText}...
                      </div>
                    )}
                    <CandlestickChart
                      candles={analysis.candles}
                      anatomies={analysis.anatomies}
                      signals={analysis.signals}
                      structure={analysis.structure}
                      overlays={overlays}
                      activeIndex={activeIndex}
                      maskFutureBars={maskFutureBars}
                      pricePrecision={stockData.pricePrecision}
                      symbol={stockData.symbol}
                      stockName={stockData.name}
                      marketLabel={`${stockData.exchange || stockData.currency}`}
                      timeframe={INTERVAL_LABELS[stockData.interval]}
                      cnColorScheme={cnColorScheme}
                      onSelectBar={(idx) => {
                        setIsPlaying(false);
                        setActiveIndex(idx);
                      }}
                    />
                  </div>

                  {/* Bar-by-Bar Replay Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 bg-[#141820] border border-[#2B313B] rounded-md px-3 sm:px-3.5 py-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="上一根K线"
                        onClick={() => {
                          setIsPlaying(false);
                          setActiveIndex((i) => Math.max(20, i - 1));
                        }}
                        className="p-1.5 bg-[#1B212C] hover:bg-[#252D3B] border border-[#2D3542] rounded text-[#D6DCE5] cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={handleStartReplayFromMiddle}
                        className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-[#1B212C] hover:bg-[#252D3B] border border-[#2D3542] rounded text-[#E6EDF3] font-medium cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>暂停复盘</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>逐根复盘</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label="下一根K线"
                        onClick={() => {
                          setIsPlaying(false);
                          setActiveIndex((i) =>
                            Math.min(stockData.candles.length - 1, i + 1)
                          );
                        }}
                        className="p-1.5 bg-[#1B212C] hover:bg-[#252D3B] border border-[#2D3542] rounded text-[#D6DCE5] cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        aria-label="跳至最新K线"
                        onClick={() => {
                          setIsPlaying(false);
                          setMaskFutureBars(false);
                          setActiveIndex(stockData.candles.length - 1);
                        }}
                        className="p-1.5 bg-[#1B212C] hover:bg-[#252D3B] border border-[#2D3542] rounded text-[#9BA6B5] hover:text-[#E6EDF3] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex-1 min-w-[140px] flex items-center gap-2.5">
                      <label htmlFor="replay-scrubber" className="sr-only">
                        逐根K线时间轴滑块
                      </label>
                      <input
                        id="replay-scrubber"
                        type="range"
                        min={20}
                        max={stockData.candles.length - 1}
                        value={activeIndex}
                        onChange={(e) => {
                          setIsPlaying(false);
                          setActiveIndex(Number(e.target.value));
                        }}
                        className="w-full accent-[#4C9AFF]"
                      />
                      <span className="font-mono-num text-[#9BA6B5] whitespace-nowrap">
                        #{activeIndex + 1} / {stockData.candles.length}
                      </span>
                    </div>

                    <label className="flex items-center gap-1.5 text-[#9BA6B5] cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={maskFutureBars}
                        onChange={(e) => setMaskFutureBars(e.target.checked)}
                        className="accent-[#4C9AFF] rounded"
                      />
                      <span>遮蔽未来K线</span>
                    </label>
                  </div>

                  {/* Bottom Signals, Bar Anatomy, Magnets & AI Deep Analysis Dock */}
                  <div ref={dockRef}>
                    <SignalAndAnatomyDock
                      signals={analysis.signals}
                      activeIndex={analysis.hud.barIndex}
                      activeCandle={activeCandle}
                      activeAnatomy={activeAnatomy}
                      magnets={analysis.structure.magnets}
                      atr={activeAtr}
                      pricePrecision={stockData.pricePrecision}
                      stockName={stockData.name}
                      symbol={stockData.symbol}
                      intervalLabel={INTERVAL_LABELS[stockData.interval]}
                      cnColorScheme={cnColorScheme}
                      aiEnabled={aiEnabled}
                      activeTab={dockTab}
                      onTabChange={setDockTab}
                      aiReport={aiReport}
                      aiReportMeta={aiReportMeta}
                      aiLoading={aiLoading}
                      aiError={aiError}
                      onGenerateAi={() => void handleRunAiAnalysis()}
                      onSelectBar={(idx) => {
                        setIsPlaying(false);
                        setActiveIndex(idx);
                      }}
                    />
                  </div>
                </div>

                {/* Right Column: Reference-Matched 16-Row Fusion HUD Table */}
                <div className="lg:col-span-3 min-w-0">
                  <FusionHudPanel
                    hud={analysis.hud}
                    stockName={stockData.name}
                    symbol={stockData.symbol}
                    currency={stockData.currency}
                    pricePrecision={stockData.pricePrecision}
                    barTime={activeCandle.time}
                    totalBars={stockData.candles.length}
                    cnColorScheme={cnColorScheme}
                    aiEnabled={aiEnabled}
                    aiLoading={aiLoading}
                    onOpenEquationTab={() => setActiveView('equation')}
                    onRequestAiAnalysis={handleTriggerAiFromHud}
                  />
                </div>
              </div>
            ) : null}
          </div>
        )}

        {activeView === 'equation' && analysis && stockData && (
          <TradersEquationView
            hud={analysis.hud}
            stockName={stockData.name}
            symbol={stockData.symbol}
            currency={stockData.currency}
            pricePrecision={stockData.pricePrecision}
            cnColorScheme={cnColorScheme}
            onBackToChart={() => setActiveView('chart')}
          />
        )}

        {activeView === 'handbook' && (
          <HandbookView
            cnColorScheme={cnColorScheme}
            onLaunchStock={(symbol, name) => {
              handleSelectStock(symbol, name);
            }}
          />
        )}
      </main>

      {/* Financial Compliance Disclaimer, Data Source & Theoretical Reference Footer */}
      <footer
        aria-label="合规免责声明与数据说明"
        className="mt-6 border-t border-[#1F2530] bg-[#10141B] text-[11px] text-[#7E8896]"
      >
        <div className="max-w-[1520px] mx-auto px-3 sm:px-4 lg:px-6 py-4 space-y-1.5 leading-relaxed">
          <p className="text-[#9BA6B5]">
            <strong className="font-medium text-[#CBD5E1]">风险提示与免责声明：</strong>
            本工具所有量化评分、形态标注、参考入场/止损/目标位及分析结论仅用于价格行为技术学习与历史复盘演练，不构成任何证券投资建议、交易指引或收益承诺。市场有风险，投资决策请独立判断并自担风险。
          </p>
          <p>
            <strong className="font-medium text-[#9BA6B5]">行情数据源与延迟说明：</strong>
            证券检索与历史 K 线数据来源于公开金融行情接口（东方财富证券检索 / Yahoo Finance 历史行情，含服务端短时缓存），A 股、港股与美股数据可能存在约 15 分钟延迟或盘后更新差异，请以券商实盘行情为准。
          </p>
          <p>
            <strong className="font-medium text-[#9BA6B5]">理论教学参考声明：</strong>
            价格行为结构分类与形态术语参考 Al Brooks 价格行为学（Price Action）公开教学框架整理，本工具为独立技术复盘工具，与 Al Brooks 本人及其官方机构无商业隶属关系。
          </p>
        </div>
      </footer>

      <ImportDataModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onLoadLiveStock={(sym, iv, name) => {
          setActiveInterval(iv);
          setActiveView('chart');
          void loadStock(sym, iv, name);
        }}
        onImportCsvStock={handleImportCsvStock}
      />
    </div>
  );
}
