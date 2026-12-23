import React from 'react';
import { CheckCircle2, Clock, Lock, Play, Star } from 'lucide-react';
import { StageBadgeIcon } from '@/components/GameIcon';
import { CURRICULUM_STAGES } from '@/data/curriculum';
import type { Lesson } from '@/shared/types';
import { useApp } from '@/state/AppContext';

interface CurriculumMapViewProps {
  onSelectLesson: (lesson: Lesson) => void;
}

export const CurriculumMapView: React.FC<CurriculumMapViewProps> = ({
  onSelectLesson,
}) => {
  const { user } = useApp();
  if (!user) return null;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#3B3936] bg-[#262421] p-5 shadow-md">
        <div>
          <span className="rounded bg-[#81B64C]/20 px-2.5 py-1 text-xs font-bold text-[#9fd367]">
            Lộ trình Cá nhân hóa · Mức hiện tại: {user.eloRating} Elo
          </span>
          <h2 className="mt-2 text-2xl font-extrabold text-white">
            Bản Đồ Học Tập {CURRICULUM_STAGES.length} Chặng
          </h2>
          <p className="mt-1 text-sm text-[#A7A6A2]">
            Toàn bộ bài học mở miễn phí 100%, mở khóa tuần tự theo tiến độ hoàn thành.
          </p>
        </div>
      </div>

      {/* Stages */}
      <div className="space-y-4">
        {CURRICULUM_STAGES.map((stage, sIdx) => {
          const isRecommended = user.recommendedStageId === stage.id;
          const prevStage = sIdx > 0 ? CURRICULUM_STAGES[sIdx - 1] : null;
          const isStageUnlocked =
            sIdx === 0 ||
            user.unlockedStageIds.includes(stage.id) ||
            Boolean(prevStage && (user.completedBossStageIds ?? []).includes(prevStage.id));

          const completedCount = stage.lessons.filter((l) =>
            user.completedLessonIds.includes(l.id),
          ).length;

          return (
            <div
              key={stage.id}
              className={`rounded-xl border p-5 ${
                isRecommended
                  ? 'border-[#81B64C] bg-[#262421] shadow-lg'
                  : 'border-[#3B3936] bg-[#262421]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3B3936] bg-[#21201D] text-[#9fd367]">
                    <StageBadgeIcon badge={stage.badgeIcon} className="h-5 w-5 text-[#9fd367]" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-extrabold text-white">{stage.titleVi}</h3>
                      <span className="rounded bg-[#302E2B] px-2 py-0.5 font-mono text-[11px] font-bold text-[#A7A6A2]">
                        {stage.eloRangeLabel}
                      </span>
                      {isRecommended && (
                        <span className="inline-flex items-center gap-1 rounded bg-[#81B64C]/20 px-2 py-0.5 text-[11px] font-bold text-[#9fd367]">
                          <Star className="h-3 w-3 fill-[#9fd367]" />
                          Đề xuất cho bạn
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[#A7A6A2]">{stage.descriptionVi}</p>
                  </div>
                </div>

                <span className="font-mono text-xs font-bold text-[#A7A6A2]">
                  {completedCount}/{stage.lessons.length} bài
                </span>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {stage.lessons.map((lesson, lIdx) => {
                  const isCompleted = user.completedLessonIds.includes(lesson.id);
                  const prevLessonDone =
                    lIdx === 0 || user.completedLessonIds.includes(stage.lessons[lIdx - 1].id);
                  const isLocked = !isCompleted && (!isStageUnlocked || !prevLessonDone);

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      disabled={isLocked}
                      onClick={() => {
                        if (!isLocked) onSelectLesson(lesson);
                      }}
                      className={`group flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition ${
                        isCompleted
                          ? 'border-[#81B64C]/60 bg-[#2c3326]'
                          : isLocked
                            ? 'cursor-not-allowed border-[#33312E] bg-[#21201D] opacity-65'
                            : 'border-[#3B3936] bg-[#302E2B] hover:border-[#81B64C]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-bold text-white">{lesson.titleVi}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-[#A7A6A2]">{lesson.subtitleVi}</p>
                        <div className="mt-1.5 flex items-center gap-3 text-[11px] text-[#8E8C88]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {lesson.durationMinutes} phút
                          </span>
                          <span className="font-mono font-bold text-[#F5C563]">
                            +{lesson.xpReward} XP
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isCompleted ? (
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#81B64C]/25 text-[#81B64C]">
                            <CheckCircle2 className="h-5 w-5" />
                          </div>
                        ) : isLocked ? (
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#3C3A37] text-[#E58F2A]">
                            <Lock className="h-4 w-4" />
                          </div>
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#81B64C] text-white shadow-[0_2px_0_#457536] transition group-hover:brightness-110">
                            <Play className="h-4 w-4 fill-current" />
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
