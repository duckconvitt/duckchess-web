import { stopSpeech } from './speech';

export type LuffyBossLineCue =
  | '01_intro_t1'
  | '02_intro_t2'
  | '03_intro_t3'
  | '04_gear3'
  | '05_gear4'
  | '06_gear5'
  | '07_attack_1'
  | '08_attack_2'
  | '09_hit_1'
  | '10_hit_2'
  | '11_low_time'
  | '12_no_aid'
  | '13_boss_win_mate'
  | '14_boss_win_time'
  | '15_draw'
  | '16_player_victory'
  | '17_win_mat_2'
  | '18_win_mat_3'
  | '19_win_mat_4'
  | '20_trade_1'
  | '21_trade_2'
  | '22_trade_3'
  | '23_trade_4'
  | '24_check_2'
  | '25_check_3'
  | '26_check_4'
  | '27_player_check_1'
  | '28_player_good_1'
  | '29_player_good_2'
  | '30_castle_1'
  | '31_castle_2'
  | '32_midgame_1'
  | '33_midgame_2'
  | '34_midgame_3'
  | '35_endgame_1'
  | '36_pawn_push_1'
  | '37_gear_taunt'
  | '38_punish_blunder';

export type LuffyLaughKind = 'shishishi' | 'hahaha' | 'gear5';

export const LUFFY_CUE_POOLS = {
  winMaterial: ['07_attack_1', '17_win_mat_2', '18_win_mat_3', '19_win_mat_4'],
  equalTrade: ['20_trade_1', '21_trade_2', '22_trade_3', '23_trade_4'],
  bossCheck: ['08_attack_2', '24_check_2', '25_check_3', '26_check_4'],
  playerCheck: ['27_player_check_1', '09_hit_1'],
  playerStrongHit: ['10_hit_2', '09_hit_1', '29_player_good_2'],
  playerTacticalShot: ['28_player_good_1', '29_player_good_2', '09_hit_1'],
  playerCastle: ['30_castle_1'],
  bossCastle: ['31_castle_2'],
  midgameTense: ['32_midgame_1', '33_midgame_2', '34_midgame_3', '37_gear_taunt'],
  endgameStart: ['35_endgame_1'],
  deepPawnPush: ['36_pawn_push_1'],
  playerBlunderSpotted: ['38_punish_blunder'],
} as const satisfies Record<string, readonly LuffyBossLineCue[]>;

