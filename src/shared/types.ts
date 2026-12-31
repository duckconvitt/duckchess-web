export type AuthProviderType = 'password' | 'google' | 'facebook' | 'quick' | 'guest';

export type AppTab = 'learn' | 'sparring' | 'practice' | 'doctor' | 'profile' | 'settings';

export type BoardThemeId = 'chesscom' | 'lichess' | 'ice' | 'walnut' | 'ocean' | 'contrast';

export type ShopPieceThemeId = 'sweet' | 'wizard';

export type PieceThemeId =
  | 'neo'
  | 'classic'
  | 'wood'
  | 'merida'
  | 'crystal'
  | 'minimal'
  | ShopPieceThemeId;

export type VoiceGender =
  | 'female'
  | 'male'
  | 'mahiru'
  | 'dopamine'
  | 'aatrox'
  | 'rem'
  | 'luffy'
  | 'doraemon';

export type EloTier = 'beginner' | 'novice' | 'intermediate' | 'club' | 'advanced';

export type BotSpeed = 'slow' | 'natural' | 'fast';

export type BotPersonalityId = 'coach' | 'aggressive' | 'solid' | 'tricky';

export type GmLegendId = 'magnus' | 'hikaru' | 'tal' | 'karpov';

export interface GmLegendPreset {
  id: GmLegendId;
  nameVi: string;
  shortNameVi: string;
  titleVi: string;
  avatarSrc: string;
  elo: number;
  basePersonality: BotPersonalityId;
  accentHex: string;
  styleSummaryVi: string;
  selectionNoticeVi: string;
  preferredWhiteOpeningsUci: string[][];
  preferredBlackRepliesByFirstMove: Record<string, string[]>;
}

export interface BotPersonalitySpec {
  id: BotPersonalityId;
  nameVi: string;
  taglineVi: string;
  badgeVi: string;
  iconSrc: string;
  accentHex: string;
  textAccentHex: string;
  selectionNoticeVi: string;
  greetingVi: string;
  checkBanterVi: string;
  captureBanterVi: string;
  endgameBanterVi: string;
}

export type SparringTimeControlId =
  | 'unlimited'
  | 'bullet_1_0'
  | 'blitz_3_2'
  | 'blitz_5_0'
  | 'rapid_10_0';

export interface SparringTimeControlSpec {
  id: SparringTimeControlId;
  labelVi: string;
  shortVi: string;
  initialTimeSec: number;
  incrementSec: number;
  pgnHeader: string;
}

export interface ExternalSparringRequest {
  requestId: number;
  fen: string;
  labelVi: string;
  playerColor?: 'w' | 'b';
  botElo?: number;
  personality?: BotPersonalityId;
}

export type TacticalMotifCategory =
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered'
  | 'deflection'
  | 'back_rank'
  | 'mating_net';

export type PuzzleRunMode = 'blitz_3m' | 'survival_3' | 'themed';

export interface TacticalPuzzleItem {
  id: string;
  titleVi: string;
  difficultyElo: number;
  motif: TacticalMotifCategory;
  motifLabelVi: string;
  fen: string;
  sideToMove: 'w' | 'b';
  promptVi: string;
  hintPieceVi: string;
  hintVi: string;
  totalSteps: 1 | 2;
}

export interface ServerDealtPuzzlePrompt {
  slotKey: string;
  titleVi: string;
  difficultyElo: number;
  motif: TacticalMotifCategory;
  motifLabelVi: string;
  fen: string;
  sideToMove: 'w' | 'b';
  promptVi: string;
  totalSteps: 1 | 2;
}

export interface OpeningMoveStep {
  ply: number;
  uci: string;
  san: string;
  commentVi: string;
  arrows?: BoardArrowAnnotation[];
  highlightSquares?: string[];
}

export interface OpeningTrapSpec {
  titleVi: string;
  triggerPly: number;
  badMoveUci: string;
  badMoveSan: string;
  refutationUcis: string[];
  refutationSans: string[];
  explanationVi: string;
}

