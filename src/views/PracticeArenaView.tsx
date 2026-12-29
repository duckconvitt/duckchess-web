import React, { useState } from 'react';
import { GameIcon } from '@/components/GameIcon';
import { useApp } from '@/state/AppContext';
import { OpeningExplorerSection } from './practice/OpeningExplorerSection';
import { TacticalRushSection } from './practice/TacticalRushSection';
import { VisionAndEndgameSection } from './practice/VisionAndEndgameSection';

export interface PracticeArenaViewProps {
  onPlayPositionVsBot: (params: {
    fen: string;
    labelVi: string;
    playerColor: 'w' | 'b';
  }) => void;
}

type PracticePillarTab = 'tactics' | 'openings' | 'skills';

export const PracticeArenaView: React.FC<PracticeArenaViewProps> = ({
  onPlayPositionVsBot,
}) => {
  const { user } = useApp();
  const [activePillar, setActivePillar] = useState<PracticePillarTab>('tactics');

  const tabs: Array<{
    id: PracticePillarTab;
    labelVi: string;
    badge: React.ReactNode;
    icon: React.ReactNode;
  }> = [
    {
      id: 'tactics',
      labelVi: 'Đấu Trường Chiến Thuật',
      badge: (
        <>
          <GameIcon name="power-lightning" className="h-3 w-3 text-[#F5C563]" />
          <span>PB {user?.puzzleBestBlitz ?? 0}</span>
        </>
      ),
      icon: <GameIcon name="power-lightning" className="h-4 w-4 text-[#F5C563]" />,
    },
    {
      id: 'openings',
      labelVi: 'Sổ Tay Khai Cuộc & Bẫy',
      badge: `${(user?.masteredOpeningIds ?? []).length}/8 thuộc`,
      icon: <GameIcon name="open-book" className="h-4 w-4 text-[#81B64C]" />,
    },
    {
      id: 'skills',
      labelVi: 'Tàn Cuộc & Tọa Độ 60s',
      badge: `${(user?.completedEndgameIds ?? []).length}/6 tàn cuộc`,
      icon: <GameIcon name="crown" className="h-4 w-4 text-[#38BDF8]" />,
    },
  ];

  return (
    <div className="space-y-3">
      {/* Compact Top Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-400/[0.15] bg-[#171C28]/95 px-3.5 py-2.5 shadow-[0_18px_44px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-400/[0.16] bg-[#0E121B] p-1">
          {tabs.map((tab) => {
            const active = activePillar === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`practice-pillar-${tab.id}`}
                onClick={() => setActivePillar(tab.id)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition duration-150 ${
                  active
                    ? 'border-[#81B64C]/70 bg-gradient-to-b from-[#81B64C]/22 to-[#81B64C]/10 text-white shadow-[0_0_16px_rgba(129,182,76,0.18),inset_0_1px_0_rgba(255,255,255,0.08)]'
                    : 'border-transparent bg-transparent text-slate-300 hover:border-slate-400/[0.16] hover:bg-[#1F2637] hover:text-white'
                }`}
              >
                {tab.icon}
                <span className="font-display tracking-wide">{tab.labelVi}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                    active
                      ? 'border-[#81B64C]/35 bg-[#0D1017]/90 text-slate-100'
                      : 'border-slate-400/[0.16] bg-[#171C28] text-slate-300'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
          <GameIcon name="trophy-cup" className="h-4 w-4 text-[#F5C563]" />
          <span>Rèn phản xạ chiến thuật, thuộc khai cuộc & chinh phục tàn cuộc chuẩn</span>
        </div>
      </div>

      {activePillar === 'tactics' && (
        <TacticalRushSection onPlayPositionVsBot={onPlayPositionVsBot} />
      )}
      {activePillar === 'openings' && (
        <OpeningExplorerSection onPlayPositionVsBot={onPlayPositionVsBot} />
      )}
      {activePillar === 'skills' && <VisionAndEndgameSection />}
    </div>
  );
};
