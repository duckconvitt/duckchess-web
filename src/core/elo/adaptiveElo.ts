import { CURRICULUM_STAGES } from '@/data/curriculum';
import {
  ELO_ANCHOR_OPTIONS,
  ELO_PILLAR_META,
  getStageRecommendationByElo,
  getTierByElo,
} from '@/shared/constants';
import type {
  EloAnchorId,
  EloAnswerRecord,
  EloPillar,
  EloPillarScores,
  EloPlacementResult,
  EloQuestion,
  EloSkillScores,
} from '@/shared/types';

export const ELO_TEST_TOTAL_QUESTIONS = 10;

export interface EloCatState {
  mu: number;
  rd: number;
  drift: number;
}

const ALL_PILLARS: readonly EloPillar[] = [
  'rulesSafety',
  'tactics',
  'opening',
  'strategy',
  'endgame',
];

export function createInitialEloCatState(anchorId: EloAnchorId = 'casual'): EloCatState {
  const anchor =
    ELO_ANCHOR_OPTIONS.find((opt) => opt.id === anchorId) ??
    ELO_ANCHOR_OPTIONS.find((opt) => opt.id === 'casual') ??
    ELO_ANCHOR_OPTIONS[1];
  return {
    mu: anchor.mu0,
    rd: anchor.rd0,
    drift: 0,
  };
}

export function computeContinuousAttemptScore(params: {
  solved: boolean;
  skipped: boolean;
  triesUsed: number;
  hintLevelUsed: 0 | 1 | 2;
  solveTimeMs?: number;
}): { score: number; fastBonusElo: number } {
  const { solved, skipped, triesUsed, hintLevelUsed, solveTimeMs } = params;

  if (skipped || !solved) {
    return { score: 0, fastBonusElo: 0 };
  }
  if (hintLevelUsed === 2) {
    return { score: 0.12, fastBonusElo: 0 };
  }
  if (hintLevelUsed === 1) {
    return { score: 0.45, fastBonusElo: 0 };
  }
  if (triesUsed >= 2) {
    return { score: 0.65, fastBonusElo: 0 };
  }

  const fastBonusElo =
    solveTimeMs && solveTimeMs <= 8000
      ? Math.round(6 * (1 - Math.max(1500, Math.min(8000, solveTimeMs)) / 8000))
      : 0;

  return {
    score: 1.0,
    fastBonusElo,
  };
}

export function updateEloCatState(
  state: EloCatState,
  question: Pick<EloQuestion, 'difficultyElo' | 'discrimination'>,
  attempt: { score: number; hintLevelUsed: 0 | 1 | 2; fastBonusElo?: number },
): { nextState: EloCatState; expectedScore: number } {
  const a = question.discrimination ?? 1.0;
  const d = question.difficultyElo;
  const q = Math.LN10 / 200;
  const c = attempt.hintLevelUsed === 2 ? 0.12 : attempt.hintLevelUsed === 1 ? 0.08 : 0;

  const rawE = 1 / (1 + 10 ** ((a * (d - state.mu)) / 200));
  const E = c + (1 - c) * rawE;
  const r = attempt.score - E;

  const nextDrift =
    state.drift * r > 0 ? 0.58 * state.drift + 0.42 * r : 0.2 * state.drift + 0.35 * r;
  const absD = Math.abs(nextDrift);
  const rdPre = Math.min(350, Math.hypot(state.rd, 70 * Math.max(0, absD - 0.24)));

  const pC = Math.max(0.11, Math.min(0.89, rawE));
  const info = (a * q) ** 2 * (1 - 0.5 * c) * pC * (1 - pC);
  const nextRd = Math.max(45, 1 / Math.sqrt(1 / (rdPre * rdPre) + info));

  const stepVar = nextRd ** 2 + (395 * Math.max(0, absD - 0.1)) ** 2;
  const rawDelta = Math.max(-210, Math.min(210, stepVar * (a * q) * r));

  const lowTaper = rawDelta < 0 && state.mu < 410 ? Math.max(0, (state.mu - 275) / 135) : 1;
  const highTaper = rawDelta > 0 && state.mu > 1380 ? Math.max(0, (1715 - state.mu) / 335) : 1;
  const bonus =
    attempt.score === 1 && attempt.hintLevelUsed === 0 ? (attempt.fastBonusElo ?? 0) : 0;

  const nextMu = Math.round(
    Math.max(200, Math.min(1750, state.mu + rawDelta * lowTaper * highTaper + bonus)),
  );

  return {
    nextState: {
      mu: nextMu,
      rd: nextRd,
      drift: nextDrift,
    },
    expectedScore: E,
  };
}

export function resolveQuestionPillar(
  q: Pick<EloQuestion, 'pillar' | 'category'>,
): EloPillar {
  return (
    q.pillar ??
    (q.category === 'openingSafety'
      ? 'rulesSafety'
      : q.category === 'endgame'
        ? 'endgame'
        : 'tactics')
  );
}

