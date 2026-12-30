import React, { useState } from 'react';
import {
  AcademyMapIcon,
  PuzzleKnightIcon,
  RatingTrophyIcon,
} from '@/components/ProfileStatIcons';
import { GameIcon } from '@/components/GameIcon';
import { OpeningExplorerSection } from './practice/OpeningExplorerSection';
import { PuzzleLeaderboardSection } from './practice/PuzzleLeaderboardSection';
import { TacticalRushSection } from './practice/TacticalRushSection';
import { VisionAndEndgameSection } from './practice/VisionAndEndgameSection';

export interface PracticeArenaViewProps {
  onPlayPositionVsBot: (params: {
    fen: string;
    labelVi: string;
    playerColor: 'w' | 'b';
  }) => void;
}

type PracticePillarTab = 'tactics' | 'openings' | 'skills' | 'leaderboard';

const PILLAR_ORDER: PracticePillarTab[] = ['tactics', 'openings', 'skills', 'leaderboard'];

export const PracticeArenaView: React.FC<PracticeArenaViewProps> = ({
  onPlayPositionVsBot,
}) => {
  const [activePillar, setActivePillar] = useState<PracticePillarTab>('tactics');
  const [preferredRushMode, setPreferredRushMode] = useState<'blitz_3m' | 'survival_3' | undefined>(
    undefined,
  );
  const [slideDir, setSlideDir] = useState<'left' | 'right' | null>(null);

  const selectPillar = (next: PracticePillarTab) => {
    if (next === activePillar) return;
    const prevIdx = PILLAR_ORDER.indexOf(activePillar);
    const nextIdx = PILLAR_ORDER.indexOf(next);
    setSlideDir(nextIdx > prevIdx ? 'right' : 'left');
    setActivePillar(next);
  };

  const tabs: Array<{
    id: PracticePillarTab;
    labelVi: string;
    renderIcon: (active: boolean) => React.ReactNode;
  }> = [
    {
      id: 'tactics',
      labelVi: 'Giải Thế Cờ',
      renderIcon: (active) => (
        <PuzzleKnightIcon
          className={`h-4 w-4 shrink-0 ${active ? 'text-[#141E0D]' : 'text-[#81B64C]'}`}
        />
      ),
    },
    {
      id: 'openings',
      labelVi: 'Khai Cuộc',
      renderIcon: (active) => (
        <AcademyMapIcon
          className={`h-4 w-4 shrink-0 ${active ? 'text-[#141E0D]' : 'text-[#38BDF8]'}`}
        />
      ),
    },
    {
      id: 'skills',
      labelVi: 'Tàn Cuộc & Tọa Độ',
      renderIcon: (active) => (
        <GameIcon
          name="crown"
          className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[#141E0D]' : 'text-[#F5C563]'}`}
        />
      ),
    },
    {
      id: 'leaderboard',
      labelVi: 'Bảng Xếp Hạng',
      renderIcon: (active) => (
        <RatingTrophyIcon
          className={`h-4 w-4 shrink-0 ${active ? 'text-[#141E0D]' : 'text-[#F5C563]'}`}
        />
      ),
    },
  ];

  const activeIdx = Math.max(0, PILLAR_ORDER.indexOf(activePillar));

  return (
    <div className="space-y-3">
      {/* Clean Minimal Segmented Navigation Bar */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Chế độ luyện tập Puzzle"
          className="relative grid w-full max-w-2xl grid-cols-2 sm:grid-cols-4 gap-1 sm:gap-0 rounded-xl border border-[#32302C] bg-[#181715] p-1 shadow-md"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none hidden sm:block absolute bottom-1 top-1 left-1 w-[calc((100%-8px)/4)] rounded-lg bg-[#81B64C] shadow-sm transition-transform duration-200 ease-out"
            style={{ transform: `translateX(${activeIdx * 100}%)` }}
          />
          {tabs.map((tab) => {
            const active = activePillar === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`practice-pillar-${tab.id}`}
                onClick={() => selectPillar(tab.id)}
                className={`relative z-10 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition-colors ${
                  active
                    ? 'bg-[#81B64C] sm:bg-transparent text-[#141E0D]'
                    : 'text-[#A7A6A2] hover:text-white'
                }`}
              >
                {tab.renderIcon(active)}
                <span className="truncate">{tab.labelVi}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        key={activePillar}
        className={
          slideDir === 'right'
            ? 'animate-ct-tab-slide-right'
            : slideDir === 'left'
              ? 'animate-ct-tab-slide-left'
              : ''
        }
      >
        {activePillar === 'tactics' && (
          <TacticalRushSection
            initialCompetitiveMode={preferredRushMode}
            onPlayPositionVsBot={onPlayPositionVsBot}
            onOpenLeaderboard={() => selectPillar('leaderboard')}
          />
        )}
        {activePillar === 'openings' && (
          <OpeningExplorerSection onPlayPositionVsBot={onPlayPositionVsBot} />
        )}
        {activePillar === 'skills' && <VisionAndEndgameSection />}
        {activePillar === 'leaderboard' && (
          <PuzzleLeaderboardSection
            onStartSolving={(targetMode) => {
              setPreferredRushMode(targetMode);
              selectPillar('tactics');
            }}
          />
        )}
      </div>
    </div>
  );
};
