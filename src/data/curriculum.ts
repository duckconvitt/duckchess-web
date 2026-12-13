import type { StageMetadata } from '@/shared/types';
import { CURRICULUM_STAGES_A } from './curriculumStagesA';
import { CURRICULUM_STAGES_B } from './curriculumStagesB';

export const CURRICULUM_STAGES: StageMetadata[] = [
  ...CURRICULUM_STAGES_A,
  ...CURRICULUM_STAGES_B,
];

export function findLessonById(lessonId: string) {
  for (const stage of CURRICULUM_STAGES) {
    const found = stage.lessons.find((l) => l.id === lessonId);
    if (found) return { stage, lesson: found };
  }
  return null;
}
