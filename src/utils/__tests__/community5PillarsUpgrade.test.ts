import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { buildCoachMoveNarrative } from '@/core/coach/coachCommentary';
import { chooseBotMove, pickGmSignatureOpeningMove } from '@/core/engine/localEngine';
import { CURRICULUM_STAGES_A } from '@/data/curriculumStagesA';
import { BOARD_THEMES, GM_BOT_PRESETS } from '@/shared/constants';
import type { BoardThemeId, GmLegendId } from '@/shared/types';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function isFideLightSquare(square: string): boolean {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = Number(square[1]);
  return (fileIdx + rankIdx) % 2 === 0;
}

describe('Community 130-Review 5-Pillar Upgrade Verification', () => {
  it('1. enforces FIDE 64-square color parity (white-on-right h1/a8 light, a1/h8 dark, Queen-on-own-color d1 light / d8 dark) and s0-l2-1 dark diagonal text', () => {
    expect(isFideLightSquare('a1')).toBe(false); // a1 DARK
    expect(isFideLightSquare('h1')).toBe(true); // h1 LIGHT ("white on right")
    expect(isFideLightSquare('d1')).toBe(true); // White Queen on LIGHT square d1
    expect(isFideLightSquare('e1')).toBe(false); // White King on DARK square e1
    expect(isFideLightSquare('a8')).toBe(true); // a8 LIGHT ("white on right" from Black's POV)
    expect(isFideLightSquare('h8')).toBe(false); // h8 DARK
    expect(isFideLightSquare('d8')).toBe(false); // Black Queen on DARK square d8
    expect(isFideLightSquare('e8')).toBe(true); // Black King on LIGHT square e8

    // c3-f6 diagonal is strictly dark squares
    for (const sq of ['c3', 'd4', 'e5', 'f6']) {
      expect(isFideLightSquare(sq)).toBe(false);
    }

    const stage0 = CURRICULUM_STAGES_A.find((s) => s.id === 'stage-0');
    const bishopLesson = stage0?.lessons.find((l) => l.id === 's0-l2');
    const bishopStep = bishopLesson?.steps.find((st) => st.id === 's0-l2-1');
    expect(bishopStep).toBeDefined();
    expect(bishopStep?.hintVi).toContain('đường chéo ô tối');
    expect(bishopStep?.wrongMoveFeedbackVi).toContain('đường chéo ô tối');
    expect(bishopStep?.hintVi).not.toContain('đường chéo ô sáng');
  });

  it('2. exposes 6 curated Board Themes with distinct palettes and concise Vietnamese short labels', () => {
    const expectedIds: BoardThemeId[] = [
      'chesscom',
      'lichess',
      'ice',
      'walnut',
      'ocean',
      'contrast',
    ];
    expect(Object.keys(BOARD_THEMES)).toEqual(expectedIds);

    const seenPairs = new Set<string>();
    for (const id of expectedIds) {
      const theme = BOARD_THEMES[id];
      expect(theme.shortVi.length).toBeGreaterThan(0);
      expect(theme.lightHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(theme.darkHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      const pair = `${theme.lightHex.toUpperCase()}_${theme.darkHex.toUpperCase()}`;
      expect(seenPairs.has(pair)).toBe(false);
      seenPairs.add(pair);
    }
  });

  it('3. configures 4 Grandmaster Legend Bosses (Magnus 2850, Hikaru 2800, Tal 2700, Karpov 2750) with signature White & Black opening repertoires', () => {
    const gmIds: GmLegendId[] = ['magnus', 'hikaru', 'tal', 'karpov'];
    expect(Object.keys(GM_BOT_PRESETS)).toEqual(gmIds);
    expect(GM_BOT_PRESETS.magnus.elo).toBe(2850);
    expect(GM_BOT_PRESETS.hikaru.elo).toBe(2800);
    expect(GM_BOT_PRESETS.tal.elo).toBe(2700);
    expect(GM_BOT_PRESETS.karpov.elo).toBe(2750);

    const startFen = new Chess().fen();
    for (const gm of gmIds) {
      const preset = GM_BOT_PRESETS[gm];
      expect(preset.avatarSrc).toBe(`/assets/gms/${gm}.webp`);
      expect(preset.nameVi).toContain(' '); // Full proper Grandmaster name
      const whiteFirst = chooseBotMove(startFen, preset.elo, preset.basePersonality, gm);
      expect(whiteFirst).not.toBeNull();
      const allowedWhiteFirst = preset.preferredWhiteOpeningsUci.map((line) => line[0]);
      expect(allowedWhiteFirst).toContain(whiteFirst!.uci);

      const afterE4 = new Chess();
      afterE4.move('e4');
      const blackReply = chooseBotMove(afterE4.fen(), preset.elo, preset.basePersonality, gm);
      expect(blackReply).not.toBeNull();
      expect(preset.preferredBlackRepliesByFirstMove.e2e4).toContain(blackReply!.uci);
    }

    // Tal plays King's Gambit 1.e4 e5 2.f4
    const talKg = new Chess();
    talKg.move('e4');
    talKg.move('e5');
    expect(pickGmSignatureOpeningMove(talKg.fen(), 'tal')?.uci).toBe('f2f4');

    // Stops forcing signature opening book past 6 plies
    const postBook = new Chess();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4']) {
      postBook.move(san);
    }
    expect(pickGmSignatureOpeningMove(postBook.fen(), 'magnus')).toBeNull();
  });

  it('4. generates varied non-repetitive positional commentary and concrete opponent refutation SAN on blunders/mistakes', () => {
    // Concrete mate punishment explanation: Fool's Mate 1.f3 e5 2.g4?? Qh4#
    const foolsBefore = new Chess();
    foolsBefore.move('f3');
    foolsBefore.move('e5');
    const beforeG4 = new Chess(foolsBefore.fen());
    const playedG4 = foolsBefore.move('g4')!;
    const blunderNarrative = buildCoachMoveNarrative({
      playedMove: playedG4,
      beforeChess: beforeG4,
      afterChess: foolsBefore,
      quality: 'blunder',
      bestMoveSan: 'Nc3',
      cpLoss: 900,
      matDiffPov: 0,
      sacrifice: null,
      punishmentUci: 'd8h4',
    });
    expect(blunderNarrative.coachSpeechVi).toContain('Qh4#');
    expect(blunderNarrative.coachSpeechVi).toContain('Nc3');

    // Varied quiet positional moves across a realistic game sequence (zero identical 6-move spam!)
    const game = new Chess();
    const quietSequence = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6', 'Re1', 'O-O', 'h3', 'd6'];
    const speeches: string[] = [];
    for (const san of quietSequence) {
      const before = new Chess(game.fen());
      const mv = game.move(san)!;
      const narr = buildCoachMoveNarrative({
        playedMove: mv,
        beforeChess: before,
        afterChess: new Chess(game.fen()),
        quality: 'good',
        bestMoveSan: san,
        cpLoss: 8,
        matDiffPov: 0,
        sacrifice: null,
      });
      speeches.push(narr.coachSpeechVi);
    }

    const distinctCount = new Set(speeches).size;
    expect(distinctCount).toBeGreaterThanOrEqual(8);
  });
});
