#!/usr/bin/env python3
"""Optional community speech pack for SoulDock. Installs data, never loads remote Python."""
import argparse
import base64
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

MODEL_DATA = {
    "zipvoice.tar.bz2": (327320447, "77219c8b40f4ee8d73a7f902305ff6c1128ef9b54461c41b4ca6ed890b6c2803"),
    "vocos.onnx": (284752173, "bcb3b970e384161c4d634f0bb9e999ff1c471b34c9bc0b1049a5014065ed3cc0"),
    "lexicon-en-us.txt": (636425290, "8b67ae549a465eee78f92ecb74644ad90c3c58ce65f19c68baf85878a10ef73a"),
    "kokoro.tar.bz2": (946901675, "6ea79a9e7384721688b715d0fd4075a057559ca98e82b17760ead993918c777c"),
}
SPEECH = {
    "whale-ref.wav": ("voice/production/reference.wav", "8ea4f165f0db554c9eafe9f1300eaf4dfbb3a42c6d54c2851fac5441b8f99e7a"),
    "dragon-cheer.wav": ("dragon/Voice/cheer.wav", "c48e215dcbe7cd2076cec9fb8dd68f92bf62970159078691c7ce32c0c9953d6d"),
    "dragon-greeting.wav": ("dragon/Voice/greeting.wav", "597318662628f5e2e99ac4b0015ce53eb407a0841404d687f7f2e2540ab893fb"),
    "dragon-playful.wav": ("dragon/Voice/playful.wav", "4fd8b9c186a3497e6fd832bc570d0d1bc437c510358e647c4be93917040ea7c7"),
}
FILES = {
    "kokoro": ["model.int8.onnx", "voices.bin", "tokens.txt", "lexicon-zh.txt", "lexicon-us-en.txt", "LICENSE"],
    "zipvoice": ["decoder.int8.onnx", "encoder.int8.onnx", "lexicon.txt", "tokens.txt"],
}
REVISION = "d7224c1669fa0b8b93ab3a0dfaea444c7ec9c5a6"


def fetch(url, dest, binary=False):
    subprocess.run([
        "/usr/bin/curl", "--fail", "--location", "--silent", "--show-error", "--retry", "2",
        "--connect-timeout", "12", "--max-time", "900", "--proto", "=https", "--proto-redir", "=https",
        "-H", "Accept: application/octet-stream" if binary else "Accept: application/vnd.github+json",
        url, "-o", str(dest)
    ], check=True)


def verify(path, expected):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for data in iter(lambda: f.read(1024 * 512), b""):
            h.update(data)
    if h.hexdigest() != expected:
        raise SystemExit("Integrity check failed: " + path.name)


def setup(root, cache):
    root.mkdir(parents=True, exist_ok=True)
    cache.mkdir(parents=True, exist_ok=True)
    py = root / "env/bin/python"
    if not py.is_file():
        subprocess.run(["uv", "venv", "--python", "3.12", str(root / "env")], check=True)
    subprocess.run(["uv", "pip", "install", "--only-binary", ":all:", "--python", str(py),
                    "sherpa-onnx==2.0.4", "numpy==2.6.0"], check=True)
    staging = Path(tempfile.mkdtemp(dir=root, prefix=".speech-"))
    try:
        for file, (asset, digest) in MODEL_DATA.items():
            src = cache / file
            if not src.is_file():
                fetch(f"https://api.github.com/repos/k2-fsa/sherpa-onnx/releases/assets/{asset}", src, True)
            verify(src, digest)
            if file.endswith(".tar.bz2"):
                name = file.split(".")[0]
                folder = staging / name
                folder.mkdir()
                with tarfile.open(src, "r:bz2") as tar:
                    for member in tar:
                        short = member.name.partition("/")[2]
                        if short not in FILES[name] or not member.isfile():
                            continue
                        with tar.extractfile(member) as f, (folder / short).open("wb") as out:
                            shutil.copyfileobj(f, out)
                if any(not (folder / item).is_file() for item in FILES[name]):
                    raise SystemExit("Missing voice model data")
            else:
                shutil.copyfile(src, staging / file)
        (staging / "reference").mkdir()
        for file, (remote, digest) in SPEECH.items():
            src = cache / file
            if not src.is_file():
                info = cache / (file + ".json")
                fetch("https://api.github.com/repos/Yolanda101/deepseek-whale-pet/contents/assets/" +
                      remote + "?ref=" + REVISION, info)
                src.write_bytes(base64.b64decode(json.loads(info.read_text())["content"]))
            verify(src, digest)
            shutil.copyfile(src, staging / "reference" / file)
        shutil.copyfile(Path(__file__).resolve().parents[1] / "docs" / "VOICES.md", staging / "SOURCES.md")
        for path in staging.rglob("*"):
            if path.is_file():
                output = root / path.relative_to(staging)
                output.parent.mkdir(parents=True, exist_ok=True)
                path.replace(output)
        (root / "VERSION").write_text("1\n")
    finally:
        shutil.rmtree(staging)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description="Local speech. See docs/VOICES.md for usage rights.")
    parser.add_argument("--cache", type=Path, help="Verified offline input directory")
    parser.add_argument("--dest", type=Path,
                        default=Path.home() / "Library/Application Support/SoulDock/Speech")
    args = parser.parse_args()
    if sys.platform != "darwin" or not shutil.which("uv"):
        raise SystemExit("Use macOS with uv installed.")
    with tempfile.TemporaryDirectory() as temp:
        setup(args.dest, args.cache or Path(temp))
    print("Speech pack installed. Reopen SoulDock to select voices.")
