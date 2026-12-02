import React from 'react';
import { Sparkles } from 'lucide-react';
import { FusionHudMetrics } from '../types/priceAction';
import { getMarketColors } from '../utils/colorScheme';
import { inferCurrencyFromSymbol } from '../utils/stockSymbol';

interface FusionHudPanelProps {
  hud: FusionHudMetrics;
  stockName: string;
  symbol: string;
  currency: string;
  pricePrecision: number;
  barTime: string;
  totalBars: number;
  cnColorScheme: boolean;
  aiEnabled: boolean;
  aiLoading: boolean;
  onOpenEquationTab: () => void;
  onRequestAiAnalysis: () => void;
}

type ValueTone = 'bull' | 'bear' | 'neutral' | 'warn' | 'riskHigh' | 'riskLow';

function getToneClass(tone: ValueTone, cnColorScheme: boolean): string {
  const palette = getMarketColors(cnColorScheme);
  switch (tone) {
    case 'bull':
      return palette.bullTextClass;
    case 'bear':
      return palette.bearTextClass;
    case 'warn':
      return 'text-[#E0A43B]';
    case 'riskHigh':
      return 'text-[#E85656]';
    case 'riskLow':
      return 'text-[#32B89A]';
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
  cnColorScheme,
  aiEnabled,
  aiLoading,
  onOpenEquationTab,
  onRequestAiAnalysis,
}) => {
  const palette = getMarketColors(cnColorScheme);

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
      ? 'riskHigh'
      : hud.riskLevel === '偏高'
      ? 'warn'
      : hud.riskLevel === '低'
      ? 'riskLow'
      : 'neutral';

  const qualityTone: ValueTone =
    hud.signalQuality === '极高' || hud.signalQuality === '高'
      ? 'riskLow'
      : hud.signalQuality === '低'
      ? 'warn'
      : 'neutral';

  const atrDecimals = pricePrecision >= 4 ? 4 : pricePrecision >= 2 ? 3 : 2;
  const effectiveCurrency = inferCurrencyFromSymbol(symbol, currency);
  const currencyPrefix =
    effectiveCurrency === 'CNY' ? '¥' : effectiveCurrency === 'HKD' ? 'HK$' : '$';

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
  const isLongSetup = te.targetPrice >= te.entryPrice;

  return (
    <aside
      aria-label="个股价格行为趋势融合量化面板"
      className="flex flex-col gap-3 w-full min-w-0"
      data-testid="fusion-hud-panel"
    >
      {/* Reference-matched 16-row Quantitative Dark Grid Table */}
      <div className="bg-[#181C22] border border-[#2E3540] rounded-md overflow-hidden">
        <table className="w-full table-fixed border-collapse text-xs sm:text-[13px] leading-none">
          <thead>
            <tr className="bg-[#1E232B] border-b border-[#2E3540]">
              <th className="py-2 sm:py-2.5 px-2.5 sm:px-3 text-center font-semibold text-[#E6EDF3] border-r border-[#2E3540] w-[48%] truncate">
                {stockName}
              </th>
              <th className="py-2 sm:py-2.5 px-2.5 sm:px-3 text-center font-semibold text-[#E6EDF3] w-[52%] font-mono-num truncate">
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
                <td className="py-2 sm:py-2.5 px-2.5 sm:px-3 text-center text-[#B2BCC8] border-r border-[#2B313B] whitespace-nowrap truncate">
                  {row.label}
                </td>
                <td
                  className={`py-2 sm:py-2.5 px-2.5 sm:px-3 text-center whitespace-nowrap truncate ${getToneClass(
                    row.tone,
                    cnColorScheme
                  )} ${row.mono ? 'font-mono-num' : ''} ${
                    row.strong ? 'font-semibold' : 'font-medium'
                  }`}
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
            <span className="text-[#9BA6B5] font-medium shrink-0">个股结构诊断</span>
            <span
              className={`font-mono-num font-semibold text-right truncate ${
                hud.alwaysIn === 'AIL'
                  ? palette.bullTextClass
                  : hud.alwaysIn === 'AIS'
                  ? palette.bearTextClass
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
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[#9BA6B5] shrink-0">交易者等式期望值</span>
            <span
              className={`font-mono-num font-semibold whitespace-nowrap ${
                te.isPositive ? palette.bullTextClass : 'text-[#E0A43B]'
              }`}
            >
              {te.expectedValueR >= 0
                ? `+${te.expectedValueR.toFixed(2)}R`
                : `${te.expectedValueR.toFixed(2)}R`}
              <span className="text-[#8B95A5] font-normal ml-1.5">· {te.tradeStyle}</span>
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
            <div className="min-w-0">
              <div className="text-[11px] text-[#7E8896]">参考入场</div>
              <div className="font-mono-num text-[#E6EDF3] mt-0.5 truncate">
                {currencyPrefix}
                {te.entryPrice.toFixed(pricePrecision)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[#7E8896]">保护止损</div>
              <div
                className={`font-mono-num mt-0.5 truncate ${
                  isLongSetup ? palette.bearTextClass : palette.bullTextClass
                }`}
              >
                {currencyPrefix}
                {te.stopPrice.toFixed(pricePrecision)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[#7E8896]">测量目标</div>
              <div
                className={`font-mono-num mt-0.5 truncate ${
                  isLongSetup ? palette.bullTextClass : palette.bearTextClass
                }`}
              >
                {currencyPrefix}
                {te.targetPrice.toFixed(pricePrecision)}
              </div>
            </div>
          </div>

          <p className="text-[10px] text-[#6E7887] pt-0.5">
            以上评分与点位仅供裸K教学复盘参考，不构成投资建议。
          </p>
        </div>

        <div className="pt-2 border-t border-[#252B35] space-y-2">
          {aiEnabled ? (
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
          ) : (
            <button
              type="button"
              disabled
              data-testid="hud-ai-trigger-btn"
              title="当前公开发布版本暂未开放 AI 深度解读服务"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1A1F27] border border-[#29313E] text-[#6E7887] text-xs font-medium rounded cursor-not-allowed"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#5F6978] shrink-0" />
              <span>AI 深度解读（开发中）</span>
            </button>
          )}

          <div className="flex items-center justify-between gap-2 text-[11px] text-[#7E8896]">
            <span className="font-mono-num truncate">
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
