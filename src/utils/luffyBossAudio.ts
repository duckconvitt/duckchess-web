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
  | '16_player_victory';

export type LuffyLaughKind = 'shishishi' | 'hahaha' | 'gear5';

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
