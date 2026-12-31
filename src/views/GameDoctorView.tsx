import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { GitBranch, X } from 'lucide-react';
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  History,
  Link2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Undo2,
  UserSearch,
  Volume2,
} from 'lucide-react';
import { CapturedMaterialStrip } from '@/components/CapturedMaterialStrip';
import { CoachDialogCard, type CoachMoveBubbleHeader } from '@/components/CoachDialogCard';
import { EvalBar } from '@/components/EvalBar';
import { GameIcon, SideColorChip } from '@/components/GameIcon';
import { InteractiveBoard } from '@/components/InteractiveBoard';
import { MoveQualityIcon, SanMoveWithFigurine } from '@/components/MoveQualityIcon';
import { applyUciMove, getKingSquare, parseUciMove } from '@/core/chess/boardUtils';
import {
  extractMoveVisualAnnotations,
  isKnightJumpGeometry,
} from '@/core/coach/boardAnnotations';
import {
  type ExternalChessPlatform,
  fetchUserHistoryFirstPage,
  fetchUserHistoryNextPage,
  importSingleChessGameLink,
  SAMPLE_PGN_GAMES,
  type UserHistoryGameItem,
  type UserHistoryPageSession,
} from '@/core/chesscom/chessComService';
import { analyzeGamePgnOffThread } from '@/core/engine/engineClient';
import { evaluatePositionBalancedCp } from '@/core/engine/localEngine';
import { evaluatePositionsWithStockfish } from '@/core/engine/stockfishAdapter';
import { winPctFromCp } from '@/core/engine/seeAndWinProb';
import {
  matchKnownPlayerSide,
  MOVE_QUALITY_META,
  resolvePerspectiveCoachSpeech,
  STORAGE_KEYS,
} from '@/shared/constants';
import type {
  AnalyzedMove,
  BoardArrowAnnotation,
  BoardMoveQualityBadge,
  GameReviewReport,
  MoveQuality,
} from '@/shared/types';
import { useApp } from '@/state/AppContext';
import { playMoveSound, type SoundKind } from '@/utils/chessSounds';
import {
  prefetchVietnameseTts,
  speakVietnamese,
  stopSpeech,
  useIsSpeaking,
} from '@/utils/speech';

export interface ExternalReviewRequest {
  requestId: number;
  pgn: string;
  playerSide?: 'w' | 'b';
}

interface SandboxVariationNode {
  id: number;
  fenBefore: string;
  fenAfter: string;
  uci: string;
  san: string;
  side: 'w' | 'b';
  moveNumber: number;
  evalWhiteCp: number;
  mateWhite: number | null;
  quality: MoveQuality | null;
  bestReplyUci: string | null;
  bestReplySan: string | null;
  coachTextVi: string | null;
}

function classifyTrialMoveQuality(params: {
  uci: string;
  side: 'w' | 'b';
  beforeWhiteCp: number;
  afterWhiteCp: number;
  beforeBestUci: string | null;
  isCheckmateAfter: boolean;
}): MoveQuality {
  if (params.isCheckmateAfter) return 'best';
  if (params.beforeBestUci && params.beforeBestUci === params.uci) return 'best';
  const winBeforeW = winPctFromCp(params.beforeWhiteCp);
  const winAfterW = winPctFromCp(params.afterWhiteCp);
  const winBeforeMover = params.side === 'w' ? winBeforeW : 100 - winBeforeW;
  const winAfterMover = params.side === 'w' ? winAfterW : 100 - winAfterW;
  const winDrop = Math.max(0, winBeforeMover - winAfterMover);
  if (winDrop <= 2.2) return 'excellent';
  if (winDrop <= 5.5) return 'good';
  if (winDrop <= 11) return 'inaccuracy';
  if (winDrop <= 20) return 'mistake';
  return 'blunder';
}

interface GameDoctorViewProps {
  externalReviewRequest?: ExternalReviewRequest | null;
  onPlayPositionVsBot?: (params: {
    fen: string;
    labelVi: string;
    playerColor: 'w' | 'b';
  }) => void;
}

const DEFAULT_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const QUALITY_STATS_ROWS: Array<{
  key: MoveQuality;
  labelVi: string;
  alwaysShow: boolean;
}> = [
  { key: 'brilliant', labelVi: 'Thiên tài', alwaysShow: true },
  { key: 'great', labelVi: 'Tuyệt vời', alwaysShow: true },
  { key: 'best', labelVi: 'Tốt nhất', alwaysShow: true },
  { key: 'excellent', labelVi: 'Xuất sắc', alwaysShow: true },
  { key: 'good', labelVi: 'Tốt', alwaysShow: true },
  { key: 'book', labelVi: 'Sách', alwaysShow: true },
  { key: 'tricky', labelVi: 'Hiểm hóc', alwaysShow: false },
  { key: 'inaccuracy', labelVi: 'Không chính xác', alwaysShow: true },
  { key: 'mistake', labelVi: 'Sai lầm', alwaysShow: true },
  { key: 'miss', labelVi: 'Bỏ lỡ', alwaysShow: true },
  { key: 'blunder', labelVi: 'Sai lầm nghiêm trọng', alwaysShow: true },
];

const MOVE_VERDICT_PHRASE_VI: Record<MoveQuality, string> = {
  brilliant: 'là nước thiên tài!!',
  great: 'là nước tuyệt vời!',
  tricky: 'là nước hiểm hóc!?',
  best: 'là nước tốt nhất',
  excellent: 'là nước xuất sắc',
  book: 'là nước sách khai cuộc',
  good: 'là nước tốt',
  inaccuracy: 'chưa thật tối ưu',
  mistake: 'là một sai lầm',
  miss: 'đã bỏ lỡ cơ hội',
  blunder: 'là sai lầm nghiêm trọng',
};

function formatEvalPillText(evalCp: number, mateIn?: number | null): string {
  if (mateIn !== null && mateIn !== undefined && mateIn !== 0) {
    return `${mateIn > 0 ? '+' : '-'}M${Math.abs(mateIn)}`;
  }
  if (Math.abs(evalCp) >= 50000) {
    const mateSteps = Math.max(1, Math.round((90000 - Math.min(89900, Math.abs(evalCp))) / 100));
    return `${evalCp >= 0 ? '+' : '-'}M${mateSteps}`;
  }
  const pawns = evalCp / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(2)}`;
}

function readSavedChessUsername(): string | null {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.LAST_CHESS_USERNAME);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

function persistSavedChessUsername(handle?: string | null): void {
  if (!handle) return;
  const clean = handle.replace(/^@+/, '').trim();
  if (clean.length < 2) return;
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_CHESS_USERNAME, clean);
  } catch {
    // Ignore storage quota errors
  }
}

function extractQueryUsernameFromUrl(rawInput: string): string | null {
  const match = /[?&]username=([a-zA-Z0-9_-]{2,30})/i.exec(rawInput);
  return match ? match[1] : null;
}

function extractPgnHeaderValue(pgn: string, tag: 'White' | 'Black'): string | null {
  const re = new RegExp(`\\[${tag}\\s+"([^"]*)"\\]`, 'i');
  const match = re.exec(pgn);
  return match ? match[1] : null;
}

function stripInlineRatingSuffix(name: string, hasExplicitElo: boolean): string {
  if (!hasExplicitElo) return name;
  const stripped = name.replace(/\s*\(\d{3,4}\)\s*$/, '').trim();
  return stripped || name;
}

function formatHistoryTimeClassVi(tc?: string): string {
  const lower = (tc || '').toLowerCase();
  if (lower === 'bullet' || lower === 'ultrabullet') return 'Siêu chớp';
  if (lower === 'blitz') return 'Cờ chớp';
  if (lower === 'rapid') return 'Cờ nhanh';
  if (lower === 'daily' || lower === 'correspondence') return 'Cờ ngày';
  if (lower === 'classical') return 'Cờ tiêu chuẩn';
  return tc || 'Trực tuyến';
}

