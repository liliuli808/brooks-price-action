import React from 'react';
import { getMarketColors } from '../utils/colorScheme';

interface PatternDiagramSvgProps {
  chapter: string;
  cnColorScheme: boolean;
}

interface MiniCandle {
  x: number;
  o: number;
  h: number;
  l: number;
  c: number;
  bull: boolean;
}

function renderCandles(candles: MiniCandle[], bullColor: string, bearColor: string, w = 8) {
  return candles.map((bar, idx) => {
    const color = bar.bull ? bullColor : bearColor;
    const top = Math.min(bar.o, bar.c);
    const bodyH = Math.max(2, Math.abs(bar.c - bar.o));
    return (
      <g key={idx}>
        <line x1={bar.x} y1={bar.h} x2={bar.x} y2={bar.l} stroke={color} strokeWidth={1.4} />
        <rect x={bar.x - w / 2} y={top} width={w} height={bodyH} fill={color} rx={1} />
      </g>
    );
  });
}

export const PatternDiagramSvg: React.FC<PatternDiagramSvgProps> = ({
  chapter,
  cnColorScheme,
}) => {
  const { bullHex: bull, bearHex: bear } = getMarketColors(cnColorScheme);
  const ema = '#4C9AFF';
  const accent = '#E0A43B';
  const muted = '#7E8896';

  return (
    <div className="bg-[#0F131A] border border-[#232A35] rounded overflow-hidden">
      <svg
        viewBox="0 0 360 124"
        className="w-full h-[116px] block"
        role="img"
        aria-label={`第 ${chapter} 章标准价格行为形态示意图`}
      >
        {/* Subtle Background Grid */}
        <line x1="0" y1="31" x2="360" y2="31" stroke="#181E28" strokeWidth="1" />
        <line x1="0" y1="62" x2="360" y2="62" stroke="#181E28" strokeWidth="1" />
        <line x1="0" y1="93" x2="360" y2="93" stroke="#181E28" strokeWidth="1" />

        {chapter === '01' && (
          <>
            {/* Trend Bar */}
            {renderCandles(
              [
                { x: 46, o: 84, h: 24, l: 88, c: 28, bull: true },
                // Reversal Bar (long lower tail)
                { x: 128, o: 58, h: 36, l: 96, c: 42, bull: true },
                // Doji
                { x: 206, o: 60, h: 34, l: 86, c: 61, bull: false },
                // Inside-Inside (ii) Breakout Mode
                { x: 274, o: 82, h: 26, l: 88, c: 34, bull: true },
                { x: 294, o: 48, h: 38, l: 72, c: 62, bull: false },
                { x: 312, o: 58, h: 45, l: 66, c: 50, bull: true },
              ],
              bull,
              bear,
              10
            )}
            <rect
              x="286"
              y="36"
              width="34"
              height="38"
              fill="none"
              stroke={accent}
              strokeDasharray="3 2"
              strokeWidth="1"
              rx="2"
            />
            <text x="46" y="110" fill={muted} fontSize="10" textAnchor="middle">趋势棒</text>
            <text x="128" y="110" fill={muted} fontSize="10" textAnchor="middle">反转棒</text>
            <text x="206" y="110" fill={muted} fontSize="10" textAnchor="middle">十字星</text>
            <text x="296" y="110" fill={accent} fontSize="10" textAnchor="middle">双内包 ii</text>
          </>
        )}

        {chapter === '02' && (
          <>
            {/* Market Cycle: Spike -> Tight Channel -> Broad Channel -> TR */}
            <path
              d="M 16 102 Q 86 80 144 58 T 242 46 L 342 48"
              fill="none"
              stroke={ema}
              strokeWidth="1.6"
            />
            <rect
              x="244"
              y="30"
              width="98"
              height="44"
              fill="rgba(76,154,255,0.07)"
              stroke="rgba(76,154,255,0.35)"
              strokeDasharray="4 3"
              strokeWidth="1"
            />
            {renderCandles(
              [
                { x: 26, o: 96, h: 72, l: 98, c: 74, bull: true },
                { x: 42, o: 74, h: 48, l: 76, c: 50, bull: true },
                { x: 58, o: 52, h: 34, l: 55, c: 36, bull: true },
                { x: 84, o: 40, h: 36, l: 56, c: 50, bull: false },
                { x: 100, o: 49, h: 32, l: 52, c: 35, bull: true },
                { x: 118, o: 36, h: 28, l: 46, c: 42, bull: false },
                { x: 136, o: 41, h: 24, l: 44, c: 28, bull: true },
                { x: 168, o: 30, h: 26, l: 54, c: 48, bull: false },
                { x: 186, o: 46, h: 22, l: 50, c: 26, bull: true },
                { x: 206, o: 28, h: 24, l: 52, c: 46, bull: false },
                { x: 224, o: 44, h: 20, l: 48, c: 24, bull: true },
                { x: 260, o: 36, h: 32, l: 64, c: 60, bull: false },
                { x: 280, o: 58, h: 34, l: 66, c: 40, bull: true },
                { x: 300, o: 42, h: 34, l: 68, c: 62, bull: false },
                { x: 322, o: 60, h: 35, l: 65, c: 42, bull: true },
              ],
              bull,
              bear,
              7
            )}
            <text x="42" y="114" fill={bull} fontSize="9.5" textAnchor="middle">强突破</text>
            <text x="114" y="114" fill={ema} fontSize="9.5" textAnchor="middle">窄通道</text>
            <text x="196" y="114" fill={muted} fontSize="9.5" textAnchor="middle">宽通道</text>
            <text x="292" y="114" fill={accent} fontSize="9.5" textAnchor="middle">交易区间 TR</text>
          </>
        )}

        {chapter === '03' && (
          <>
            {/* Trendline + Parallel Channel Line + Overshoot */}
            <line x1="28" y1="104" x2="296" y2="38" stroke={bull} strokeWidth="1.5" />
            <line x1="28" y1="68" x2="296" y2="10" stroke={accent} strokeWidth="1.2" strokeDasharray="4 3" />
            {renderCandles(
              [
                { x: 42, o: 96, h: 80, l: 100, c: 82, bull: true },
                { x: 64, o: 82, h: 66, l: 86, c: 68, bull: true },
                { x: 86, o: 70, h: 66, l: 89, c: 85, bull: false },
                { x: 108, o: 84, h: 60, l: 87, c: 62, bull: true },
                { x: 130, o: 62, h: 48, l: 66, c: 50, bull: true },
                { x: 154, o: 52, h: 48, l: 72, c: 68, bull: false },
                { x: 178, o: 67, h: 42, l: 70, c: 44, bull: true },
                { x: 202, o: 44, h: 32, l: 48, c: 34, bull: true },
                { x: 226, o: 34, h: 12, l: 38, c: 16, bull: true },
                { x: 250, o: 18, h: 14, l: 48, c: 44, bull: false },
                { x: 274, o: 44, h: 38, l: 58, c: 52, bull: false },
                { x: 300, o: 52, h: 46, l: 72, c: 68, bull: false },
              ],
              bull,
              bear,
              8
            )}
            <circle cx="226" cy="14" r="3.5" fill="none" stroke={accent} strokeWidth="1.4" />
            <text x="112" y="109" fill={bull} fontSize="9.5" textAnchor="middle">支撑趋势线</text>
            <text x="148" y="25" fill={accent} fontSize="9.5" textAnchor="middle">平行通道线</text>
            <text x="272" y="18" fill={accent} fontSize="9.5" textAnchor="start">过冲回调</text>
          </>
        )}

        {chapter === '04' && (
          <>
            {/* Bull Trend + 20EMA + H1 / H2 Second Entry Pullback */}
            <path
              d="M 20 104 Q 115 72 205 64 T 340 24"
              fill="none"
              stroke={ema}
              strokeWidth="1.7"
            />
            {renderCandles(
              [
                { x: 34, o: 98, h: 78, l: 100, c: 80, bull: true },
                { x: 56, o: 80, h: 56, l: 82, c: 58, bull: true },
                { x: 78, o: 58, h: 36, l: 60, c: 38, bull: true },
                { x: 104, o: 40, h: 36, l: 60, c: 56, bull: false },
                { x: 126, o: 56, h: 46, l: 64, c: 48, bull: true },
                { x: 148, o: 50, h: 46, l: 70, c: 66, bull: false },
                { x: 172, o: 66, h: 58, l: 78, c: 72, bull: false },
                { x: 196, o: 72, h: 50, l: 76, c: 52, bull: true },
                { x: 222, o: 52, h: 32, l: 55, c: 34, bull: true },
                { x: 248, o: 34, h: 18, l: 38, c: 22, bull: true },
                { x: 274, o: 24, h: 14, l: 28, c: 16, bull: true },
              ],
              bull,
              bear,
              9
            )}
            <text x="126" y="38" fill={muted} fontSize="10" textAnchor="middle">H1</text>
            <rect x="182" y="84" width="28" height="16" rx="2" fill="#161B23" stroke={bull} strokeWidth="1" />
            <text x="196" y="95.5" fill={bull} fontSize="10" fontWeight="600" textAnchor="middle">H2</text>
            <text x="316" y="42" fill={ema} fontSize="10" textAnchor="middle">20 EMA</text>
          </>
        )}

        {chapter === '05' && (
          <>
            {/* Wedge 3-Push Bottom + Trendline Break + MTR Higher Low */}
            <line x1="26" y1="22" x2="212" y2="76" stroke={bear} strokeWidth="1.2" strokeDasharray="4 3" />
            <line x1="48" y1="74" x2="184" y2="104" stroke={accent} strokeWidth="1.2" strokeDasharray="3 2" />
            {renderCandles(
              [
                { x: 34, o: 28, h: 24, l: 56, c: 52, bull: false },
                { x: 54, o: 52, h: 48, l: 74, c: 70, bull: false },
                { x: 74, o: 68, h: 50, l: 72, c: 54, bull: true },
                { x: 96, o: 56, h: 52, l: 88, c: 84, bull: false },
                { x: 118, o: 82, h: 64, l: 86, c: 68, bull: true },
                { x: 142, o: 70, h: 66, l: 98, c: 92, bull: false },
                { x: 164, o: 90, h: 64, l: 96, c: 68, bull: true },
                { x: 188, o: 68, h: 44, l: 72, c: 46, bull: true },
                { x: 214, o: 48, h: 44, l: 68, c: 64, bull: false },
                { x: 238, o: 64, h: 56, l: 80, c: 74, bull: false },
                { x: 262, o: 72, h: 46, l: 78, c: 48, bull: true },
                { x: 288, o: 48, h: 24, l: 52, c: 28, bull: true },
                { x: 314, o: 28, h: 16, l: 32, c: 18, bull: true },
              ],
              bull,
              bear,
              8
            )}
            <text x="54" y="88" fill={accent} fontSize="9.5" textAnchor="middle">1推</text>
            <text x="96" y="102" fill={accent} fontSize="9.5" textAnchor="middle">2推</text>
            <text x="142" y="112" fill={accent} fontSize="9.5" textAnchor="middle">3推楔形底</text>
            <rect x="242" y="86" width="46" height="16" rx="2" fill="#161B23" stroke={bull} strokeWidth="1" />
            <text x="265" y="97.5" fill={bull} fontSize="9.5" fontWeight="600" textAnchor="middle">MTR HL</text>
          </>
        )}

        {chapter === '06' && (
          <>
            {/* Trading Range + Failed Top Breakout + Reversal to Midline */}
            <rect
              x="28"
              y="38"
              width="304"
              height="60"
              fill="rgba(76,154,255,0.06)"
              stroke="rgba(76,154,255,0.4)"
              strokeDasharray="4 3"
              strokeWidth="1"
            />
            <line x1="28" y1="68" x2="332" y2="68" stroke="#64748B" strokeDasharray="3 3" strokeWidth="1" />
            {renderCandles(
              [
                { x: 48, o: 88, h: 52, l: 94, c: 56, bull: true },
                { x: 74, o: 56, h: 42, l: 62, c: 44, bull: true },
                { x: 102, o: 46, h: 42, l: 84, c: 80, bull: false },
                { x: 130, o: 80, h: 74, l: 96, c: 90, bull: false },
                { x: 158, o: 88, h: 48, l: 92, c: 52, bull: true },
                { x: 186, o: 52, h: 18, l: 54, c: 28, bull: true },
                { x: 214, o: 28, h: 16, l: 58, c: 52, bull: false },
                { x: 242, o: 52, h: 48, l: 74, c: 70, bull: false },
                { x: 270, o: 70, h: 66, l: 92, c: 88, bull: false },
              ],
              bull,
              bear,
              9
            )}
            <rect x="180" y="5" width="66" height="16" rx="2" fill="#161B23" stroke={accent} strokeWidth="1" />
            <text x="213" y="16.5" fill={accent} fontSize="9.5" fontWeight="600" textAnchor="middle">假突破 FB顶</text>
            <text x="326" y="64" fill={muted} fontSize="9.5" textAnchor="end">50% 中轴磁吸</text>
          </>
        )}

        {chapter === '07-08' && (
          <>
            {/* AB = CD Measured Move + 1R Stop / 2R Target */}
            <line x1="220" y1="22" x2="342" y2="22" stroke={accent} strokeWidth="1.2" strokeDasharray="4 3" />
            <line x1="168" y1="68" x2="342" y2="68" stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 3" />
            <line x1="168" y1="90" x2="342" y2="90" stroke={bear} strokeWidth="1.1" strokeDasharray="3 3" />
            {/* Leg AB bracket */}
            <line x1="42" y1="100" x2="108" y2="54" stroke={bull} strokeWidth="1.5" strokeDasharray="2 2" />
            {/* Leg CD bracket */}
            <line x1="176" y1="68" x2="254" y2="22" stroke={accent} strokeWidth="1.5" strokeDasharray="2 2" />
            {renderCandles(
              [
                { x: 46, o: 98, h: 80, l: 102, c: 82, bull: true },
                { x: 72, o: 82, h: 64, l: 84, c: 66, bull: true },
                { x: 98, o: 66, h: 52, l: 70, c: 54, bull: true },
                { x: 126, o: 56, h: 52, l: 76, c: 72, bull: false },
                { x: 152, o: 72, h: 66, l: 88, c: 82, bull: false },
                { x: 178, o: 82, h: 62, l: 86, c: 66, bull: true },
                { x: 204, o: 66, h: 46, l: 68, c: 48, bull: true },
                { x: 230, o: 48, h: 30, l: 50, c: 32, bull: true },
                { x: 256, o: 32, h: 20, l: 36, c: 23, bull: true },
              ],
              bull,
              bear,
              9
            )}
            <text x="64" y="68" fill={bull} fontSize="9.5" textAnchor="middle">脉冲 AB</text>
            <text x="206" y="38" fill={accent} fontSize="9.5" textAnchor="middle">等距 CD</text>
            <text x="338" y="18" fill={accent} fontSize="9.5" textAnchor="end">目标 MM (+2R)</text>
            <text x="338" y="64" fill="#CBD5E1" fontSize="9.5" textAnchor="end">参考入场</text>
            <text x="338" y="102" fill={bear} fontSize="9.5" textAnchor="end">保护止损 (-1R)</text>
          </>
        )}
      </svg>
    </div>
  );
};