export interface OpeningRepertoireEntry {
  id: string;
  ecoCode: string;
  nameVi: string;
  subtitleVi: string;
  playerSide: 'w' | 'b';
  difficultyLabelVi: string;
  keyIdeasVi: string[];
  steps: OpeningMoveStep[];
  trap: OpeningTrapSpec;
}

export interface EndgameDrillEntry {
  id: string;
  titleVi: string;
  categoryLabelVi: string;
  difficultyElo: number;
  goalType: 'win' | 'draw';
  goalBadgeVi: string;
  fen: string;
  playerSide: 'w' | 'b';
  targetMaxMoves: number;
  coachIntroVi: string;
  keyTechniqueVi: string[];
  hintVi: string;
}

export interface DailyQuestProgress {
  dateUtc: string;
  puzzlesSolved: number;
  gamesOrClinicsDone: number;
  lessonsOrOpeningsDone: number;
}

export type MoveQuality =
  | 'brilliant'
  | 'great'
  | 'tricky'
  | 'best'
  | 'excellent'
  | 'book'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface BoardMoveQualityBadge {
  square: string;
  quality: MoveQuality;
  isCheckmate?: boolean;
  winnerKingSquare?: string | null;
  matedKingSquare?: string | null;
}

export type BoardArrowColor = 'orange' | 'green' | 'red' | 'blue' | 'teal' | 'purple';

export interface BoardArrowAnnotation {
  from: string;
  to: string;
  color?: BoardArrowColor;
  /** True when arrow moves along Knight L-geometry (2 squares major axis -> 90° bend -> 1 square minor axis) */
  isKnightL?: boolean;
  opacity?: number;
}

export type TacticalMotif =
  | 'checkmate'
  | 'hanging_piece'
  | 'fork'
  | 'pin'
  | 'center_control'
  | 'king_safety'
  | 'development'
  | 'early_queen'
  | 'promotion'
  | 'material_gain'
  | 'blunder_drop'
  | 'positional';

export interface EloSkillScores {
  openingSafety: number; // 0..100
  tactics: number;       // 0..100
  endgame: number;       // 0..100
}

export type EloPillar = 'rulesSafety' | 'tactics' | 'opening' | 'strategy' | 'endgame';

export type EloAnchorId = 'newcomer' | 'casual' | 'intermediate' | 'club';

export interface EloPillarScores {
  rulesSafety: number; // 0..100
  tactics: number;     // 0..100
  opening: number;     // 0..100
  strategy: number;    // 0..100
  endgame: number;     // 0..100
}

export interface EloQuestion {
  id: string;
  titleVi: string;
  difficultyElo: number;
  category: 'openingSafety' | 'tactics' | 'endgame';
  pillar?: EloPillar;
  /** 2PL discrimination slope `a` (default 1.0, higher e.g. 1.15 for multi-step calculation) */
  discrimination?: number;
  fen: string;
  promptVi: string;
  hintPieceVi?: string;
  hintVi: string;
  solutionUci: string[];
  /** Optional 2-move calculation follow-up after opponent's reply */
  opponentReplyUci?: string;
  secondPromptVi?: string;
  secondHintPieceVi?: string;
  secondHintVi?: string;
  secondSolutionUci?: string[];
  explanationVi: string;
  highlightSquares?: string[];
}

export interface EloAnswerRecord {
  questionId: string;
  difficultyElo: number;
  category: EloQuestion['category'];
  pillar?: EloPillar;
  discrimination?: number;
  isCorrect: boolean;
  skipped: boolean;
  /** Continuous psychometric credit S in [0, 1] accounting for tries & hints */
  score?: number;
  expectedScore?: number;
  triesUsed?: number;
  hintLevelUsed?: 0 | 1 | 2;
  solveTimeMs?: number;
  muAfter?: number;
  rdAfter?: number;
}

