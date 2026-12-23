import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { CapturedMaterialStrip } from '@/components/CapturedMaterialStrip';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon, SideColorChip } from '@/components/GameIcon';
import { HumanCoachHeader } from '@/components/HumanCoachHeader';
import { InteractiveBoard, type SolvedCelebration } from '@/components/InteractiveBoard';
import { applyUciMove, parseUciMove } from '@/core/chess/boardUtils';
import { isKnightJumpGeometry } from '@/core/coach/boardAnnotations';
import { evaluateFenOffThread } from '@/core/engine/engineClient';
import { OPENING_REPERTOIRE } from '@/data/openingRepertoire';
import type { BoardArrowAnnotation, OpeningRepertoireEntry } from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound } from '@/utils/chessSounds';
import { speakVietnamese, stopSpeech } from '@/utils/speech';

interface OpeningExplorerSectionProps {
  onPlayPositionVsBot: (params: {
    fen: string;
    labelVi: string;
    playerColor: 'w' | 'b';
  }) => void;
}

type OpeningSubMode = 'guided' | 'trap' | 'drill';

const START_FEN = new Chess().fen();

export const OpeningExplorerSection: React.FC<OpeningExplorerSectionProps> = ({
  onPlayPositionVsBot,
}) => {
  const {
    user,
    completeOpeningDrill,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
  } = useApp();

  const [sideFilter, setSideFilter] = useState<'all' | 'w' | 'b'>('all');
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>(OPENING_REPERTOIRE[0].id);
  const [subMode, setSubMode] = useState<OpeningSubMode>('guided');

  // Guided mode ply cursor (0 = initial board, 1..steps.length = after step[ply-1])
  const [guidedPly, setGuidedPly] = useState<number>(1);
  // Trap mode step cursor (0 = before blunder, 1 = after badMoveUci, 2..1+refutation.length = refutation sequence)
  const [trapCursor, setTrapCursor] = useState<number>(1);
  // Active Recall Drill state
  const [drillFen, setDrillFen] = useState<string>(START_FEN);
  const [drillPlyIndex, setDrillPlyIndex] = useState<number>(0); // 0-based index into opening.steps
  const [drillHintLevel, setDrillHintLevel] = useState<0 | 1 | 2>(0);
  const [drillCompleted, setDrillCompleted] = useState<boolean>(false);
  const [drillFeedbackVi, setDrillFeedbackVi] = useState<string>('');
  const [drillCelebration, setDrillCelebration] = useState<SolvedCelebration | null>(null);
  const [evalCp, setEvalCp] = useState<number>(0);
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);

  const autoTimerRef = useRef<number | null>(null);

  const clearAutoTimer = () => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  };

  useEffect(() => () => clearAutoTimer(), []);

  const speakCoach = useCallback(
    (text: string) => {
      if (!text || voiceMuted || voiceVolume <= 0.001) return;
      speakVietnamese(text, {
        gender: voiceGender,
        rate: voiceRate,
        volume: voiceVolume,
        muted: voiceMuted,
        queueIfSpeaking: false,
      });
    },
    [voiceGender, voiceMuted, voiceRate, voiceVolume],
  );

  const filteredOpenings = useMemo(
    () =>
      OPENING_REPERTOIRE.filter((o) =>
        sideFilter === 'all' ? true : o.playerSide === sideFilter,
      ),
    [sideFilter],
  );

  const activeOpening: OpeningRepertoireEntry = useMemo(
    () =>
      OPENING_REPERTOIRE.find((o) => o.id === selectedOpeningId) ?? OPENING_REPERTOIRE[0],
    [selectedOpeningId],
  );

  const masteredSet = useMemo(
    () => new Set(user?.masteredOpeningIds ?? []),
    [user?.masteredOpeningIds],
  );

  // Precompute FEN timeline for Guided mode
  const guidedTimeline = useMemo(() => {
    const c = new Chess();
    const list: Array<{ fen: string; lastUci: string | null }> = [
      { fen: c.fen(), lastUci: null },
    ];
    for (const st of activeOpening.steps) {
      applyUciMove(c, st.uci);
      list.push({ fen: c.fen(), lastUci: st.uci });
    }
    return list;
  }, [activeOpening]);

  // Precompute FEN timeline for Trap mode
  const trapTimeline = useMemo(() => {
    const c = new Chess();
    const prefixCount = Math.max(0, activeOpening.trap.triggerPly - 1);
    let prevUci: string | null = null;
    for (let i = 0; i < prefixCount && i < activeOpening.steps.length; i += 1) {
      applyUciMove(c, activeOpening.steps[i].uci);
      prevUci = activeOpening.steps[i].uci;
    }
    const items: Array<{
      fen: string;
      lastUci: string | null;
      labelVi: string;
      arrows: BoardArrowAnnotation[];
    }> = [
      {
        fen: c.fen(),
        lastUci: prevUci,
        labelVi: `Thế cờ trước cạm bẫy (Nước ${Math.ceil(activeOpening.trap.triggerPly / 2)})`,
        arrows: [],
      },
    ];

    const badParsed = parseUciMove(activeOpening.trap.badMoveUci);
    applyUciMove(c, activeOpening.trap.badMoveUci);
    const punishFirst = activeOpening.trap.refutationUcis[0]
      ? parseUciMove(activeOpening.trap.refutationUcis[0])
      : null;
    items.push({
      fen: c.fen(),
      lastUci: activeOpening.trap.badMoveUci,
      labelVi: `Nước sai lầm thường gặp: ${activeOpening.trap.badMoveSan}`,
      arrows: [
        ...(badParsed
          ? [
              {
                from: badParsed.from,
                to: badParsed.to,
                color: 'orange' as const,
                isKnightL: isKnightJumpGeometry(badParsed.from, badParsed.to),
              },
            ]
          : []),
        ...(punishFirst
          ? [
              {
                from: punishFirst.from,
                to: punishFirst.to,
                color: 'red' as const,
                isKnightL: isKnightJumpGeometry(punishFirst.from, punishFirst.to),
              },
            ]
          : []),
      ],
    });

    activeOpening.trap.refutationUcis.forEach((refUci, idx) => {
      const parsed = parseUciMove(refUci);
      applyUciMove(c, refUci);
      items.push({
        fen: c.fen(),
        lastUci: refUci,
        labelVi: `Đòn trừng phạt (${idx + 1}/${activeOpening.trap.refutationUcis.length}): ${
          activeOpening.trap.refutationSans[idx] ?? refUci
        }`,
        arrows: parsed
          ? [
              {
                from: parsed.from,
                to: parsed.to,
                color: 'green',
                isKnightL: isKnightJumpGeometry(parsed.from, parsed.to),
              },
            ]
          : [],
      });
    });

    return items;
  }, [activeOpening]);

  const startDrillFromBeginning = useCallback(
    (opening: OpeningRepertoireEntry) => {
      clearAutoTimer();
      const c = new Chess();
      setDrillCompleted(false);
      setDrillHintLevel(0);
      setDrillCelebration(null);

      // If player is Black, automatically play White's 1st theory move after a gentle beat
      if (opening.playerSide === 'b' && opening.steps.length > 0) {
        const firstStep = opening.steps[0];
        applyUciMove(c, firstStep.uci);
        setDrillFen(c.fen());
        setDrillPlyIndex(1);
        const msg = `Đối phương vừa mở màn bằng ${firstStep.san}. Đến lượt bạn đi nước lý thuyết của ${opening.nameVi}!`;
        setDrillFeedbackVi(msg);
        speakCoach(msg);
      } else {
        setDrillFen(c.fen());
        setDrillPlyIndex(0);
        const msg = `Thi thuộc bài "${opening.nameVi}": Hãy tự đi đúng toàn bộ các nước lý thuyết của quân Trắng!`;
        setDrillFeedbackVi(msg);
        speakCoach(msg);
      }
    },
    [speakCoach],
  );

  // Reset sub-states cleanly when user picks another opening
  const selectOpening = (opening: OpeningRepertoireEntry, nextMode: OpeningSubMode = 'guided') => {
    clearAutoTimer();
    stopSpeech();
    setSelectedOpeningId(opening.id);
    setSubMode(nextMode);
    setGuidedPly(1);
    setTrapCursor(1);
    if (nextMode === 'drill') {
      startDrillFromBeginning(opening);
    } else if (nextMode === 'trap') {
      speakCoach(`${opening.trap.titleVi}. ${opening.trap.explanationVi}`);
    } else if (opening.steps[0]) {
      speakCoach(`${opening.nameVi}. ${opening.steps[0].commentVi}`);
    }
  };

  const activeBoardState = useMemo(() => {
    if (subMode === 'guided') {
      const clamped = Math.max(0, Math.min(guidedTimeline.length - 1, guidedPly));
      const snap = guidedTimeline[clamped];
      const step = clamped > 0 ? activeOpening.steps[clamped - 1] : null;
      return {
        fen: snap.fen,
        lastUci: snap.lastUci,
        arrows: step?.arrows ?? [],
        highlights: step?.highlightSquares ?? [],
        hintPieceSq: null as string | null,
      };
    }
    if (subMode === 'trap') {
      const clamped = Math.max(0, Math.min(trapTimeline.length - 1, trapCursor));
      const snap = trapTimeline[clamped];
      return {
        fen: snap.fen,
        lastUci: snap.lastUci,
        arrows: snap.arrows,
        highlights: [],
        hintPieceSq: null as string | null,
      };
    }
    // Drill mode
    const expectedStep = activeOpening.steps[drillPlyIndex];
    const hintArrows: BoardArrowAnnotation[] = [];
    if (expectedStep && drillHintLevel >= 2 && !drillCompleted) {
      const p = parseUciMove(expectedStep.uci);
      if (p) {
        hintArrows.push({
          from: p.from,
          to: p.to,
          color: 'green',
          isKnightL: isKnightJumpGeometry(p.from, p.to),
        });
      }
    }
    return {
      fen: drillFen,
      lastUci: drillPlyIndex > 0 ? activeOpening.steps[drillPlyIndex - 1]?.uci ?? null : null,
      arrows: hintArrows,
      highlights: [],
      hintPieceSq:
        expectedStep && drillHintLevel >= 1 && !drillCompleted
          ? expectedStep.uci.slice(0, 2)
          : null,
    };
  }, [
    activeOpening.steps,
    drillCompleted,
    drillFen,
    drillHintLevel,
    drillPlyIndex,
    guidedPly,
    guidedTimeline,
    subMode,
    trapCursor,
    trapTimeline,
  ]);

  useEffect(() => {
    evaluateFenOffThread(activeBoardState.fen).then(setEvalCp).catch(() => {});
  }, [activeBoardState.fen]);

  // Keyboard Left/Right navigation in Guided & Trap modes
  useEffect(() => {
    if (subMode === 'drill') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (subMode === 'guided') {
          setGuidedPly((prev) => {
            const next = Math.min(guidedTimeline.length - 1, prev + 1);
            if (next !== prev && activeOpening.steps[next - 1]) {
              playMoveSound('move');
              speakCoach(activeOpening.steps[next - 1].commentVi);
            }
            return next;
          });
        } else {
          setTrapCursor((prev) => {
            const next = Math.min(trapTimeline.length - 1, prev + 1);
            if (next !== prev) playMoveSound('capture');
            return next;
          });
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (subMode === 'guided') {
          setGuidedPly((prev) => Math.max(0, prev - 1));
        } else {
          setTrapCursor((prev) => Math.max(0, prev - 1));
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeOpening.steps, guidedTimeline.length, speakCoach, subMode, trapTimeline.length]);

  const handleDrillAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (subMode !== 'drill' || drillCompleted) return;
    const expectedStep = activeOpening.steps[drillPlyIndex];
    if (!expectedStep) return;

    const uci = `${from}${to}${promotion ?? ''}`;
    if (uci !== expectedStep.uci && `${from}${to}` !== expectedStep.uci) {
      playMoveSound('wrong');
      const warn = 'Chưa đúng nước lý thuyết trong sách khai cuộc! Hãy bấm "Gợi ý" nếu bạn cần nhắc bài nhé.';
      setDrillFeedbackVi(warn);
      speakCoach(warn);
      return;
    }

    const c = new Chess(drillFen);
    const moved = applyUciMove(c, expectedStep.uci);
    if (!moved) return;

    playMoveSound('success');
    const nextIdx = drillPlyIndex + 1;
    setDrillFen(c.fen());
    setDrillPlyIndex(nextIdx);
    setDrillHintLevel(0);

    // Check if there are remaining plies for the player
    if (nextIdx >= activeOpening.steps.length) {
      playMoveSound('victory');
      setDrillCompleted(true);
      setDrillCelebration({
        targetSquare: to,
        xpGain: 25,
        badgeKind: 'brilliant',
        labelVi: 'Thuộc bài!',
      });
      completeOpeningDrill(activeOpening.id);
      const doneMsg = `Xuất sắc! Bạn đã thuộc trọn vẹn nhánh chính của ${activeOpening.nameVi}!`;
      setDrillFeedbackVi(doneMsg);
      speakCoach(doneMsg);
      return;
    }

    // Play opponent's theoretical reply automatically after 380ms
    const oppStep = activeOpening.steps[nextIdx];
    setDrillFeedbackVi(`Chuẩn sách (${expectedStep.san})! ${expectedStep.commentVi}`);

    clearAutoTimer();
    autoTimerRef.current = window.setTimeout(() => {
      autoTimerRef.current = null;
      const afterOpp = new Chess(c.fen());
      const oppMoved = applyUciMove(afterOpp, oppStep.uci);
      if (!oppMoved) return;
      playMoveSound(oppMoved.captured ? 'capture' : 'move');
      const idxAfterOpp = nextIdx + 1;
      setDrillFen(afterOpp.fen());
      setDrillPlyIndex(idxAfterOpp);

      if (idxAfterOpp >= activeOpening.steps.length) {
        playMoveSound('victory');
        setDrillCompleted(true);
        completeOpeningDrill(activeOpening.id);
        const doneMsg = `Hoàn tất! Đối phương vừa đáp trả ${oppStep.san} và bạn đã thuộc lòng toàn bộ sơ đồ ${activeOpening.nameVi}!`;
        setDrillFeedbackVi(doneMsg);
        speakCoach(doneMsg);
      } else {
        setDrillFeedbackVi(
          `Đối phương đáp trả ${oppStep.san}. Tiếp tục đi nước lý thuyết kế tiếp của bạn!`,
        );
      }
    }, 420);
  };

  const orientation: 'white' | 'black' =
    activeOpening.playerSide === 'b' ? 'black' : 'white';
  const currentGuidedStep =
    guidedPly > 0 ? activeOpening.steps[guidedPly - 1] ?? null : null;

  const coachMessage =
    subMode === 'guided'
      ? currentGuidedStep
        ? `Nước ${Math.ceil(currentGuidedStep.ply / 2)}${
            currentGuidedStep.ply % 2 === 1 ? '.' : '...'
          } ${currentGuidedStep.san}: ${currentGuidedStep.commentVi}`
        : `Bấm mũi tên Tiếp theo (→) để khám phá từng nước triển khai của ${activeOpening.nameVi}.`
      : subMode === 'trap'
        ? `${trapTimeline[trapCursor]?.labelVi ?? activeOpening.trap.titleVi} — ${activeOpening.trap.explanationVi}`
        : drillFeedbackVi ||
          `Hãy kéo quân trên bàn cờ để tự đi lại đúng nhánh chính ${activeOpening.nameVi}!`;

  return (
    <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars">
      {/* Left: Board + EvalBar */}
      <div className="flex flex-col items-center">
        <div className="mb-1.5 flex w-full items-center justify-between pl-8 text-xs font-bold text-[#EBEBEB]">
          <div className="flex items-center gap-2">
            <span className="rounded border border-[#F5C563]/40 bg-[#F5C563]/15 px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#F5C563]">
              {activeOpening.ecoCode}
            </span>
            <span className="truncate font-extrabold text-white">{activeOpening.nameVi}</span>
            {masteredSet.has(activeOpening.id) && (
              <span className="inline-flex items-center gap-1 rounded bg-[#81B64C]/20 px-2 py-0.5 text-[10px] font-bold text-[#A6DC70]">
                <CheckCircle2 className="h-3 w-3" /> Đã thuộc
              </span>
            )}
          </div>
          <CapturedMaterialStrip
            fen={activeBoardState.fen}
            side={orientation === 'white' ? 'b' : 'w'}
          />
        </div>

        <div className="flex items-stretch justify-center gap-2.5">
          <EvalBar evalCp={evalCp} orientation={orientation} className="chess-eval-bar-height" />
          <InteractiveBoard
            fen={activeBoardState.fen}
            orientation={orientation}
            interactive={subMode === 'drill' && !drillCompleted}
            lastMoveUci={activeBoardState.lastUci}
            arrows={activeBoardState.arrows}
            hintPieceSquare={activeBoardState.hintPieceSq}
            highlightedSquares={
              hoveredSquare ? [hoveredSquare] : activeBoardState.highlights
            }
            solvedCelebration={subMode === 'drill' ? drillCelebration : null}
            onAttemptMove={handleDrillAttemptMove}
            useViewportSizing
          />
        </div>

        <div className="mt-1.5 flex w-full items-center justify-between pl-8 text-xs font-bold text-[#EBEBEB]">
          <span className="inline-flex items-center gap-1.5 text-[#A7A6A2]">
            <span>Dành cho bên:</span>
            <strong className="inline-flex items-center gap-1 text-white">
              <SideColorChip side={activeOpening.playerSide} />
              <span>{activeOpening.playerSide === 'w' ? 'Quân Trắng' : 'Quân Đen'}</span>
            </strong>
            <span>· {activeOpening.difficultyLabelVi}</span>
          </span>
          <button
            type="button"
            data-testid="opening-play-vs-bot-btn"
            onClick={() => {
              const targetFen =
                activeBoardState.fen === START_FEN && guidedTimeline.length > 1
                  ? guidedTimeline[guidedTimeline.length - 1].fen
                  : activeBoardState.fen;
              onPlayPositionVsBot({
                fen: targetFen,
                labelVi: `${activeOpening.ecoCode} · ${activeOpening.nameVi}`,
                playerColor: activeOpening.playerSide,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#81B64C]/60 bg-[#81B64C]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#B8E68B] transition hover:bg-[#81B64C] hover:text-white"
          >
            <GameIcon name="crossed-swords" className="h-3.5 w-3.5" />
            Đánh tiếp thế cờ này với Bot
          </button>
        </div>
      </div>

      {/* Right: Opening Selector + 3 Sub-Modes + Coach */}
      <div className="flex shrink-0 flex-col rounded-xl border border-[#3B3936] bg-[#262421] shadow-2xl chess-panel-height chess-side-panel lg:my-8 overflow-visible">
        <div className="flex items-center justify-between gap-2 rounded-t-xl border-b border-[#1E1D1A] bg-[#21201D] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-white">
            <GameIcon name="open-book" className="h-4 w-4 text-[#F5C563]" />
            Sổ Tay Khai Cuộc Tương Tác
          </div>
          <span className="font-mono text-[11px] font-bold text-[#81B64C]">
            {masteredSet.size}/{OPENING_REPERTOIRE.length} đã thuộc
          </span>
        </div>

        <div className="relative z-30 border-b border-[#1E1D1A] bg-[#262421] px-3.5 py-2.5 overflow-visible">
          <HumanCoachHeader
            messageVi={coachMessage}
            turnLabel={
              subMode === 'guided'
                ? 'Học Kế Hoạch & Đường Áp Lực'
                : subMode === 'trap'
                  ? 'Giải Phẫu Cạm Bẫy Khai Cuộc'
                  : 'Thi Thuộc Bài Không Nhìn Sách'
            }
            turnColor={activeOpening.playerSide}
            mood={
              subMode === 'trap'
                ? 'warning'
                : drillCompleted
                  ? 'celebrate'
                  : 'happy'
            }
            onHoverSquare={setHoveredSquare}
          />
        </div>

        <div className="flex flex-1 flex-col gap-2.5 p-3.5 min-h-0 overflow-y-auto">
          {/* Side Filter + Opening Dropdown/Pills */}
          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'all', label: 'Tất cả (8)', chipSide: null },
                { id: 'w', label: 'Trắng (4)', chipSide: 'w' },
                { id: 'b', label: 'Đen (4)', chipSide: 'b' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSideFilter(f.id)}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-extrabold transition ${
                  sideFilter === f.id
                    ? 'border-[#81B64C] bg-[#81B64C]/20 text-white'
                    : 'border-[#3B3936] bg-[#21201D] text-[#A7A6A2] hover:text-white'
                }`}
              >
                {f.chipSide && <SideColorChip side={f.chipSide} />}
                <span>{f.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-1.5 max-h-[146px] overflow-y-auto pr-0.5 shrink-0">
            {filteredOpenings.map((op) => {
              const active = op.id === activeOpening.id;
              const isDone = masteredSet.has(op.id);
              return (
                <button
                  key={op.id}
                  type="button"
                  data-testid={`opening-card-${op.id}`}
                  onClick={() => selectOpening(op, subMode)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    active
                      ? 'border-[#F5C563] bg-[#312D25] text-white shadow-sm'
                      : 'border-[#34322F] bg-[#21201D] text-[#C8C6C1] hover:border-[#4D4A45] hover:text-white'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="shrink-0 rounded bg-[#181715] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#F5C563]">
                      {op.ecoCode}
                    </span>
                    <span className="truncate font-bold">{op.nameVi}</span>
                  </div>
                  {isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#81B64C]" />
                  ) : (
                    <span className="shrink-0 text-[10px] text-[#8E8C88]">
                      {op.playerSide === 'w' ? 'Trắng' : 'Đen'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* 3 Mode Switcher */}
          <div className="grid grid-cols-3 gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="opening-mode-guided"
              onClick={() => selectOpening(activeOpening, 'guided')}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-extrabold transition ${
                subMode === 'guided'
                  ? 'border-[#81B64C] bg-[#81B64C]/25 text-white'
                  : 'border-[#3B3936] bg-[#21201D] text-[#A7A6A2] hover:text-white'
              }`}
            >
              <GameIcon name="open-book" className="h-3.5 w-3.5 text-[#81B64C]" />
              Học Kế Hoạch
            </button>
            <button
              type="button"
              data-testid="opening-mode-trap"
              onClick={() => selectOpening(activeOpening, 'trap')}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-extrabold transition ${
                subMode === 'trap'
                  ? 'border-[#FA412D] bg-[#FA412D]/20 text-white'
                  : 'border-[#3B3936] bg-[#21201D] text-[#A7A6A2] hover:text-white'
              }`}
            >
              <GameIcon name="wolf-trap" className="h-3.5 w-3.5 text-[#FA412D]" />
              Xem Cạm Bẫy
            </button>
            <button
              type="button"
              data-testid="opening-mode-drill"
              onClick={() => selectOpening(activeOpening, 'drill')}
              className={`flex items-center justify-center gap-1.5 rounded-lg border py-1.5 text-[11px] font-extrabold transition ${
                subMode === 'drill'
                  ? 'border-[#38BDF8] bg-[#38BDF8]/20 text-white'
                  : 'border-[#3B3936] bg-[#21201D] text-[#A7A6A2] hover:text-white'
              }`}
            >
              <GameIcon name="chess-knight" className="h-3.5 w-3.5 text-[#38BDF8]" />
              Thi Thuộc Bài
            </button>
          </div>

          {/* Mode Body */}
          {subMode === 'guided' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1 rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
                {activeOpening.steps.map((st, idx) => {
                  const plyNum = idx + 1;
                  const active = guidedPly === plyNum;
                  return (
                    <button
                      key={st.ply}
                      type="button"
                      onClick={() => {
                        setGuidedPly(plyNum);
                        playMoveSound('move');
                        speakCoach(st.commentVi);
                      }}
                      className={`rounded px-2 py-0.5 font-mono text-xs font-bold transition ${
                        active
                          ? 'bg-[#81B64C] text-white'
                          : 'bg-[#2C2A27] text-[#D4D2CE] hover:bg-[#3A3733]'
                      }`}
                    >
                      {st.ply % 2 === 1 ? `${Math.ceil(st.ply / 2)}. ` : ''}
                      {st.san}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-lg border border-[#3B3936] bg-[#21201D] p-2.5 space-y-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F5C563]">
                  3 Ý Tưởng Chiến Lược Cốt Lõi
                </p>
                {activeOpening.keyIdeasVi.map((idea, idx) => (
                  <p key={idx} className="text-[11px] leading-relaxed text-[#D4D2CE]">
                    • {idea}
                  </p>
                ))}
              </div>
            </div>
          )}

          {subMode === 'trap' && (
            <div className="space-y-2 rounded-lg border border-[#FA412D]/40 bg-[#2A1D1B] p-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFB4AB]">
                <GameIcon name="wolf-trap" className="h-4 w-4 text-[#FA412D]" />
                {activeOpening.trap.titleVi}
              </div>
              <p className="text-xs leading-relaxed text-[#F5DFDC]">
                {activeOpening.trap.explanationVi}
              </p>
              <div className="flex flex-wrap gap-1 pt-1">
                {trapTimeline.map((_item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setTrapCursor(idx);
                      playMoveSound(idx === 1 ? 'wrong' : 'capture');
                    }}
                    className={`rounded px-2 py-1 text-[11px] font-bold transition ${
                      trapCursor === idx
                        ? 'bg-[#FA412D] text-white'
                        : 'bg-[#1D1514] text-[#D4C2BF] hover:text-white'
                    }`}
                  >
                    {idx === 0
                      ? 'Trước bẫy'
                      : idx === 1
                        ? `Sai lầm: ${activeOpening.trap.badMoveSan}`
                        : `Phạt ${idx - 1}: ${activeOpening.trap.refutationSans[idx - 2]}`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {subMode === 'drill' && (
            <div className="space-y-2 rounded-lg border border-[#38BDF8]/40 bg-[#1B252C] p-3">
              <div className="flex items-center justify-between text-xs font-extrabold text-[#BAE6FD]">
                <span>
                  Tiến độ thuộc bài: {Math.min(drillPlyIndex, activeOpening.steps.length)}/
                  {activeOpening.steps.length} nửa nước
                </span>
                {drillCompleted && (
                  <span className="inline-flex items-center gap-1 text-[#A6DC70]">
                    <GameIcon name="sparkles" className="h-3.5 w-3.5 text-[#F5C563]" /> +25 XP
                  </span>
                )}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#131A1F]">
                <div
                  className="h-full rounded-full bg-[#38BDF8] transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      (Math.min(drillPlyIndex, activeOpening.steps.length) /
                        Math.max(1, activeOpening.steps.length)) *
                        100,
                    )}%`,
                  }}
                />
              </div>

              <div className="flex gap-2 pt-1">
                {!drillCompleted && (
                  <button
                    type="button"
                    onClick={() => {
                      const st = activeOpening.steps[drillPlyIndex];
                      if (!st) return;
                      const nextHint = drillHintLevel === 0 ? 1 : 2;
                      setDrillHintLevel(nextHint);
                      const hintText =
                        nextHint === 1
                          ? `Gợi ý bước 1: hãy di chuyển quân ở ô [${st.uci.slice(0, 2)}]!`
                          : `Gợi ý đáp án: hãy đi nước ${st.san} theo mũi tên xanh lá.`;
                      setDrillFeedbackVi(hintText);
                      speakCoach(hintText);
                    }}
                    className="btn-chess-secondary flex-1 py-1.5 text-xs text-[#BAE6FD]"
                  >
                    <GameIcon name="light-bulb" className="h-3.5 w-3.5 text-[#F5C563]" />
                    {drillHintLevel === 0 ? 'Gợi ý quân đi' : 'Hiện mũi tên'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => startDrillFromBeginning(activeOpening)}
                  className="btn-chess-primary flex-1 py-1.5 text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {drillCompleted ? 'Thi lại lần nữa' : 'Làm lại từ đầu'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Stepper for Guided / Trap */}
        {subMode !== 'drill' && (
          <div className="grid grid-cols-4 gap-2 rounded-b-xl border-t border-[#1E1D1A] bg-[#21201D] px-3.5 py-2.5">
            <button
              type="button"
              onClick={() =>
                subMode === 'guided' ? setGuidedPly(0) : setTrapCursor(0)
              }
              className="flex h-9 items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] hover:bg-[#3C3A37] hover:text-white"
              title="Về đầu"
            >
              <ChevronFirst className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                subMode === 'guided'
                  ? setGuidedPly((p) => Math.max(0, p - 1))
                  : setTrapCursor((p) => Math.max(0, p - 1))
              }
              className="flex h-9 items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] hover:bg-[#3C3A37] hover:text-white"
              title="Nước trước (←)"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (subMode === 'guided') {
                  const next = Math.min(guidedTimeline.length - 1, guidedPly + 1);
                  setGuidedPly(next);
                  if (activeOpening.steps[next - 1]) {
                    playMoveSound('move');
                    speakCoach(activeOpening.steps[next - 1].commentVi);
                  }
                } else {
                  const next = Math.min(trapTimeline.length - 1, trapCursor + 1);
                  setTrapCursor(next);
                  playMoveSound('capture');
                }
              }}
              className="flex h-9 items-center justify-center rounded-lg bg-[#81B64C] text-white hover:bg-[#91C659]"
              title="Nước tiếp (→)"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                subMode === 'guided'
                  ? setGuidedPly(guidedTimeline.length - 1)
                  : setTrapCursor(trapTimeline.length - 1)
              }
              className="flex h-9 items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] hover:bg-[#3C3A37] hover:text-white"
              title="Tới cuối"
            >
              <ChevronLast className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
