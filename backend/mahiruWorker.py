import base64
import io
import json
import os
import re
import sys
import threading
import warnings

os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"
warnings.filterwarnings("ignore")

# Reserve real stdout strictly for JSON-RPC lines; route all library prints to stderr
_JSON_OUT = sys.stdout
sys.stdout = sys.stderr

import numpy as np
import soundfile as sf
import torch
import torch.nn.functional as F
from importlib.resources import files
from omegaconf import OmegaConf
from f5_tts.infer.utils_infer import load_model, load_vocoder
from f5_tts.model import DiT
from f5_tts.model.utils import convert_char_to_pinyin, list_str_to_idx

if torch.cuda.is_available():
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    torch.backends.cudnn.benchmark = False

_WRITE_LOCK = threading.Lock()
TARGET_SR = 24000
TARGET_RMS = 0.1

DIGITS_VI = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"]


def emit(payload: dict) -> None:
    line = json.dumps(payload, ensure_ascii=True)
    with _WRITE_LOCK:
        _JSON_OUT.write(line + "\n")
        _JSON_OUT.flush()


def _read_two_digits(n: int) -> str:
    if n < 10:
        return DIGITS_VI[n]
    tens, ones = divmod(n, 10)
    if tens == 1:
        if ones == 0:
            return "mười"
        if ones == 5:
            return "mười lăm"
        return f"mười {DIGITS_VI[ones]}"
    prefix = f"{DIGITS_VI[tens]} mươi"
    if ones == 0:
        return prefix
    if ones == 1:
        return f"{prefix} mốt"
    if ones == 4:
        return f"{prefix} tư"
    if ones == 5:
        return f"{prefix} lăm"
    return f"{prefix} {DIGITS_VI[ones]}"


def _read_three_digits(n: int, full_hundreds: bool = False) -> str:
    hundreds, rem = divmod(n, 100)
    if hundreds == 0 and not full_hundreds:
        return _read_two_digits(rem)
    h_str = f"{DIGITS_VI[hundreds]} trăm"
    if rem == 0:
        return h_str
    if rem < 10:
        return f"{h_str} lẻ {DIGITS_VI[rem]}"
    return f"{h_str} {_read_two_digits(rem)}"


def int_to_vietnamese(n: int) -> str:
    if n < 0:
        return f"âm {int_to_vietnamese(-n)}"
    if n < 1000:
        return _read_three_digits(n, full_hundreds=False)
    if n < 1_000_000:
        thousands, rem = divmod(n, 1000)
        t_str = f"{_read_three_digits(thousands, False)} nghìn"
        if rem == 0:
            return t_str
        return f"{t_str} {_read_three_digits(rem, full_hundreds=True)}"
    return " ".join(DIGITS_VI[int(ch)] for ch in str(n) if ch.isdigit())


def expand_numbers_vi(text: str) -> str:
    def repl_pct(m: re.Match) -> str:
        whole = int(m.group(1))
        frac = m.group(2)
        if frac:
            return f"{int_to_vietnamese(whole)} phẩy {int_to_vietnamese(int(frac))} phần trăm"
        return f"{int_to_vietnamese(whole)} phần trăm"

    out = re.sub(r"(\d+)(?:[.,](\d+))?\s*%", repl_pct, text)

    def repl_dec(m: re.Match) -> str:
        whole = int(m.group(1))
        frac_raw = m.group(2)
        if len(frac_raw) > 1 and frac_raw.startswith("0"):
            frac_words = " ".join(DIGITS_VI[int(c)] for c in frac_raw)
        else:
            frac_words = int_to_vietnamese(int(frac_raw))
        return f"{int_to_vietnamese(whole)} phẩy {frac_words}"

    out = re.sub(r"\b(\d+)[.,](\d+)\b", repl_dec, out)
    out = re.sub(r"\b(\d{1,6})\b", lambda m: int_to_vietnamese(int(m.group(1))), out)
    return out


