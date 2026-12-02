import React, { useState } from 'react';
import {
  BarAnatomy,
  Candle,
  MagnetLevel,
  PatternCategory,
  PatternSignal,
} from '../types/priceAction';
import { AiPriceActionReport } from '../utils/aiAnalysis';
import { getMarketColors } from '../utils/colorScheme';
import { AiAnalysisPanel } from './AiAnalysisPanel';

export type DockTab = 'signals' | 'anatomy' | 'magnets' | 'ai';

interface SignalAndAnatomyDockProps {
  signals: PatternSignal[];
  activeIndex: number;
  activeCandle: Candle;
  activeAnatomy: BarAnatomy;
  magnets: MagnetLevel[];
  atr: number;
  pricePrecision: number;
  stockName: string;
  symbol: string;
  intervalLabel: string;
  cnColorScheme: boolean;
  aiEnabled: boolean;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  aiReport: AiPriceActionReport | null;
  aiReportMeta: {
    symbol: string;
    intervalLabel: string;
    barIndex: number;
    generatedAt: string;
    model: string;
  } | null;
  aiLoading: boolean;
  aiError: string | null;
  onGenerateAi: () => void;
  onSelectBar: (barIndex: number) => void;
}

export const SignalAndAnatomyDock: React.FC<SignalAndAnatomyDockProps> = ({
  signals,
  activeIndex,
  activeCandle,
  activeAnatomy,
  magnets,
  atr,
  pricePrecision,
  stockName,
  symbol,
  intervalLabel,
  cnColorScheme,
  aiEnabled,
  activeTab,
  onTabChange,
  aiReport,
  aiReportMeta,
  aiLoading,
  aiError,
  onGenerateAi,
  onSelectBar,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | PatternCategory>('all');
  const palette = getMarketColors(cnColorScheme);

  const causalSignals = signals
    .filter((s) => s.barIndex <= activeIndex)
    .filter((s) => categoryFilter === 'all' || s.category === categoryFilter)
    .slice()
    .reverse();

  return (
    <section
      aria-label="形态信号与单根K线解剖"
      className="bg-[#141820] border border-[#2B313B] rounded-md overflow-hidden"
    >
      {/* Tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-3.5 py-2 border-b border-[#252B35]">
        <div
          role="tablist"
          aria-label="底部分析视图"
          className="flex items-center gap-1 overflow-x-auto max-w-full pb-0.5 sm:pb-0"
        >
          {[
            {
              id: 'signals' as const,
              label: `识别信号 (${signals.filter((s) => s.barIndex <= activeIndex).length})`,
            },
            { id: 'anatomy' as const, label: `逐根解剖 (#${activeIndex + 1})` },
            { id: 'magnets' as const, label: '磁吸测量位' },
            {
              id: 'ai' as const,
              label: aiEnabled ? 'AI 深度解读' : 'AI 解读 (开发中)',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              type="button"
              data-testid={`dock-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#232A36] text-[#E6EDF3]'
                  : tab.id === 'ai'
                  ? aiEnabled
                    ? 'text-[#7AB3FF] hover:text-[#B3D4FF]'
                    : 'text-[#6E7887] hover:text-[#9BA6B5]'
                  : 'text-[#8B95A5] hover:text-[#D6DCE5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'signals' && (
          <div className="flex items-center gap-1 text-xs">
            {(
              [
                { id: 'all', label: '全部' },
                { id: 'trend', label: '顺势' },
                { id: 'reversal', label: '反转' },
                { id: 'range', label: '区间' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
                className={`px-2.5 py-1 rounded text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === f.id
                    ? 'bg-[#2A3342] text-[#E6EDF3] font-medium'
                    : 'text-[#7E8896] hover:text-[#CBD5E1]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tab Body */}
      <div className="p-3 sm:p-3.5">
        {activeTab === 'signals' && (
          <div className="max-h-[220px] overflow-auto">
            {causalSignals.length === 0 ? (
              <p className="text-xs text-[#7E8896] py-6 text-center">
                截至当前 K 线暂无该分类的触发形态，可向右推进复盘滑块或切换「全部」筛选。
              </p>
            ) : (
              <table className="w-full min-w-[660px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#252B35] text-[#7E8896]">
                    <th className="py-1.5 pr-3 font-medium whitespace-nowrap">K线序号</th>
                    <th className="py-1.5 pr-3 font-medium whitespace-nowrap">价格行为形态</th>
                    <th className="py-1.5 pr-3 font-medium whitespace-nowrap">方向</th>
                    <th className="py-1.5 pr-3 font-medium text-right whitespace-nowrap">参考入场</th>
                    <th className="py-1.5 pr-3 font-medium text-right whitespace-nowrap">保护止损</th>
                    <th className="py-1.5 pr-3 font-medium text-right whitespace-nowrap">测量目标</th>
                    <th className="py-1.5 font-medium whitespace-nowrap">结构依据</th>
                  </tr>
                </thead>
                <tbody>
                  {causalSignals.map((sig) => {
                    const isSelected = sig.barIndex === activeIndex;
                    const isBullSig = sig.direction === 'bull';
                    return (
                      <tr
                        key={sig.id}
                        className={`border-b border-[#1E242E] last:border-b-0 transition-colors ${
                          isSelected ? 'bg-[#202836]' : 'hover:bg-[#1A2029]'
                        }`}
                      >
                        <td className="py-2 pr-3 font-mono-num whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectBar(sig.barIndex)}
                            className="text-[#5DA3FA] hover:underline cursor-pointer"
                          >
                            #{sig.barIndex + 1}
                          </button>
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectBar(sig.barIndex)}
                            className="text-[#E6EDF3] hover:text-white font-medium cursor-pointer text-left"
                          >
                            {sig.nameZh}
                          </button>
                        </td>
                        <td
                          className={`py-2 pr-3 font-medium whitespace-nowrap ${
                            isBullSig ? palette.bullTextClass : palette.bearTextClass
                          }`}
                        >
                          {isBullSig ? '看涨做多' : '看跌做空'}
                        </td>
                        <td className="py-2 pr-3 font-mono-num text-right text-[#D6DCE5] whitespace-nowrap">
                          {sig.entryPrice.toFixed(pricePrecision)}
                        </td>
                        <td
                          className={`py-2 pr-3 font-mono-num text-right whitespace-nowrap ${
                            isBullSig ? palette.bearTextClass : palette.bullTextClass
                          }`}
                        >
                          {sig.stopPrice.toFixed(pricePrecision)}
                        </td>
                        <td
                          className={`py-2 pr-3 font-mono-num text-right whitespace-nowrap ${
                            isBullSig ? palette.bullTextClass : palette.bearTextClass
                          }`}
                        >
                          {sig.targetPrice.toFixed(pricePrecision)}
                        </td>
                        <td className="py-2 text-[#9BA6B5] max-w-[280px] truncate" title={sig.reasonZh}>
                          {sig.reasonZh}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'anatomy' && (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
            <div className="md:col-span-5 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[#8B95A5] shrink-0">K线定性</span>
                <span className="text-sm font-semibold text-[#E6EDF3] text-right">
                  {activeAnatomy.labelZh} · {activeAnatomy.labelEn}
                </span>
              </div>
              <p className="text-[#9BA6B5] leading-relaxed">{activeAnatomy.noteZh}</p>
              <div className="text-[11px] text-[#7E8896] font-mono-num pt-1">
                时间 {activeCandle.time} · 成交量 {activeCandle.volume.toLocaleString()} · 距20EMA{' '}
                {activeAnatomy.emaDistanceAtr >= 0 ? '+' : ''}
                {activeAnatomy.emaDistanceAtr.toFixed(2)} ATR
              </div>
            </div>

            <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3 border-t md:border-t-0 md:border-l border-[#252B35] pt-3 md:pt-0 md:pl-4">
              <div>
                <div className="text-[#7E8896]">实体占比</div>
                <div className="font-mono-num text-base font-semibold text-[#E6EDF3] mt-1">
                  {(activeAnatomy.bodyRatio * 100).toFixed(1)}%
                </div>
                <div className="text-[11px] text-[#6E7887] mt-0.5">
                  {activeAnatomy.isTrendBar
                    ? '趋势棒标准'
                    : activeAnatomy.isDoji
                    ? '十字星区间'
                    : '常规实体'}
                </div>
              </div>
              <div>
                <div className="text-[#7E8896]">收盘相对位置</div>
                <div className="font-mono-num text-base font-semibold text-[#E6EDF3] mt-1">
                  {(activeAnatomy.closePosition * 100).toFixed(0)}%
                </div>
                <div className="text-[11px] text-[#6E7887] mt-0.5">
                  {activeAnatomy.closePosition >= 0.7
                    ? '高位强势收盘'
                    : activeAnatomy.closePosition <= 0.3
                    ? '低位弱势收盘'
                    : '中段均衡收盘'}
                </div>
              </div>
              <div>
                <div className="text-[#7E8896]">上 / 下影线比</div>
                <div className="font-mono-num text-base font-semibold text-[#E6EDF3] mt-1">
                  {(activeAnatomy.upperTailRatio * 100).toFixed(0)}% /{' '}
                  {(activeAnatomy.lowerTailRatio * 100).toFixed(0)}%
                </div>
                <div className="text-[11px] text-[#6E7887] mt-0.5">
                  {activeAnatomy.isReversalBar ? '具备显著影线拒绝' : '正常影线结构'}
                </div>
              </div>
              <div>
                <div className="text-[#7E8896]">嵌套与极值</div>
                <div className="text-sm font-semibold text-[#E6EDF3] mt-1">
                  {activeAnatomy.isClimax
                    ? '高潮放量棒'
                    : activeAnatomy.isOutside
                    ? '外包棒 Outside'
                    : activeAnatomy.isInside
                    ? '内包棒 Inside'
                    : '独立结构棒'}
                </div>
                <div className="text-[11px] text-[#6E7887] font-mono-num mt-0.5">
                  振幅 {(activeAnatomy.range / Math.max(atr, 1e-8)).toFixed(2)}×ATR
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'magnets' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {magnets.map((m) => {
              const diff = m.price - activeCandle.close;
              const pct = activeCandle.close > 0 ? (diff / activeCandle.close) * 100 : 0;
              const atrDist = diff / Math.max(atr, 1e-8);
              return (
                <div
                  key={m.id}
                  className="bg-[#191E26] border border-[#28303C] rounded p-3 flex flex-col justify-between gap-1.5"
                >
                  <div className="text-[#9BA6B5]">{m.labelZh}</div>
                  <div className="font-mono-num text-base font-semibold text-[#E6EDF3]">
                    {m.price.toFixed(pricePrecision)}
                  </div>
                  <div
                    className={`font-mono-num text-[11px] ${
                      diff >= 0 ? palette.bullTextClass : palette.bearTextClass
                    }`}
                  >
                    距现价 {diff >= 0 ? '+' : ''}
                    {pct.toFixed(2)}% ({atrDist >= 0 ? '+' : ''}
                    {atrDist.toFixed(1)} ATR)
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {activeTab === 'ai' && (
          <AiAnalysisPanel
            stockName={stockName}
            symbol={symbol}
            intervalLabel={intervalLabel}
            activeIndex={activeIndex}
            cnColorScheme={cnColorScheme}
            aiEnabled={aiEnabled}
            report={aiReport}
            reportMeta={aiReportMeta}
            loading={aiLoading}
            error={aiError}
            onGenerate={onGenerateAi}
          />
        )}
      </div>
    </section>
  );
};