const BOSS_LINE_TEXT_VI: Record<LuffyBossLineCue, string> = {
  '01_intro_t1':
    'Tới đây nào! Muốn lấy giọng đọc của thuyền trưởng Luffy này thì phải thắng được tớ trên bàn cờ 5 phút không đi lại, không gợi ý đã nhé!',
  '02_intro_t2':
    'Chà, cậu lì đòn thật đấy, quay lại thách đấu lần nữa rồi hả? Trận trước làm tớ hơi tốn sức rồi, nhưng tớ vẫn chưa chịu thua đâu, nhào vô đi!',
  '03_intro_t3':
    'Hộc... Cậu dai sức ghê luôn, tới lần thứ 5 vẫn không bỏ cuộc! Tớ đói bụng hơi đuối sức một chút rồi đấy, đây là cơ hội lớn nhất của cậu, đánh hết mình đi!',
  '04_gear3':
    'Bắt đầu nóng người lên rồi đấy! GEAR 3! Cú đấm khổng lồ nghiền ép thẳng vào trung tâm bàn cờ!',
  '05_gear4':
    'Cậu mạnh hơn tớ tưởng đấy, không nương tay được nữa rồi! Bọc Haki Vũ Trang... GEAR 4! Tốc độ và áp lực tấn công tăng gấp đôi, đỡ thử xem!',
  '06_gear5':
    'Nhịp tim này... Trống Giải Phóng vang lên rồi! GEAR 5! Đỉnh cao sức mạnh của tớ đây, giờ thì cả bàn cờ này là sân chơi tự do của tớ!',
  '07_attack_1': 'Sơ hở rồi nhé! Quân cờ này đứng lẻ loi quá, tớ xin gọn luôn đây!',
  '08_attack_2': 'Đòn phản công cao su tới đây — chạy Vua đi đâu bây giờ hả cậu!',
  '09_hit_1': 'Ái chà, đòn vừa rồi gắt đấy! Haki Quan Sát của cậu cũng không phải dạng vừa đâu!',
  '10_hit_2':
    'Đau đấy nhé, dám chém thẳng vào quân chủ lực của tớ luôn! Ván cờ này càng lúc càng cuốn rồi đấy!',
  '11_low_time':
    'Này, đồng hồ của cậu sắp chạm đáy rồi kìa — không ra đòn nhanh là hết giờ trước khi hạ được tớ đấy!',
  '12_no_aid':
    'Đấu với Boss thì không có chuyện xin đi lại hay xem gợi ý đâu nhé — đã đặt tay xuống quân là chiến tới cùng luôn!',
  '13_boss_win_mate':
    'Thắng rồi nhé! Cậu đánh cũng cừ lắm, nghỉ ngơi hồi sức 10 phút đi rồi quay lại đây tái đấu với tớ!',
  '14_boss_win_time':
    'Hết giờ mất rồi! Tốc độ của tớ nhỉnh hơn một nhịp nhé — 10 phút nữa chuẩn bị kỹ hơn rồi quay lại phục thù đi!',
  '15_draw':
    'Hòa cờ rồi! Chưa đánh gục được tớ thì chưa thu phục được giọng đọc đâu nhé — đợi 10 phút hồi sức rồi phân thắng bại lại nào!',
  '16_player_victory':
    'Đỉnh thật sự luôn, tớ thua tâm phục khẩu phục rồi! Cậu bản lĩnh lắm — từ giờ thuyền trưởng Luffy chính thức gia nhập làm gia sư đồng hành cùng cậu trên mọi bàn cờ nhé!',
  '17_win_mat_2':
    'Nhìn thấu hết rồi nhé! Quân cờ này không có ai bọc lót cả, tớ hốt gọn luôn đây!',
  '18_win_mat_3':
    'Cậu mải dâng cao quên mất sườn sau rồi kìa — tớ mượn tạm quân cờ này trước nhé!',
  '19_win_mat_4':
    'Ngon lành luôn! Chộp được quân chủ lực này là gió đổi chiều về phía băng Mũ Rơm rồi!',
  '20_trade_1':
    'Đổi quân sòng phẳng luôn hả? Được thôi, xem ai trụ vững hơn ở khu trung tâm nào!',
  '21_trade_2':
    'Ăn miếng trả miếng ngay lập tức! Cậu chém một nhịp thì tớ cũng đáp trả tới bến luôn!',
  '22_trade_3':
    'Bàn cờ thoáng hẳn ra rồi đấy — giờ mới là lúc đọ bản lĩnh thật sự giữa hai ta!',
  '23_trade_4':
    'Không ai chịu nhường ai nửa bước ở trung cuộc luôn, đánh máu lửa kiểu này đúng ý tớ đấy!',
  '24_check_2':
    'Chiếu Vua ngay này! Đừng hòng ngồi yên an toàn phía sau hàng Tốt nhé!',
  '25_check_3':
    'Cú đấm tầm xa nhắm thẳng vào Vua đây — cậu định che chắn hay chạy đi đâu nào!',
  '26_check_4':
    'Hở đường ngắm trước mặt Vua rồi kìa, tớ chiếu dồn một nhịp cho nóng máy luôn!',
  '27_player_check_1':
    'Ối chà, chiếu thẳng vào Vua của tớ luôn hả? Gắt đấy, để tớ lách khỏi pha này xem sao!',
  '28_player_good_1':
    'Nước cờ vừa rồi hiểm hóc phết đấy — chậm một nhịp nữa thôi là tớ sập bẫy của cậu rồi!',
  '29_player_good_2':
    'Chà, cậu dồn ép rát thật sự luôn! Đúng là đối thủ đáng gờm nhất mà tớ gặp hôm nay!',
  '30_castle_1':
    'Giấu Vua vào góc thành kỹ thế hả? Để xem thành trì ấy chịu nổi mấy đợt sóng tấn công của tớ!',
  '31_castle_2':
    'Dàn đội hình xong xuôi rồi nhé — giờ là lúc kéo toàn bộ chủ lực ra biển lớn giao chiến đây!',
  '32_midgame_1':
    'Thế cờ đang căng như dây đàn luôn — ai chớp được khoảng trống trước là người đó làm chủ vùng biển này!',
  '33_midgame_2':
    'Cậu phòng thủ kín kẽ ghê đấy, để tớ xoay hướng vòng qua cánh bên kia đột kích thử xem!',
  '34_midgame_3':
    'Đấu trí căng não thế này làm tớ đói bụng rồi đấy, nhưng càng gay cấn đánh lại càng sướng tay!',
  '35_endgame_1':
    'Bước vào tàn cuộc rồi đây! Giờ từng quân Tốt tiến lên đều quý giá như kho báu đại hải trình vậy!',
  '36_pawn_push_1':
    'Coi chừng quân Tốt thông đang lao thẳng xuống cuối bàn kìa — cản không kịp là toang ngay đấy!',
  '37_gear_taunt':
    'Nhịp trận đấu đang cuốn lên cực nhanh rồi, giữ vững tay chèo kẻo hụt hơi trước tớ nhé!',
  '38_punish_blunder':
    'Khoan đã... nước vừa rồi của cậu để lộ điểm yếu to đùng luôn, tới lượt tớ phản công đây!',
};