def normalize_for_f5_vi(raw: str) -> str:
    text = expand_numbers_vi(raw)
    text = text.lower()
    text = re.sub(r"[!?]+", ".", text)
    text = re.sub(r"[:;—–()\[\]{}\"'`~#*_|<>]+", ", ", text)
    text = re.sub(r"\s*,\s*,+", ", ", text)
    text = re.sub(r"\s*\.\s*\.+", ". ", text)
    text = re.sub(r"\s+", " ", text).strip(" ,")
    if text and text[-1] not in ".":
        text += "."
    return text


def chunk_vietnamese_text(text: str, max_words: int = 22) -> list[str]:
    sentences = [s.strip(" .") for s in re.split(r"\.\s*", text) if s.strip(" .,")]
    if not sentences:
        return []

    i = 0
    while i < len(sentences) and len(sentences) > 1:
        if len(sentences[i].split()) < 4:
            if i == 0:
                sentences[1] = f"{sentences[0]}, {sentences[1]}"
                del sentences[0]
            else:
                sentences[i - 1] = f"{sentences[i - 1]}, {sentences[i]}"
                del sentences[i]
                i -= 1
        else:
            i += 1

    final_chunks: list[str] = []
    for sent in sentences:
        clauses = [p.strip() for p in sent.split(",") if p.strip()]
        buf: list[str] = []
        for clause in clauses:
            words_now = sum(len(x.split()) for x in buf)
            clause_words = len(clause.split())
            if buf and (words_now + clause_words > max_words):
                joined = ", ".join(buf).strip()
                if not joined.endswith("."):
                    joined += "."
                final_chunks.append(joined)
                buf = [clause]
            else:
                buf.append(clause)
        if buf:
            joined = ", ".join(buf).strip()
            if not joined.endswith("."):
                joined += "."
            final_chunks.append(joined)

    return final_chunks


def infer_mood_from_text(text_lower: str, requested_mood: str) -> str:
    if any(k in text_lower for k in ("thiên tài", "tuyệt đỉnh", "tuyệt vời", "xuất sắc", "chúc mừng", "chiếu hết rồi")):
        return "celebrate"
    if any(k in text_lower for k in ("sai lầm", "bỏ lỡ", "nguy hiểm", "đáng tiếc", "cẩn thận", "bỏ không")):
        return "warning"
    if any(k in text_lower for k in ("gợi ý", "quan sát", "tàn cuộc", "chiến lược", "hãy chú ý")):
        return "thinking"
    if requested_mood in ("celebrate", "warning", "thinking"):
        return requested_mood
    return "happy"


def trim_generated_edges(wav: np.ndarray, threshold: float = 0.008) -> np.ndarray:
    if wav.size < 480:
        return wav
    active = np.where(np.abs(wav) > threshold)[0]
    if active.size == 0:
        return wav
    pad_head = int(0.015 * TARGET_SR)
    pad_tail = int(0.035 * TARGET_SR)
    i0 = max(0, int(active[0]) - pad_head)
    i1 = min(wav.size, int(active[-1]) + pad_tail)
    return wav[i0:i1]


