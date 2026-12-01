import React, { useEffect, useState } from 'react';
import { FusionHudMetrics } from '../types/priceAction';

interface TradersEquationViewProps {
  hud: FusionHudMetrics;
  stockName: string;
  symbol: string;
  currency: string;
  pricePrecision: number;
  onBackToChart: () => void;
}

export const TradersEquationView: React.FC<TradersEquationViewProps> = ({
  hud,
  stockName,
  symbol,
  currency,
  pricePrecision,
  onBackToChart,
}) => {
  const te = hud.tradersEquation;
  const currencyPrefix = currency === 'CNY' ? '¥' : currency === 'HKD' ? 'HK$' : '$';
  const [equity, setEquity] = useState(currency === 'CNY' ? 200000 : 50000);
  const [riskPct, setRiskPct] = useState(1.0);
  const [winRate, setWinRate] = useState(te.winProb);
  const [entry, setEntry] = useState(te.entryPrice);
  const [stop, setStop] = useState(te.stopPrice);
  const [target, setTarget] = useState(te.targetPrice);

  // Sync whenever active bar changes significantly
  useEffect(() => {
    setWinRate(te.winProb);
    setEntry(Number(te.entryPrice.toFixed(pricePrecision)));
    setStop(Number(te.stopPrice.toFixed(pricePrecision)));
    setTarget(Number(te.targetPrice.toFixed(pricePrecision)));
  }, [te.winProb, te.entryPrice, te.stopPrice, te.targetPrice, pricePrecision]);

  const riskPerUnit = Math.max(Math.abs(entry - stop), 1e-6);
  const rewardPerUnit = Math.max(Math.abs(target - entry), 0);
  const rr = rewardPerUnit / riskPerUnit;
  const p = Math.max(0, Math.min(100, winRate)) / 100;
  const evR = p * rr - (1 - p);
  const minWinRateNeeded = (1 / (1 + Math.max(rr, 0.01))) * 100;
  const maxRiskAmount = equity * (riskPct / 100);
  const suggestedUnits = Math.floor(maxRiskAmount / riskPerUnit);
  const expectedDollar = evR * maxRiskAmount;
  const isPositive = evR > 0.05;

  const isLong = target >= entry;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#252B35] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E6EDF3]">
            {stockName}（{symbol}）交易者等式推演
          </h1>
          <p className="text-xs text-[#8B95A5] mt-1">
            源自第 08 章：胜率 × 盈利空间 必须显著大于 败率 × 风险空间。当前已同步 {stockName} Bar #{hud.barIndex + 1} 实盘参数。
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToChart}
          className="px-3.5 py-2 text-xs font-medium bg-[#1C222B] border border-[#2E3540] text-[#D6DCE5] rounded hover:bg-[#242C38] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          返回个股图表
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Inputs */}
        <div className="lg:col-span-6 bg-[#141820] border border-[#2B313B] rounded-md p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">交易参数与止损设定</h2>
            <span
              className={`text-xs font-medium ${
                isLong ? 'text-[#32B89A]' : 'text-[#E85656]'
              }`}
            >
              {isLong ? '多头结构 (Long)' : '空头结构 (Short)'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="te-equity" className="block text-xs text-[#9BA6B5] mb-1.5">
                账户总资金 ({currency})
              </label>
              <input
                id="te-equity"
                type="number"
                min={100}
                step={1000}
                value={equity}
                onChange={(e) => setEquity(Math.max(100, Number(e.target.value) || 0))}
                className="w-full bg-[#10141A] border border-[#2C3440] rounded px-3 py-2 font-mono-num text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
              />
            </div>

            <div>
              <label htmlFor="te-risk-pct" className="block text-xs text-[#9BA6B5] mb-1.5">
                单笔最大风险比例 (%)
              </label>
              <input
                id="te-risk-pct"
                type="number"
                min={0.1}
                max={10}
                step={0.1}
                value={riskPct}
                onChange={(e) => setRiskPct(Math.max(0.1, Math.min(10, Number(e.target.value) || 0.5)))}
                className="w-full bg-[#10141A] border border-[#2C3440] rounded px-3 py-2 font-mono-num text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="te-winrate" className="text-[#9BA6B5]">
                预估胜率 P (Al Brooks 常见区间 40% – 65%)
              </label>
              <span className="font-mono-num font-semibold text-[#E6EDF3]">
                {winRate.toFixed(1)}%
              </span>
            </div>
            <input
              id="te-winrate"
              type="range"
              min={25}
              max={80}
              step={0.5}
              value={winRate}
              onChange={(e) => setWinRate(Number(e.target.value))}
              className="w-full accent-[#4C9AFF]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <div>
              <label htmlFor="te-entry" className="block text-xs text-[#9BA6B5] mb-1.5">
                入场价
              </label>
              <input
                id="te-entry"
                type="number"
                step={pricePrecision >= 4 ? 0.001 : 0.1}
                value={entry}
                onChange={(e) => setEntry(Number(e.target.value) || 0)}
                className="w-full bg-[#10141A] border border-[#2C3440] rounded px-2.5 py-2 font-mono-num text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
              />
            </div>
            <div>
              <label htmlFor="te-stop" className="block text-xs text-[#9BA6B5] mb-1.5">
                保护性止损
              </label>
              <input
                id="te-stop"
                type="number"
                step={pricePrecision >= 4 ? 0.001 : 0.1}
                value={stop}
                onChange={(e) => setStop(Number(e.target.value) || 0)}
                className="w-full bg-[#10141A] border border-[#2C3440] rounded px-2.5 py-2 font-mono-num text-xs text-[#E85656] focus:outline-none focus:border-[#4C9AFF]"
              />
            </div>
            <div>
              <label htmlFor="te-target" className="block text-xs text-[#9BA6B5] mb-1.5">
                目标止盈 (MM)
              </label>
              <input
                id="te-target"
                type="number"
                step={pricePrecision >= 4 ? 0.001 : 0.1}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value) || 0)}
                className="w-full bg-[#10141A] border border-[#2C3440] rounded px-2.5 py-2 font-mono-num text-xs text-[#32B89A] focus:outline-none focus:border-[#4C9AFF]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#252B35] flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#7E8896]">快速套用策略风格：</span>
            <button
              type="button"
              onClick={() => {
                setWinRate(62);
                const dir = isLong ? 1 : -1;
                setTarget(Number((entry + dir * riskPerUnit * 1.05).toFixed(pricePrecision)));
              }}
              className="px-2.5 py-1 bg-[#1D232E] hover:bg-[#262E3D] text-[#CBD5E1] rounded cursor-pointer whitespace-nowrap"
            >
              顺势剥头皮 (62% / 1:1)
            </button>
            <button
              type="button"
              onClick={() => {
                setWinRate(45);
                const dir = isLong ? 1 : -1;
                setTarget(Number((entry + dir * riskPerUnit * 2.2).toFixed(pricePrecision)));
              }}
              className="px-2.5 py-1 bg-[#1D232E] hover:bg-[#262E3D] text-[#CBD5E1] rounded cursor-pointer whitespace-nowrap"
            >
              反转波段 MTR (45% / 2.2:1)
            </button>
          </div>
        </div>

        {/* Right: Evaluation Readout */}
        <div className="lg:col-span-6 bg-[#141820] border border-[#2B313B] rounded-md p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-[#252B35] pb-3.5">
            <div>
              <div className="text-xs text-[#8B95A5]">单笔数学期望值 (Expected Value)</div>
              <div
                className={`font-mono-num text-3xl font-semibold mt-1 ${
                  isPositive ? 'text-[#32B89A]' : 'text-[#E85656]'
                }`}
              >
                {evR >= 0 ? `+${evR.toFixed(2)} R` : `${evR.toFixed(2)} R`}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#8B95A5]">等式准入判定</div>
              <div
                className={`text-sm font-semibold mt-1 ${
                  isPositive ? 'text-[#32B89A]' : 'text-[#E85656]'
                }`}
              >
                {isPositive ? '通过 · 正期望可执行' : '未通过 · 建议放弃或优化止损'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-[#7E8896]">实际盈亏比 (R:R)</div>
              <div className="font-mono-num text-base font-semibold text-[#E6EDF3] mt-1">
                {rr.toFixed(2)} : 1
              </div>
            </div>
            <div>
              <div className="text-[#7E8896]">盈亏平衡所需胜率</div>
              <div className="font-mono-num text-base font-semibold text-[#E6EDF3] mt-1">
                {minWinRateNeeded.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[#7E8896]">单笔最大风险额</div>
              <div className="font-mono-num text-base font-semibold text-[#E85656] mt-1">
                {currencyPrefix}{maxRiskAmount.toFixed(0)}
              </div>
            </div>
            <div>
              <div className="text-[#7E8896]">建议开仓股数</div>
              <div className="font-mono-num text-base font-semibold text-[#E6EDF3] mt-1">
                {suggestedUnits.toLocaleString()} 股
              </div>
            </div>
            <div>
              <div className="text-[#7E8896]">单笔期望收益额</div>
              <div
                className={`font-mono-num text-base font-semibold mt-1 ${
                  expectedDollar >= 0 ? 'text-[#32B89A]' : 'text-[#E85656]'
                }`}
              >
                {expectedDollar >= 0
                  ? `+${currencyPrefix}${expectedDollar.toFixed(0)}`
                  : `-${currencyPrefix}${Math.abs(expectedDollar).toFixed(0)}`}
              </div>
            </div>
            <div>
              <div className="text-[#7E8896]">止损距离</div>
              <div className="font-mono-num text-base font-semibold text-[#D6DCE5] mt-1">
                {riskPerUnit.toFixed(pricePrecision)}
              </div>
            </div>
          </div>

          <div className="bg-[#191E26] border border-[#28303C] rounded p-3.5 text-xs text-[#9BA6B5] leading-relaxed">
            <strong className="text-[#E6EDF3] font-medium">Al Brooks 风控铁律：</strong>
            如果胜率仅 40%（例如逆势抓底部楔形反转），目标位必须至少达到止损距离的 2 倍（R:R ≥ 2.0）才能维持正期望；若在强趋势中顺势做 High2/Low2（胜率 ≥ 60%），1:1 剥头皮即可稳定盈利。
          </div>
        </div>
      </div>
    </div>
  );
};