export interface EloPlacementResult {
  estimatedElo: number;
  tier: EloTier;
  tierLabelVi: string;
  skillScores: EloSkillScores;
  recommendedStageId: string;
  unlockedStageIds: string[];
  summaryVi: string;
  /** Glicko-2 / Bayesian IRT Uncertainty & 5-Pillar Diagnostic Extensions */
  ratingDeviation?: number;
  confidenceInterval?: [number, number];
  confidenceLabelVi?: string;
  pillarScores?: EloPillarScores;
  strongestPillar?: EloPillar;
  weakestPillar?: EloPillar;
  strengthNoteVi?: string;
  blindSpotNoteVi?: string;
  recommendedLessonId?: string;
  recommendedBotElo?: number;
  actionPlanVi?: string[];
}

export interface LessonStep {
  id: string;
  fen: string;
  orientation: 'white' | 'black';
  instructionVi: string;
  coachMood: 'happy' | 'thinking' | 'warning' | 'celebrate';
  expectedMovesUci: string[];
  opponentReplyUci?: string;
  /** Hint click 1: names the piece to use (e.g. "Hãy dùng Xe [g7]!") while highlighting its square */
  hintPieceVi?: string;
  /** Hint click 2: reveals the target move & tactical reason while drawing the move arrow */
  hintVi: string;
  successFeedbackVi: string;
  wrongMoveFeedbackVi: string;
  highlightSquares?: string[];
  arrowUci?: string;
}

export interface Lesson {
  id: string;
  stageId: string;
  order: number;
  titleVi: string;
  subtitleVi: string;
  durationMinutes: number;
  xpReward: number;
  isFree: boolean;
  sourceRef?: string;
  conceptTags?: string[];
  steps: LessonStep[];
}

export interface StageBossConfig {
  id: string;
  nameVi: string;
  elo: number;
  titleVi: string;
  introSpeechVi: string;
  victorySpeechVi: string;
  xpReward: number;
  initialTimeSec?: number;
  incrementSec?: number;
}

export interface StageMetadata {
  id: string;
  order: number;
  titleVi: string;
  eloRangeLabel: string;
  minElo: number;
  maxElo: number;
  badgeIcon: string;
  descriptionVi: string;
  accentColor: string;
  sourceRef?: string;
  conceptTags?: string[];
  lessons: Lesson[];
  boss: StageBossConfig;
}

export interface AnalyzedMove {
  ply: number;
  moveNumber: number;
  side: 'w' | 'b';
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  cpLoss: number;
  quality: MoveQuality;
  bestMoveUci: string;
  bestMoveSan: string;
  motif: TacticalMotif;
  coachSpeechVi: string;
  highlightSquares: string[];
  /** Chess.com V2 Win% & Multi-PV Diagnostics */
  winPctBefore?: number;
  winPctAfter?: number;
  epLost?: number;
  moveAccuracy?: number;
  mateIn?: number | null;
  secondBestMoveUci?: string | null;
  secondBestWinPctPov?: number | null;
  sacrificedPiece?: 'p' | 'n' | 'b' | 'r' | 'q' | null;
  sacrificedSquare?: string | null;
  netSacrificeCp?: number;
  /** Opponent's reply sharpness (Win% gap between opponent's best defense and 2nd-best defense) */
  oppSharpness?: number;
  /** Chess.com-style tactical & positional pressure arrows + refutation arrows */
  coachArrows?: BoardArrowAnnotation[];
  /** Opponent's strongest immediate punishment UCI after an inaccuracy/mistake/blunder */
  punishmentUci?: string | null;
  /** Deeper tactical breakdown displayed & spoken when clicking "Giải thích" */
  explainSpeechVi?: string;
  /** Neutral third-person / player-named templates so switching perspective updates Coach text instantaneously without re-running engine */
  coachSpeechActorVi?: string;
}

export type MoveQualityCounts = Record<MoveQuality, number>;

