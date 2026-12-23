import React, { useEffect, useMemo, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { ArrowLeft, ArrowRight, CheckCircle2, HelpCircle, RotateCcw } from 'lucide-react';
import { CoachDialogCard } from '@/components/CoachDialogCard';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon } from '@/components/GameIcon';
import { InteractiveBoard } from '@/components/InteractiveBoard';
import { applyUciMove } from '@/core/chess/boardUtils';
import { evaluatePositionCp } from '@/core/engine/localEngine';
import type { Lesson } from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound } from '@/utils/chessSounds';
import { speakVietnamese } from '@/utils/speech';

interface LessonPlayerViewProps {
  lesson: Lesson;
  onBack: () => void;
}

export const LessonPlayerView: React.FC<LessonPlayerViewProps> = ({ lesson, onBack }) => {
  const { user, completeLesson, toggleVoice } = useApp();
  const [stepIdx, setStepIdx] = useState(0);
  const currentStep = lesson.steps[stepIdx];

  const [boardFen, setBoardFen] = useState(currentStep.fen);
  const [lastMoveUci, setLastMoveUci] = useState<string | null>(null);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'passed'>('playing');
  const [coachText, setCoachText] = useState(currentStep.instructionVi);
  const [showHint, setShowHint] = useState(false);
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [lessonDone, setLessonDone] = useState(false);

  useEffect(() => {
    const s = lesson.steps[stepIdx];
    setBoardFen(s.fen);
    setLastMoveUci(null);
    setStatus('playing');
    setCoachText(s.instructionVi);
    setShowHint(false);
    if (user?.voiceEnabled) {
      speakVietnamese(s.instructionVi);
    }
  }, [lesson, stepIdx]);

  const evalCp = useMemo(() => {
    try {
      return evaluatePositionCp(boardFen, 1);
    } catch {
      return 0;
    }
  }, [boardFen]);

  const handleAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (status === 'passed') return;
    const uci = `${from}${to}${promotion ?? ''}`;
    const isExpected =
      currentStep.expectedMovesUci.includes(uci) ||
      currentStep.expectedMovesUci.includes(`${from}${to}`);

    const chess = new Chess(boardFen);
    const moved = applyUciMove(chess, uci);
    if (!moved) return;

    if (!isExpected) {
      playMoveSound('wrong');
      setStatus('wrong');
      setCoachText(currentStep.wrongMoveFeedbackVi);
      setBoardFen(chess.fen());
      setLastMoveUci(uci);
      setTimeout(() => {
        setBoardFen(currentStep.fen);
        setLastMoveUci(null);
      }, 850);
      return;
    }

    playMoveSound('success');
    setBoardFen(chess.fen());
    setLastMoveUci(uci);
    setStatus('passed');
    setCoachText(currentStep.successFeedbackVi);
    if (user?.voiceEnabled) {
      speakVietnamese(currentStep.successFeedbackVi);
    }

    if (currentStep.opponentReplyUci) {
      setTimeout(() => {
        const nextChess = new Chess(chess.fen());
        const reply = applyUciMove(nextChess, currentStep.opponentReplyUci!);
        if (reply) {
          playMoveSound('move');
          setBoardFen(nextChess.fen());
          setLastMoveUci(currentStep.opponentReplyUci!);
        }
      }, 450);
    }
  };

  const handleNextStep = () => {
    if (stepIdx + 1 < lesson.steps.length) {
      setStepIdx((i) => i + 1);
    } else {
      completeLesson(lesson.id, lesson.xpReward, lesson.stageId);
      setLessonDone(true);
    }
  };

  if (lessonDone) {
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-[#3B3936] bg-[#262421] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#81B64C]/20 text-[#81B64C]">
          <GameIcon name="sparkles" className="h-9 w-9" />
        </div>
        <h2 className="text-2xl font-extrabold text-white">Hoàn thành bài học!</h2>
        <p className="mt-2 text-sm text-[#A7A6A2]">{lesson.titleVi}</p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#E58F2A]/20 px-4 py-2 font-mono text-sm font-bold text-[#F5C563]">
          +{lesson.xpReward} XP · +15 Elo Học viện
        </div>
        <div className="mt-6">
          <button type="button" onClick={onBack} className="btn-chess-primary w-full py-3">
            Quay về Bản đồ Lộ trình
          </button>
        </div>
      </div>
    );
  }

  const activeHighlights = hoveredSquare
    ? [hoveredSquare]
    : currentStep.highlightSquares ?? [];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-12">
      {/* Left: Eval Bar + Board */}
      <div className="flex flex-col items-center lg:col-span-7">
        <div className="flex w-full max-w-[575px] items-stretch justify-center gap-2.5">
          <EvalBar evalCp={evalCp} orientation={currentStep.orientation} />
          <InteractiveBoard
            fen={boardFen}
            orientation={currentStep.orientation}
            interactive={status !== 'passed'}
            lastMoveUci={lastMoveUci}
            arrowUci={showHint ? currentStep.arrowUci ?? null : null}
            highlightedSquares={activeHighlights}
            onAttemptMove={handleAttemptMove}
          />
        </div>
      </div>

      {/* Right: Chess.com Coach Panel */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-[#3B3936] bg-[#262421] shadow-xl lg:col-span-5">
        <div className="flex items-center justify-between border-b border-[#1E1D1A] bg-[#21201D] px-4 py-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md bg-[#3C3A37] px-2.5 py-1.5 text-xs font-bold text-[#EBEBEB] hover:bg-[#4A4844]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Quay lại
          </button>
          <div className="text-right">
            <div className="text-xs font-extrabold text-white">{lesson.titleVi}</div>
            <div className="text-[11px] text-[#8E8C88]">
              Bước {stepIdx + 1} / {lesson.steps.length}
            </div>
          </div>
        </div>

        <div className="space-y-4 p-4">
          <div className="flex gap-1.5">
            {lesson.steps.map((s, idx) => (
              <div
                key={s.id}
                className={`h-2 flex-1 rounded-full ${
                  idx < stepIdx
                    ? 'bg-[#81B64C]'
                    : idx === stepIdx
                      ? 'bg-[#F5C563]'
                      : 'bg-[#3C3A37]'
                }`}
              />
            ))}
          </div>

          <CoachDialogCard
            mood={
              status === 'passed'
                ? 'celebrate'
                : status === 'wrong'
                  ? 'warning'
                  : currentStep.coachMood
            }
            messageVi={coachText}
            voiceEnabled={user?.voiceEnabled}
            onToggleVoice={toggleVoice}
            onHoverSquare={setHoveredSquare}
          />

          {showHint && (
            <div className="flex items-start gap-1.5 rounded-lg border border-[#E58F2A]/40 bg-[#E58F2A]/10 p-3 text-xs leading-relaxed text-[#F5C563]">
              <GameIcon name="light-bulb" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5C563]" />
              <span>
                <strong>Gợi ý:</strong> {currentStep.hintVi}
              </span>
            </div>
          )}
        </div>

        <div className="border-t border-[#1E1D1A] bg-[#21201D] p-4">
          {status === 'passed' ? (
            <button type="button" onClick={handleNextStep} className="btn-chess-primary w-full">
              <CheckCircle2 className="h-5 w-5" />
              {stepIdx + 1 < lesson.steps.length ? 'Tiếp tục bước sau' : 'Hoàn thành bài học'}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setShowHint((v) => !v)}
                className="btn-chess-secondary flex-1 text-xs"
              >
                <HelpCircle className="h-4 w-4 text-[#F5C563]" />
                {showHint ? 'Ẩn gợi ý' : 'Gợi ý (Mũi tên)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setBoardFen(currentStep.fen);
                  setLastMoveUci(null);
                  setStatus('playing');
                  setCoachText(currentStep.instructionVi);
                }}
                className="btn-chess-secondary text-xs"
              >
                <RotateCcw className="h-4 w-4" />
                Đặt lại
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