def synthesize_fused_cfg_gpu(
    ref_entry: dict,
    batches: list[str],
    cfm,
    vocoder,
    device: str,
    dtype: torch.dtype,
    nfe_steps: int = 10,
    gen_speed: float = 1.0,
    cfg_strength: float = 2.0,
) -> np.ndarray:
    """
    Fused Batch-2 Classifier-Free Guidance Euler + Sway (-1.0) sampler.
    Executes cond and null_cond in ONE batched DiT pass per step (50% fewer GPU launches)
    with pre-computed reference Mel spectrograms.
    """
    ref_mel = ref_entry["ref_mel"]
    ref_len = ref_entry["ref_len"]
    rms = ref_entry["rms"]
    ref_text = ref_entry["ref_text"]
    ref_text_len = ref_entry["ref_text_len"]
    dit = cfm.transformer

    waves: list[np.ndarray] = []
    with torch.inference_mode():
        t_grid = torch.linspace(0.0, 1.0, nfe_steps + 1, device=device, dtype=dtype)
        t_grid = t_grid - 1.0 * (torch.cos(torch.pi / 2.0 * t_grid) - 1.0 + t_grid)

        for chunk in batches:
            local_speed = 0.85 if len(chunk.encode("utf-8")) < 14 else gen_speed
            final_text = convert_char_to_pinyin([ref_text + chunk])
            text_idx = list_str_to_idx(final_text, cfm.vocab_char_map).to(device)
            text_tokens_len = int((text_idx != -1).sum().item())

            est_gen = int(ref_len / ref_text_len * len(chunk.encode("utf-8")) / local_speed) + 15
            total_dur = min(4096, max(ref_len + 24, text_tokens_len + 2, ref_len + est_gen))

            step_cond = F.pad(ref_mel, (0, 0, 0, total_dur - ref_len), value=0.0)
            cond_cat = torch.cat([step_cond, torch.zeros_like(step_cond)], dim=0)

            text_cond = dit.text_embed(text_idx, total_dur, drop_text=False)
            text_uncond = dit.text_embed(text_idx, total_dur, drop_text=True)
            text_cat = torch.cat([text_cond, text_uncond], dim=0)
            rope = dit.rotary_embed.forward_from_seq_len(total_dur)

            x = torch.randn((1, total_dur, cfm.num_channels), device=device, dtype=dtype)

            for i in range(nfe_steps):
                t_cur = t_grid[i]
                dt = t_grid[i + 1] - t_cur
                t_emb = dit.time_embed(t_cur.expand(2))
                x_cat = torch.cat([x, x], dim=0)
                h = dit.input_embed(x_cat, cond_cat, text_cat, drop_audio_cond=False)
                residual = h if dit.long_skip_connection is not None else None
                for blk in dit.transformer_blocks:
                    h = blk(h, t_emb, mask=None, rope=rope)
                if dit.long_skip_connection is not None:
                    h = dit.long_skip_connection(torch.cat([h, residual], dim=-1))
                out_both = dit.proj_out(dit.norm_out(h, t_emb))
                pred, null_pred = out_both[0:1], out_both[1:2]
                x = x + dt * (pred + (pred - null_pred) * cfg_strength)

            gen_mel = x[:, ref_len:, :].to(torch.float32).permute(0, 2, 1)
            wave_t = vocoder.decode(gen_mel)
            if rms < TARGET_RMS:
                wave_t = wave_t * (rms / TARGET_RMS)
            w_np = trim_generated_edges(wave_t.squeeze().cpu().numpy())
            waves.append(w_np)

    if len(waves) == 1:
        return waves[0]

    xfade = int(0.04 * TARGET_SR)
    out = waves[0]
    for nxt in waves[1:]:
        n_xf = min(xfade, len(out), len(nxt))
        if n_xf <= 16:
            out = np.concatenate([out, nxt])
        else:
            fade_out = np.linspace(1.0, 0.0, n_xf, dtype=np.float32)
            fade_in = np.linspace(0.0, 1.0, n_xf, dtype=np.float32)
            blended = out[-n_xf:] * fade_out + nxt[:n_xf] * fade_in
            out = np.concatenate([out[:-n_xf], blended, nxt[n_xf:]])
    return out