export interface GameReviewReport {
  id: string;
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  result: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  whiteEstimatedElo?: number;
  blackEstimatedElo?: number;
  whiteQualityCounts?: MoveQualityCounts;
  blackQualityCounts?: MoveQualityCounts;
  perspectiveSide?: 'w' | 'b';
  initialFen?: string;
  initialEvalCp?: number;
  engineLabel?: string;
  moves: AnalyzedMove[];
  keyMomentPly: number | null;
  summaryVi: string;
}

export interface ChessComGameSummary {
  url: string;
  pgn: string;
  whiteUsername: string;
  blackUsername: string;
  whiteRating: number;
  blackRating: number;
  timeClass: string;
  endTime: number;
  resultLabel: string;
  perspectiveSide?: 'w' | 'b';
  source?: 'chesscom' | 'lichess' | 'pgn';
}

export interface ChessImportHints {
  knownUsernames?: string[];
}

export interface ChessImportResult {
  mode: 'single_game' | 'user_games';
  source: 'chesscom' | 'lichess' | 'pgn';
  username?: string;
  matchedPlayerUsername?: string;
  perspectiveSide: 'w' | 'b';
  pgn: string;
  games: ChessComGameSummary[];
}

export interface UserProfile {
  id: string;
  username?: string;
  publicCode?: string;
  bio?: string;
  displayName: string;
  provider: AuthProviderType;
  hasPassword?: boolean;
  avatarColor: string;
  onboardingCompleted: boolean;
  learnerTrack: 'zero' | 'tested' | null;
  eloRating: number;
  tier: EloTier;
  xp: number;
  streak: number;
  isPro: boolean;
  licenseKey: string | null;
  voiceEnabled: boolean;
  voiceVolume?: number;
  voiceMuted?: boolean;
  voiceGender?: VoiceGender;
  voiceRate?: number;
  recommendedStageId: string;
  unlockedStageIds: string[];
  completedLessonIds: string[];
  completedBossStageIds?: string[];
  lastSkillScores: EloSkillScores | null;
  lastPillarScores?: EloPillarScores | null;
  lastRatingDeviation?: number;
  recentEloQuestionIds?: string[];
  termsAcceptedAt?: string | null;
  privacyAcceptedAt?: string | null;
  consentVersion?: string | null;
  sfxMuted?: boolean;
  puzzleBestBlitz?: number;
  puzzleBestSurvival?: number;
  coordBest60s?: number;
  masteredOpeningIds?: string[];
  completedEndgameIds?: string[];
  dailyQuestProgress?: DailyQuestProgress;
  friendships?: unknown;
  createdAt: string;
}

export interface LuffyBossRaidStatus {
  bossId: 'luffy';
  validFailCount: number;
  totalAttempts: number;
  winsCount: number;
  fullPowerWin: boolean;
  bestWinPly: number | null;
  nextAttemptNumber: number;
  difficultyTier: 1 | 2 | 3;
  gearElos: { 1: number; 3: number; 4: number; 5: number };
  cooldownUntil: string | null;
  remainingCooldownSec: number;
  voiceUnlocked: boolean;
}

export type MatchGameMode = 'sparring' | 'boss' | 'review';

export type MatchOutcome = 'win' | 'loss' | 'draw';

export interface MatchHistoryRecord {
  id: string;
  userId: string;
  mode: MatchGameMode;
  timeLabel: string;
  whiteName: string;
  blackName: string;
  whiteElo?: number;
  blackElo?: number;
  playerSide: 'w' | 'b';
  result: string;
  outcome: MatchOutcome;
  accuracy?: number | null;
  movesCount: number;
  pgn: string;
  playedAt: string;
}

export interface FriendUserSummary {
  id: string;
  username: string;
  publicCode: string;
  displayName: string;
  avatarColor: string;
  eloRating: number;
  tier: EloTier;
  bio?: string;
  isOnline?: boolean;
  createdAt: string;
  relationStatus?: 'none' | 'friends' | 'outgoing_pending' | 'incoming_pending' | 'self';
  friendshipId?: number;
}

