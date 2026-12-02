export interface HandbookChapter {
  chapter: string;
  titleZh: string;
  titleEn: string;
  category: 'context' | 'trend' | 'reversal' | 'risk';
  coreRuleZh: string;
  signalsCovered: string[];
  checklistZh: string[];
}

export const BROOKS_HANDBOOK: HandbookChapter[] = [
  {
    chapter: '01',
    titleZh: '逐根 K 线解剖与信号棒',
    titleEn: 'Bar-by-Bar Basics & Signal Bars',
    category: 'context',
    coreRuleZh: '每一根 K 线都是微型趋势或微型区间。只看实体占比、影线拒绝程度与收盘位置，不依赖滞后指标。',
    signalsCovered: ['趋势棒 Trend Bar', '反转棒 Reversal Bar', '十字星 Doji', '内包/外包棒 Inside/Outside'],
    checklistZh: [
      '趋势棒：实体占比 ≥ 55%，且收盘靠近最高或最低点，代表单边控盘。',
      '反转棒：长影线拒绝极值并收于相反方向1/3区间，需次根入场棒（Entry Bar）触发。',
      '双内包棒（ii）：波动极致收敛的突破模式（Breakout Mode），适合顺主趋势挂止损单。',
    ],
  },
  {
    chapter: '02',
    titleZh: '市场背景与 Always-In 方向',
    titleEn: 'Market Context & Always-In Direction',
    category: 'context',
    coreRuleZh: '先定背景再找形态。80%的交易区间突破会失败，80%的强趋势反转尝试会失败。',
    signalsCovered: ['强突破 Spike', '窄通道 Tight Channel', '交易区间 TR', '铁丝网 Barbwire', '高潮 Climax'],
    checklistZh: [
      '唯一辅助线 20EMA：K线持续运行在20EMA一侧且斜率陡峭，禁止盲目逆势摸顶抄底。',
      '铁丝网（Barbwire）：3根以上大幅重叠的十字星/小K线，胜率与盈亏比极差，优先观望。',
      '高潮（Climax）：远离20EMA逾2倍ATR的超大趋势棒，往往预示短期情绪透支与TBTL回调。',
    ],
  },
  {
    chapter: '03',
    titleZh: '趋势线、通道与过冲回归',
    titleEn: 'Trendlines, Channels & Overshoots',
    category: 'trend',
    coreRuleZh: '强突破后行情多转入通道运行。用趋势线界定顺势支撑/阻力，用平行通道线识别超买超卖过冲（Overshoot），警惕过冲后的反向回归。',
    signalsCovered: ['趋势线 Trendline', '平行通道 Channel', '过冲 Overshoot', '微通道 Micro Channel'],
    checklistZh: [
      '微通道（Micro Channel）：连续多根K线未触及前一根反向极值，代表极强控盘，首次回调大概率是顺势入场点。',
      '趋势线有效突破：须伴随饱满趋势棒收盘穿透并触及 20EMA，单根长影线刺破往往只是假动作。',
      '通道线过冲（Overshoot）：价格加速冲出平行通道外沿易触发短期情绪高潮，不宜在极值追单，等待反向信号棒。',
    ],
  },
  {
    chapter: '04',
    titleZh: '顺势交易：突破与 H1/H2 · L1/L2 回调',
    titleEn: 'Trend Following: Breakouts & Second Entries',
    category: 'trend',
    coreRuleZh: '趋势中的回调通常走两段（ABC）。等待第二次尝试恢复趋势（High 2 / Low 2）是胜率最高、容错率最大的顺势点。',
    signalsCovered: ['High 1 / High 2', 'Low 1 / Low 2', '强突破 BO↑ / BO↓'],
    checklistZh: [
      'High 2（上升趋势两波回调做多）：回踩20EMA不破结构，第二次上破前一根K线高点触发。',
      'Low 2（下跌趋势两波反弹做空）：反抽20EMA受阻，第二次下破前一根K线低点触发。',
      '强突破期（Spike）：连续两根饱满趋势棒破位时，以市价或小回调直接顺势参与。',
    ],
  },
  {
    chapter: '05',
    titleZh: '反转交易：楔形三推与主要趋势反转',
    titleEn: 'Reversals: Wedges & Major Trend Reversal (MTR)',
    category: 'reversal',
    coreRuleZh: '真正的高盈亏比反转需要「趋势线/20EMA突破 + 二次测试极值失败」，单根反转棒在强趋势里大概率只是小回调。',
    signalsCovered: ['楔形顶/底 Wedge', '主要趋势反转 MTR', '微型双顶/双底 Micro DT/DB'],
    checklistZh: [
      '三推楔形（Wedge）：连续三次创新高/新低但斜率与涨幅递减，提示动能枯竭，目标至少两段反向移动。',
      'MTR 主要趋势反转：先破坏原趋势线与20EMA，再回测构筑次高点（LH）或次低点（HL），盈亏比通常 ≥ 2:1。',
      '微型双顶/底：相邻1~3根K线精准测试同一极值后迅速反向收线，常作为大级别反转的微观扳机。',
    ],
  },
  {
    chapter: '06',
    titleZh: '交易区间与失败突破陷阱',
    titleEn: 'Trading Ranges & Failed Breakouts',
    category: 'reversal',
    coreRuleZh: '区间内坚持「买低卖高、中间观望」。利用多数突破会失败的规律，在假突破被拉回区间时反向狙击。',
    signalsCovered: ['顶部失败突破 FB顶', '底部失败突破 FB底', '区间中轴磁吸'],
    checklistZh: [
      '失败突破（Failed Breakout）：刺破区间边界后1~2根内迅速收回并收出强反向K线。',
      '目标定位：反做目标优先看向区间中轴（50%）与对侧边界，避免在区间正中央追单。',
    ],
  },
  {
    chapter: '07-08',
    titleZh: '测量移动 (AB=CD) 与交易者等式',
    titleEn: 'Measured Moves & The Trader’s Equation',
    category: 'risk',
    coreRuleZh: '每一笔交易的准入考试：胜率 × 盈利空间 > 败率 × 风险空间。没有保护性止损就不构成交易。',
    signalsCovered: ['测量移动 MM', '磁吸位 Magnets', '交易者等式 EV'],
    checklistZh: [
      '测量移动（AB=CD）：突破脉冲段的高度往往在回调结束后等距投射，成为机构止盈磁吸位。',
      '剥头皮 vs 波段：高胜率（≥60%）可接受 1:1 盈亏比；反转摸底胜率约40%，必须要求 ≥ 2:1 的波段盈亏比。',
      '保护性止损：设在信号棒极值外侧或结构波段极值外侧，绝不在反转单中逆势加仓摊平。',
    ],
  },
];
