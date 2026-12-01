import React from 'react';
import { Sparkles } from 'lucide-react';
import { FusionHudMetrics } from '../types/priceAction';

interface FusionHudPanelProps {
  hud: FusionHudMetrics;
  stockName: string;
  symbol: string;
  currency: string;
  pricePrecision: number;
  barTime: string;
  totalBars: number;
  aiLoading: boolean;
  onOpenEquationTab: () => void;
  onRequestAiAnalysis: () => void;
}

type ValueTone = 'bull' | 'bear' | 'neutral' | 'warn';

function getToneClass(tone: ValueTone): string {
  switch (tone) {
    case 'bull':
      return 'text-[#32B89A]';
    case 'bear':
      return 'text-[#E85656]';
    case 'warn':
      return 'text-[#E0A43B]';
    default:
      return 'text-[#D6DCE5]';
  }
}

export const FusionHudPanel: React.FC<FusionHudPanelProps> = ({
  hud,
  stockName,
  symbol,
  currency,
  pricePrecision,
  barTime,
  totalBars,
  aiLoading,
  onOpenEquationTab,
  onRequestAiAnalysis,
}) => {
  const signalTone: ValueTone =
    hud.overallSignal === '强烈买入' || hud.overallSignal === '买入'
      ? 'bull'
      : hud.overallSignal === '强烈卖出' || hud.overallSignal === '卖出'
      ? 'bear'
      : 'neutral';

  const trendTone: ValueTone =
    hud.trendScore >= 58 ? 'bull' : hud.trendScore <= 42 ? 'bear' : 'neutral';

  const momentumTone: ValueTone =
    hud.momentumScore >= 58 ? 'bull' : hud.momentumScore <= 42 ? 'bear' : 'neutral';

  const structureTone: ValueTone =
    hud.structureScore >= 72 ? 'bull' : hud.structureScore <= 45 ? 'bear' : 'neutral';

  const biasTone: ValueTone =
    hud.currentBias === '偏多看涨'
      ? 'bull'
      : hud.currentBias === '偏空看跌'
      ? 'bear'
      : 'neutral';

  const actionTone: ValueTone =
    hud.suggestedAction === '做多'
      ? 'bull'
      : hud.suggestedAction === '做空'
      ? 'bear'
      : 'neutral';

  const riskTone: ValueTone =
    hud.riskLevel === '极高'
      ? 'bear'
      : hud.riskLevel === '偏高'
      ? 'warn'
      : hud.riskLevel === '低'
      ? 'bull'
      : 'neutral';

  const qualityTone: ValueTone =
    hud.signalQuality === '极高' || hud.signalQuality === '高'
      ? 'bull'
      : hud.signalQuality === '低'
      ? 'bear'
      : 'neutral';

  const atrDecimals = pricePrecision >= 4 ? 4 : pricePrecision >= 2 ? 3 : 2;
  const currencyPrefix = currency === 'CNY' ? '¥' : currency === 'HKD' ? 'HK$' : '$';

  const rows: Array<{
    label: string;
    value: string;
    tone: ValueTone;
    mono?: boolean;
    strong?: boolean;
  }> = [
    { label: '综合信号', value: hud.overallSignal, tone: signalTone, strong: true },
    { label: '趋势评分', value: hud.trendScore.toFixed(1), tone: trendTone, mono: true },
    { label: '动量评分', value: hud.momentumScore.toFixed(1), tone: momentumTone, mono: true },
    { label: '波动率评分', value: hud.volatilityScore.toFixed(1), tone: 'neutral', mono: true },
    { label: '结构评分', value: hud.structureScore.toFixed(1), tone: structureTone, mono: true },
    { label: '胜率/概率评分', value: `${hud.winRateScore.toFixed(1)}%`, tone: 'neutral', mono: true },
    { label: '成交量评分', value: hud.volumeScore.toFixed(1), tone: 'neutral', mono: true },
    { label: 'ATR 波动值', value: hud.atrValue.toFixed(atrDecimals), tone: 'neutral', mono: true },
    { label: '看涨概率 %', value: `${hud.bullProb.toFixed(1)}%`, tone: 'bull', mono: true },
    { label: '看跌概率 %', value: `${hud.bearProb.toFixed(1)}%`, tone: 'bear', mono: true },
    { label: '当前趋势', value: hud.currentTrend, tone: trendTone },
    { label: '信号质量', value: hud.signalQuality, tone: qualityTone },
    { label: '市场状态', value: hud.marketState, tone: 'neutral' },
    { label: '当前偏向', value: hud.currentBias, tone: biasTone },
    { label: '风险等级', value: hud.riskLevel, tone: riskTone },
    { label: '建议方向', value: hud.suggestedAction, tone: actionTone, strong: true },
  ];

  const te = hud.tradersEquation;

  return (
    <aside
      aria-label="个股价格行为趋势融合量化面板"
      className="flex flex-col gap-3 w-full"
      data-testid="fusion-hud-panel"
    >
      {/* Reference-matched 16-row Quantitative Dark Grid Table */}
      <div className="bg-[#181C22] border border-[#2E3540] rounded-md overflow-hidden">
        <table className="w-full border-collapse text-[13px] leading-none">
          <thead>
            <tr className="bg-[#1E232B] border-b border-[#2E3540]">
              <th className="py-2.5 px-3 text-center font-semibold text-[#E6EDF3] border-r border-[#2E3540] w-[48%] truncate">
                {stockName}
              </th>
              <th className="py-2.5 px-3 text-center font-semibold text-[#E6EDF3] w-[52%] font-mono-num">
                {symbol}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.label}
                className="border-b border-[#2B313B] last:border-b-0 bg-[#1A1F26] hover:bg-[#202630] transition-colors"
              >
                <td className="py-2.5 px-3 text-center text-[#B2BCC8] border-r border-[#2B313B] whitespace-nowrap">
                  {row.label}
                </td>
                <td
                  className={`py-2.5 px-3 text-center whitespace-nowrap ${getToneClass(row.tone)} ${
                    row.mono ? 'font-mono-num' : ''
                  } ${row.strong ? 'font-semibold' : 'font-medium'}`}
                >
                  {row.value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Concrete Stock Verdict & Trader's Equation Quick Strip */}
      <div className="bg-[#161A21] border border-[#2B313B] rounded-md p-3.5 space-y-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#9BA6B5] font-medium">个股结构诊断</span>
            <span
              className={`font-mono-num font-semibold ${
                hud.alwaysIn === 'AIL'
                  ? 'text-[#32B89A]'
                  : hud.alwaysIn === 'AIS'
                  ? 'text-[#E85656]'
                  : 'text-[#D6DCE5]'
              }`}
            >
              {hud.alwaysInLabelZh}
            </span>
          </div>
          <p className="text-[11px] text-[#9BA6B5] leading-relaxed">
            {hud.activePatternSummary}。{te.summaryZh}
          </p>
        </div>

        <div className="h-px bg-[#252B35]" />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9BA6B5]">交易者等式期望值</span>
            <span
              className={`font-mono-num font-semibold ${
                te.isPositive ? 'text-[#32B89A]' : 'text-[#E0A43B]'
              }`}
            >
              {te.expectedValueR >= 0 ? `+${te.expectedValueR.toFixed(2)}R` : `${te.expectedValueR.toFixed(2)}R`}
              <span className="text-[#8B95A5] font-normal ml-1.5">· {te.tradeStyle}</span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
            <div>
              <div className="text-[11px] text-[#7E8896]">参考入场</div>
              <div className="font-mono-num text-[#E6EDF3] mt-0.5">
                {currencyPrefix}{te.entryPrice.toFixed(pricePrecision)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#7E8896]">保护止损</div>
              <div className="font-mono-num text-[#E85656] mt-0.5">
                {currencyPrefix}{te.stopPrice.toFixed(pricePrecision)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#7E8896]">测量目标</div>
              <div className="font-mono-num text-[#32B89A] mt-0.5">
                {currencyPrefix}{te.targetPrice.toFixed(pricePrecision)}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-[#252B35] space-y-2">
          <button
            type="button"
            onClick={onRequestAiAnalysis}
            disabled={aiLoading}
            data-testid="hud-ai-trigger-btn"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#203047] hover:bg-[#2A3F5D] disabled:opacity-50 border border-[#385378] text-[#E6EDF3] text-xs font-medium rounded transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#7AB3FF] shrink-0" />
            <span>{aiLoading ? 'AI 正在深度研判盘面...' : 'AI 深度盘面解读'}</span>
          </button>

          <div className="flex items-center justify-between text-[11px] text-[#7E8896]">
            <span className="font-mono-num">
              Bar #{hud.barIndex + 1}/{totalBars} · {barTime}
            </span>
            <button
              type="button"
              onClick={onOpenEquationTab}
              className="text-[#5DA3FA] hover:text-[#84BAFF] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              展开等式推演 →
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