export interface FriendshipOverview {
  friends: FriendUserSummary[];
  incoming: FriendUserSummary[];
  outgoing: FriendUserSummary[];
}

export type GemTransactionKind =
  | 'daily_checkin'
  | 'campaign_full'
  | 'luffy_win'
  | 'new_year_lixi'
  | 'sepay_donate'
  | 'voice_chest_open'
  | 'puzzle_leaderboard_reward'
  | 'shop_piece_theme';

export type GemMilestoneKey = 'campaign_full' | 'luffy_win' | 'newyear_lixi_2027';

export type SpecialVoiceId = 'mahiru' | 'dopamine' | 'aatrox' | 'rem' | 'luffy' | 'doraemon';

export type VoiceChestRarity =
  | 'milspec'
  | 'restricted'
  | 'classified'
  | 'covert'
  | 'gold';

export interface VoiceChestPoolItem {
  voiceId: SpecialVoiceId;
  nameVi: string;
  rarity: VoiceChestRarity;
  rarityLabelVi: string;
  colorHex: string;
  weight: number;
  thumbSrc: string;
  taglineVi: string;
  owned?: boolean;
  dropChancePct?: number;
}

export type VoiceChestOutcomeType = 'unlocked' | 'duplicate_code';

export interface VoiceChestHistoryItem {
  id: number;
  voiceId: SpecialVoiceId;
  voiceNameVi: string;
  rarity: VoiceChestRarity;
  rarityLabelVi: string;
  colorHex: string;
  thumbSrc: string;
  outcomeType: VoiceChestOutcomeType;
  giftCode: string | null;
  codeRedeemed: boolean;
  codeRedeemedAt: string | null;
  spentGems: number;
  createdAt: string;
}

export interface VoiceChestOpenResult {
  wonVoiceId: SpecialVoiceId;
  wonVoiceNameVi: string;
  rarity: VoiceChestRarity;
  rarityLabelVi: string;
  colorHex: string;
  spentGems: number;
  outcomeType: VoiceChestOutcomeType;
  giftCode: string | null;
  chestHistoryId: number;
  grant?: string | null;
  unlockedVoices: SpecialVoiceId[];
  status: GemWalletStatus;
  messageVi: string;
}

export interface GemTransactionItem {
  id: number;
  kind: GemTransactionKind;
  deltaGems: number;
  balanceAfter: number;
  noteVi: string;
  createdAt: string;
}

export interface SepayDonateClientConfig {
  configured: boolean;
  bankCode: string;
  accountNumber: string;
  accountHolder: string;
  transferMemo: string;
  minAmountVnd: number;
  vndPerGem: number;
  presetAmountsVnd: number[];
}

export interface GemWalletStatus {
  balance: number;
  totalEarned: number;
  totalDonatedVnd: number;
  checkedInToday: boolean;
  todayDateVn: string;
  checkinStreak: number;
  totalCheckins: number;
  accountSecured: boolean;
  publicCode: string;
  milestones: {
    campaignFull: {
      completedTiles: number;
      totalTiles: number;
      eligible: boolean;
      claimed: boolean;
      rewardGems: number;
    };
    luffyWin: {
      eligible: boolean;
      claimed: boolean;
      rewardGems: number;
    };
    newYear2027Lixi?: {
      eventDateVn: string;
      activeToday: boolean;
      eligible: boolean;
      claimed: boolean;
      claimedGems: number | null;
    };
  };
  recentTransactions: GemTransactionItem[];
  chestHistory?: VoiceChestHistoryItem[];
  ownedPieceThemes?: ShopPieceThemeId[];
  donate: SepayDonateClientConfig;
}

export interface PieceThemePurchaseResult {
  themeId: ShopPieceThemeId;
  themeNameVi: string;
  alreadyOwned: boolean;
  spentGems: number;
  ownedPieceThemes: ShopPieceThemeId[];
  status: GemWalletStatus;
  messageVi: string;
}

