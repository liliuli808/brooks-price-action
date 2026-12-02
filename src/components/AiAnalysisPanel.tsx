import React from 'react';
import { AlertTriangle, RefreshCw, Sparkles } from 'lucide-react';
import { AiPriceActionReport } from '../utils/aiAnalysis';
import { getMarketColors } from '../utils/colorScheme';

interface AiAnalysisPanelProps {
  stockName: string;
  symbol: string;
  intervalLabel: string;
  activeIndex: number;
  cnColorScheme: boolean;
  aiEnabled: boolean;
  report: AiPriceActionReport | null;
  reportMeta: {
    symbol: string;
    intervalLabel: string;
    barIndex: number;
    generatedAt: string;
    model: string;
  } | null;
  loading: boolean;
  error: string | null;
  onGenerate: () => void;
}

function getBiasTone(
  bias: AiPriceActionReport['tradePlan']['bias'],
  cnColorScheme: boolean
): string {
  const palette = getMarketColors(cnColorScheme);
  switch (bias) {
    case '做多':
      return palette.bullBadgeClass;
    case '做空':
      return palette.bearBadgeClass;
    case '高抛低吸':
      return 'text-[#E0A43B] border-[#5B451F] bg-[#241E14]';
    default:
      return 'text-[#CBD5E1] border-[#333C4A] bg-[#1C222D]';
  }
}