export function pickNextCatQuestion(params: {
  bank: EloQuestion[];
  answeredIds: Set<string>;
  mu: number;
  pillarCounts?: Partial<Record<EloPillar, number>>;
  recentSeenIds?: Set<string>;
}): EloQuestion | null {
  const { bank, answeredIds, mu, pillarCounts, recentSeenIds } = params;
  const remaining = bank.filter((q) => !answeredIds.has(q.id));
  if (remaining.length === 0) return null;

  let bestQuestion = remaining[0];
  let bestUtility = -Infinity;

  for (const q of remaining) {
    const a = q.discrimination ?? 1.0;
    const p = 1 / (1 + 10 ** ((a * (q.difficultyElo - mu)) / 200));
    // Normalized 2PL Fisher Information (peaks at 1.0 when a = 1.0 and d === mu)
    const fisherInfo = 4 * a * a * p * (1 - p);

    // 5-Pillar domain coverage balancing
    const pillar = resolveQuestionPillar(q);
    const count = pillarCounts?.[pillar] ?? 0;
    const domainCoverageBonus =
      count === 0 ? 0.38 : count === 1 ? 0.14 : count === 2 ? 0 : -0.22 * (count - 2);

    // Multi-step 2-move calculation activation for mu >= 900
    const isMultiStep = Boolean(q.secondSolutionUci?.length);
    const multiStepBonus = isMultiStep
      ? mu >= 1100
        ? 0.28
        : mu >= 900
          ? 0.2
          : mu < 750
            ? -0.25
            : 0
      : 0;

    // Retake penalty for recently seen items
    const retakePenalty = recentSeenIds?.has(q.id) ? -0.85 : 0;

    // Subtle distance tie-breaker in extreme tails
    const distanceTieBreaker = -0.0002 * Math.abs(q.difficultyElo - mu);

    const utility =
      fisherInfo + domainCoverageBonus + multiStepBonus + retakePenalty + distanceTieBreaker;

    if (utility > bestUtility) {
      bestUtility = utility;
      bestQuestion = q;
    }
  }

  return bestQuestion;
}

export function pickNextAdaptiveQuestion(
  bank: EloQuestion[],
  answeredIds: Set<string>,
  currentEstimateElo: number,
): EloQuestion | null {
  const remaining = bank.filter((q) => !answeredIds.has(q.id));
  if (remaining.length === 0) return null;

  let closest = remaining[0];
  let bestDist = Math.abs(closest.difficultyElo - currentEstimateElo);
  for (const q of remaining) {
    const dist = Math.abs(q.difficultyElo - currentEstimateElo);
    if (dist < bestDist) {
      bestDist = dist;
      closest = q;
    }
  }
  return closest;
}

export function updateRunningEloEstimate(
  currentElo: number,
  questionDifficulty: number,
  isCorrect: boolean,
  stepIndex: number,
): number {
  const kFactor = stepIndex < 2 ? 220 : 160;
  const expected = 1 / (1 + 10 ** ((questionDifficulty - currentElo) / 400));
  const actual = isCorrect ? 1 : 0;
  const next = Math.round(currentElo + kFactor * (actual - expected));
  return Math.max(400, Math.min(1650, next));
}

