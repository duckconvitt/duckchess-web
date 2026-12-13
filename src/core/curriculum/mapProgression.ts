import type { AdventureMapNode } from '@/components/IsometricAdventureMap';
import type { StageMetadata } from '@/shared/types';

export interface MapProgressionInput {
  stages: StageMetadata[];
  completedLessonIds: string[];
  completedBossStageIds: string[];
  unlockedStageIds?: string[];
  isPro?: boolean;
}

export interface MapProgressionResult {
  allNodes: AdventureMapNode[];
  stageStartIndices: number[];
  stageBossIndices: number[];
  stageReachableFlags: boolean[];
}

/**
 * Computes strict sequential anti-skip progression across all 64 curriculum tiles (8 stages × 8 tiles).
 * All lessons and bosses are 100% free; unlocking strictly follows sequential completion:
 * - Tile 1 of a stage is reachable only if Stage 0, or the previous stage's Boss is defeated, or the stage
 *   was unlocked by the initial mandatory Elo Placement Test.
 * - Within ANY stage (including Elo-unlocked stages), Lesson k (k >= 2) strictly requires Lesson k-1 completed,
 *   and the Stage Boss strictly requires ALL 7 lessons in that stage completed.
 */
export function buildAdventureMapProgression(
  input: MapProgressionInput,
): MapProgressionResult {
  const completedLessons = new Set(input.completedLessonIds);
  const completedBosses = new Set(input.completedBossStageIds);
  const unlockedStages = new Set(input.unlockedStageIds ?? ['stage-0']);

  const allNodes: AdventureMapNode[] = [];
  const stageStartIndices: number[] = [];
  const stageBossIndices: number[] = [];
  const stageReachableFlags: boolean[] = [];

  let globalCounter = 0;

  input.stages.forEach((stage, sIdx) => {
    const stageStart = globalCounter;
    stageStartIndices.push(stageStart);

    const prevStage = sIdx > 0 ? input.stages[sIdx - 1] : null;
    const isStageReachable =
      sIdx === 0 ||
      (prevStage ? completedBosses.has(prevStage.id) : false) ||
      unlockedStages.has(stage.id);
    stageReachableFlags.push(isStageReachable);

    stage.lessons.forEach((lesson, lIdx) => {
      const gIdx = globalCounter++;
      const isCompleted = completedLessons.has(lesson.id);
      const prevCompleted = gIdx === 0 ? true : allNodes[gIdx - 1].completed;

      const sequenceUnlocked =
        isCompleted || (lIdx === 0 ? isStageReachable : isStageReachable && prevCompleted);
      const sequenceLocked = !sequenceUnlocked;

      allNodes.push({
        id: lesson.id,
        index: gIdx + 1,
        globalIndex: gIdx,
        stageId: stage.id,
        stageOrder: stage.order,
        stageIndex: sIdx,
        localLessonIndex: lIdx,
        stageTitleVi: stage.titleVi,
        titleVi: lesson.titleVi,
        kind: 'lesson',
        completed: isCompleted,
        sequenceLocked,
        proLocked: false,
        unlocked: sequenceUnlocked,
      });
    });

    const bossIdx = globalCounter++;
    stageBossIndices.push(bossIdx);
    const isBossCompleted = completedBosses.has(stage.id);
    const allLessonsDone = stage.lessons.every((l) => completedLessons.has(l.id));
    const bossSequenceUnlocked = isBossCompleted || (isStageReachable && allLessonsDone);

    allNodes.push({
      id: stage.boss.id,
      index: bossIdx + 1,
      globalIndex: bossIdx,
      stageId: stage.id,
      stageOrder: stage.order,
      stageIndex: sIdx,
      localLessonIndex: stage.lessons.length,
      stageTitleVi: stage.titleVi,
      titleVi: `${stage.boss.nameVi} (${stage.boss.elo} Elo)`,
      kind: 'boss',
      bossElo: stage.boss.elo,
      completed: isBossCompleted,
      sequenceLocked: !bossSequenceUnlocked,
      proLocked: false,
      unlocked: bossSequenceUnlocked,
    });
  });

  // Backfill exact 1-based prerequisite tile index for every sequence-locked node
  for (let i = 0; i < allNodes.length; i += 1) {
    const node = allNodes[i];
    if (!node.sequenceLocked) continue;

    const sIdx = node.stageIndex ?? 0;
    const stageStart = stageStartIndices[sIdx] ?? 0;
    let prereqOneBased = i; // default: immediately preceding tile

    if (stageReachableFlags[sIdx]) {
      // Find the earliest uncompleted tile within this reachable stage before i
      for (let j = stageStart; j < i; j += 1) {
        if (!allNodes[j].completed) {
          prereqOneBased = allNodes[j].index;
          break;
        }
      }
    } else {
      // Stage itself isn't unlocked yet -> point to the latest reachable frontier tile before this stage
      for (let j = stageStart - 1; j >= 0; j -= 1) {
        if (!allNodes[j].sequenceLocked && !allNodes[j].completed) {
          prereqOneBased = allNodes[j].index;
          break;
        }
      }
    }

    node.prerequisiteIndex = prereqOneBased;
  }

  return {
    allNodes,
    stageStartIndices,
    stageBossIndices,
    stageReachableFlags,
  };
}

/**
 * Finds the active unlocked frontier tile for a stage (or recommended stage), guaranteed NEVER
 * to land on a sequence-locked tile.
 */
export function resolveActiveFrontierNodeIndex(params: {
  allNodes: AdventureMapNode[];
  stageStartIndices: number[];
  stages: StageMetadata[];
  targetStageId?: string;
}): number {
  const { allNodes, stageStartIndices, stages, targetStageId } = params;
  if (allNodes.length === 0) return 0;

  const recStageIdx = targetStageId
    ? Math.max(0, stages.findIndex((s) => s.id === targetStageId))
    : 0;
  const recStart = stageStartIndices[recStageIdx] ?? 0;

  if (!allNodes[recStart]?.sequenceLocked) {
    const recEnd = stageStartIndices[recStageIdx + 1] ?? allNodes.length;
    for (let i = recStart; i < recEnd; i += 1) {
      if (!allNodes[i].completed && !allNodes[i].sequenceLocked) {
        return i;
      }
    }
    // If entire target stage is completed, continue forward up to the furthest unlocked tile
    for (let i = recEnd; i < allNodes.length; i += 1) {
      if (!allNodes[i].completed && !allNodes[i].sequenceLocked) {
        return i;
      }
    }
    return recStart;
  }

  // Fallback: latest reachable uncompleted tile across all stages
  for (let i = allNodes.length - 1; i >= 0; i -= 1) {
    if (!allNodes[i].sequenceLocked && !allNodes[i].completed) {
      return i;
    }
  }
  return 0;
}