def main() -> None:
    here = os.path.dirname(os.path.abspath(__file__))
    mahiru_dir = os.path.join(here, "voices", "mahiru")
    ckpt_file = os.path.join(mahiru_dir, "model", "model_last_6000h.pt")
    vocab_file = os.path.join(mahiru_dir, "model", "vocab.txt")
    refs_dir = os.path.join(mahiru_dir, "refs")
    manifest_path = os.path.join(refs_dir, "manifest.json")

    if not os.path.exists(ckpt_file) or not os.path.exists(vocab_file) or not os.path.exists(manifest_path):
        emit({"ready": False, "error": "Mahiru model or reference manifest missing"})
        return

    device = "cuda" if torch.cuda.is_available() else "cpu"
    device_label = (
        f"{torch.cuda.get_device_name(0)} (CUDA)" if device == "cuda" else "CPU"
    )

    model_cfg = OmegaConf.load(str(files("f5_tts").joinpath("configs/F5TTS_Base.yaml")))
    vocoder = load_vocoder("vocos", False, None, device)
    cfm = load_model(
        DiT,
        model_cfg.model.arch,
        ckpt_file,
        "vocos",
        vocab_file,
        "euler",
        True,
        device,
    )
    cfm.eval()
    dtype = next(cfm.parameters()).dtype

    with open(manifest_path, "r", encoding="utf-8") as fp:
        manifest = json.load(fp)

    refs_cache: dict[str, dict] = {}
    with torch.inference_mode():
        for mood_key, info in manifest.items():
            wav_path = os.path.join(refs_dir, info["audio"])
            wav_np, _ = sf.read(wav_path, dtype="float32")
            if wav_np.ndim > 1:
                wav_np = wav_np.mean(axis=1)
            t_gpu = torch.from_numpy(wav_np).unsqueeze(0).to(device)
            rms = float(torch.sqrt(torch.mean(torch.square(t_gpu))).item())
            if rms < TARGET_RMS:
                t_gpu = t_gpu * (TARGET_RMS / rms)
            ref_mel = cfm.mel_spec(t_gpu).permute(0, 2, 1).to(dtype)
            r_text = info["text"].strip().lower()
            if not r_text.endswith("."):
                r_text += "."
            r_text += " "
            refs_cache[mood_key] = {
                "ref_mel": ref_mel,
                "ref_len": ref_mel.shape[1],
                "rms": rms,
                "ref_text": r_text,
                "ref_text_len": len(r_text.encode("utf-8")),
            }

    default_ref = refs_cache.get("happy") or next(iter(refs_cache.values()))
    nfe_steps = 10

    try:
        _ = synthesize_fused_cfg_gpu(
            default_ref, ["xin chào bạn."], cfm, vocoder, device, dtype, nfe_steps=nfe_steps
        )
        if device == "cuda":
            torch.cuda.synchronize()
    except Exception:
        pass

    emit(
        {
            "ready": True,
            "device": device_label,
            "modelName": "F5-TTS Vietnamese Turbo (Mahiru)",
            "referenceClips": len(refs_cache),
        }
    )

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            continue

        req_id = req.get("id")
        raw_text = req.get("text", "")
        req_mood = req.get("mood", "happy")
        if not req_id or not str(raw_text).strip():
            if req_id:
                emit({"id": req_id, "error": "Missing text"})
            continue

        try:
            norm_text = normalize_for_f5_vi(str(raw_text))
            batches = chunk_vietnamese_text(norm_text, max_words=22)
            if not batches:
                emit({"id": req_id, "error": "Empty normalized text"})
                continue

            mood = infer_mood_from_text(norm_text, str(req_mood))
            ref_entry = refs_cache.get(mood, default_ref)

            out_wav = synthesize_fused_cfg_gpu(
                ref_entry,
                batches,
                cfm,
                vocoder,
                device,
                dtype,
                nfe_steps=nfe_steps,
                gen_speed=1.0,
            )

            peak = float(np.max(np.abs(out_wav)) + 1e-8)
            if peak > 0.94:
                out_wav = out_wav * (0.91 / peak)

            buf = io.BytesIO()
            sf.write(buf, out_wav, TARGET_SR, format="WAV", subtype="PCM_16")
            wav_bytes = buf.getvalue()

            b64 = base64.b64encode(wav_bytes).decode("ascii")
            step = 65536
            for idx in range(0, len(b64), step):
                emit({"id": req_id, "chunk": b64[idx : idx + step]})
            emit({"id": req_id, "done": True})
        except Exception as exc:
            emit({"id": req_id, "error": str(exc)})


if __name__ == "__main__":
    main()