export function getLuffyBossLineTextVi(cue: LuffyBossLineCue): string {
  return BOSS_LINE_TEXT_VI[cue];
}

let bossVoiceAudio: HTMLAudioElement | null = null;
let gear5DrumsAudio: HTMLAudioElement | null = null;
let bossVoiceSeqId = 0;
let isBossSpeakingNow = false;
let drumsActive = false;
let drumsMutedByUser = false;
let drumsBaseVolume = 0.25;
let fadeTimer: number | null = null;

function clearDrumsFadeTimer(): void {
  if (fadeTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(fadeTimer);
    fadeTimer = null;
  }
}

function syncDrumsEffectiveVolume(): void {
  if (!gear5DrumsAudio || !drumsActive) return;
  if (drumsMutedByUser) {
    gear5DrumsAudio.volume = 0;
    return;
  }
  const target = isBossSpeakingNow ? Math.min(0.08, drumsBaseVolume * 0.34) : drumsBaseVolume;
  gear5DrumsAudio.volume = Math.max(0, Math.min(1, target));
}

function getBossVoiceAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!bossVoiceAudio) {
    bossVoiceAudio = new Audio();
    bossVoiceAudio.preload = 'auto';
  }
  return bossVoiceAudio;
}

function getDrumsAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!gear5DrumsAudio) {
    gear5DrumsAudio = new Audio('/assets/bosses/luffy/gear5_drums.mp3');
    gear5DrumsAudio.loop = true;
    gear5DrumsAudio.preload = 'auto';
  }
  return gear5DrumsAudio;
}

