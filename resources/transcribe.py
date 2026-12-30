"""Offline 16 kHz mono PCM WAV -> UTF-8 text. No network or file names in stdout."""
import io
import os
from pathlib import Path
import sys
import wave
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
import mlx_whisper
import numpy as np

model = Path(sys.argv[1]).resolve(strict=True)
if not (model / 'weights.npz').is_file() or not (model / 'config.json').is_file():
    raise ValueError('Missing local model')
with wave.open(io.BytesIO(sys.stdin.buffer.read(4_000_000)), 'rb') as source:
    if (source.getframerate(), source.getnchannels(), source.getsampwidth()) != (16000, 1, 2):
        raise ValueError('Expected mono 16 kHz PCM16')
    samples = np.frombuffer(source.readframes(source.getnframes()), dtype='<i2').astype(np.float32) / 32768
result = mlx_whisper.transcribe(samples, path_or_hf_repo=str(model), language=None, verbose=None,
                               condition_on_previous_text=False, temperature=0.0)
sys.stdout.buffer.write(result['text'].strip().encode('utf8'))
