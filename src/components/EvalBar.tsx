import React from 'react';

interface EvalBarProps {
  evalCp: number; // White's perspective (+ = White better, - = Black better)
  orientation?: 'white' | 'black';
  className?: string;
}

export const EvalBar: React.FC<EvalBarProps> = ({
  evalCp,
  orientation = 'white',
  className = '',
}) => {
  const absCp = Math.abs(evalCp);
  const isMate = absCp >= 50000;
  // Convert centipawns into 5%..95% White advantage bar
  const clamped = Math.max(-900, Math.min(900, evalCp));
  const whitePct = isMate
    ? evalCp > 0
      ? 98
      : 2
    : Math.max(5, Math.min(95, 50 + (clamped / 900) * 45));

  let label: string;
  if (isMate) {
    if (absCp >= 89950) {
      label = '#';
    } else if (absCp >= 80000) {
      const mateMoves = Math.max(1, Math.round((90000 - absCp) / 100));
      label = `M${mateMoves}`;
    } else {
      label = 'M';
    }
  } else {
    label = `${evalCp >= 0 ? '+' : ''}${(evalCp / 100).toFixed(1)}`;
  }

  const whiteOnBottom = orientation === 'white';
  const topPct = whiteOnBottom ? 100 - whitePct : whitePct;
  const whiteWinning = evalCp >= 0;

  const hasExplicitHeight = /\b(h-|chess-eval-bar-height)/.test(className);
  const heightClass = hasExplicitHeight ? '' : 'h-full self-stretch';

  return (
    <div
      className={`relative flex w-7 lg:w-8 shrink-0 flex-col overflow-hidden rounded-[4px] border border-[#1E1D1A] bg-[#21201D] select-none shadow-md ${heightClass} ${className}`}
      title={`Đánh giá thế trận: ${label}`}
    >
      {/* Top half */}
      <div
        className={`w-full transition-all duration-300 ${
          whiteOnBottom ? 'bg-[#3C3A37]' : 'bg-[#F3F2EE]'
        }`}
        style={{ height: `${topPct}%` }}
      />
      {/* Bottom half */}
      <div
        className={`w-full flex-1 transition-all duration-300 ${
          whiteOnBottom ? 'bg-[#F3F2EE]' : 'bg-[#3C3A37]'
        }`}
      />

      {/* Score indicator */}
      <span
        className={`pointer-events-none absolute left-0 right-0 text-center font-mono text-[10px] lg:text-[11px] font-extrabold tracking-tight ${
          whiteWinning
            ? whiteOnBottom
              ? 'bottom-1.5 text-[#262421]'
              : 'top-1.5 text-[#262421]'
            : whiteOnBottom
              ? 'top-1.5 text-[#F3F2EE]'
              : 'bottom-1.5 text-[#F3F2EE]'
        }`}
      >
        {label}
      </span>
    </div>
  );
};