export function computeEloPlacementResult(
  records: EloAnswerRecord[],
  finalEstimateElo: number,
  finalRd = 65,
): EloPlacementResult {
  const clampedElo = Math.max(200, Math.min(1750, Math.round(finalEstimateElo)));
  const rd = Math.max(45, Math.min(350, Math.round(finalRd)));
  const { tier, labelVi } = getTierByElo(clampedElo);
  const { recommendedStageId, unlockedStageIds } = getStageRecommendationByElo(clampedElo);

  const pillarMus: Record<EloPillar, number> = {
    rulesSafety: clampedElo,
    tactics: clampedElo,
    opening: clampedElo,
    strategy: clampedElo,
    endgame: clampedElo,
  };

  const pillarCounts: Record<EloPillar, number> = {
    rulesSafety: 0,
    tactics: 0,
    opening: 0,
    strategy: 0,
    endgame: 0,
  };

  const pillarScores: EloPillarScores = {
    rulesSafety: 50,
    tactics: 50,
    opening: 50,
    strategy: 50,
    endgame: 50,
  };

  for (const pillar of ALL_PILLARS) {
    const items = records.filter((rec) => resolveQuestionPillar(rec) === pillar);
    pillarCounts[pillar] = items.length;
    const residualSum = items.reduce((sum, rec) => {
      const actual = rec.score ?? (rec.isCorrect ? 1 : 0);
      const expected = rec.expectedScore ?? 0.5;
      return sum + (actual - expected);
    }, 0);
    const muP = Math.max(200, Math.min(1750, clampedElo + 140 * residualSum));
    pillarMus[pillar] = muP;
    pillarScores[pillar] = Math.max(
      12,
      Math.min(99, Math.round(12 + (86 * (muP - 200)) / 1550)),
    );
  }

  const skillScores: EloSkillScores = {
    openingSafety: Math.round((pillarScores.rulesSafety + pillarScores.opening) / 2),
    tactics: Math.round((pillarScores.tactics + pillarScores.strategy) / 2),
    endgame: pillarScores.endgame,
  };

  let strongestPillar: EloPillar = ALL_PILLARS[0];
  for (const p of ALL_PILLARS) {
    const diff = pillarMus[p] - pillarMus[strongestPillar];
    if (
      diff > 0.01 ||
      (Math.abs(diff) <= 0.01 && pillarCounts[p] > pillarCounts[strongestPillar])
    ) {
      strongestPillar = p;
    }
  }

  const remainingPillars = ALL_PILLARS.filter((p) => p !== strongestPillar);
  let weakestPillar: EloPillar = remainingPillars[remainingPillars.length - 1];
  for (const p of remainingPillars) {
    const diff = pillarMus[p] - pillarMus[weakestPillar];
    if (
      diff < -0.01 ||
      (Math.abs(diff) <= 0.01 && pillarCounts[p] > pillarCounts[weakestPillar])
    ) {
      weakestPillar = p;
    }
  }

  const confidenceInterval: [number, number] = [
    Math.max(150, clampedElo - rd),
    Math.min(1850, clampedElo + rd),
  ];
  const confidenceLabelVi =
    rd <= 70 ? 'Độ tin cậy cao' : rd <= 110 ? 'Độ tin cậy khá' : 'Ước lượng sơ bộ';

  const strengthNoteVi = ELO_PILLAR_META[strongestPillar].strengthTextVi;
  const blindSpotNoteVi = ELO_PILLAR_META[weakestPillar].blindSpotTextVi;

  const recStage = CURRICULUM_STAGES.find((s) => s.id === recommendedStageId);
  const freeLessons = recStage?.lessons.filter((l) => l.isFree) ?? [];
  const stageMidpoint = recStage ? (recStage.minElo + recStage.maxElo) / 2 : clampedElo + 1;
  const recLesson =
    clampedElo >= stageMidpoint && freeLessons.length >= 2
      ? freeLessons[1]
      : (freeLessons[0] ?? recStage?.lessons[0]);
  const recommendedLessonId = recLesson?.id ?? 's0-l1';

  const recommendedBotElo = Math.max(
    400,
    Math.min(1700, Math.round((clampedElo - 40) / 50) * 50),
  );

  const remedialStage = CURRICULUM_STAGES.find(
    (s) => s.id === ELO_PILLAR_META[weakestPillar].remedialStageId,
  );

  const actionPlanVi: string[] = [
    `Khởi động tại ${recStage?.titleVi ?? 'Chặng đề xuất'} — vào học ngay "${recLesson?.titleVi ?? 'Ải mở đầu'}" vừa khít với mức ${clampedElo} Elo.`,
    `Bồi đắp trụ cột "${ELO_PILLAR_META[weakestPillar].labelVi}" (${pillarScores[weakestPillar]}/100) thông qua nhóm bài thực hành của ${remedialStage?.titleVi.split(':')[0] ?? 'chặng bổ trợ'}.`,
    `Đấu tập cọ xát với Bot ~${recommendedBotElo} Elo rồi mở Phân Tích Ván để Gia sư chỉ rõ các bước cải thiện tiếp theo.`,
  ];

  const correctTotal = records.filter((r) => r.isCorrect).length;
  const totalCount = records.length;
  const summaryVi =
    correctTotal <= 2
      ? `Qua ${totalCount} thử thách thích ứng, mức thực lực của bạn đạt khoảng ${clampedElo} ± ${rd} Elo (${labelVi}). Học viện đã mở sẵn chặng nền tảng để bạn rèn phản xạ an toàn Vua và tránh mất quân sớm.`
      : clampedElo >= 1150
        ? `Ấn tượng! Bạn chinh phục ${correctTotal}/${totalCount} thử thách, định vị ở mức ${clampedElo} ± ${rd} Elo (${labelVi}). Hệ thống đã mở khóa sẵn ${unlockedStageIds.length} chặng để bạn tập trung vào tính toán chiến thuật và thế trận nâng cao.`
        : `Bạn vượt qua ${correctTotal}/${totalCount} thử thách thích ứng, đạt mức ${clampedElo} ± ${rd} Elo (${labelVi}). Lộ trình đã được cá nhân hóa để phát huy thế mạnh ${ELO_PILLAR_META[strongestPillar].shortVi} và củng cố phần ${ELO_PILLAR_META[weakestPillar].shortVi}.`;

  return {
    estimatedElo: clampedElo,
    tier,
    tierLabelVi: labelVi,
    skillScores,
    recommendedStageId,
    unlockedStageIds,
    summaryVi,
    ratingDeviation: rd,
    confidenceInterval,
    confidenceLabelVi,
    pillarScores,
    strongestPillar,
    weakestPillar,
    strengthNoteVi,
    blindSpotNoteVi,
    recommendedLessonId,
    recommendedBotElo,
    actionPlanVi,
  };
}
