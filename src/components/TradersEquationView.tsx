import React, { useEffect, useRef, useState } from 'react';
import { FusionHudMetrics } from '../types/priceAction';
import { getMarketColors } from '../utils/colorScheme';
import { inferCurrencyFromSymbol, isAShareSymbol } from '../utils/stockSymbol';

interface TradersEquationViewProps {
  hud: FusionHudMetrics;
  stockName: string;
  symbol: string;
  currency: string;
  pricePrecision: number;
  cnColorScheme: boolean;
  onBackToChart: () => void;
}

export const TradersEquationView: React.FC<TradersEquationViewProps> = ({
  hud,
  stockName,
  symbol,
  currency,
  pricePrecision,
  cnColorScheme,
  onBackToChart,
}) => {
  const te = hud.tradersEquation;
  const palette = getMarketColors(cnColorScheme);
  const effectiveCurrency = inferCurrencyFromSymbol(symbol, currency);
  const isAShare = isAShareSymbol(symbol);
  const isHK = symbol.trim().toUpperCase().endsWith('.HK');

  const currencyPrefix =
    effectiveCurrency === 'CNY' ? '¥' : effectiveCurrency === 'HKD' ? 'HK$' : '$';
  const currencyLabel =
    effectiveCurrency === 'CNY'
      ? '人民币 CNY'
      : effectiveCurrency === 'HKD'
      ? '港币 HKD'
      : effectiveCurrency === 'USD'
      ? '美元 USD'
      : effectiveCurrency;

  const defaultEquityForCurrency = (cur: string) =>
    cur === 'CNY' || cur === 'HKD' ? 200000 : 50000;

  const [equity, setEquity] = useState(() => defaultEquityForCurrency(effectiveCurrency));
  const lastCurrencyRef = useRef<string>(effectiveCurrency);
  const [riskPct, setRiskPct] = useState(1.0);
  const [winRate, setWinRate] = useState(te.winProb);
  const [entry, setEntry] = useState(te.entryPrice);
  const [stop, setStop] = useState(te.stopPrice);
  const [target, setTarget] = useState(te.targetPrice);

  // Sync equity default when switching between A-share/HK/US currency regimes
  useEffect(() => {
    if (lastCurrencyRef.current !== effectiveCurrency) {
      lastCurrencyRef.current = effectiveCurrency;
      setEquity(defaultEquityForCurrency(effectiveCurrency));
    }
  }, [effectiveCurrency]);

  // Sync whenever active bar or stock changes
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
  const rawUnits = Math.floor(maxRiskAmount / riskPerUnit);

  // A-shares trade in 100-share lots (1手 = 100股)
  const lots = isAShare ? Math.floor(rawUnits / 100) : 0;
  const suggestedUnits = isAShare ? lots * 100 : rawUnits;
  const actualRiskAmount = isAShare && suggestedUnits > 0 ? suggestedUnits * riskPerUnit : maxRiskAmount;
  const oneLotRisk = isAShare ? 100 * riskPerUnit : 0;
  const expectedAmount = evR * (isAShare && suggestedUnits > 0 ? actualRiskAmount : maxRiskAmount);
  const isPositive = evR > 0.05;
  const isLong = target >= entry;

  return (
    <div className="max-w-5xl mx-auto space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#252B35] pb-4">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-semibold text-[#E6EDF3]">
            {stockName}（{symbol}）交易者等式推演
          </h1>
          <p className="text-xs text-[#8B95A5] mt-1 leading-relaxed">
            源自第 08 章：胜率 × 盈利空间 必须显著大于 败率 × 风险空间。已同步 {stockName} Bar #{hud.barIndex + 1} 参数
            {isAShare ? '（按 A 股 100 股/1 手取整）' : ''}。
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Interactive Inputs */}
        <div className="lg:col-span-6 bg-[#141820] border border-[#2B313B] rounded-md p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">交易参数与止损设定</h2>
            <span
              className={`text-xs font-medium ${
                isLong ? palette.bullTextClass : palette.bearTextClass
              }`}
            >
              {isLong ? '多头结构 (Long)' : '空头结构 (Short)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <div>
              <label htmlFor="te-equity" className="block text-xs text-[#9BA6B5] mb-1.5">
                账户总资金 ({currencyLabel})
              </label>
              <input
                id="te-equity"
                type="number"
                min={1000}
                step={effectiveCurrency === 'CNY' ? 10000 : 1000}
                value={equity}
                onChange={(e) => setEquity(Math.max(1000, Number(e.target.value) || 0))}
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
                onChange={(e) =>
                  setRiskPct(Math.max(0.1, Math.min(10, Number(e.target.value) || 0.5)))
                }
                className="w-full bg-[#10141A] border border-[#2C3440] rounded px-3 py-2 font-mono-num text-xs text-[#E6EDF3] focus:outline-none focus:border-[#4C9AFF]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
              <label htmlFor="te-winrate" className="text-[#9BA6B5]">
                预估胜率 P（常见区间 40% – 65%）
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

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-1">
            <div>
              <label htmlFor="te-entry" className="block text-xs text-[#9BA6B5] mb-1.5">
                入场价 ({currencyPrefix})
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
                className={`w-full bg-[#10141A] border border-[#2C3440] rounded px-2.5 py-2 font-mono-num text-xs focus:outline-none focus:border-[#4C9AFF] ${
                  isLong ? palette.bearTextClass : palette.bullTextClass
                }`}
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
                className={`w-full bg-[#10141A] border border-[#2C3440] rounded px-2.5 py-2 font-mono-num text-xs focus:outline-none focus:border-[#4C9AFF] ${
                  isLong ? palette.bullTextClass : palette.bearTextClass
                }`}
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
        <div className="lg:col-span-6 bg-[#141820] border border-[#2B313B] rounded-md p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252B35] pb-3.5">
            <div>
              <div className="text-xs text-[#8B95A5]">单笔数学期望值 (Expected Value)</div>
              <div
                className={`font-mono-num text-2xl sm:text-3xl font-semibold mt-1 ${
                  isPositive ? palette.bullTextClass : palette.bearTextClass
                }`}
              >
                {evR >= 0 ? `+${evR.toFixed(2)} R` : `${evR.toFixed(2)} R`}
              </div>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-xs text-[#8B95A5]">等式准入判定</div>
              <div
                className={`text-sm font-semibold mt-1 ${
                  isPositive ? palette.bullTextClass : palette.bearTextClass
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
              <div className={`font-mono-num text-base font-semibold mt-1 ${palette.bearTextClass}`}>
                {currencyPrefix}
                {maxRiskAmount.toFixed(0)}
              </div>
              {isAShare && suggestedUnits > 0 && (
                <div className="text-[11px] text-[#7E8896] mt-0.5 font-mono-num">
                  取整后实配 {currencyPrefix}
                  {actualRiskAmount.toFixed(0)}
                </div>
              )}
            </div>
            <div>
              <div className="text-[#7E8896]">
                {isAShare ? '建议开仓（100股/手）' : '建议开仓股数'}
              </div>
              <div className="font-mono-num text-base font-semibold text-[#E6EDF3] mt-1">
                {isAShare
                  ? lots > 0
                    ? `${suggestedUnits.toLocaleString()} 股`
                    : '不足 1 手'
                  : `${suggestedUnits.toLocaleString()} 股`}
              </div>
              {isAShare && (
                <div className="text-[11px] text-[#7E8896] mt-0.5 font-mono-num">
                  {lots > 0
                    ? `共 ${lots.toLocaleString()} 手（100股/手）`
                    : `1手风险约 ${currencyPrefix}${oneLotRisk.toFixed(0)}`}
                </div>
              )}
              {isHK && (
                <div className="text-[11px] text-[#7E8896] mt-0.5">
                  港股请按个股实际每手股数取整
                </div>
              )}
            </div>
            <div>
              <div className="text-[#7E8896]">单笔期望收益额</div>
              <div
                className={`font-mono-num text-base font-semibold mt-1 ${
                  expectedAmount >= 0 ? palette.bullTextClass : palette.bearTextClass
                }`}
              >
                {expectedAmount >= 0
                  ? `+${currencyPrefix}${expectedAmount.toFixed(0)}`
                  : `-${currencyPrefix}${Math.abs(expectedAmount).toFixed(0)}`}
              </div>
            </div>
            <div>
              <div className="text-[#7E8896]">每股止损距离</div>
              <div className="font-mono-num text-base font-semibold text-[#D6DCE5] mt-1">
                {currencyPrefix}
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