function formatEpochDateVi(epochSec?: number): string {
  if (!epochSec) return 'Gần đây';
  const d = new Date(epochSec * 1000);
  if (Number.isNaN(d.getTime())) return 'Gần đây';
  return `${d.getDate()} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

function resolveReviewMoveSound(mv: AnalyzedMove): SoundKind {
  if (mv.quality === 'brilliant') return 'success';
  if (mv.san.includes('#') || mv.san.includes('+')) return 'check';
  if (mv.san.includes('=')) return 'promote';
  if (mv.san.startsWith('O-O')) return 'castle';
  if (mv.san.includes('x')) return 'capture';
  return 'move';
}

export const GameDoctorView: React.FC<GameDoctorViewProps> = ({
  externalReviewRequest,
  onPlayPositionVsBot,
}) => {
  const {
    user,
    recordCompletedMatch,
    completeMistakeClinic,
    voiceGender,
    voiceRate,
    voiceVolume,
    voiceMuted,
  } = useApp();
  const coachIsSpeaking = useIsSpeaking();

  // 3-input state: 1. Username History · 2. Game Link · 3. Raw PGN (kept empty on mount so no personal handle is pre-shown)
  const [historyUsername, setHistoryUsername] = useState('');
  const [historyPlatform, setHistoryPlatform] = useState<ExternalChessPlatform>('chesscom');
  const [historySession, setHistorySession] = useState<UserHistoryPageSession | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyExpanded, setHistoryExpanded] = useState(true);
  const [selectedHistoryGameId, setSelectedHistoryGameId] = useState<string | null>(null);

  const [gameLinkInput, setGameLinkInput] = useState('');
  const [pgnInput, setPgnInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'success'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<GameReviewReport | null>(null);
  const [playerSide, setPlayerSide] = useState<'w' | 'b'>('w');
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [selectedPlyIndex, setSelectedPlyIndex] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [practiceRetryFen, setPracticeRetryFen] = useState<string | null>(null);
  const [retryFeedback, setRetryFeedback] = useState<string | null>(null);
  const [retrySolved, setRetrySolved] = useState<boolean>(false);
  const [clinicActive, setClinicActive] = useState<boolean>(false);
  const [clinicCursor, setClinicCursor] = useState<number>(0);
  const [clinicHintLevel, setClinicHintLevel] = useState<0 | 1 | 2>(0);
  const [clinicShowRefutation, setClinicShowRefutation] = useState<boolean>(false);
  const [clinicCompleted, setClinicCompleted] = useState<boolean>(false);
  const [hoveredGraphIdx, setHoveredGraphIdx] = useState<number | null>(null);
  const [copiedTag, setCopiedTag] = useState<'fen' | 'pgn' | null>(null);
  const [showExplainCard, setShowExplainCard] = useState<boolean>(false);
  const [showBestPreview, setShowBestPreview] = useState<boolean>(false);
  const [sandboxMode, setSandboxMode] = useState<boolean>(false);
  const [sandboxNodes, setSandboxNodes] = useState<SandboxVariationNode[]>([]);
  const [sandboxCursor, setSandboxCursor] = useState<number>(-1);
  const [sandboxAnchorPlyIndex, setSandboxAnchorPlyIndex] = useState<number | null>(null);
  const [sandboxIsReplacement, setSandboxIsReplacement] = useState<boolean>(false);
  const [sandboxIdleEvalWhiteCp, setSandboxIdleEvalWhiteCp] = useState<number | null>(null);
  const [sandboxIdleMateWhite, setSandboxIdleMateWhite] = useState<number | null>(null);
  const [sandboxIdleBestMoveUci, setSandboxIdleBestMoveUci] = useState<string | null>(null);
  const [sandboxIdleBestMoveSan, setSandboxIdleBestMoveSan] = useState<string | null>(null);
  const [sandboxAnalyzing, setSandboxAnalyzing] = useState<boolean>(false);
  const [isBoardVisibleMobile, setIsBoardVisibleMobile] = useState<boolean>(true);
  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  );
  const [importExpanded, setImportExpanded] = useState(true);
  const analysisRunIdRef = useRef(0);
  const sandboxEvalReqIdRef = useRef(0);
  const sandboxNodeSeqRef = useRef(0);
  const boardSectionRef = useRef<HTMLDivElement | null>(null);
  const handledExternalReqIdRef = useRef<number | null>(null);
  const lastSavedReviewKeyRef = useRef<string | null>(null);
  const moveBtnRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const moveListContainerRef = useRef<HTMLDivElement | null>(null);
  const lowerStackRef = useRef<HTMLDivElement | null>(null);
  const manualSpeakTimerRef = useRef<number | null>(null);

  const activeSandboxNode =
    sandboxCursor >= 0 && sandboxCursor < sandboxNodes.length
      ? sandboxNodes[sandboxCursor]
      : null;
  const sandboxFen = activeSandboxNode ? activeSandboxNode.fenAfter : null;
  const sandboxLastUci = activeSandboxNode ? activeSandboxNode.uci : null;
  const sandboxMovesSan = useMemo(() => sandboxNodes.map((n) => n.san), [sandboxNodes]);
  const sandboxEvalWhiteCp = activeSandboxNode
    ? activeSandboxNode.evalWhiteCp
    : sandboxIdleEvalWhiteCp;
  const sandboxMateWhite = activeSandboxNode
    ? activeSandboxNode.mateWhite
    : sandboxIdleMateWhite;
  const sandboxBestMoveUci = activeSandboxNode
    ? activeSandboxNode.bestReplyUci
    : sandboxIdleBestMoveUci;
  const sandboxBestMoveSan = activeSandboxNode
    ? activeSandboxNode.bestReplySan
    : sandboxIdleBestMoveSan;

  const clearPendingManualSpeech = useCallback(() => {
    if (manualSpeakTimerRef.current !== null) {
      window.clearTimeout(manualSpeakTimerRef.current);
      manualSpeakTimerRef.current = null;
    }
  }, []);

  const resetSandboxVariation = useCallback(() => {
    sandboxEvalReqIdRef.current += 1;
    setSandboxMode(false);
    setSandboxNodes([]);
    setSandboxCursor(-1);
    setSandboxAnchorPlyIndex(null);
    setSandboxIsReplacement(false);
    setSandboxIdleEvalWhiteCp(null);
    setSandboxIdleMateWhite(null);
    setSandboxIdleBestMoveUci(null);
    setSandboxIdleBestMoveSan(null);
    setSandboxAnalyzing(false);
  }, []);

  const undoSandboxMove = useCallback(() => {
    if (sandboxNodes.length <= 1 || sandboxCursor <= 0) {
      resetSandboxVariation();
      playMoveSound('move');
      return;
    }
    setSandboxCursor((prev) => Math.max(0, prev - 1));
    playMoveSound('move');
  }, [resetSandboxVariation, sandboxCursor, sandboxNodes.length]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopLg(e.matches);
    setIsDesktopLg(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  useEffect(
    () => () => {
      if (manualSpeakTimerRef.current !== null) {
        window.clearTimeout(manualSpeakTimerRef.current);
        manualSpeakTimerRef.current = null;
      }
      stopSpeech();
    },
    [],
  );

  const getKnownUserCandidates = useCallback(
    (extraHandle?: string | null): string[] => {
      const savedChessUser = readSavedChessUsername();
      return [extraHandle, savedChessUser, user?.displayName].filter((x): x is string =>
        Boolean(x && x.trim().length > 0),
      );
    },
    [user?.displayName],
  );

  const applyPlayerPerspective = useCallback((nextSide: 'w' | 'b') => {
    setPlayerSide(nextSide);
    setBoardOrientation(nextSide === 'b' ? 'black' : 'white');
  }, []);

  const speakMove = useCallback(
    (text?: string, queueIfSpeaking = false) => {
      if (!text || voiceMuted || voiceVolume <= 0.001) return;
      speakVietnamese(text, {
        gender: voiceGender,
        rate: voiceRate,
        volume: voiceVolume,
        muted: voiceMuted,
        queueIfSpeaking,
      });
    },
    [voiceGender, voiceMuted, voiceRate, voiceVolume],
  );

  const shouldAutoPlaySpeakMove = (mv?: AnalyzedMove | null): boolean => {
    if (!mv) return false;
    return (
      mv.quality === 'brilliant' ||
      mv.quality === 'great' ||
      mv.quality === 'tricky' ||
      mv.quality === 'inaccuracy' ||
      mv.quality === 'mistake' ||
      mv.quality === 'miss' ||
      mv.quality === 'blunder' ||
      mv.motif === 'checkmate'
    );
  };

  const selectPly = useCallback(
    (
      idx: number,
      rep: GameReviewReport | null = report,
      options?: { fromAutoPlay?: boolean; manual?: boolean; sideOverride?: 'w' | 'b' },
    ) => {
      const fromAuto = Boolean(options?.fromAutoPlay);
      const isManual = options?.manual ?? !fromAuto;
      clearPendingManualSpeech();
      if (!fromAuto) {
        setIsAutoPlaying(false);
      }
      setPracticeRetryFen(null);
      setRetryFeedback(null);
      setRetrySolved(false);
      setClinicHintLevel(0);
      setClinicShowRefutation(false);
      setShowExplainCard(false);
      setShowBestPreview(false);
      resetSandboxVariation();

      if (!rep || rep.moves.length === 0) {
        stopSpeech();
        setSelectedPlyIndex(-1);
        return;
      }

      const clampedIdx = Math.max(-1, Math.min(rep.moves.length - 1, idx));
      setSelectedPlyIndex(clampedIdx);

      if (clampedIdx < 0) {
        stopSpeech();
        playMoveSound('move');
        return;
      }

      const mv = rep.moves[clampedIdx];
      if (mv) {
        playMoveSound(resolveReviewMoveSound(mv));
        const effectiveSide = options?.sideOverride ?? playerSide;
        const speech = resolvePerspectiveCoachSpeech(
          mv,
          effectiveSide,
          rep.whiteName,
          rep.blackName,
        );

        const upcomingTexts: string[] = [];
        for (let step = 1; step <= 2; step += 1) {
          const nextMv = rep.moves[clampedIdx + step];
          if (nextMv) {
            upcomingTexts.push(
              resolvePerspectiveCoachSpeech(nextMv, effectiveSide, rep.whiteName, rep.blackName),
            );
          }
        }

        if (isManual) {
          // Immediately halt previous utterance at 0ms, then debounce TTS + prefetch by 180ms
          // so rapid '>' scrubbing never floods /api/tts with intermediate moves.
          stopSpeech();
          manualSpeakTimerRef.current = window.setTimeout(() => {
            manualSpeakTimerRef.current = null;
            if (upcomingTexts.length > 0) {
              prefetchVietnameseTts(upcomingTexts, {
                gender: voiceGender,
                rate: voiceRate,
                muted: voiceMuted,
              });
            }
            if (speech) {
              speakMove(speech, false);
            }
          }, 180);
        } else {
          if (upcomingTexts.length > 0) {
            prefetchVietnameseTts(upcomingTexts, {
              gender: voiceGender,
              rate: voiceRate,
              muted: voiceMuted,
            });
          }
          if (shouldAutoPlaySpeakMove(mv)) {
            speakMove(speech, false);
          }
        }
      }
    },
    [
      clearPendingManualSpeech,
      playerSide,
      report,
      resetSandboxVariation,
      speakMove,
      voiceGender,
      voiceMuted,
      voiceRate,
    ],
  );

  const toggleAutoPlay = useCallback(() => {
    if (!report || report.moves.length === 0) return;
    clearPendingManualSpeech();
    if (isAutoPlaying) {
      setIsAutoPlaying(false);
      stopSpeech();
      return;
    }
    setPracticeRetryFen(null);
    setRetryFeedback(null);
    resetSandboxVariation();
    if (selectedPlyIndex >= report.moves.length - 1) {
      selectPly(0, report, { fromAutoPlay: true });
    }
    setIsAutoPlaying(true);
  }, [
    clearPendingManualSpeech,
    isAutoPlaying,
    report,
    resetSandboxVariation,
    selectPly,
    selectedPlyIndex,
  ]);

  // Auto-Play stepping interval: waits for active Coach speech to finish before stepping to next move
  useEffect(() => {
    if (!isAutoPlaying || status !== 'success' || !report || report.moves.length === 0) {
      return;
    }
    if (selectedPlyIndex >= report.moves.length - 1) {
      setIsAutoPlaying(false);
      return;
    }
    if (coachIsSpeaking) {
      return;
    }
    const curMv = selectedPlyIndex >= 0 ? report.moves[selectedPlyIndex] : null;
    const delayMs = curMv && shouldAutoPlaySpeakMove(curMv) ? 450 : 1250;
    const timer = window.setTimeout(() => {
      const nextIdx = selectedPlyIndex + 1;
      selectPly(nextIdx, report, { fromAutoPlay: true });
      if (nextIdx >= report.moves.length - 1) {
        setIsAutoPlaying(false);
      }
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [coachIsSpeaking, isAutoPlaying, report, selectPly, selectedPlyIndex, status]);

  // Auto-scroll active move button ONLY inside moveListContainerRef on desktop or inside capped container (NEVER scroll window!)
  useEffect(() => {
    const container = moveListContainerRef.current;
    if (selectedPlyIndex < 0) {
      if (container) container.scrollTop = 0;
      return;
    }
    const btn = moveBtnRefs.current[selectedPlyIndex];
    if (!btn) return;
    if (container && container.scrollHeight > container.clientHeight) {
      const containerRect = container.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const btnTopInContainer = btnRect.top - containerRect.top + container.scrollTop;
      container.scrollTop = Math.max(
        0,
        btnTopInContainer - container.clientHeight / 2 + btn.offsetHeight / 2,
      );
    } else if (
      isDesktopLg &&
      lowerStackRef.current &&
      lowerStackRef.current.scrollHeight > lowerStackRef.current.clientHeight
    ) {
      const outer = lowerStackRef.current;
      const outerRect = outer.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const btnTopInOuter = btnRect.top - outerRect.top + outer.scrollTop;
      outer.scrollTop = Math.max(
        0,
        btnTopInOuter - outer.clientHeight / 2 + btn.offsetHeight / 2,
      );
    }
  }, [isDesktopLg, selectedPlyIndex]);

  // Observe whether the chessboard is currently visible on mobile viewports so a sticky bottom transport bar appears when scrolled down
  useEffect(() => {
    if (isDesktopLg || status !== 'success' || !report) {
      setIsBoardVisibleMobile(true);
      return;
    }
    const target = boardSectionRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsBoardVisibleMobile(entry.isIntersecting);
        }
      },
      { threshold: 0.28 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [isDesktopLg, report, status]);

  const detectRawPgnPerspective = useCallback(
    (pgnText: string): 'w' | 'b' => {
      const wHeader = extractPgnHeaderValue(pgnText, 'White');
      const bHeader = extractPgnHeaderValue(pgnText, 'Black');
      return matchKnownPlayerSide(wHeader, bHeader, getKnownUserCandidates()) ?? 'w';
    },
    [getKnownUserCandidates],
  );

  const runAnalysis = async (
    pgnText: string,
    perspectiveSide?: 'w' | 'b',
    lockPerspective = false,
    skipHistorySave = false,
  ) => {
    analysisRunIdRef.current += 1;
    const runId = analysisRunIdRef.current;

    const initialSide: 'w' | 'b' = perspectiveSide ?? detectRawPgnPerspective(pgnText);
    clearPendingManualSpeech();
    stopSpeech();
    setIsAutoPlaying(false);
    resetSandboxVariation();
    applyPlayerPerspective(initialSide);
    setStatus('loading');
    setErrorMsg(null);
    setPracticeRetryFen(null);
    setRetryFeedback(null);
    setProgress({ done: 0, total: 0 });

    try {
      const res = await analyzeGamePgnOffThread(pgnText, {
        perspectiveSide: initialSide,
        onProgress: (done, total) => {
          if (analysisRunIdRef.current === runId) {
            setProgress({ done, total });
          }
        },
      });
      if (analysisRunIdRef.current !== runId) return;

      const matchedFromHeaders = matchKnownPlayerSide(
        res.whiteName,
        res.blackName,
        getKnownUserCandidates(),
      );
      const resolvedSide: 'w' | 'b' = lockPerspective
        ? initialSide
        : (matchedFromHeaders ?? perspectiveSide ?? res.perspectiveSide ?? initialSide);

      moveBtnRefs.current = {};
      setClinicActive(false);
      setClinicCompleted(false);
      setPracticeRetryFen(null);
      setRetrySolved(false);
      resetSandboxVariation();
      setReport(res);
      applyPlayerPerspective(resolvedSide);
      const startIdx = res.moves.length > 0 ? 0 : -1;
      setSelectedPlyIndex(startIdx);
      setIsAutoPlaying(false);
      setStatus('success');
      setImportExpanded(false);

      if (!skipHistorySave && res.moves.length > 0 && pgnText.trim().length > 0) {
        const trimmedPgn = pgnText.trim();
        const dedupeKey = `${resolvedSide}:${trimmedPgn}`;
        if (lastSavedReviewKeyRef.current !== dedupeKey) {
          lastSavedReviewKeyRef.current = dedupeKey;
          const trimmedResult = (res.result || '*').trim();
          const outcome: 'win' | 'loss' | 'draw' =
            trimmedResult === '1-0'
              ? resolvedSide === 'w'
                ? 'win'
                : 'loss'
              : trimmedResult === '0-1'
                ? resolvedSide === 'b'
                  ? 'win'
                  : 'loss'
                : 'draw';
          const playerAccuracy = Math.round(
            resolvedSide === 'w' ? res.whiteAccuracy : res.blackAccuracy,
          );
          void recordCompletedMatch({
            mode: 'review',
            timeLabel: 'Phân tích',
            whiteName: res.whiteName || 'Quân Trắng',
            blackName: res.blackName || 'Quân Đen',
            whiteElo: res.whiteElo ?? res.whiteEstimatedElo,
            blackElo: res.blackElo ?? res.blackEstimatedElo,
            playerSide: resolvedSide,
            result: trimmedResult,
            outcome,
            accuracy: playerAccuracy,
            movesCount: Math.max(1, Math.ceil(res.moves.length / 2)),
            pgn: trimmedPgn,
          });
        }
      }

      // Pre-warm first 5 move speeches and speak the opening move immediately
      const firstBatch = res.moves
        .slice(0, 5)
        .map((m) => resolvePerspectiveCoachSpeech(m, resolvedSide, res.whiteName, res.blackName));
      prefetchVietnameseTts(firstBatch, {
        gender: voiceGender,
        rate: voiceRate,
        muted: voiceMuted,
      });

      const startMove = startIdx >= 0 ? res.moves[startIdx] : null;
      if (startMove) {
        speakMove(
          resolvePerspectiveCoachSpeech(startMove, resolvedSide, res.whiteName, res.blackName),
          false,
        );
      }
    } catch (err) {
      if (analysisRunIdRef.current !== runId) return;
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Không thể phân tích ván đấu.');
    }
  };

  useEffect(() => {
    if (
      !externalReviewRequest ||
      !externalReviewRequest.pgn ||
      handledExternalReqIdRef.current === externalReviewRequest.requestId
    ) {
      return;
    }
    handledExternalReqIdRef.current = externalReviewRequest.requestId;
    const targetSide = externalReviewRequest.playerSide ?? 'w';
    setSelectedHistoryGameId(null);
    setPgnInput(externalReviewRequest.pgn);
    applyPlayerPerspective(targetSide);
    void runAnalysis(externalReviewRequest.pgn, targetSide, true, true);
  }, [externalReviewRequest?.requestId]);

  // Column 1: Fetch lightweight paginated surface history (5 games initially, ZERO Stockfish analysis!)
  const handleSearchUserHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (historyLoading) return;
    const raw = historyUsername.trim();
    if (!raw) {
      setHistoryError('Vui lòng nhập Username để xem lịch sử ván đấu.');
      return;
    }
    setHistoryLoading(true);
    setHistoryError(null);
    setErrorMsg(null);
    try {
      const session = await fetchUserHistoryFirstPage(raw, historyPlatform, 5);
      persistSavedChessUsername(session.username);
      setHistoryPlatform(session.platform);
      setHistorySession(session);
      setHistoryExpanded(true);
    } catch (err) {
      setHistoryError(
        err instanceof Error ? err.message : 'Không thể tải danh sách lịch sử ván đấu.',
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleLoadMoreHistory = async () => {
    if (!historySession || !historySession.hasMore || historyLoadingMore) return;
    setHistoryLoadingMore(true);
    setHistoryError(null);
    try {
      const nextSession = await fetchUserHistoryNextPage(historySession, 5);
      setHistorySession(nextSession);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Không thể tải thêm ván đấu cũ hơn.');
    } finally {
      setHistoryLoadingMore(false);
    }
  };

  const handleAnalyzeHistoryItem = (item: UserHistoryGameItem) => {
    const nextSide =
      item.perspectiveSide ??
      matchKnownPlayerSide(
        item.whiteUsername,
        item.blackUsername,
        getKnownUserCandidates(historySession?.username),
      ) ??
      'w';
    setSelectedHistoryGameId(item.id);
    setHistoryExpanded(false);
    setPgnInput(item.pgn);
    applyPlayerPerspective(nextSide);
    void runAnalysis(item.pgn, nextSide, true);
  };

  // Column 2: Import & immediately analyze a single game share URL
  const handleImportGameLink = async (e: React.FormEvent) => {
    e.preventDefault();
    analysisRunIdRef.current += 1;
    const importToken = analysisRunIdRef.current;

    clearPendingManualSpeech();
    stopSpeech();
    setIsAutoPlaying(false);
    resetSandboxVariation();
    setStatus('loading');
    setErrorMsg(null);
    setProgress({ done: 0, total: 0 });

    const urlQueryUser = extractQueryUsernameFromUrl(gameLinkInput);
    if (urlQueryUser) {
      persistSavedChessUsername(urlQueryUser);
    }

    try {
      const knownCandidates = getKnownUserCandidates(urlQueryUser);
      const res = await importSingleChessGameLink(gameLinkInput, {
        knownUsernames: knownCandidates,
      });
      if (analysisRunIdRef.current !== importToken) return;

      const confirmedHandle = res.matchedPlayerUsername || res.username || urlQueryUser;
      if (confirmedHandle) {
        persistSavedChessUsername(confirmedHandle);
      }

      const firstGame = res.games[0];
      const matchedFirstGameSide = firstGame
        ? matchKnownPlayerSide(
            firstGame.whiteUsername,
            firstGame.blackUsername,
            getKnownUserCandidates(confirmedHandle),
          )
        : null;

      const hasDefiniteSide = Boolean(confirmedHandle || matchedFirstGameSide);
      const effectiveSide: 'w' | 'b' = confirmedHandle
        ? res.perspectiveSide
        : (matchedFirstGameSide ?? res.perspectiveSide);

      setSelectedHistoryGameId(null);
      applyPlayerPerspective(effectiveSide);

      if (res.pgn) {
        setPgnInput(res.pgn);
        await runAnalysis(res.pgn, effectiveSide, hasDefiniteSide);
      } else {
        setStatus('idle');
      }
    } catch (err) {
      if (analysisRunIdRef.current !== importToken) return;
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Không thể tải dữ liệu ván đấu từ link.');
    }
  };

  const handleStepPrev = useCallback(() => {
    if (!report) return;
    if (sandboxNodes.length > 0 && sandboxCursor >= 0) {
      if (sandboxCursor > 0) {
        clearPendingManualSpeech();
        setIsAutoPlaying(false);
        stopSpeech();
        setSandboxCursor(sandboxCursor - 1);
        playMoveSound('move');
        return;
      }
      resetSandboxVariation();
      playMoveSound('move');
      return;
    }
    if (selectedPlyIndex > -1) {
      selectPly(selectedPlyIndex - 1, report, { manual: true });
    }
  }, [
    clearPendingManualSpeech,
    report,
    resetSandboxVariation,
    sandboxCursor,
    sandboxNodes.length,
    selectPly,
    selectedPlyIndex,
  ]);

  const handleStepNext = useCallback(() => {
    if (!report) return;
    if (sandboxNodes.length > 0 && sandboxCursor >= 0 && sandboxCursor < sandboxNodes.length - 1) {
      clearPendingManualSpeech();
      setIsAutoPlaying(false);
      stopSpeech();
      setSandboxCursor(sandboxCursor + 1);
      playMoveSound('move');
      return;
    }
    if (selectedPlyIndex < report.moves.length - 1) {
      selectPly(selectedPlyIndex + 1, report, { manual: true });
    }
  }, [
    clearPendingManualSpeech,
    report,
    sandboxCursor,
    sandboxNodes.length,
    selectPly,
    selectedPlyIndex,
  ]);

  const canStepPrev = Boolean(
    (sandboxNodes.length > 0 && sandboxCursor >= 0) || selectedPlyIndex > -1,
  );
  const canStepNext = Boolean(
    (sandboxNodes.length > 0 && sandboxCursor < sandboxNodes.length - 1) ||
      (report && selectedPlyIndex < report.moves.length - 1),
  );

  // Keyboard Transport Shortcuts: Home, ArrowLeft, Space (Auto-Play), ArrowRight, End
  useEffect(() => {
    if (status !== 'success' || !report || report.moves.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Home') {
        e.preventDefault();
        if (selectedPlyIndex > -1 || sandboxNodes.length > 0) {
          selectPly(-1, report, { manual: true });
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepNext();
      } else if (e.key === 'End') {
        e.preventDefault();
        if (selectedPlyIndex < report.moves.length - 1 || sandboxNodes.length > 0) {
          selectPly(report.moves.length - 1, report, { manual: true });
        }
      } else if (e.key === ' ' || e.code === 'Space') {
        if (target && target.closest('button, a, input, textarea, select, [role="button"]')) {
          return;
        }
        e.preventDefault();
        toggleAutoPlay();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleStepNext,
    handleStepPrev,
    report,
    sandboxNodes.length,
    selectPly,
    selectedPlyIndex,
    status,
    toggleAutoPlay,
  ]);

  const activeMove =
    report && selectedPlyIndex >= 0 ? (report.moves[selectedPlyIndex] ?? null) : null;

  const initialBoardFen =
    report?.initialFen ?? report?.moves[0]?.fenBefore ?? DEFAULT_START_FEN;
  const initialEvalCp = report?.initialEvalCp ?? report?.moves[0]?.evalBeforeCp ?? 0;

  const displayFen =
    practiceRetryFen ??
    sandboxFen ??
    (showBestPreview && activeMove
      ? activeMove.fenBefore
      : activeMove
        ? activeMove.fenAfter
        : initialBoardFen);
  const displayEvalCp =
    sandboxFen !== null && sandboxEvalWhiteCp !== null
      ? sandboxEvalWhiteCp
      : showBestPreview && activeMove
        ? activeMove.evalBeforeCp
        : activeMove
          ? activeMove.evalAfterCp
          : initialEvalCp;

  const activeVisualAnnotations = useMemo(() => {
    if (!activeMove) return null;
    if (activeMove.coachArrows && activeMove.explainSpeechVi) {
      return {
        arrows: activeMove.coachArrows,
        explainSpeechVi: activeMove.explainSpeechVi,
      };
    }
    return extractMoveVisualAnnotations({
      fenBefore: activeMove.fenBefore,
      uci: activeMove.uci,
      fenAfter: activeMove.fenAfter,
      quality: activeMove.quality,
      bestMoveUci: activeMove.bestMoveUci,
      bestMoveSan: activeMove.bestMoveSan,
      punishmentUci: activeMove.punishmentUci,
      sacrificedSquare: activeMove.sacrificedSquare,
    });
  }, [activeMove]);

  // Async Stockfish 19 live evaluation when user explicitly toggles idle `sandboxMode` before making a trial move
  useEffect(() => {
    if (!sandboxMode || activeSandboxNode !== null) return;
    if (!displayFen) return;

    const reqId = ++sandboxEvalReqIdRef.current;
    setSandboxAnalyzing(true);

    evaluatePositionsWithStockfish([displayFen], {
      depth: 12,
      maxNodes: 30000,
      multiPv: 1,
      resetHash: false,
      lane: 'analysis',
    })
      .then((evals) => {
        if (sandboxEvalReqIdRef.current !== reqId) return;
        const pos = evals?.[0];
        if (!pos) return;
        setSandboxIdleEvalWhiteCp(pos.pv1.scoreWhiteCp);
        setSandboxIdleMateWhite(pos.pv1.mateWhite);
        const bestUci = pos.pv1.uci || null;
        setSandboxIdleBestMoveUci(bestUci);
        if (bestUci) {
          try {
            const sim = new Chess(displayFen);
            const mv = applyUciMove(sim, bestUci);
            setSandboxIdleBestMoveSan(mv ? mv.san : bestUci);
          } catch {
            setSandboxIdleBestMoveSan(bestUci);
          }
        } else {
          setSandboxIdleBestMoveSan(null);
        }
      })
      .catch(() => {
        // Keep immediate balanced fallback eval if Stockfish worker is busy
      })
      .finally(() => {
        if (sandboxEvalReqIdRef.current === reqId) {
          setSandboxAnalyzing(false);
        }
      });
  }, [activeSandboxNode, displayFen, sandboxMode]);

  const activeBoardArrows = useMemo<BoardArrowAnnotation[]>(() => {
    if (sandboxFen !== null || sandboxMode) {
      if (!sandboxBestMoveUci) return [];
      const parsedSandboxBest = parseUciMove(sandboxBestMoveUci);
      if (!parsedSandboxBest) return [];
      return [
        {
          from: parsedSandboxBest.from,
          to: parsedSandboxBest.to,
          color: 'teal',
          isKnightL: isKnightJumpGeometry(parsedSandboxBest.from, parsedSandboxBest.to),
          opacity: 0.88,
        },
      ];
    }
    if (!activeMove) return [];
    if (practiceRetryFen) {
      const clinicArrows: BoardArrowAnnotation[] = [];
      if (clinicHintLevel >= 2 && activeMove.bestMoveUci) {
        const parsedBest = parseUciMove(activeMove.bestMoveUci);
        if (parsedBest) {
          clinicArrows.push({
            from: parsedBest.from,
            to: parsedBest.to,
            color: 'green',
            isKnightL: isKnightJumpGeometry(parsedBest.from, parsedBest.to),
            opacity: 0.9,
          });
        }
      }
      if (clinicShowRefutation) {
        const parsedBad = parseUciMove(activeMove.uci);
        if (parsedBad) {
          clinicArrows.push({
            from: parsedBad.from,
            to: parsedBad.to,
            color: 'orange',
            isKnightL: isKnightJumpGeometry(parsedBad.from, parsedBad.to),
            opacity: 0.75,
          });
        }
        if (activeMove.punishmentUci) {
          const parsedPunish = parseUciMove(activeMove.punishmentUci);
          if (parsedPunish) {
            clinicArrows.push({
              from: parsedPunish.from,
              to: parsedPunish.to,
              color: 'red',
              isKnightL: isKnightJumpGeometry(parsedPunish.from, parsedPunish.to),
              opacity: 0.9,
            });
          }
        }
      }
      return clinicArrows;
    }
    if (showBestPreview && activeMove.bestMoveUci) {
      const parsedBest = parseUciMove(activeMove.bestMoveUci);
      if (!parsedBest) return [];
      const previewArrows: BoardArrowAnnotation[] = [
        {
          from: parsedBest.from,
          to: parsedBest.to,
          color: 'green',
          isKnightL: isKnightJumpGeometry(parsedBest.from, parsedBest.to),
          opacity: 0.88,
        },
      ];
      try {
        const sim = new Chess(activeMove.fenBefore);
        if (applyUciMove(sim, activeMove.bestMoveUci)) {
          const follow = extractMoveVisualAnnotations({
            fenBefore: activeMove.fenBefore,
            uci: activeMove.bestMoveUci,
            fenAfter: sim.fen(),
            quality: 'best',
          });
          for (const fa of follow.arrows.slice(0, 2)) {
            if (!(fa.from === parsedBest.from && fa.to === parsedBest.to)) {
              previewArrows.push(fa);
            }
          }
        }
      } catch {
        // Ignore simulation fallback errors
      }
      return previewArrows;
    }
    return activeVisualAnnotations?.arrows ?? [];
  }, [
    activeMove,
    activeVisualAnnotations,
    clinicHintLevel,
    clinicShowRefutation,
    practiceRetryFen,
    sandboxBestMoveUci,
    sandboxFen,
    sandboxMode,
    showBestPreview,
  ]);

  const coachMoveHeader = useMemo<CoachMoveBubbleHeader | null>(() => {
    if (activeSandboxNode) {
      const q = activeSandboxNode.quality ?? 'good';
      const evalCp = activeSandboxNode.evalWhiteCp;
      return {
        quality: q,
        san: activeSandboxNode.san,
        side: activeSandboxNode.side,
        verdictVi: activeSandboxNode.quality
          ? `${MOVE_VERDICT_PHRASE_VI[q]} (Nhánh thử)`
          : sandboxAnalyzing
            ? 'Stockfish 19 đang chấm...'
            : 'Nhánh thử',
        evalText: formatEvalPillText(evalCp, activeSandboxNode.mateWhite),
        evalAdvantage: evalCp < 0 ? 'b' : 'w',
      };
    }
    if (!activeMove) return null;
    return {
      quality: activeMove.quality,
      san: activeMove.san,
      side: activeMove.side,
      verdictVi: MOVE_VERDICT_PHRASE_VI[activeMove.quality],
      evalText: formatEvalPillText(activeMove.evalAfterCp, activeMove.mateIn),
      evalAdvantage: activeMove.evalAfterCp < 0 ? 'b' : 'w',
    };
  }, [activeMove, activeSandboxNode, sandboxAnalyzing]);

  const activeBoardBadge = useMemo<BoardMoveQualityBadge | null>(() => {
    if (activeSandboxNode) {
      if (!activeSandboxNode.quality || activeSandboxNode.uci.length < 4) return null;
      const square = activeSandboxNode.uci.slice(2, 4);
      const isMateMove = activeSandboxNode.san.includes('#');
      if (isMateMove) {
        try {
          const afterChess = new Chess(activeSandboxNode.fenAfter);
          if (afterChess.isCheckmate()) {
            const winnerColor = activeSandboxNode.side;
            const matedColor = winnerColor === 'w' ? 'b' : 'w';
            return {
              square,
              quality: activeSandboxNode.quality,
              isCheckmate: true,
              winnerKingSquare: getKingSquare(afterChess, winnerColor),
              matedKingSquare: getKingSquare(afterChess, matedColor),
            };
          }
        } catch {
          // Fallback below
        }
      }
      return {
        square,
        quality: activeSandboxNode.quality,
      };
    }
    if (!activeMove || activeMove.uci.length < 4) return null;
    const square = activeMove.uci.slice(2, 4);
    const isMateMove = activeMove.motif === 'checkmate' || activeMove.san.includes('#');
    if (!isMateMove) {
      return {
        square,
        quality: activeMove.quality,
      };
    }
    try {
      const afterChess = new Chess(activeMove.fenAfter);
      if (afterChess.isCheckmate() || activeMove.motif === 'checkmate') {
        const winnerColor = activeMove.side;
        const matedColor = winnerColor === 'w' ? 'b' : 'w';
        return {
          square,
          quality: activeMove.quality,
          isCheckmate: true,
          winnerKingSquare: getKingSquare(afterChess, winnerColor),
          matedKingSquare: getKingSquare(afterChess, matedColor),
        };
      }
    } catch {
      // Fallback to standard destination badge
    }
    return {
      square,
      quality: activeMove.quality,
    };
  }, [activeMove, activeSandboxNode]);

  const boardHighlightedSquares = useMemo(() => {
    if (hoveredSquare) return [hoveredSquare];
    if (sandboxFen !== null || practiceRetryFen || !activeMove) return [];
    const destSquare = activeMove.uci.slice(2, 4);
    return activeMove.highlightSquares.filter((sq) => sq !== destSquare);
  }, [activeMove, hoveredSquare, practiceRetryFen, sandboxFen]);

  const coachSpeechText = useMemo(() => {
    if (!report) return '';
    if (practiceRetryFen && retryFeedback) {
      return retryFeedback;
    }
    if (activeSandboxNode) {
      if (activeSandboxNode.coachTextVi) {
        return activeSandboxNode.coachTextVi;
      }
      return `Đang phân tích nhánh đi thử ${activeSandboxNode.moveNumber}${activeSandboxNode.side === 'w' ? '.' : '...'} ${activeSandboxNode.san} bằng Stockfish 19...`;
    }
    if (sandboxMode) {
      let turnLabel = 'Trắng';
      try {
        turnLabel = new Chess(displayFen).turn() === 'w' ? 'Trắng' : 'Đen';
      } catch {
        // Ignore parse fallback
      }
      return sandboxBestMoveSan
        ? `Chế độ tự đi thử: Tới lượt ${turnLabel} — nước mạnh nhất máy đề xuất là ${sandboxBestMoveSan}. Bạn có thể kéo quân cả 2 bên trực tiếp trên bàn cờ!`
        : 'Bạn có thể kéo hoặc chạm bất kỳ quân cờ nào trên bàn để tự thử nghiệm nhánh biến khác giống Chess.com!';
    }
    if (!activeMove) return report.summaryVi;
    return resolvePerspectiveCoachSpeech(
      activeMove,
      playerSide,
      report.whiteName,
      report.blackName,
    );
  }, [
    activeMove,
    activeSandboxNode,
    displayFen,
    playerSide,
    practiceRetryFen,
    report,
    retryFeedback,
    sandboxBestMoveSan,
    sandboxMode,
  ]);

  const clinicHintPieceSquare = useMemo(() => {
    if (!practiceRetryFen || !activeMove || retrySolved || clinicHintLevel < 1) return null;
    return activeMove.bestMoveUci ? activeMove.bestMoveUci.slice(0, 2) : null;
  }, [activeMove, clinicHintLevel, practiceRetryFen, retrySolved]);

  const clinicMistakeIndices = useMemo(() => {
    if (!report || report.moves.length === 0) return [];
    const own = report.moves
      .map((m, idx) => ({ m, idx }))
      .filter(
        ({ m }) =>
          m.side === playerSide &&
          (m.quality === 'blunder' || m.quality === 'mistake' || m.quality === 'miss') &&
          Boolean(m.bestMoveUci),
      )
      .map(({ idx }) => idx);
    if (own.length > 0) return own;
    return report.moves
      .map((m, idx) => ({ m, idx }))
      .filter(
        ({ m }) =>
          (m.quality === 'blunder' || m.quality === 'mistake' || m.quality === 'miss') &&
          Boolean(m.bestMoveUci),
      )
      .map(({ idx }) => idx);
  }, [playerSide, report]);

  const loadClinicStep = useCallback(
    (cursor: number) => {
      if (!report || clinicMistakeIndices.length === 0) return;
      const clamped = Math.max(0, Math.min(clinicMistakeIndices.length - 1, cursor));
      const targetIdx = clinicMistakeIndices[clamped];
      const mv = report.moves[targetIdx];
      if (!mv) return;
      clearPendingManualSpeech();
      setIsAutoPlaying(false);
      resetSandboxVariation();
      setClinicActive(true);
      setClinicCompleted(false);
      setClinicCursor(clamped);
      setSelectedPlyIndex(targetIdx);
      setPracticeRetryFen(mv.fenBefore);
      setRetrySolved(false);
      setClinicHintLevel(0);
      setClinicShowRefutation(false);
      setShowBestPreview(false);
      setShowExplainCard(false);
      const intro = `Tình huống ${clamped + 1} trên ${clinicMistakeIndices.length}: Trong ván đã đi ${mv.san}, hãy tìm phương án tối ưu hơn!`;
      setRetryFeedback(intro);
      speakMove(intro, false);
    },
    [clearPendingManualSpeech, clinicMistakeIndices, report, resetSandboxVariation, speakMove],
  );

  const exitMistakeClinic = useCallback(() => {
    setClinicActive(false);
    setClinicCompleted(false);
    setPracticeRetryFen(null);
    setRetryFeedback(null);
    setRetrySolved(false);
    setClinicHintLevel(0);
    setClinicShowRefutation(false);
  }, []);

  const handleRetryAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (!practiceRetryFen || !activeMove || retrySolved) return;
    const uci = `${from}${to}${promotion ?? ''}`;
    const chess = new Chess(practiceRetryFen);
    const moved = applyUciMove(chess, uci);
    if (!moved) return;

    if (uci === activeMove.bestMoveUci || `${from}${to}` === activeMove.bestMoveUci) {
      playMoveSound('success');
      setPracticeRetryFen(chess.fen());
      setRetrySolved(true);
      setClinicShowRefutation(false);
      const msg = `Chính xác! ${activeMove.bestMoveSan} là nước đi tối ưu nhất Gia sư đề xuất!`;
      setRetryFeedback(msg);
      speakMove(msg);
    } else {
      playMoveSound('wrong');
      const msg = clinicActive
        ? `Chưa phải nước tối ưu nhất. Bạn có thể bấm nút Gợi ý để xem quân cần đi nhé!`
        : `Chưa phải nước mạnh nhất (${activeMove.bestMoveSan}). Hãy thử tìm lại nhé!`;
      setRetryFeedback(msg);
      speakMove(msg);
    }
  };

  const toggleSandboxExplore = useCallback(() => {
    clearPendingManualSpeech();
    if (sandboxMode || sandboxMovesSan.length > 0) {
      resetSandboxVariation();
      return;
    }
    setIsAutoPlaying(false);
    stopSpeech();
    setPracticeRetryFen(null);
    setRetryFeedback(null);
    setRetrySolved(false);
    setShowBestPreview(false);
    setShowExplainCard(false);
    setSandboxMode(true);
  }, [clearPendingManualSpeech, resetSandboxVariation, sandboxMode, sandboxMovesSan.length]);

  const commitVariationMove = useCallback(
    (
      originFen: string,
      from: Square,
      to: Square,
      promotion?: PieceSymbol,
      options?: { isReplacingActiveMove?: boolean },
    ) => {
      if (status !== 'success' || !report) return;
      try {
        const nextChess = new Chess(originFen);
        const movingSide = nextChess.turn();
        const fullMoveNumber = Number(originFen.trim().split(/\s+/)[5] ?? '1') || 1;
        const movingPiece = nextChess.get(from);
        const isPawnPromo =
          movingPiece?.type === 'p' &&
          ((movingPiece.color === 'w' && to[1] === '8') ||
            (movingPiece.color === 'b' && to[1] === '1'));
        const moved = nextChess.move({
          from,
          to,
          ...(isPawnPromo || promotion ? { promotion: promotion ?? 'q' } : {}),
        });
        if (!moved) return;

        const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;

        // Chess.com mainline detection: if user drags the exact move played in the actual game, advance along the mainline!
        if (options?.isReplacingActiveMove && activeMove && uci === activeMove.uci) {
          selectPly(selectedPlyIndex, report, { manual: true });
          return;
        }
        if (sandboxNodes.length === 0 && !options?.isReplacingActiveMove) {
          const nextMainMove = report.moves[selectedPlyIndex + 1];
          if (nextMainMove && nextMainMove.uci === uci) {
            selectPly(selectedPlyIndex + 1, report, { manual: true });
            return;
          }
        }

        clearPendingManualSpeech();
        setIsAutoPlaying(false);
        stopSpeech();
        setShowBestPreview(false);
        setShowExplainCard(false);

        const nextFen = nextChess.fen();
        const quickEvalCp = evaluatePositionBalancedCp(nextFen);
        const isMateNow = nextChess.isCheckmate();
        const isDrawNow = !isMateNow && nextChess.isGameOver();
        const nodeId = ++sandboxNodeSeqRef.current;

        const newNode: SandboxVariationNode = {
          id: nodeId,
          fenBefore: originFen,
          fenAfter: nextFen,
          uci,
          san: moved.san,
          side: movingSide,
          moveNumber: fullMoveNumber,
          evalWhiteCp: isMateNow ? (movingSide === 'w' ? 29000 : -29000) : isDrawNow ? 0 : quickEvalCp,
          mateWhite: isMateNow ? 0 : null,
          quality: isMateNow ? 'best' : null,
          bestReplyUci: null,
          bestReplySan: null,
          coachTextVi: isMateNow
            ? `Chiếu hết! Nước đi thử ${fullMoveNumber}${movingSide === 'w' ? '.' : '...'} ${moved.san} kết thúc ván cờ hoàn hảo.`
            : isDrawNow
              ? `Nước đi thử ${fullMoveNumber}${movingSide === 'w' ? '.' : '...'} ${moved.san} dẫn tới thế cờ Hòa (0.00).`
              : null,
        };

        const isStartingNewBranch = sandboxNodes.length === 0 || Boolean(options?.isReplacingActiveMove);
        const nextNodes = isStartingNewBranch
          ? [newNode]
          : [...sandboxNodes.slice(0, sandboxCursor + 1), newNode];

        if (isStartingNewBranch) {
          setSandboxAnchorPlyIndex(selectedPlyIndex);
          setSandboxIsReplacement(Boolean(options?.isReplacingActiveMove));
        }
        setSandboxMode(true);
        setSandboxNodes(nextNodes);
        setSandboxCursor(nextNodes.length - 1);

        if (isMateNow || isDrawNow) return;

        // Async Stockfish 19 2-position evaluation to grade the user's trial move AND find the opponent's best reply!
        const reqId = ++sandboxEvalReqIdRef.current;
        setSandboxAnalyzing(true);
        evaluatePositionsWithStockfish([originFen, nextFen], {
          depth: 12,
          maxNodes: 30000,
          multiPv: 1,
          resetHash: false,
          lane: 'analysis',
        })
          .then((evals) => {
            const evalBefore = evals?.[0];
            const evalAfter = evals?.[1];
            if (!evalBefore || !evalAfter) return;

            const beforeBestUci = evalBefore.pv1.uci || null;
            let beforeBestSan: string | null = null;
            if (beforeBestUci) {
              try {
                const simB = new Chess(originFen);
                const mvB = applyUciMove(simB, beforeBestUci);
                beforeBestSan = mvB ? mvB.san : beforeBestUci;
              } catch {
                beforeBestSan = beforeBestUci;
              }
            }

            const replyUci = evalAfter.pv1.uci || null;
            let replySan: string | null = null;
            if (replyUci) {
              try {
                const simA = new Chess(nextFen);
                const mvA = applyUciMove(simA, replyUci);
                replySan = mvA ? mvA.san : replyUci;
              } catch {
                replySan = replyUci;
              }
            }

            const quality = classifyTrialMoveQuality({
              uci,
              side: movingSide,
              beforeWhiteCp: evalBefore.pv1.scoreWhiteCp,
              afterWhiteCp: evalAfter.pv1.scoreWhiteCp,
              beforeBestUci,
              isCheckmateAfter: evalAfter.isCheckmate,
            });
            const nextTurnVi = movingSide === 'w' ? 'Đen' : 'Trắng';
            const moveLabel = `${fullMoveNumber}${movingSide === 'w' ? '.' : '...'} ${moved.san}`;
            let coachTextVi = '';
            if (quality === 'best') {
              coachTextVi = replySan
                ? `Chuẩn xác! ${moveLabel} chính là nước đi mạnh nhất ở thế cờ này. Phản hồi tối ưu tiếp theo của ${nextTurnVi} là ${replySan}.`
                : `Chuẩn xác! ${moveLabel} là nước đi mạnh nhất ở thế cờ này.`;
            } else if (quality === 'blunder' || quality === 'mistake') {
              coachTextVi = `${moveLabel} làm suy giảm ưu thế${beforeBestSan ? ` (mạnh hơn là ${beforeBestSan})` : ''}.${replySan ? ` ${nextTurnVi} có thể khai thác ngay bằng ${replySan}!` : ''}`;
            } else if (quality === 'inaccuracy') {
              coachTextVi = `${moveLabel} hơi thiếu chính xác${beforeBestSan ? ` so với ${beforeBestSan}` : ''}.${replySan ? ` ${nextTurnVi} nên đáp trả bằng ${replySan}.` : ''}`;
            } else {
              coachTextVi = replySan
                ? `${moveLabel} là phương án hợp lý. Nước đối phó tốt nhất tiếp theo của ${nextTurnVi} là ${replySan} (mũi tên xanh ngọc).`
                : `Đã đi thử ${moveLabel}. Bạn có thể tiếp tục kéo quân cho cả 2 bên!`;
            }

            setSandboxNodes((prev) =>
              prev.map((item) =>
                item.id === nodeId
                  ? {
                      ...item,
                      evalWhiteCp: evalAfter.pv1.scoreWhiteCp,
                      mateWhite: evalAfter.pv1.mateWhite,
                      quality,
                      bestReplyUci: replyUci,
                      bestReplySan: replySan,
                      coachTextVi,
                    }
                  : item,
              ),
            );
          })
          .catch(() => {
            // Keep instant heuristic fallback on worker contention
          })
          .finally(() => {
            if (sandboxEvalReqIdRef.current === reqId) {
              setSandboxAnalyzing(false);
            }
          });
      } catch {
        // Ignore illegal move attempts
      }
    },
    [
      activeMove,
      clearPendingManualSpeech,
      report,
      sandboxCursor,
      sandboxNodes,
      selectPly,
      selectedPlyIndex,
      status,
    ],
  );

  const handleBoardAttemptMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (practiceRetryFen) {
      handleRetryAttemptMove(from, to, promotion);
      return;
    }
    commitVariationMove(displayFen, from, to, promotion, { isReplacingActiveMove: false });
  };

  const handleBoardAttemptAlternateMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (practiceRetryFen || !activeMove) return;
    commitVariationMove(activeMove.fenBefore, from, to, promotion, { isReplacingActiveMove: true });
  };

  const graphPointsData = useMemo(() => {
    if (!report || report.moves.length === 0) return [];
    const total = report.moves.length;
    return report.moves.map((m, idx) => {
      const x = total === 1 ? 150 : (idx / (total - 1)) * 300;
      const winPctW = winPctFromCp(m.evalAfterCp);
      const y = Math.max(5, Math.min(95, 100 - winPctW));
      return {
        idx,
        x,
        y,
        move: m,
        evalLabel: formatEvalPillText(m.evalAfterCp, m.mateIn),
      };
    });
  }, [report]);

  const evalPoints = useMemo(
    () => graphPointsData.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
    [graphPointsData],
  );

  const whiteAreaPolygon = useMemo(() => {
    if (graphPointsData.length === 0) return '';
    const firstX = graphPointsData[0].x.toFixed(1);
    const lastX = graphPointsData[graphPointsData.length - 1].x.toFixed(1);
    return `${firstX},100 ${evalPoints} ${lastX},100`;
  }, [evalPoints, graphPointsData]);

  const activeEvalDot = useMemo(() => {
    if (!report || report.moves.length === 0) return null;
    if (!activeMove) {
      const initWin = winPctFromCp(initialEvalCp);
      return { x: 0, y: Math.max(5, Math.min(95, 100 - initWin)) };
    }
    const found = graphPointsData[selectedPlyIndex];
    return found ? { x: found.x, y: found.y } : null;
  }, [activeMove, graphPointsData, initialEvalCp, report, selectedPlyIndex]);

  const moveRows = useMemo(() => {
    if (!report) return [];
    const rows: Array<{
      moveNumber: number;
      white?: AnalyzedMove;
      black?: AnalyzedMove;
      wIdx?: number;
      bIdx?: number;
    }> = [];
    let i = 0;
    while (i < report.moves.length) {
      const first = report.moves[i];
      if (first.side === 'b') {
        rows.push({
          moveNumber: first.moveNumber,
          black: first,
          bIdx: i,
        });
        i += 1;
      } else {
        const second =
          report.moves[i + 1]?.side === 'b' ? report.moves[i + 1] : undefined;
        rows.push({
          moveNumber: first.moveNumber,
          white: first,
          black: second,
          wIdx: i,
          bIdx: second ? i + 1 : undefined,
        });
        i += second ? 2 : 1;
      }
    }
    return rows;
  }, [report]);

  const qualitySummary = useMemo(() => {
    if (!report) return null;
    const fallbackWhite: Record<MoveQuality, number> = {
      brilliant: 0,
      great: 0,
      tricky: 0,
      best: 0,
      excellent: 0,
      book: 0,
      good: 0,
      inaccuracy: 0,
      mistake: 0,
      miss: 0,
      blunder: 0,
    };
    const fallbackBlack: Record<MoveQuality, number> = { ...fallbackWhite };
    if (!report.whiteQualityCounts || !report.blackQualityCounts) {
      for (const m of report.moves) {
        if (m.side === 'w') fallbackWhite[m.quality] += 1;
        else fallbackBlack[m.quality] += 1;
      }
    }
    const wCounts = report.whiteQualityCounts ?? fallbackWhite;
    const bCounts = report.blackQualityCounts ?? fallbackBlack;
    return QUALITY_STATS_ROWS.filter(
      (row) => row.alwaysShow || wCounts[row.key] > 0 || bCounts[row.key] > 0,
    ).map((row) => ({
      ...row,
      whiteCount: wCounts[row.key] ?? 0,
      blackCount: bCounts[row.key] ?? 0,
      colorHex: MOVE_QUALITY_META[row.key].colorHex,
    }));
  }, [report]);

  const jumpToNextQualityMove = (quality: MoveQuality, preferredSide?: 'w' | 'b') => {
    if (!report || report.moves.length === 0) return;
    const total = report.moves.length;
    const baseIdx = Math.max(-1, selectedPlyIndex);
    for (let offset = 1; offset <= total; offset += 1) {
      const idx = (baseIdx + offset) % total;
      const m = report.moves[idx];
      if (m.quality === quality && (!preferredSide || m.side === preferredSide)) {
        selectPly(idx, report, { manual: true });
        return;
      }
    }
  };

  const progressPct =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  const renderPlayerBar = (position: 'top' | 'bottom') => {
    if (!report) return null;
    const barSide: 'w' | 'b' =
      position === 'top'
        ? boardOrientation === 'white'
          ? 'b'
          : 'w'
        : boardOrientation === 'white'
          ? 'w'
          : 'b';

    const rawName = barSide === 'w' ? report.whiteName : report.blackName;
    const elo = barSide === 'w' ? report.whiteElo : report.blackElo;
    const displayName = stripInlineRatingSuffix(rawName, Boolean(elo));
    const isMe = barSide === playerSide;
    const trimmedResult = report.result.trim();
    const isWinner =
      (barSide === 'w' && trimmedResult === '1-0') ||
      (barSide === 'b' && trimmedResult === '0-1');

    return (
      <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#3B3936]/80 bg-[#262421] px-3 py-1.5 shadow-sm">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-extrabold tracking-tight ${
              barSide === 'w'
                ? 'border-[#D6D4CE] bg-[#F4F3EF] text-[#262421]'
                : 'border-[#52504C] bg-[#141311] text-[#F3F2EE]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-[2px] ${
                barSide === 'w'
                  ? 'border border-[#8E8C88] bg-white'
                  : 'border border-[#787570] bg-[#302E2B]'
              }`}
            />
            {barSide === 'w' ? 'Trắng' : 'Đen'}
          </span>

          <span className="truncate text-xs sm:text-[13px] font-extrabold text-white">
            {displayName}
          </span>

          {elo && (
            <span className="shrink-0 font-mono text-[11px] font-bold text-[#A7A6A2]">
              ({elo})
            </span>
          )}

          {isMe && (
            <span className="shrink-0 rounded bg-[#81B64C] px-1.5 py-0.5 text-[10px] font-black tracking-wide text-white shadow-sm">
              BẠN
            </span>
          )}

          {isWinner && (
            <span
              title="Bên chiến thắng"
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/85 bg-[#81B64C] text-white shadow-sm"
            >
              <GameIcon name="crown" className="h-3 w-3 text-white" />
            </span>
          )}

          <CapturedMaterialStrip fen={displayFen} side={barSide} className="ml-1 hidden sm:inline-flex" />
        </div>

        {position === 'bottom' ? (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPlayerPerspective(playerSide === 'w' ? 'b' : 'w')}
              title="Đổi bên của bạn (cập nhật lời giảng Gia sư & xoay bàn cờ)"
              className="inline-flex items-center gap-1 rounded-md border border-[#3B3936] bg-[#302E2B] px-2 py-1 text-[11px] font-bold text-[#E5E4E2] transition hover:border-[#81B64C] hover:bg-[#3C3A37] hover:text-white"
            >
              <ArrowLeftRight className="h-3 w-3 text-[#81B64C]" />
              <span>Đổi bên của tôi</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setBoardOrientation((prev) => (prev === 'white' ? 'black' : 'white'))
              }
              title={`Đang nhìn góc quân ${boardOrientation === 'white' ? 'Trắng' : 'Đen'} — Bấm để lật bàn`}
              className="inline-flex items-center gap-1 rounded-md border border-[#3B3936] bg-[#302E2B] px-2 py-1 text-[11px] font-bold text-[#E5E4E2] transition hover:border-[#81B64C] hover:bg-[#3C3A37] hover:text-white"
            >
              <ArrowUpDown className="h-3 w-3 text-[#81B64C]" />
              <span>Lật bàn</span>
            </button>
          </div>
        ) : (
          <span className="shrink-0 font-mono text-[11px] font-bold text-[#A7A6A2]">
            {activeMove
              ? `Nước ${activeMove.moveNumber}${activeMove.side === 'w' ? '.' : '...'} ${activeMove.san}`
              : 'Thế cờ ban đầu'}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Header / 3-Column Import Panel + Lazy 5-Game Username History */}
      <div className="rounded-xl border border-[#3B3936] bg-[#262421] px-4 py-3.5 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <GameIcon name="magnifying-glass" className="h-5 w-5 text-[#81B64C]" />
            <div>
              <h2 className="text-base font-extrabold text-white leading-tight">
                Phân Tích Ván Đấu (Game Review)
              </h2>
              {importExpanded && (
                <p className="text-[11px] text-[#A7A6A2]">
                  1. Tra lịch sử theo Username (xem từng đợt 5 trận, chọn trận mới phân tích) · 2. Dán Link ván đấu · 3. Dán mã PGN.
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {historySession && !historyExpanded && (
              <button
                type="button"
                onClick={() => setHistoryExpanded(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#81B64C]/50 bg-[#81B64C]/15 px-3 py-1.5 text-xs font-bold text-[#b7e488] transition hover:bg-[#81B64C]/25"
              >
                <History className="h-3.5 w-3.5" />
                Mở lại lịch sử @{historySession.username} ({historySession.items.length} trận)
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            )}
            {report && (
              <button
                type="button"
                onClick={() => setImportExpanded((v) => !v)}
                className="btn-chess-secondary py-1.5 px-3 text-xs"
              >
                {importExpanded ? 'Thu gọn nhập ván' : 'Đổi ván phân tích'}
              </button>
            )}
          </div>
        </div>

        {importExpanded && (
          <>
            <div className="mt-3.5 grid gap-3.5 lg:grid-cols-12">
              {/* 1. Username History Lookup (Surface Preview Only — 5 games + More) */}
              <form onSubmit={handleSearchUserHistory} className="space-y-1.5 lg:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1 text-xs font-bold text-[#EBEBEB]">
                    <UserSearch className="h-3.5 w-3.5 text-[#81B64C]" />
                    <span>1. Lịch sử theo Username</span>
                  </label>
                  <div className="inline-flex rounded-md border border-[#3B3936] bg-[#1E1D1A] p-0.5 text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setHistoryPlatform('chesscom')}
                      className={`rounded px-2 py-0.5 transition ${
                        historyPlatform === 'chesscom'
                          ? 'bg-[#81B64C] text-white'
                          : 'text-[#A7A6A2] hover:text-white'
                      }`}
                    >
                      Chess.com
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryPlatform('lichess')}
                      className={`rounded px-2 py-0.5 transition ${
                        historyPlatform === 'lichess'
                          ? 'bg-[#81B64C] text-white'
                          : 'text-[#A7A6A2] hover:text-white'
                      }`}
                    >
                      Lichess
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#787570]" />
                    <input
                      type="text"
                      value={historyUsername}
                      onChange={(e) => setHistoryUsername(e.target.value)}
                      placeholder={
                        historyPlatform === 'chesscom'
                          ? 'VD: vit_ngao_nghe, ga_mo_covua'
                          : 'VD: kythu_lang_thang'
                      }
                      className="w-full rounded-lg border border-[#3B3936] bg-[#302E2B] py-2 pl-9 pr-3 text-xs text-white placeholder:text-[#787570] focus:border-[#81B64C] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={historyLoading}
                    className="btn-chess-primary py-2 text-xs shrink-0"
                  >
                    {historyLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <History className="h-3.5 w-3.5" />
                    )}
                    Xem lịch sử
                  </button>
                </div>
              </form>

              {/* 2. Single Game Link */}
              <form onSubmit={handleImportGameLink} className="space-y-1.5 lg:col-span-4">
                <label className="flex items-center gap-1 text-xs font-bold text-[#A7A6A2]">
                  <Link2 className="h-3.5 w-3.5 text-[#56B4E9]" />
                  <span>2. Dán Link ván đấu lẻ</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={gameLinkInput}
                    onChange={(e) => setGameLinkInput(e.target.value)}
                    placeholder="https://www.chess.com/game/live/..."
                    className="w-full flex-1 rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 text-xs text-white placeholder:text-[#787570] focus:border-[#81B64C] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={status === 'loading'}
                    className="btn-chess-secondary py-2 text-xs shrink-0"
                  >
                    <Download className="h-3.5 w-3.5 text-[#56B4E9]" />
                    Tải ván
                  </button>
                </div>
              </form>

              {/* 3. Raw PGN */}
              <div className="space-y-1.5 lg:col-span-4">
                <label className="flex items-center gap-1 text-xs font-bold text-[#A7A6A2]">
                  <FileText className="h-3.5 w-3.5 text-[#F5C563]" />
                  <span>3. Hoặc dán mã PGN</span>
                </label>
                <div className="flex gap-2">
                  <textarea
                    rows={1}
                    value={pgnInput}
                    onChange={(e) => setPgnInput(e.target.value)}
                    placeholder="1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#"
                    className="flex-1 rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-2 font-mono text-xs text-white placeholder:text-[#787570] focus:border-[#81B64C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHistoryGameId(null);
                      const detectedSide = detectRawPgnPerspective(pgnInput);
                      void runAnalysis(pgnInput, detectedSide);
                    }}
                    disabled={status === 'loading'}
                    className="btn-chess-secondary py-2 text-xs shrink-0"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#81B64C]" />
                    Phân tích
                  </button>
                </div>
              </div>
            </div>

            {historyError && (
              <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-[#FA412D]/45 bg-[#FA412D]/15 px-3 py-2 text-xs font-semibold text-[#ff9d92]">
                <span className="inline-flex items-center gap-1.5">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {historyError}
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryError(null)}
                  className="text-[11px] font-bold underline"
                >
                  Đóng
                </button>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#3B3936] pt-3">
              <span className="text-xs font-bold text-[#8E8C88]">Ván mẫu 1-Click:</span>
              {SAMPLE_PGN_GAMES.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => {
                    setSelectedHistoryGameId(null);
                    setPgnInput(sample.pgn);
                    const detectedSide = detectRawPgnPerspective(sample.pgn);
                    void runAnalysis(sample.pgn, detectedSide);
                  }}
                  className="rounded-lg border border-[#3B3936] bg-[#302E2B] px-3 py-1.5 text-xs font-semibold text-[#EBEBEB] transition hover:border-[#81B64C] hover:text-white"
                >
                  {sample.titleVi}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Paginated Surface History List (5 games initially + "Xem thêm 5 trận cũ hơn", NO auto-analysis) */}
        {historySession && historyExpanded && (
          <div className="mt-3.5 overflow-hidden rounded-xl border border-[#3B3936] bg-[#1E1D1A]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#3B3936] bg-[#21201D] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                <History className="h-4 w-4 text-[#81B64C]" />
                <span>
                  Lịch sử ván đấu của{' '}
                  <span className="text-[#F5C563]">@{historySession.username}</span> (
                  {historySession.platform === 'chesscom' ? 'Chess.com' : 'Lichess'})
                </span>
                <span className="rounded bg-[#302E2B] px-2 py-0.5 font-mono text-[11px] text-[#A7A6A2]">
                  {historySession.items.length} trận đang hiển thị
                </span>
              </div>
              <button
                type="button"
                onClick={() => setHistoryExpanded(false)}
                className="inline-flex items-center gap-1 rounded-md bg-[#302E2B] px-2.5 py-1 text-[11px] font-bold text-[#C9C8C4] transition hover:bg-[#3C3A37] hover:text-white"
              >
                Thu gọn danh sách
                <ChevronUp className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#302E2B] bg-[#191816] text-[11px] font-bold text-[#8E8C88]">
                  <tr>
                    <th className="px-3.5 py-2">Thể thức</th>
                    <th className="px-3 py-2">Các kỳ thủ</th>
                    <th className="px-3 py-2 text-center">Kết quả</th>
                    <th className="px-3 py-2 text-center">Số nước</th>
                    <th className="px-3 py-2 text-right">Ngày</th>
                    <th className="px-3.5 py-2 text-right">Đánh giá</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2C2A27]">
                  {historySession.items.map((g) => {
                    const isPicked = selectedHistoryGameId === g.id;
                    const badgeCls =
                      g.outcomeForUser === 'win'
                        ? 'bg-[#81B64C]'
                        : g.outcomeForUser === 'loss'
                          ? 'bg-[#FA412D]'
                          : 'bg-[#787570]';
                    const badgeSym =
                      g.outcomeForUser === 'win' ? '+' : g.outcomeForUser === 'loss' ? '−' : '=';
                    const [topScore, bottomScore] =
                      g.scoreDisplay === '1-0'
                        ? ['1', '0']
                        : g.scoreDisplay === '0-1'
                          ? ['0', '1']
                          : ['½', '½'];

                    return (
                      <tr
                        key={g.id}
                        className={`transition ${
                          isPicked ? 'bg-[#81B64C]/12' : 'hover:bg-[#282623]'
                        }`}
                      >
                        <td className="whitespace-nowrap px-3.5 py-2.5 font-semibold text-[#C9C8C4]">
                          {formatHistoryTimeClassVi(g.timeClass)}
                        </td>
                        <td className="px-3 py-2.5 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#3B3936] bg-[#EEEED2]" />
                            <span
                              className={`font-bold ${
                                g.perspectiveSide === 'w' ? 'text-[#b7e488]' : 'text-white'
                              }`}
                            >
                              {g.whiteUsername}
                            </span>
                            <span className="font-mono text-[11px] text-[#8E8C88]">
                              ({g.whiteRating})
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-[#8E8C88] bg-[#3C3A37]" />
                            <span
                              className={`font-bold ${
                                g.perspectiveSide === 'b' ? 'text-[#b7e488]' : 'text-white'
                              }`}
                            >
                              {g.blackUsername}
                            </span>
                            <span className="font-mono text-[11px] text-[#8E8C88]">
                              ({g.blackRating})
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-2">
                            <div className="font-mono text-xs font-bold leading-tight text-white">
                              <div>{topScore}</div>
                              <div>{bottomScore}</div>
                            </div>
                            <span
                              title={
                                g.outcomeForUser === 'win'
                                  ? 'Thắng'
                                  : g.outcomeForUser === 'loss'
                                    ? 'Thua'
                                    : 'Hòa'
                              }
                              className={`flex h-5 w-5 items-center justify-center rounded text-xs font-black text-white ${badgeCls}`}
                            >
                              {badgeSym}
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono text-[#D4D3CF]">
                          {g.movesCount > 0 ? g.movesCount : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right text-[#A7A6A2]">
                          {formatEpochDateVi(g.endTime)}
                        </td>
                        <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={status === 'loading'}
                            onClick={() => handleAnalyzeHistoryItem(g)}
                            className="btn-chess-primary px-3 py-1.5 text-xs"
                          >
                            Phân tích
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-[#302E2B] bg-[#21201D] px-4 py-2.5 text-xs">
              <span className="text-[11px] text-[#8E8C88]">
                Chỉ tải thông tin bề mặt để tối ưu tốc độ — bấm &quot;Phân tích&quot; mới nạp Stockfish 19.
              </span>
              {historySession.hasMore ? (
                <button
                  type="button"
                  disabled={historyLoadingMore}
                  onClick={() => void handleLoadMoreHistory()}
                  className="btn-chess-secondary px-3.5 py-1.5 text-xs font-bold text-[#F5C563]"
                >
                  {historyLoadingMore ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  Xem thêm 5 trận cũ hơn (More)
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-[#8E8C88]">
                  Đã hiển thị hết lịch sử công khai
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Loading with Live Off-Thread Progress Counter & Bar */}
      {status === 'loading' && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-[#3B3936] bg-[#262421] px-6 py-12">
          <Loader2 className="h-9 w-9 animate-spin text-[#81B64C]" />
          <p className="mt-3 text-sm font-bold text-white">
            {progress.total > 0
              ? `Đang chấm điểm nước ${progress.done}/${progress.total}...`
              : 'Đang tải ván đấu và khởi tạo bàn phân tích...'}
          </p>
          <div className="mt-3 h-2 w-full max-w-xs overflow-hidden rounded-full border border-[#3B3936] bg-[#1A1917]">
            <div
              className="h-full rounded-full bg-[#81B64C] transition-all duration-150"
              style={{ width: `${progress.total > 0 ? Math.max(8, progressPct) : 18}%` }}
            />
          </div>
          {progress.total > 0 && (
            <span className="mt-1.5 font-mono text-[11px] font-bold text-[#A7A6A2]">
              {progressPct}% hoàn tất (chạy ngầm Web Worker mượt mà)
            </span>
          )}
        </div>
      )}

      {/* Error */}
      {status === 'error' && errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FA412D]/50 bg-[#FA412D]/15 p-4 text-[#ff9d92]">
          <div className="flex items-center gap-2 text-sm font-bold">
            <AlertCircle className="h-5 w-5 shrink-0" />
            {errorMsg}
          </div>
          <button
            type="button"
            onClick={() => setStatus('idle')}
            className="btn-chess-secondary py-1.5 text-xs"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Empty */}
      {status === 'idle' && !report && (
        <div className="rounded-xl border border-dashed border-[#3B3936] bg-[#262421]/70 p-10 text-center">
          <GameIcon name="sparkles" className="mx-auto h-9 w-9 text-[#F5C563]" />
          <h3 className="mt-3 text-lg font-bold text-white">Chưa có ván đấu nào được chọn</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#A7A6A2]">
            Dán link ván đấu Chess.com / Lichess, nhập Username ở trên hoặc bấm ngay nút{' '}
            <strong className="text-white">"Bẫy Chiếu Hết 4 Nước (Ô f7)"</strong> để trải nghiệm!
          </p>
        </div>
      )}

      {/* Success: Full-Viewport Chess.com 2-Column Game Review */}
      {status === 'success' && report && report.moves.length > 0 && (
        <div className="flex flex-col items-center justify-center gap-5 lg:flex-row lg:items-stretch stage-layout-bars pb-16 lg:pb-0">
          {/* Left: Top Opponent Bar + [EvalBar + InteractiveBoard] + Bottom Player Bar */}
          <div ref={boardSectionRef} className="flex flex-col items-center gap-1.5">
            {renderPlayerBar('top')}

            <div className="flex items-stretch justify-center gap-2.5">
              <EvalBar
                evalCp={displayEvalCp}
                orientation={boardOrientation}
                className="chess-eval-bar-height"
              />
              <InteractiveBoard
                fen={displayFen}
                orientation={boardOrientation}
                interactive={Boolean(
                  practiceRetryFen ? !retrySolved : status === 'success' && report,
                )}
                alternateOriginFen={
                  !practiceRetryFen && !activeSandboxNode && !showBestPreview && activeMove
                    ? activeMove.fenBefore
                    : null
                }
                onAttemptAlternateMove={handleBoardAttemptAlternateMove}
                lastMoveUci={
                  practiceRetryFen
                    ? null
                    : sandboxFen
                      ? sandboxLastUci
                      : showBestPreview || !activeMove
                        ? null
                        : activeMove.uci
                }
                arrows={activeBoardArrows}
                hintPieceSquare={clinicHintPieceSquare}
                moveQualityBadge={
                  practiceRetryFen || showBestPreview || (!activeMove && !activeSandboxNode)
                    ? null
                    : activeBoardBadge
                }
                highlightedSquares={boardHighlightedSquares}
                onAttemptMove={handleBoardAttemptMove}
                useViewportSizing
              />
            </div>

            {renderPlayerBar('bottom')}

            {/* Mobile Under-Board Transport & Quick Action Bar (lg:hidden) */}
            <div
              data-testid="mobile-underboard-transport"
              className="lg:hidden w-full rounded-xl border border-[#3B3936] bg-[#21201D] p-2.5 shadow-lg space-y-2"
            >
              {/* Compact 1-Line Current Move Verdict Header */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#302E2B] bg-[#1A1917] px-2.5 py-1.5">
                {activeSandboxNode ? (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <MoveQualityIcon quality={activeSandboxNode.quality ?? 'good'} size={16} />
                    <span className="shrink-0 font-mono text-xs font-extrabold text-white">
                      {activeSandboxNode.moveNumber}
                      {activeSandboxNode.side === 'w' ? '.' : '...'}{' '}
                      <SanMoveWithFigurine
                        san={activeSandboxNode.san}
                        side={activeSandboxNode.side}
                      />
                    </span>
                    <span className="truncate text-[11px] font-bold text-[#26C2A3]">
                      ·{' '}
                      {activeSandboxNode.quality
                        ? `${MOVE_QUALITY_META[activeSandboxNode.quality].labelVi} (Thử)`
                        : 'Nhánh thử'}
                    </span>
                  </div>
                ) : activeMove ? (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <MoveQualityIcon quality={activeMove.quality} size={16} />
                    <span className="shrink-0 font-mono text-xs font-extrabold text-white">
                      {activeMove.moveNumber}
                      {activeMove.side === 'w' ? '.' : '...'}{' '}
                      <SanMoveWithFigurine san={activeMove.san} side={activeMove.side} />
                    </span>
                    <span
                      className="truncate text-[11px] font-bold"
                      style={{ color: MOVE_QUALITY_META[activeMove.quality].colorHex }}
                    >
                      · {MOVE_QUALITY_META[activeMove.quality].labelVi}
                    </span>
                  </div>
                ) : (
                  <div className="flex min-w-0 items-center gap-1.5">
                    <GameIcon name="sparkles" className="h-3.5 w-3.5 shrink-0 text-[#F5C563]" />
                    <span className="truncate text-xs font-bold text-[#EBEBEB]">
                      Đầu ván · Trắng {report.whiteAccuracy}% — Đen {report.blackAccuracy}%
                    </span>
                  </div>
                )}

                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-extrabold ${
                    displayEvalCp >= 0
                      ? 'bg-[#F4F3EF] text-[#262421]'
                      : 'border border-[#52504C] bg-[#141311] text-[#F3F2EE]'
                  }`}
                >
                  {formatEvalPillText(
                    displayEvalCp,
                    sandboxFen !== null ? sandboxMateWhite : activeMove?.mateIn,
                  )}
                </span>
              </div>

              {/* Mobile Under-Board Coach Commentary Bubble (Zero-Scroll Reading!) */}
              {coachSpeechText && (
                <div
                  data-testid="mobile-coach-speech"
                  className="flex items-start justify-between gap-2 rounded-lg border border-[#34322E] bg-[#1B1A18] px-2.5 py-2 text-xs leading-relaxed text-[#E7E5E0]"
                >
                  <p className="min-w-0 flex-1 line-clamp-3">{coachSpeechText}</p>
                  <button
                    type="button"
                    onClick={() => speakMove(coachSpeechText, false)}
                    aria-label="Nghe lại lời bình Gia sư"
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#3B3936] bg-[#282623] text-[#A7A6A2] transition active:bg-[#34322E] active:text-white"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {!isDesktopLg && sandboxMovesSan.length > 0 && (
                <div
                  data-testid="sandbox-variation-banner"
                  className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-[#26C2A3]/60 bg-gradient-to-r from-[#132E29] to-[#2B2415] px-2.5 py-1.5 text-xs"
                >
                  <span className="min-w-0 flex-1 truncate font-mono font-bold text-[#A5FBF6]">
                    Đi thử: {sandboxMovesSan.join(' ')}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      data-testid="undo-sandbox-btn"
                      onClick={undoSandboxMove}
                      className="inline-flex items-center gap-1 rounded-md border border-[#26C2A3]/60 bg-[#132E29] px-2 py-1 text-[11px] font-extrabold text-[#A5FBF6] transition active:bg-[#1B423B]"
                    >
                      <Undo2 className="h-3 w-3" />
                      <span>Lùi 1</span>
                    </button>
                    <button
                      type="button"
                      data-testid="reset-sandbox-btn"
                      onClick={resetSandboxVariation}
                      className="inline-flex items-center gap-1 rounded-md border border-[#F5C563]/65 bg-[#F5C563]/20 px-2 py-1 text-[11px] font-extrabold text-[#FFE29A] transition hover:bg-[#F5C563]/30 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Ván gốc</span>
                    </button>
                  </div>
                </div>
              )}

              {!isDesktopLg && sandboxMode && sandboxMovesSan.length === 0 && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#26C2A3]/45 bg-[#132E29]/80 px-2.5 py-1.5 text-[11px] font-semibold text-[#A5FBF6]">
                  <span>Chế độ đi thử 2 bên: Kéo hoặc chạm quân tới lượt trên bàn cờ!</span>
                  <button
                    type="button"
                    onClick={resetSandboxVariation}
                    className="shrink-0 font-bold text-[#FFE29A] underline"
                  >
                    Tắt
                  </button>
                </div>
              )}

              {/* Thumb-Friendly Mobile Transport Bar with Prominent Green "Tiếp" CTA */}
              <div className="grid grid-cols-6 gap-1.5">
                <button
                  type="button"
                  disabled={selectedPlyIndex <= -1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectPly(-1, report, { manual: true })}
                  aria-label="Về đầu ván"
                  className="flex min-h-[42px] items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] transition active:bg-[#3C3A37] disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronFirst className="h-5 w-5" strokeWidth={2.4} />
                </button>
                <button
                  type="button"
                  disabled={!canStepPrev}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleStepPrev}
                  aria-label="Nước trước"
                  className="flex min-h-[42px] items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] transition active:bg-[#3C3A37] disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={toggleAutoPlay}
                  aria-label={isAutoPlaying ? 'Tạm dừng tự chạy' : 'Tự động phát ván đấu'}
                  className={`flex min-h-[42px] items-center justify-center rounded-lg transition ${
                    isAutoPlaying
                      ? 'bg-[#81B64C] text-white shadow-[0_0_12px_rgba(129,182,76,0.45)]'
                      : 'bg-[#302E2B] text-[#D2D0CC] active:bg-[#3C3A37]'
                  }`}
                >
                  {isAutoPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  data-testid="mobile-next-move-cta"
                  disabled={!canStepNext}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleStepNext}
                  aria-label="Nước tiếp theo"
                  className="col-span-2 flex min-h-[42px] items-center justify-center gap-1 rounded-lg bg-[#81B64C] px-2 text-xs font-extrabold text-white shadow-[0_2px_0_#557D31] transition active:bg-[#73A542] disabled:pointer-events-none disabled:opacity-40"
                >
                  <span>Tiếp theo</span>
                  <ChevronRight className="h-4 w-4" strokeWidth={2.7} />
                </button>
                <button
                  type="button"
                  disabled={selectedPlyIndex >= report.moves.length - 1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectPly(report.moves.length - 1, report, { manual: true })}
                  aria-label="Tới nước cuối"
                  className="flex min-h-[42px] items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] transition active:bg-[#3C3A37] disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLast className="h-5 w-5" strokeWidth={2.4} />
                </button>
              </div>

              {/* Quick Toggle Pills: Đi thử 2 bên · Tốt nhất · Sửa sai */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid={
                    isDesktopLg ? 'toggle-sandbox-explore-mobile' : 'toggle-sandbox-explore'
                  }
                  onClick={toggleSandboxExplore}
                  className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-extrabold transition ${
                    sandboxMode || sandboxMovesSan.length > 0
                      ? 'border-[#26C2A3] bg-[#26C2A3]/20 text-[#A5FBF6]'
                      : 'border-[#3B3936] bg-[#302E2B] text-[#E5E4E2]'
                  }`}
                >
                  <GameIcon name="compass" className="h-3.5 w-3.5 shrink-0 text-[#26C2A3]" />
                  <span className="truncate">Đi thử 2 bên</span>
                </button>

                <button
                  type="button"
                  disabled={!activeMove}
                  onClick={() => {
                    if (!activeMove) return;
                    const next = !showBestPreview;
                    resetSandboxVariation();
                    setPracticeRetryFen(null);
                    setShowBestPreview(next);
                    if (next) {
                      const msg =
                        activeMove.uci === activeMove.bestMoveUci
                          ? `${activeMove.san} chính là nước đi tốt nhất ở thế cờ này.`
                          : `Ở thế cờ trước đó, nước tốt nhất là ${activeMove.bestMoveSan}.`;
                      speakMove(msg, false);
                    }
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-extrabold transition disabled:opacity-40 ${
                    showBestPreview
                      ? 'border-[#81B64C] bg-[#81B64C]/25 text-[#c7ee9e]'
                      : 'border-[#3B3936] bg-[#302E2B] text-[#E5E4E2]'
                  }`}
                >
                  <MoveQualityIcon quality="best" size={14} />
                  <span className="truncate">Tốt nhất</span>
                </button>

                <button
                  type="button"
                  disabled={
                    !(
                      activeMove &&
                      (activeMove.quality === 'blunder' ||
                        activeMove.quality === 'mistake' ||
                        activeMove.quality === 'miss')
                    ) && clinicMistakeIndices.length === 0
                  }
                  onClick={() => {
                    if (
                      activeMove &&
                      (activeMove.quality === 'blunder' ||
                        activeMove.quality === 'mistake' ||
                        activeMove.quality === 'miss')
                    ) {
                      if (practiceRetryFen) {
                        setPracticeRetryFen(null);
                        setRetryFeedback(null);
                        setRetrySolved(false);
                      } else {
                        clearPendingManualSpeech();
                        setIsAutoPlaying(false);
                        resetSandboxVariation();
                        setShowBestPreview(false);
                        setPracticeRetryFen(activeMove.fenBefore);
                        setRetrySolved(false);
                        setClinicHintLevel(0);
                        setRetryFeedback(null);
                      }
                    } else if (clinicActive) {
                      exitMistakeClinic();
                    } else if (clinicMistakeIndices.length > 0) {
                      loadClinicStep(0);
                    }
                  }}
                  className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-extrabold transition disabled:opacity-40 ${
                    practiceRetryFen || clinicActive
                      ? 'border-[#F5C563] bg-[#F5C563]/20 text-[#FFE29A]'
                      : 'border-[#3B3936] bg-[#302E2B] text-[#E5E4E2]'
                  }`}
                >
                  <GameIcon name="anvil-impact" className="h-3.5 w-3.5 shrink-0 text-[#F5C563]" />
                  <span className="truncate">Sửa sai</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Chess.com Game Review Panel + Pinned 5-Button Transport Footer */}
          <div className="flex shrink-0 flex-col rounded-xl border border-[#3B3936] bg-[#262421] shadow-2xl chess-panel-height lg:h-[calc(var(--board-size)+78px)] chess-side-panel overflow-visible lg:overflow-hidden">
            {/* Clickable Accuracy Cards + Player Side Attribution */}
            <div className="grid grid-cols-2 gap-2.5 rounded-t-xl border-b border-[#1E1D1A] bg-[#21201D] p-3 shrink-0">
              <button
                type="button"
                onClick={() => applyPlayerPerspective('w')}
                title="Bấm để đặt làm góc nhìn của bạn"
                className={`rounded-lg bg-white px-3 py-2 text-left text-[#262421] shadow transition cursor-pointer hover:brightness-[0.98] ${
                  playerSide === 'w'
                    ? 'ring-2 ring-[#81B64C]'
                    : 'opacity-90 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A56]">
                    <SideColorChip side="w" />
                    <span>Quân Trắng</span>
                  </span>
                  {playerSide === 'w' && (
                    <span className="rounded bg-[#81B64C] px-1.5 py-0.2 text-[9px] font-black text-white">
                      BẠN
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-bold text-[#3B3936]">
                    {stripInlineRatingSuffix(report.whiteName, Boolean(report.whiteElo))}
                  </span>
                  {report.whiteElo && (
                    <span className="shrink-0 font-mono text-[10px] font-bold text-[#787570]">
                      ({report.whiteElo})
                    </span>
                  )}
                </div>
                <div className="flex items-baseline justify-between gap-1.5 mt-0.5">
                  <span className="text-xl font-extrabold leading-none">
                    {report.whiteAccuracy}%
                  </span>
                  <span className="rounded bg-[#262421]/10 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#262421]">
                    ~{report.whiteEstimatedElo ?? 1000} Elo
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => applyPlayerPerspective('b')}
                title="Bấm để đặt làm góc nhìn của bạn"
                className={`rounded-lg border bg-[#161513] px-3 py-2 text-left text-white shadow transition cursor-pointer ${
                  playerSide === 'b'
                    ? 'border-transparent ring-2 ring-[#81B64C]'
                    : 'border-[#3B3936] opacity-90 hover:border-[#81B64C]/60 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-0.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#A7A6A2]">
                    <SideColorChip side="b" />
                    <span>Quân Đen</span>
                  </span>
                  {playerSide === 'b' && (
                    <span className="rounded bg-[#81B64C] px-1.5 py-0.2 text-[9px] font-black text-white">
                      BẠN
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-bold text-[#E5E4E2]">
                    {stripInlineRatingSuffix(report.blackName, Boolean(report.blackElo))}
                  </span>
                  {report.blackElo && (
                    <span className="shrink-0 font-mono text-[10px] font-bold text-[#8E8C88]">
                      ({report.blackElo})
                    </span>
                  )}
                </div>
                <div className="flex items-baseline justify-between gap-1.5 mt-0.5">
                  <span className="text-xl font-extrabold leading-none">
                    {report.blackAccuracy}%
                  </span>
                  <span className="rounded bg-[#81B64C]/20 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-[#a6dc70]">
                    ~{report.blackEstimatedElo ?? 1000} Elo
                  </span>
                </div>
              </button>
            </div>

            <div className="flex flex-1 flex-col gap-2.5 p-3.5 min-h-0 overflow-visible lg:overflow-y-auto">
              {/* Interactive Chess.com-style Win% Split Area Graph */}
              <div className="relative shrink-0 rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
                <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold text-[#8E8C88]">
                  <span>
                    {hoveredGraphIdx !== null && graphPointsData[hoveredGraphIdx]
                      ? `Nước ${graphPointsData[hoveredGraphIdx].move.moveNumber}${
                          graphPointsData[hoveredGraphIdx].move.side === 'w' ? '.' : '...'
                        } ${graphPointsData[hoveredGraphIdx].move.san} (${
                          graphPointsData[hoveredGraphIdx].evalLabel
                        } · ${MOVE_QUALITY_META[graphPointsData[hoveredGraphIdx].move.quality].labelVi})`
                      : 'Biểu đồ Xác suất Thắng (rê chuột & bấm để nhảy nước)'}
                  </span>
                  <span className="shrink-0">Kết quả: {report.result}</span>
                </div>
                <svg
                  data-testid="review-winpct-graph"
                  viewBox="0 0 300 100"
                  preserveAspectRatio="none"
                  onMouseMove={(e) => {
                    if (report.moves.length <= 1) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(
                      0,
                      Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)),
                    );
                    setHoveredGraphIdx(Math.round(ratio * (report.moves.length - 1)));
                  }}
                  onMouseLeave={() => setHoveredGraphIdx(null)}
                  onClick={(e) => {
                    if (report.moves.length <= 1) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(
                      0,
                      Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)),
                    );
                    const targetIdx = Math.round(ratio * (report.moves.length - 1));
                    exitMistakeClinic();
                    selectPly(targetIdx, report, { manual: true });
                  }}
                  className="h-16 w-full cursor-pointer rounded border border-[#2F2D2A] bg-[#161513]"
                >
                  {whiteAreaPolygon && (
                    <polygon fill="#EAE8E1" fillOpacity="0.88" points={whiteAreaPolygon} />
                  )}
                  <line x1="0" y1="50" x2="300" y2="50" stroke="#81B64C" strokeOpacity="0.55" strokeDasharray="3 3" />
                  {evalPoints && (
                    <polyline
                      fill="none"
                      stroke="#81B64C"
                      strokeWidth="2.1"
                      points={evalPoints}
                    />
                  )}
                  {graphPointsData
                    .filter(
                      (pt) =>
                        pt.move.quality === 'brilliant' ||
                        pt.move.quality === 'tricky' ||
                        pt.move.quality === 'blunder' ||
                        pt.move.quality === 'miss',
                    )
                    .slice(0, 18)
                    .map((pt) => (
                      <circle
                        key={pt.idx}
                        cx={pt.x}
                        cy={pt.y}
                        r="2.8"
                        fill={MOVE_QUALITY_META[pt.move.quality].colorHex}
                        stroke="#161513"
                        strokeWidth="1"
                      />
                    ))}
                  {hoveredGraphIdx !== null && graphPointsData[hoveredGraphIdx] && (
                    <line
                      x1={graphPointsData[hoveredGraphIdx].x}
                      y1="0"
                      x2={graphPointsData[hoveredGraphIdx].x}
                      y2="100"
                      stroke="#38BDF8"
                      strokeOpacity="0.65"
                      strokeWidth="1"
                    />
                  )}
                  {activeEvalDot && (
                    <>
                      <line
                        x1={activeEvalDot.x}
                        y1="0"
                        x2={activeEvalDot.x}
                        y2="100"
                        stroke="#F5C563"
                        strokeOpacity="0.7"
                        strokeWidth="1.3"
                      />
                      <circle
                        cx={activeEvalDot.x}
                        cy={activeEvalDot.y}
                        r="4.2"
                        fill="#F5C563"
                        stroke="#161513"
                        strokeWidth="1.6"
                      />
                    </>
                  )}
                </svg>

                {/* Quick Utility Bar: Mistake Clinic Launch + Play vs Bot + Copy FEN/PGN */}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                  {clinicMistakeIndices.length > 0 && !clinicActive ? (
                    <button
                      type="button"
                      data-testid="launch-mistake-clinic-btn"
                      onClick={() => loadClinicStep(0)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#F5C563]/60 bg-gradient-to-r from-[#F5C563]/20 to-[#E58F2A]/20 px-2.5 py-1 text-[11px] font-extrabold text-[#FFE29A] transition hover:border-[#F5C563] hover:text-white"
                    >
                      <GameIcon name="anvil-impact" className="h-3.5 w-3.5 text-[#F5C563]" />
                      Sửa sai cả ván ({clinicMistakeIndices.length} lỗi)
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8E8C88]">
                      {clinicMistakeIndices.length === 0 ? (
                        '✓ Không có lỗi nặng!'
                      ) : (
                        <>
                          <GameIcon name="anvil-impact" className="h-3 w-3 text-[#F5C563]" />
                          <span>Đang mở khóa sửa sai</span>
                        </>
                      )}
                    </span>
                  )}

                  <div className="flex items-center gap-1">
                    {onPlayPositionVsBot && (
                      <button
                        type="button"
                        data-testid="review-play-vs-bot-btn"
                        onClick={() => {
                          onPlayPositionVsBot({
                            fen: displayFen,
                            labelVi: activeMove
                              ? `Ván phân tích · Nước ${activeMove.moveNumber}${activeMove.side === 'w' ? '.' : '...'} ${activeMove.san}`
                              : 'Ván phân tích · Thế cờ đầu ván',
                            playerColor: playerSide,
                          });
                        }}
                        title="Chuyển thế cờ hiện tại sang Đấu Bot để thử nghiệm"
                        className="inline-flex items-center gap-1 rounded border border-[#3B3936] bg-[#2D2B28] px-2 py-0.5 text-[10px] font-bold text-[#D4D2CE] hover:border-[#81B64C] hover:text-white"
                      >
                        <GameIcon name="crossed-swords" className="h-3 w-3 text-[#81B64C]" />
                        Đấu tiếp với Bot
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(displayFen).catch(() => {});
                        setCopiedTag('fen');
                        window.setTimeout(() => setCopiedTag(null), 1600);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-[#3B3936] bg-[#2D2B28] px-1.5 py-0.5 text-[10px] font-bold text-[#A7A6A2] hover:text-white"
                      title="Sao chép chuỗi FEN thế cờ hiện tại"
                    >
                      {copiedTag === 'fen' ? <Check className="h-3 w-3 text-[#81B64C]" /> : <Copy className="h-3 w-3" />}
                      FEN
                    </button>
                    {pgnInput.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(pgnInput.trim()).catch(() => {});
                          setCopiedTag('pgn');
                          window.setTimeout(() => setCopiedTag(null), 1600);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[#3B3936] bg-[#2D2B28] px-1.5 py-0.5 text-[10px] font-bold text-[#A7A6A2] hover:text-white"
                        title="Sao chép biên bản PGN"
                      >
                        {copiedTag === 'pgn' ? <Check className="h-3 w-3 text-[#81B64C]" /> : <FileText className="h-3 w-3" />}
                        PGN
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Coach Speech (Perspective-Aware Commentary + Chess.com Header + Explain/Best/Next Strip) */}
              <div className="relative z-30 shrink-0 space-y-2 overflow-visible">
                <CoachDialogCard
                  title={
                    activeSandboxNode
                      ? `Nhánh thử · Nước ${activeSandboxNode.moveNumber}${activeSandboxNode.side === 'w' ? '.' : '...'} ${activeSandboxNode.san}`
                      : activeMove
                        ? `Nước ${activeMove.moveNumber}${activeMove.side === 'w' ? '.' : '...'} ${activeMove.san}`
                        : 'Tổng quan ván đấu'
                  }
                  moveHeader={coachMoveHeader}
                  mood={
                    activeSandboxNode
                      ? activeSandboxNode.quality === 'blunder' ||
                        activeSandboxNode.quality === 'mistake'
                        ? 'warning'
                        : activeSandboxNode.quality === 'best'
                          ? 'celebrate'
                          : 'happy'
                      : !activeMove
                        ? 'happy'
                        : activeMove.quality === 'blunder' ||
                            activeMove.quality === 'mistake' ||
                            activeMove.quality === 'miss'
                          ? 'warning'
                          : activeMove.quality === 'brilliant' ||
                              activeMove.quality === 'great' ||
                              activeMove.quality === 'tricky'
                            ? 'celebrate'
                            : 'happy'
                  }
                  messageVi={coachSpeechText}
                  onHoverSquare={setHoveredSquare}
                />

                {/* Chess.com 4-Button Action Grid: Giải thích · Tốt nhất · Đi thử 2 bên · Tiếp theo */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!activeMove}
                    onClick={() => {
                      if (!activeMove) return;
                      const next = !showExplainCard;
                      setShowExplainCard(next);
                      if (next && activeVisualAnnotations?.explainSpeechVi) {
                        speakMove(activeVisualAnnotations.explainSpeechVi, false);
                      }
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition disabled:opacity-40 ${
                      showExplainCard
                        ? 'border-[#FFA800] bg-[#FFA800]/20 text-[#FFD073]'
                        : 'border-[#3B3936] bg-[#33312E] text-[#E5E4E2] hover:bg-[#3F3C39] hover:text-white'
                    }`}
                  >
                    <GameIcon name="light-bulb" className="h-3.5 w-3.5 text-[#FFA800]" />
                    <span>Giải thích</span>
                  </button>

                  <button
                    type="button"
                    disabled={!activeMove}
                    onClick={() => {
                      if (!activeMove) return;
                      const next = !showBestPreview;
                      resetSandboxVariation();
                      setPracticeRetryFen(null);
                      setShowBestPreview(next);
                      if (next) {
                        const msg =
                          activeMove.uci === activeMove.bestMoveUci
                            ? `${activeMove.san} chính là nước đi tốt nhất ở thế cờ này.`
                            : `Ở thế cờ trước đó, nước tốt nhất là ${activeMove.bestMoveSan}.`;
                        speakMove(msg, false);
                      }
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition disabled:opacity-40 ${
                      showBestPreview
                        ? 'border-[#81B64C] bg-[#81B64C]/25 text-[#c7ee9e]'
                        : 'border-[#3B3936] bg-[#33312E] text-[#E5E4E2] hover:bg-[#3F3C39] hover:text-white'
                    }`}
                  >
                    <MoveQualityIcon quality="best" size={14} />
                    <span>Tốt nhất</span>
                  </button>

                  <button
                    type="button"
                    data-testid={
                      isDesktopLg ? 'toggle-sandbox-explore' : 'toggle-sandbox-explore-desktop'
                    }
                    onClick={toggleSandboxExplore}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-extrabold transition ${
                      sandboxMode || sandboxMovesSan.length > 0
                        ? 'border-[#26C2A3] bg-[#26C2A3]/20 text-[#A5FBF6]'
                        : 'border-[#3B3936] bg-[#33312E] text-[#E5E4E2] hover:bg-[#3F3C39] hover:text-white'
                    }`}
                  >
                    <GameIcon name="compass" className="h-3.5 w-3.5 text-[#26C2A3]" />
                    <span>Đi thử 2 bên</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canStepNext}
                    onClick={handleStepNext}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-[#81B64C] px-2.5 py-1.5 text-xs font-extrabold text-white shadow-[0_2px_0_#557D31] transition hover:bg-[#91C659] disabled:opacity-40"
                  >
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.7} />
                    <span>Tiếp theo</span>
                  </button>
                </div>

                {isDesktopLg && sandboxMovesSan.length > 0 && (
                  <div
                    data-testid="sandbox-variation-banner"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#26C2A3]/60 bg-gradient-to-r from-[#132E29] to-[#2B2415] px-3 py-1.5 text-xs"
                  >
                    <span className="min-w-0 flex-1 truncate font-mono font-bold text-[#A5FBF6]">
                      Đang đi thử: {sandboxMovesSan.join(' ')}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="undo-sandbox-btn"
                        onClick={undoSandboxMove}
                        className="inline-flex items-center gap-1 rounded-md border border-[#26C2A3]/65 bg-[#132E29] px-2 py-0.5 text-[11px] font-extrabold text-[#A5FBF6] transition hover:bg-[#1A423A] hover:text-white"
                      >
                        <Undo2 className="h-3 w-3" />
                        <span>Lùi 1 nước</span>
                      </button>
                      <button
                        type="button"
                        data-testid="reset-sandbox-btn"
                        onClick={resetSandboxVariation}
                        className="inline-flex items-center gap-1 rounded-md border border-[#F5C563]/65 bg-[#F5C563]/20 px-2 py-0.5 text-[11px] font-extrabold text-[#FFE29A] transition hover:bg-[#F5C563]/30 hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Quay lại ván gốc</span>
                      </button>
                    </div>
                  </div>
                )}

                {isDesktopLg && sandboxMode && sandboxMovesSan.length === 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#26C2A3]/45 bg-[#132E29]/80 px-3 py-1.5 text-[11px] font-semibold text-[#A5FBF6]">
                    <span>Chế độ đi thử 2 bên: Kéo hoặc bấm quân Trắng/Đen tới lượt trên bàn cờ!</span>
                    <button
                      type="button"
                      onClick={resetSandboxVariation}
                      className="shrink-0 font-bold text-[#FFE29A] underline hover:text-white"
                    >
                      Tắt
                    </button>
                  </div>
                )}

                {showExplainCard && activeMove && activeVisualAnnotations?.explainSpeechVi && (
                  <div className="rounded-lg border border-[#FFA800]/45 bg-[#2D2518] px-3 py-2 text-xs leading-relaxed text-[#F5E8CE]">
                    <div className="mb-0.5 flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider text-[#FFB938]">
                      <span>Đường áp lực & Ý đồ chiến thuật trên bàn cờ</span>
                      <span className="font-normal text-[#C8B99B]">Chuột phải lên bàn để tự vẽ mũi tên</span>
                    </div>
                    <p>{activeVisualAnnotations.explainSpeechVi}</p>
                  </div>
                )}

                {showBestPreview && activeMove && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#81B64C]/50 bg-[#1F2A1A] px-3 py-1.5 text-xs font-bold text-[#D6F5B5]">
                    <span className="inline-flex items-center gap-1.5">
                      <MoveQualityIcon quality="best" size={15} />
                      Đang xem nước tối ưu: <strong className="text-white">{activeMove.bestMoveSan}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBestPreview(false)}
                      className="text-[11px] underline hover:text-white"
                    >
                      Quay lại nước đã đi
                    </button>
                  </div>
                )}
              </div>

              {/* Mistake Clinic Campaign OR Single-Move Retry */}
              {clinicActive && activeMove ? (
                <div
                  data-testid="mistake-clinic-panel"
                  className="shrink-0 space-y-2 rounded-lg border border-[#F5C563]/65 bg-gradient-to-br from-[#2E2618] to-[#221E18] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FFE29A]">
                      <GameIcon name="anvil-impact" className="h-4 w-4 text-[#F5C563]" />
                      Khóa Sửa Sai Ván Đấu · Câu {clinicCursor + 1}/{clinicMistakeIndices.length}
                    </span>
                    <button
                      type="button"
                      onClick={exitMistakeClinic}
                      className="text-[11px] font-bold text-[#C8B99B] underline hover:text-white"
                    >
                      Đóng khóa
                    </button>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#181613]">
                    <div
                      className="h-full rounded-full bg-[#81B64C] transition-all duration-200"
                      style={{
                        width: `${Math.round(
                          ((clinicCursor + (retrySolved ? 1 : 0)) /
                            Math.max(1, clinicMistakeIndices.length)) *
                            100,
                        )}%`,
                      }}
                    />
                  </div>

                  {clinicCompleted ? (
                    <div className="space-y-2 pt-0.5 text-xs">
                      <p className="inline-flex items-start gap-1.5 font-extrabold text-[#B8E68B]">
                        <GameIcon name="laurel-crown" className="mt-0.5 h-4 w-4 shrink-0 text-[#F5C563]" />
                        <span>
                          Xuất sắc! Bạn đã sửa xong toàn bộ {clinicMistakeIndices.length} sai lầm trong ván đấu này!
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={exitMistakeClinic}
                        className="btn-chess-primary w-full py-1.5 text-xs"
                      >
                        Quay lại bảng phân tích
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-[#F5E8CE]">
                        {retryFeedback ??
                          `Trong ván đã đi ${activeMove.san}. Hãy kéo quân đi nước tối ưu hơn!`}
                      </p>

                      {!retrySolved ? (
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const nextHint = clinicHintLevel === 0 ? 1 : 2;
                              setClinicHintLevel(nextHint);
                              const fromSq = activeMove.bestMoveUci.slice(0, 2);
                              const hintSpeech =
                                nextHint === 1
                                  ? `Gợi ý bước một: hãy chú ý quân cờ đang đứng ở ô [${fromSq}].`
                                  : `Gợi ý chi tiết: hãy đi ${activeMove.bestMoveSan} theo mũi tên màu xanh trên bàn cờ!`;
                              setRetryFeedback(hintSpeech);
                              speakMove(hintSpeech, false);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#BAE6FD] hover:bg-[#38BDF8]/25"
                          >
                            {clinicHintLevel === 0 ? (
                              <>
                                <GameIcon name="light-bulb" className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                                <span>Gợi ý quân cần đi</span>
                              </>
                            ) : (
                              <>
                                <GameIcon name="target-arrows" className="h-3.5 w-3.5 shrink-0 text-[#38BDF8]" />
                                <span>Hiện mũi tên đáp án</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextShow = !clinicShowRefutation;
                              setClinicShowRefutation(nextShow);
                              if (nextShow) {
                                speakMove(
                                  resolvePerspectiveCoachSpeech(
                                    activeMove,
                                    playerSide,
                                    report.whiteName,
                                    report.blackName,
                                  ),
                                  false,
                                );
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#FA412D]/45 bg-[#FA412D]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#FFB4AB] hover:bg-[#FA412D]/25"
                          >
                            {clinicShowRefutation ? (
                              <span>Ẩn đòn phạt</span>
                            ) : (
                              <>
                                <GameIcon name="hazard-sign" className="h-3.5 w-3.5 shrink-0 text-[#FA412D]" />
                                <span>Vì sao {activeMove.san} sai?</span>
                              </>
                            )}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (clinicCursor + 1 < clinicMistakeIndices.length) {
                              loadClinicStep(clinicCursor + 1);
                            } else {
                              playMoveSound('victory');
                              setClinicCompleted(true);
                              completeMistakeClinic(clinicMistakeIndices.length);
                              speakMove(
                                `Tuyệt vời! Bạn đã hoàn thành khóa sửa sai ${clinicMistakeIndices.length} tình huống của ván đấu này!`,
                                false,
                              );
                            }
                          }}
                          className="btn-chess-primary w-full py-1.5 text-xs"
                        >
                          {clinicCursor + 1 < clinicMistakeIndices.length ? (
                            `Tình huống tiếp theo (${clinicCursor + 2}/${clinicMistakeIndices.length}) →`
                          ) : (
                            <span className="inline-flex items-center justify-center gap-1.5">
                              <GameIcon name="trophy-cup" className="h-3.5 w-3.5 shrink-0" />
                              <span>Hoàn thành khóa sửa sai &amp; Nhận XP!</span>
                            </span>
                          )}
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                activeMove &&
                !activeSandboxNode &&
                (activeMove.quality === 'blunder' ||
                  activeMove.quality === 'mistake' ||
                  activeMove.quality === 'miss') && (
                  <div className="shrink-0 rounded-lg border border-[#E58F2A]/50 bg-[#E58F2A]/10 p-2.5">
                    {!practiceRetryFen ? (
                      <button
                        type="button"
                        onClick={() => {
                          clearPendingManualSpeech();
                          setIsAutoPlaying(false);
                          resetSandboxVariation();
                          setPracticeRetryFen(activeMove.fenBefore);
                          setRetrySolved(false);
                          setClinicHintLevel(0);
                          setRetryFeedback(null);
                        }}
                        className="btn-chess-primary w-full py-1.5 text-xs"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Tự đi lại sửa nước sai này
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5C563]">
                          <CheckCircle2 className="h-4 w-4 text-[#81B64C]" />
                          {retryFeedback ?? 'Kéo quân trên bàn cờ để tìm nước tốt hơn!'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPracticeRetryFen(null);
                            setRetryFeedback(null);
                            setRetrySolved(false);
                          }}
                          className="text-xs font-bold text-white underline"
                        >
                          Thoát
                        </button>
                      </div>
                    )}
                  </div>
                )
              )}

              {/* Scrollable Lower Stack: Quality Breakdown Table + 2-Column Move List */}
              <div
                ref={lowerStackRef}
                className="flex-1 min-h-[96px] overflow-y-auto space-y-2.5 pr-0.5"
              >
                {/* Bảng Thống Kê Chất Lượng Nước Đi */}
                {qualitySummary && (
                  <div className="rounded-lg border border-[#3B3936] bg-[#21201D] px-2.5 py-2">
                    <div className="mb-1.5 grid grid-cols-12 items-center border-b border-[#302E2B] pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[#8E8C88]">
                      <span
                        className={`col-span-3 text-center ${
                          playerSide === 'w' ? 'text-[#9fd367]' : 'text-[#EBEBEB]'
                        }`}
                      >
                        Trắng{playerSide === 'w' ? ' • Bạn' : ''}
                      </span>
                      <span className="col-span-6 text-center">Chất lượng nước đi</span>
                      <span
                        className={`col-span-3 text-center ${
                          playerSide === 'b' ? 'text-[#9fd367]' : 'text-[#A7A6A2]'
                        }`}
                      >
                        Đen{playerSide === 'b' ? ' • Bạn' : ''}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      {qualitySummary.map((row) => {
                        const hasAny = row.whiteCount + row.blackCount > 0;
                        return (
                          <div
                            key={row.key}
                            onClick={() => {
                              if (hasAny) jumpToNextQualityMove(row.key);
                            }}
                            title={
                              hasAny
                                ? `Bấm để xem nước "${row.labelVi}" trong ván`
                                : undefined
                            }
                            className={`grid grid-cols-12 items-center rounded px-1.5 py-0.5 text-[11px] transition ${
                              hasAny
                                ? 'cursor-pointer hover:bg-[#302E2B]'
                                : 'opacity-65'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={row.whiteCount === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (row.whiteCount > 0) jumpToNextQualityMove(row.key, 'w');
                              }}
                              className="col-span-3 text-center font-mono font-extrabold disabled:cursor-default"
                              style={{
                                color: row.whiteCount > 0 ? row.colorHex : '#666460',
                              }}
                            >
                              {row.whiteCount}
                            </button>

                            <div className="col-span-6 flex items-center justify-center gap-2">
                              <MoveQualityIcon
                                quality={row.key}
                                size={16}
                                title={row.labelVi}
                              />
                              <span className="truncate font-semibold text-[#EBEBEB]">
                                {row.labelVi}
                              </span>
                            </div>

                            <button
                              type="button"
                              disabled={row.blackCount === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (row.blackCount > 0) jumpToNextQualityMove(row.key, 'b');
                              }}
                              className="col-span-3 text-center font-mono font-extrabold disabled:cursor-default"
                              style={{
                                color: row.blackCount > 0 ? row.colorHex : '#666460',
                              }}
                            >
                              {row.blackCount}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 2-Column Move List */}
                <div className="rounded-lg border border-[#3B3936] bg-[#21201D] p-2">
                  <div className="mb-1 px-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#8E8C88]">
                    Biên bản ván đấu (Home / ← / Space / → / End)
                  </div>
                  <div
                    ref={moveListContainerRef}
                    className="relative max-h-[240px] lg:max-h-none overflow-y-auto space-y-0.5 font-mono text-xs pr-0.5"
                  >
                    {sandboxNodes.length > 0 && sandboxAnchorPlyIndex === -1 && (
                      <div
                        data-testid="move-list-variation-subline"
                        className="mb-1.5 ml-2 flex flex-wrap items-center gap-1 rounded-lg border border-[#26C2A3]/45 bg-[#162724] px-2 py-1.5 text-[11px]"
                      >
                        <span className="inline-flex items-center gap-1 font-extrabold text-[#26C2A3]">
                          <GitBranch className="h-3 w-3" />
                          <span>Nhánh thử:</span>
                        </span>
                        {sandboxNodes.map((node, nIdx) => (
                          <button
                            key={node.id}
                            type="button"
                            onClick={() => {
                              setSandboxCursor(nIdx);
                              playMoveSound('move');
                            }}
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono font-bold transition ${
                              nIdx === sandboxCursor
                                ? 'bg-[#26C2A3]/30 text-white ring-1 ring-[#26C2A3]'
                                : 'text-[#BEECE4] hover:bg-[#1E3631]'
                            }`}
                          >
                            {node.quality && <MoveQualityIcon quality={node.quality} size={12} />}
                            <span>
                              {node.moveNumber}
                              {node.side === 'w' ? '.' : '...'}{' '}
                              <SanMoveWithFigurine san={node.san} side={node.side} />
                            </span>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={resetSandboxVariation}
                          title="Đóng nhánh thử"
                          className="ml-auto rounded p-0.5 text-[#9CBAB4] hover:bg-[#24403A] hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                    {moveRows.map((row) => {
                      const showSublineHere =
                        sandboxNodes.length > 0 &&
                        sandboxAnchorPlyIndex !== null &&
                        (row.wIdx === sandboxAnchorPlyIndex || row.bIdx === sandboxAnchorPlyIndex);
                      return (
                        <React.Fragment key={`${row.moveNumber}-${row.wIdx ?? 0}`}>
                          <div className="grid grid-cols-12 items-center gap-1 rounded px-1.5 py-1 odd:bg-[#262421]">
                            <span className="col-span-2 text-[#787570]">{row.moveNumber}.</span>
                            {[
                              { move: row.white, idx: row.wIdx },
                              { move: row.black, idx: row.bIdx },
                            ].map((slot, sIdx) => {
                              if (!slot.move || slot.idx === undefined) {
                                return <span key={sIdx} className="col-span-5" />;
                              }
                              const meta = MOVE_QUALITY_META[slot.move.quality];
                              const isActive =
                                slot.idx === selectedPlyIndex && activeSandboxNode === null;
                              const moveIndex = slot.idx;
                              const highlightText =
                                slot.move.quality === 'brilliant' ||
                                slot.move.quality === 'great' ||
                                slot.move.quality === 'tricky' ||
                                slot.move.quality === 'best' ||
                                slot.move.quality === 'inaccuracy' ||
                                slot.move.quality === 'mistake' ||
                                slot.move.quality === 'miss' ||
                                slot.move.quality === 'blunder';
                              return (
                                <button
                                  key={slot.move.ply}
                                  ref={(el) => {
                                    moveBtnRefs.current[moveIndex] = el;
                                  }}
                                  type="button"
                                  onClick={() => selectPly(moveIndex, report, { manual: true })}
                                  className={`col-span-5 flex items-center gap-1.5 rounded px-2 py-1 text-left transition ${
                                    isActive
                                      ? 'bg-[#3C3A37] font-bold text-white ring-1 ring-[#81B64C]'
                                      : 'text-[#EBEBEB] hover:bg-[#33312E]'
                                  }`}
                                >
                                  <MoveQualityIcon
                                    quality={slot.move.quality}
                                    size={14}
                                    title={meta.labelVi}
                                  />
                                  <span
                                    className="min-w-0 truncate font-bold"
                                    style={
                                      highlightText && !isActive
                                        ? { color: meta.colorHex }
                                        : undefined
                                    }
                                  >
                                    <SanMoveWithFigurine
                                      san={slot.move.san}
                                      side={slot.move.side}
                                    />
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {showSublineHere && (
                            <div
                              data-testid="move-list-variation-subline"
                              className="my-1 ml-3 flex flex-wrap items-center gap-1 rounded-lg border border-[#26C2A3]/45 bg-[#162724] px-2 py-1.5 text-[11px]"
                            >
                              <span className="inline-flex items-center gap-1 font-extrabold text-[#26C2A3]">
                                <GitBranch className="h-3 w-3" />
                                <span>
                                  {sandboxIsReplacement ? 'Thử thay:' : 'Nhánh thử:'}
                                </span>
                              </span>
                              {sandboxNodes.map((node, nIdx) => (
                                <button
                                  key={node.id}
                                  type="button"
                                  onClick={() => {
                                    setSandboxCursor(nIdx);
                                    playMoveSound('move');
                                  }}
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono font-bold transition ${
                                    nIdx === sandboxCursor
                                      ? 'bg-[#26C2A3]/30 text-white ring-1 ring-[#26C2A3]'
                                      : 'text-[#BEECE4] hover:bg-[#1E3631]'
                                  }`}
                                >
                                  {node.quality && (
                                    <MoveQualityIcon quality={node.quality} size={12} />
                                  )}
                                  <span>
                                    {(nIdx === 0 || node.side === 'w') &&
                                      `${node.moveNumber}${node.side === 'w' ? '.' : '...'} `}
                                    <SanMoveWithFigurine san={node.san} side={node.side} />
                                  </span>
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={resetSandboxVariation}
                                title="Quay lại ván gốc"
                                className="ml-auto rounded p-0.5 text-[#9CBAB4] hover:bg-[#24403A] hover:text-white"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Pinned 5-Button Chess.com Transport Footer (|<  <  ▶  >  >|) */}
            <div className="shrink-0 rounded-b-xl border-t border-[#1E1D1A] bg-[#21201D] px-3.5 py-2.5">
              <div className="grid grid-cols-5 gap-2">
                <button
                  type="button"
                  disabled={selectedPlyIndex <= -1}
                  onClick={() => selectPly(-1, report, { manual: true })}
                  title="Về đầu ván (Home)"
                  aria-label="Về đầu ván"
                  className="flex h-9 items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] transition hover:bg-[#3C3A37] hover:text-white disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronFirst className="h-5 w-5" strokeWidth={2.4} />
                </button>

                <button
                  type="button"
                  disabled={!canStepPrev}
                  onClick={handleStepPrev}
                  title="Nước trước (←)"
                  aria-label="Nước trước"
                  className="flex h-9 items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] transition hover:bg-[#3C3A37] hover:text-white disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>

                <button
                  type="button"
                  onClick={toggleAutoPlay}
                  title={isAutoPlaying ? 'Tạm dừng tự chạy (Space)' : 'Tự động phát ván đấu (Space)'}
                  aria-label={isAutoPlaying ? 'Tạm dừng tự chạy' : 'Tự động phát ván đấu'}
                  className={`flex h-9 items-center justify-center rounded-lg transition ${
                    isAutoPlaying
                      ? 'bg-[#81B64C] text-white shadow-[0_0_12px_rgba(129,182,76,0.45)] hover:bg-[#95BB4A]'
                      : 'bg-[#302E2B] text-[#D2D0CC] hover:bg-[#3C3A37] hover:text-white'
                  }`}
                >
                  {isAutoPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={!canStepNext}
                  onClick={handleStepNext}
                  title="Nước tiếp theo (→)"
                  aria-label="Nước tiếp theo"
                  className="flex h-9 items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] transition hover:bg-[#3C3A37] hover:text-white disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronRight className="h-5 w-5" strokeWidth={2.5} />
                </button>

                <button
                  type="button"
                  disabled={selectedPlyIndex >= report.moves.length - 1}
                  onClick={() => selectPly(report.moves.length - 1, report, { manual: true })}
                  title="Tới nước cuối (End)"
                  aria-label="Tới nước cuối"
                  className="flex h-9 items-center justify-center rounded-lg bg-[#302E2B] text-[#D2D0CC] transition hover:bg-[#3C3A37] hover:text-white disabled:pointer-events-none disabled:opacity-40"
                >
                  <ChevronLast className="h-5 w-5" strokeWidth={2.4} />
                </button>
              </div>
            </div>
          </div>

          {/* Floating Sticky Bottom Mobile Bar whenever user scrolls down past the chessboard */}
          {!isDesktopLg && !isBoardVisibleMobile && (
            <div
              data-testid="mobile-sticky-floating-transport"
              className="fixed inset-x-0 bottom-0 z-40 border-t border-[#3B3936] bg-[#1B1A18]/95 px-3 py-2 shadow-[0_-8px_24px_rgba(0,0,0,0.55)] backdrop-blur lg:hidden"
            >
              <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={!canStepPrev}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleStepPrev}
                  aria-label="Nước trước"
                  className="flex h-10 w-11 shrink-0 items-center justify-center rounded-lg bg-[#302E2B] text-[#E5E4E2] transition active:bg-[#3D3A37] disabled:opacity-40"
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={2.5} />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    boardSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#3B3936] bg-[#262421] px-2.5 py-2 text-xs font-bold text-[#EBEBEB] transition active:bg-[#302E2B]"
                >
                  <ChevronUp className="h-4 w-4 shrink-0 text-[#81B64C]" />
                  <span className="truncate">
                    {activeSandboxNode
                      ? `${activeSandboxNode.moveNumber}${activeSandboxNode.side === 'w' ? '.' : '...'} ${activeSandboxNode.san} (Thử) · Lên bàn cờ`
                      : activeMove
                        ? `${activeMove.moveNumber}${activeMove.side === 'w' ? '.' : '...'} ${activeMove.san} · Lên bàn cờ`
                        : 'Lên xem bàn cờ'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!canStepNext}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleStepNext}
                  aria-label="Nước tiếp theo"
                  className="flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg bg-[#81B64C] px-3.5 text-xs font-extrabold text-white shadow-[0_2px_0_#557D31] transition active:bg-[#73A542] disabled:opacity-40"
                >
                  <span>Tiếp</span>
                  <ChevronRight className="h-4 w-4" strokeWidth={2.7} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
