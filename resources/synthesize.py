"""Local-only speech. Input is one JSON object; output is length-prefixed PCM WAV chunks."""
from __future__ import annotations
import io
import json
import os
import re
import struct
import sys
import wave
from pathlib import Path

import numpy as np
import sherpa_onnx as sherpa

RATE = 24000
GUIDES = {
    "whale": (
        ["whale-ref"],
        "你好呀，我是大肥鱼！一起出去玩嘛！肚肚空了，能给我一条小鱼吗？",
    ),
    "dragon": (
        ["dragon-greeting", "dragon-cheer", "dragon-playful"],
        "你好，我是白龙！别着急，我陪你一起完成。再陪我一会儿，好不好？",
    ),
}
SPEAKERS = {"mist": 46, "luna": 47, "copper": 50, "rain": 55,
            "morning": 42, "wave": 48, "pine": 60, "night": 70}


def reference(names):
    pieces = []
    for name in names:
        with wave.open("reference/" + name + ".wav", "rb") as f:
            if (f.getnchannels(), f.getframerate(), f.getsampwidth()) != (1, RATE, 2):
                raise ValueError("Expected 24 kHz PCM reference")
            if pieces:
                pieces.append(np.zeros(2400, dtype=np.float32))
            pieces.append(np.frombuffer(f.readframes(f.getnframes()), "<i2").astype(np.float32) / 32768.)
    return np.concatenate(pieces)


def create(voice):
    if voice in GUIDES:
        model = dict(zipvoice=sherpa.OfflineTtsZipvoiceModelConfig(
            tokens="zipvoice/tokens.txt", encoder="zipvoice/encoder.int8.onnx",
            decoder="zipvoice/decoder.int8.onnx", lexicon="zipvoice/lexicon.txt,lexicon-en-us.txt",
            vocoder="vocos.onnx"))
    elif voice in SPEAKERS:
        model = dict(kokoro=sherpa.OfflineTtsKokoroModelConfig(
            model="kokoro/model.int8.onnx", voices="kokoro/voices.bin",
            tokens="kokoro/tokens.txt", lexicon="kokoro/lexicon-zh.txt,kokoro/lexicon-us-en.txt"))
    else:
        raise ValueError("Unknown voice")
    config = sherpa.OfflineTtsConfig(
        model=sherpa.OfflineTtsModelConfig(**model, provider="cpu", num_threads=4))
    if not config.validate():
        raise ValueError("Incomplete model")
    return sherpa.OfflineTts(config)


def split_text(text):
    text = re.sub(r"https?://\S+", "链接", text)
    text = re.sub(r"[\x00-\x1f]+", "。", text).strip()
    text = re.sub(r"\bGPT\b", "G P T", text, flags=re.I)
    current = ""
    for part in re.findall(r"[^。！？!?；;，,]*[。！？!?；;，,]?", text[:3500]):
        if not part:
            continue
        while len(part) > 56:
            cut = part.rfind(" ", 20, 55)
            if cut < 0:
                cut = 48
            yield current + part[:cut]
            current = ""
            part = part[cut:].strip()
        if len(current) + len(part) > 52:
            yield current
            current = ""
        current += part
        if len(current) >= 19 or (len(current) > 5 and current[-1] in "。！？!?"):
            yield current
            current = ""
    if current:
        yield current


def wav_bytes(data, scale, pause):
    samples = np.asarray(data.samples, dtype=np.float32)
    if not 0 < len(samples) <= data.sample_rate * 45:
        raise ValueError("No usable audio")
    if abs(scale - 1) > .001:
        samples = np.interp(np.arange(0, len(samples), scale), np.arange(len(samples)), samples)
    peak = np.max(np.abs(samples))
    if not np.isfinite(peak) or peak < .003:
        raise ValueError("Silent audio")
    samples = samples * min(.90 / peak, 3.5)
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setparams((1, 2, data.sample_rate, 0, "NONE", "not compressed"))
        out.writeframes((samples.clip(-1, 1) * 32767).astype("<i2").tobytes())
        out.writeframes(bytes(2 * int(data.sample_rate * pause)))
    return buf.getvalue()


def generate(job):
    voice = job["voice"]
    speed = min(1.32, max(.74, float(job["speed"])))
    pitch = min(1.17, max(.86, float(job["pitch"])))
    style = job.get("style", "natural")
    pace, shift, gap = {
        "soft": (.92, -.02, .17), "bright": (1.04, .04, .07),
        "calm": (.95, -.04, .14), "natural": (1., 0., .10),
    }.get(style, (1., 0., .1))
    engine = create(voice)
    cfg = sherpa.GenerationConfig()
    if voice in GUIDES:
        names, cfg.reference_text = GUIDES[voice]
        cfg.reference_sample_rate = RATE
        cfg.reference_audio = reference(names)
        cfg.num_steps = 4
    for part in split_text(job["text"]):
        if not any(c.isalnum() for c in part):
            continue
        inflection = .024 if part[-1] in "？?" else .012 if part[-1] in "！!" else 0.
        scale = pitch + shift + inflection
        rate = min(1.42, max(.68, speed * pace / scale))
        if voice in GUIDES:
            cfg.speed = rate
            audio = engine.generate(part, cfg)
        else:
            audio = engine.generate(part, sid=SPEAKERS[voice], speed=rate)
        yield wav_bytes(audio, scale, gap)


if __name__ == "__main__":
    os.chdir(Path(sys.argv[1]).resolve(strict=True))
    job = json.loads(sys.stdin.buffer.read(100_000))
    count = 0
    for clip in generate(job):
        sys.stdout.buffer.write(struct.pack(">I", len(clip)) + clip)
        sys.stdout.buffer.flush()
        count += 1
    sys.exit(0 if count else 2)
