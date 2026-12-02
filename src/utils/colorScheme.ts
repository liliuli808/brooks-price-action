export interface MarketColorPalette {
  bullHex: string;
  bearHex: string;
  bullVolRgba: string;
  bearVolRgba: string;
  bullLineRgba: string;
  bearLineRgba: string;
  bullTextClass: string;
  bearTextClass: string;
  bullBadgeClass: string;
  bearBadgeClass: string;
}

export function getMarketColors(cnColorScheme: boolean): MarketColorPalette {
  if (cnColorScheme) {
    // A-share convention: Red Up / Green Down
    return {
      bullHex: '#EF5350',
      bearHex: '#26A69A',
      bullVolRgba: 'rgba(239, 83, 80, 0.18)',
      bearVolRgba: 'rgba(38, 166, 154, 0.18)',
      bullLineRgba: 'rgba(239, 83, 80, 0.55)',
      bearLineRgba: 'rgba(38, 166, 154, 0.55)',
      bullTextClass: 'text-[#F06262]',
      bearTextClass: 'text-[#32B89A]',
      bullBadgeClass: 'text-[#F06262] border-[#662B31] bg-[#261619]',
      bearBadgeClass: 'text-[#32B89A] border-[#26544A] bg-[#142622]',
    };
  }

  // International convention: Green Up / Red Down
  return {
    bullHex: '#26A69A',
    bearHex: '#EF5350',
    bullVolRgba: 'rgba(38, 166, 154, 0.18)',
    bearVolRgba: 'rgba(239, 83, 80, 0.18)',
    bullLineRgba: 'rgba(50, 184, 154, 0.52)',
    bearLineRgba: 'rgba(232, 86, 86, 0.52)',
    bullTextClass: 'text-[#32B89A]',
    bearTextClass: 'text-[#E85656]',
    bullBadgeClass: 'text-[#32B89A] border-[#26544A] bg-[#142622]',
    bearBadgeClass: 'text-[#E85656] border-[#5E282D] bg-[#261619]',
  };
}