export function playLuffyBossLine(
  cue: LuffyBossLineCue,
  options?: {
    withLaugh?: LuffyLaughKind | null;
    volume?: number;
    muted?: boolean;
  },
): string {
  const textVi = BOSS_LINE_TEXT_VI[cue];
  if (typeof window === 'undefined') return textVi;
  const muted = Boolean(options?.muted);
  const vol = Math.max(0, Math.min(1, options?.volume ?? 0.88));
  if (muted || vol <= 0.01) return textVi;

  // Never overlap normal Coach TTS with Boss Luffy's live battle voice
  stopSpeech();

  const audio = getBossVoiceAudio();
  if (!audio) return textVi;

  const seq = ++bossVoiceSeqId;
  const queueUrls: string[] = [];
  if (options?.withLaugh) {
    queueUrls.push(`/assets/bosses/luffy/sfx/laugh_${options.withLaugh}.mp3`);
  }
  queueUrls.push(`/assets/bosses/luffy/lines/${cue}.mp3`);

  let idx = 0;
  isBossSpeakingNow = true;
  syncDrumsEffectiveVolume();

  const playCurrent = () => {
    if (seq !== bossVoiceSeqId) return;
    if (idx >= queueUrls.length) {
      isBossSpeakingNow = false;
      syncDrumsEffectiveVolume();
      return;
    }
    const url = queueUrls[idx];
    idx += 1;
    audio.onended = () => {
      if (seq !== bossVoiceSeqId) return;
      playCurrent();
    };
    audio.onerror = () => {
      if (seq !== bossVoiceSeqId) return;
      playCurrent();
    };
    try {
      audio.pause();
      audio.src = url;
      audio.volume = vol;
      audio.playbackRate = 1.0;
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (seq === bossVoiceSeqId) {
            isBossSpeakingNow = false;
            syncDrumsEffectiveVolume();
          }
        });
      }
    } catch {
      isBossSpeakingNow = false;
      syncDrumsEffectiveVolume();
    }
  };

  playCurrent();
  return textVi;
}

export function startLuffyGear5Drums(options?: {
  muted?: boolean;
  masterVolume?: number;
}): void {
  if (typeof window === 'undefined') return;
  const drums = getDrumsAudio();
  if (!drums) return;

  drumsMutedByUser = Boolean(options?.muted);
  const master = Math.max(0.1, Math.min(1, options?.masterVolume ?? 0.85));
  drumsBaseVolume = Math.min(0.32, Math.max(0.14, master * 0.30));

  if (drumsActive && !drums.paused) {
    syncDrumsEffectiveVolume();
    return;
  }

  clearDrumsFadeTimer();
  drumsActive = true;
  try {
    drums.currentTime = 0;
    drums.playbackRate = 1.0;
    drums.volume = drumsMutedByUser ? 0 : 0.03;
    const p = drums.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        // Autoplay blocked fallback
      });
    }
    if (!drumsMutedByUser) {
      let step = 0;
      fadeTimer = window.setInterval(() => {
        step += 1;
        if (!drumsActive || drumsMutedByUser || step >= 10) {
          clearDrumsFadeTimer();
          syncDrumsEffectiveVolume();
          return;
        }
        const target = isBossSpeakingNow ? drumsBaseVolume * 0.34 : drumsBaseVolume;
        drums.volume = Math.min(target, 0.03 + (target - 0.03) * (step / 10));
      }, 65);
    }
  } catch {
    // Ignore media errors
  }
}

export function setLuffyGear5DrumsUrgency(lowClock: boolean): void {
  if (!gear5DrumsAudio || !drumsActive) return;
  try {
    const targetRate = lowClock ? 1.11 : 1.0;
    if (Math.abs(gear5DrumsAudio.playbackRate - targetRate) > 0.01) {
      gear5DrumsAudio.playbackRate = targetRate;
    }
  } catch {
    // Ignore
  }
}

export function setLuffyGear5DrumsMuted(muted: boolean): void {
  drumsMutedByUser = muted;
  clearDrumsFadeTimer();
  syncDrumsEffectiveVolume();
}

export function stopLuffyGear5Drums(): void {
  drumsActive = false;
  clearDrumsFadeTimer();
  if (gear5DrumsAudio) {
    try {
      gear5DrumsAudio.pause();
      gear5DrumsAudio.currentTime = 0;
    } catch {
      // Ignore
    }
  }
}

export function stopAllLuffyBossAudio(): void {
  bossVoiceSeqId += 1;
  isBossSpeakingNow = false;
  if (bossVoiceAudio) {
    try {
      bossVoiceAudio.onended = null;
      bossVoiceAudio.onerror = null;
      bossVoiceAudio.pause();
      bossVoiceAudio.removeAttribute('src');
      bossVoiceAudio.load();
    } catch {
      // Ignore
    }
  }
  stopLuffyGear5Drums();
}