export const AiAnalysisPanel: React.FC<AiAnalysisPanelProps> = ({
  stockName,
  symbol,
  intervalLabel,
  activeIndex,
  cnColorScheme,
  aiEnabled,
  report,
  reportMeta,
  loading,
  error,
  onGenerate,
}) => {
  const palette = getMarketColors(cnColorScheme);
  const isStale =
    reportMeta !== null &&
    (reportMeta.symbol !== symbol ||
      reportMeta.intervalLabel !== intervalLabel ||
      reportMeta.barIndex !== activeIndex);

  const formattedTime = reportMeta?.generatedAt
    ? new Date(reportMeta.generatedAt).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '';

  if (!aiEnabled) {
    return (
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 px-4 bg-[#181D26] border border-[#262E3A] rounded text-xs"
        data-testid="ai-analysis-panel"
      >
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-1.5 text-[#CBD5E1] font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-[#7E8896] shrink-0" />
            <span>AI 深度盘面解读（开发中 · 暂未开放）</span>
          </div>
          <p className="text-[#8B95A5] leading-relaxed">
            当前公开发布版本暂未启用云端 AI 文本解读服务。全部核心功能——包括实时行情检索、Al Brooks 形态自动标注、16 项量化趋势融合评分、逐根 K 线因果复盘与交易者等式推演——均可完整免费使用。
          </p>
        </div>
        <button
          type="button"
          disabled
          className="px-3.5 py-2 bg-[#1D232E] border border-[#2E3645] text-[#6E7887] font-medium rounded whitespace-nowrap shrink-0 cursor-not-allowed"
        >
          功能开发中
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs" data-testid="ai-analysis-panel">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#252B35]">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[#E6EDF3] font-semibold text-xs">
            <Sparkles className="w-3.5 h-3.5 text-[#5DA3FA] shrink-0" />
            <span>AI 价格行为深度解读</span>
            <span className="text-[#7E8896] font-normal font-mono-num">
              · {stockName} ({symbol}) · {intervalLabel} · Bar #{activeIndex + 1}
            </span>
          </div>
          {isStale && reportMeta && (
            <p className="text-[11px] text-[#E0A43B]">
              当前显示的是 {reportMeta.symbol} ({reportMeta.intervalLabel} · Bar #{reportMeta.barIndex + 1}) 的解读，点击右侧按钮更新至当前盘面。
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={loading}
          data-testid="ai-generate-btn"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#233247] hover:bg-[#2C405B] disabled:opacity-50 border border-[#3B5578] text-[#E6EDF3] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? '正在研判盘面...' : report ? '重新解读当前K线' : '生成 AI 盘面解读'}</span>
        </button>
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[#26161A] border border-[#6E2D35] rounded text-[#F4A0A0]"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#E85656]" />
            <span className="leading-relaxed">{error}</span>
          </div>
          <button
            type="button"
            onClick={onGenerate}
            disabled={loading}
            className="px-2.5 py-1 bg-[#382127] hover:bg-[#4A2B33] text-[#FDE2E2] rounded cursor-pointer whitespace-nowrap shrink-0"
          >
            重试解读
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-3 py-2" aria-busy="true">
          <div className="text-[#9BA6B5]">
            正在结合最近裸K序列、20EMA 关系、ATR 波动率与识别形态，按 Al Brooks 体系生成深度结构研判...
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-7 space-y-2.5">
              <div className="h-4 w-2/3 bg-[#202630] rounded animate-pulse" />
              <div className="h-14 bg-[#1B2029] rounded animate-pulse" />
              <div className="h-14 bg-[#1B2029] rounded animate-pulse" />
            </div>
            <div className="md:col-span-5 space-y-2.5">
              <div className="h-32 bg-[#1B2029] rounded animate-pulse" />
            </div>
          </div>
        </div>
      )}

      {/* Idle Empty State */}
      {!loading && !report && !error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-3 px-3.5 bg-[#181D26] border border-[#262E3A] rounded">
          <div className="space-y-1 max-w-2xl">
            <div className="text-[#E6EDF3] font-medium">
              基于真实裸K序列与 Al Brooks 价格行为框架的综合研判
            </div>
            <p className="text-[#8B95A5] leading-relaxed">
              系统会将截至当前 K 线的真实 OHLCV、20EMA 距离、量化融合评分、识别形态与磁吸位提交给 AI 分析师，输出 Always-In 周期定性、反转点辨析、参考交易计划与失效风控位。
            </p>
          </div>
          <button
            type="button"
            onClick={onGenerate}
            className="px-4 py-2 bg-[#2B4C7E] hover:bg-[#355D99] border border-[#4874B8] text-white font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            立即生成解读
          </button>
        </div>
      )}

      {/* Structured AI Report */}
      {!loading && report && (
        <div className="space-y-3" data-testid="ai-analysis-report">
          {/* Headline & Bias Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-[#181D26] border border-[#28303C] rounded">
            <div className="text-sm font-semibold text-[#E6EDF3]">{report.headlineZh}</div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-[#8B95A5]">{report.tradePlan.setupTypeZh}</span>
              <span
                className={`px-2 py-0.5 text-[11px] font-semibold border rounded ${getBiasTone(
                  report.tradePlan.bias,
                  cnColorScheme
                )}`}
              >
                {report.tradePlan.bias}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            {/* Left: Narrative Commentary */}
            <div className="lg:col-span-7 space-y-2.5">
              <div className="p-3 bg-[#181D26] border border-[#262E3A] rounded space-y-1">
                <div className="text-[11px] font-medium text-[#7E8896]">市场周期与 Always-In 定性</div>
                <p className="text-[#D6DCE5] leading-relaxed">{report.marketContextZh}</p>
              </div>

              <div className="p-3 bg-[#181D26] border border-[#262E3A] rounded space-y-1">
                <div className="text-[11px] font-medium text-[#7E8896]">趋势延续与反转点研判</div>
                <p className="text-[#D6DCE5] leading-relaxed">{report.trendAndReversalZh}</p>
              </div>

              <div className="p-3 bg-[#181D26] border border-[#262E3A] rounded space-y-1">
                <div className="text-[11px] font-medium text-[#7E8896]">关键形态与当前K线解读</div>
                <p className="text-[#D6DCE5] leading-relaxed">{report.keyPatternCommentaryZh}</p>
              </div>
            </div>

            {/* Right: Trade Plan & Risk Discipline */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="p-3 bg-[#181D26] border border-[#262E3A] rounded space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#7E8896]">Al Brooks 交易执行计划</span>
                  <span className="text-[11px] text-[#9BA6B5]">{report.tradePlan.setupTypeZh}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-2">
                  <div className="p-2 bg-[#13171F] border border-[#242B36] rounded">
                    <div className="text-[11px] text-[#7E8896]">参考入场区</div>
                    <div className="font-mono-num text-[#E6EDF3] font-medium mt-0.5 break-words">
                      {report.tradePlan.entryZoneZh}
                    </div>
                  </div>
                  <div className="p-2 bg-[#13171F] border border-[#242B36] rounded">
                    <div className="text-[11px] text-[#7E8896]">保护止损位</div>
                    <div className={`font-mono-num font-medium mt-0.5 break-words ${palette.bearTextClass}`}>
                      {report.tradePlan.stopLossZh}
                    </div>
                  </div>
                  <div className="p-2 bg-[#13171F] border border-[#242B36] rounded">
                    <div className="text-[11px] text-[#7E8896]">测量目标区</div>
                    <div className={`font-mono-num font-medium mt-0.5 break-words ${palette.bullTextClass}`}>
                      {report.tradePlan.targetZoneZh}
                    </div>
                  </div>
                </div>

                <div className="pt-1 border-t border-[#242B36] space-y-1">
                  <div className="text-[11px] text-[#7E8896]">交易者等式评估</div>
                  <p className="text-[#B8C2CF] leading-relaxed">
                    {report.tradePlan.tradersEquationNoteZh}
                  </p>
                </div>

                <div className="pt-1 border-t border-[#242B36] space-y-1">
                  <div className="text-[11px] text-[#E0A43B]">观点失效条件</div>
                  <p className="text-[#D6DCE5] leading-relaxed">{report.invalidationZh}</p>
                </div>
              </div>

              <div className="p-3 bg-[#181D26] border border-[#262E3A] rounded space-y-1.5">
                <div className="text-[11px] font-medium text-[#7E8896]">纪律与风险警示</div>
                <ul className="space-y-1 text-[#B8C2CF] list-disc pl-4">
                  {report.riskWarningsZh.map((warn, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {warn}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E7887] pt-0.5">
            <span>
              AI 深度解读基于截至 Bar #{reportMeta ? reportMeta.barIndex + 1 : activeIndex + 1} 的历史裸K与量化特征生成，仅供价格行为技术学习参考，不构成投资建议。
            </span>
            {formattedTime && (
              <span className="font-mono-num whitespace-nowrap">生成时间 {formattedTime}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
