import React, { useState } from 'react';
import { BookOpen, Crown, Trophy, Zap } from 'lucide-react';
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
    badgeVi: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'tactics',
      labelVi: 'Đấu Trường Chiến Thuật',
      badgeVi: `PB ⚡${user?.puzzleBestBlitz ?? 0}`,
      icon: <Zap className="h-4 w-4 text-[#F5C563]" />,
    },
    {
      id: 'openings',
      labelVi: 'Sổ Tay Khai Cuộc & Bẫy',
      badgeVi: `${(user?.masteredOpeningIds ?? []).length}/8 thuộc`,
      icon: <BookOpen className="h-4 w-4 text-[#81B64C]" />,
    },
    {
      id: 'skills',
      labelVi: 'Tàn Cuộc & Tọa Độ 60s',
      badgeVi: `${(user?.completedEndgameIds ?? []).length}/6 tàn cuộc`,
      icon: <Crown className="h-4 w-4 text-[#38BDF8]" />,
    },
  ];

  return (
    <div className="space-y-3">
      {/* Compact Top Sub-Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#3B3936] bg-[#262421] px-3.5 py-2.5 shadow-md">
        <div className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = activePillar === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`practice-pillar-${tab.id}`}
                onClick={() => setActivePillar(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                  active
                    ? 'border-[#81B64C] bg-[#2F3528] text-white shadow-sm'
                    : 'border-[#34322F] bg-[#21201D] text-[#A7A6A2] hover:border-[#4A4743] hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.labelVi}</span>
                <span className="rounded bg-[#181715] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#D4D2CE]">
                  {tab.badgeVi}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#A7A6A2]">
          <Trophy className="h-3.5 w-3.5 text-[#F5C563]" />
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