export type PuzzleLeaderboardPeriod = 'month';
export type PuzzleLeaderboardMetric = 'blitz_3m' | 'survival_3';

export interface PuzzleSolveProofItem {
  puzzleId: string;
  movesUci: string[];
}

export interface PuzzleRankRewardBadge {
  rewardKind: 'gems' | 'voice_choice';
  gemAmount: number;
  labelVi: string;
  activeForPeriod: boolean;
}

export interface PuzzlePendingVoiceReward {
  id: number;
  periodType: 'month';
  periodKey: string;
  periodDisplayVi: string;
  metric: PuzzleLeaderboardMetric;
  rank: number;
  createdAt: string;
}

export interface PuzzleRecentRewardItem {
  id: number;
  periodType: 'month';
  periodKey: string;
  periodDisplayVi: string;
  metric: PuzzleLeaderboardMetric;
  rank: number;
  rewardKind: 'gems' | 'voice_choice';
  gemAmount: number;
  chosenVoiceId: SpecialVoiceId | null;
  status: 'credited' | 'pending_choice' | 'claimed';
  createdAt: string;
  claimedAt: string | null;
}

export interface PuzzleLeaderboardEntry {
  rank: number;
  publicCode: string;
  username: string;
  displayName: string;
  avatarColor: string;
  eloRating: number;
  scoreValue: number;
  solvedCount: number;
  bestBlitz: number;
  bestSurvival: number;
  runsCount: number;
  updatedAt: string;
  isMe: boolean;
  rewardBadge?: PuzzleRankRewardBadge | null;
}

export interface PuzzleLeaderboardResponse {
  period: PuzzleLeaderboardPeriod;
  periodKey: string;
  metric: PuzzleLeaderboardMetric;
  todayDateVn: string;
  monthKeyVn: string;
  monthlyRewardStartKey: string;
  monthlyRewardActive: boolean;
  totalParticipants: number;
  entries: PuzzleLeaderboardEntry[];
  myEntry: PuzzleLeaderboardEntry | null;
  viewerSecured: boolean;
  pendingVoiceRewards: PuzzlePendingVoiceReward[];
  recentMyRewards: PuzzleRecentRewardItem[];
}

export interface PuzzleClaimVoiceRewardResponse {
  grantId: number;
  periodKey: string;
  voiceId: SpecialVoiceId;
  voiceNameVi: string;
  outcomeType: VoiceChestOutcomeType;
  giftCode: string | null;
  grant?: string | null;
  unlockedVoices: SpecialVoiceId[];
  messageVi: string;
}

export interface PuzzleRunStartResponse {
  runId?: string;
  runToken: string;
  mode: PuzzleRunMode;
  issuedAtMs: number;
  score?: number;
  livesLeft?: number;
  skipAvailable?: boolean;
  puzzle?: ServerDealtPuzzlePrompt | null;
}

export interface PuzzleRunSubmitResponse {
  recorded: boolean;
  reason?: string;
  verifiedCount: number;
  blitzScore: number;
  survivalScore: number;
}

export interface PuzzleMoveAttemptResponse {
  status: 'step_ok' | 'puzzle_solved' | 'wrong_move' | 'skipped' | 'finished' | 'expired';
  stepIdx: 1 | 2;
  score: number;
  livesLeft: number;
  skipAvailable: boolean;
  opponentReplyUci?: string | null;
  correctSolutionUci?: string[] | null;
  explanationVi?: string | null;
  nextPuzzle?: ServerDealtPuzzlePrompt | null;
  runFinished: boolean;
  recordedResult?: PuzzleRunSubmitResponse | null;
}

export interface PuzzlePracticeCheckResponse {
  correct: boolean;
  completedPuzzle: boolean;
  nextStepIdx: 1 | 2;
  opponentReplyUci?: string | null;
  solutionUci?: string[] | null;
  explanationVi?: string | null;
}
