import React, { useState } from 'react';
import { BROOKS_HANDBOOK, HandbookChapter } from '../data/brooksHandbook';

interface HandbookViewProps {
  onLaunchStock: (symbol: string, name: string) => void;
}

const CHAPTER_TO_STOCK: Record<string, { symbol: string; name: string; label: string }> = {
  '01': { symbol: '600519.SS', name: '贵州茅台', label: '载入 贵州茅台 (600519.SS) 观察逐根K线' },
  '02': { symbol: '002134.SZ', name: '天津普林', label: '载入 天津普林 (002134.SZ) 复盘笔记第11章案例' },
  '04': { symbol: 'NVDA', name: '英伟达', label: '载入 英伟达 (NVDA) 演练顺势回调 H1/H2' },
  '05': { symbol: 'TSLA', name: '特斯拉', label: '载入 特斯拉 (TSLA) 观察楔形与反转结构' },
  '06': { symbol: '0700.HK', name: '腾讯控股', label: '载入 腾讯控股 (0700.HK) 演练区间与失败突破' },
  '07-08': { symbol: '300750.SZ', name: '宁德时代', label: '载入 宁德时代 (300750.SZ) 核对测量移动目标' },
};

export const HandbookView: React.FC<HandbookViewProps> = ({ onLaunchStock }) => {
  const [filter, setFilter] = useState<'all' | HandbookChapter['category']>('all');

  const chapters = BROOKS_HANDBOOK.filter(
    (ch) => filter === 'all' || ch.category === filter
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#252B35] pb-4">
        <div>
          <h1 className="text-xl font-semibold text-[#E6EDF3]">
            Al Brooks 裸K价格行为速查图鉴
          </h1>
          <p className="text-xs text-[#8B95A5] mt-1">
            对照学习笔记核心章节整理，点击任意章节底部按钮即可直接载入对应经典盘面进行逐根复盘。
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#141820] border border-[#2B313B] p-1 rounded">
          {(
            [
              { id: 'all', label: '全部章节' },
              { id: 'context', label: '基础与背景' },
              { id: 'trend', label: '顺势交易' },
              { id: 'reversal', label: '反转与区间' },
              { id: 'risk', label: '目标与风控' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1 text-xs rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filter === item.id
                  ? 'bg-[#252D3A] text-[#E6EDF3] font-medium'
                  : 'text-[#8B95A5] hover:text-[#D6DCE5]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {chapters.map((ch) => {
          const linked = CHAPTER_TO_STOCK[ch.chapter];
          return (
            <article
              key={ch.chapter}
              className="bg-[#141820] border border-[#2B313B] rounded-md p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="text-xs text-[#7E8896] font-mono-num">
                  第 {ch.chapter} 章 · {ch.titleEn}
                </div>
                <h2 className="text-base font-semibold text-[#E6EDF3]">{ch.titleZh}</h2>
                <p className="text-xs text-[#B2BCC8] leading-relaxed">{ch.coreRuleZh}</p>

                <div className="text-xs text-[#5DA3FA] pt-1">
                  {ch.signalsCovered.join(' · ')}
                </div>

                <ul className="space-y-1.5 pt-2 border-t border-[#222832] text-xs text-[#9BA6B5] leading-relaxed">
                  {ch.checklistZh.map((line, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-[#5F6978] font-mono-num shrink-0">0{i + 1}.</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {linked && (
                <div className="pt-3 border-t border-[#222832]">
                  <button
                    type="button"
                    onClick={() => onLaunchStock(linked.symbol, linked.name)}
                    className="text-xs font-medium text-[#32B89A] hover:text-[#4AD2B4] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {linked.label} →
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
