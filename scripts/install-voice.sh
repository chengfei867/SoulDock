#!/usr/bin/env bash
# Optional voice input for an Apple silicon Mac. No API key is required.
set -euo pipefail
umask 077
if [[ "$(uname -s)" != Darwin || "$(uname -m)" != arm64 ]]; then
  echo 'MLX requires Apple silicon and a native arm64 terminal.' >&2
  exit 1
fi
folder="${SOULDOCK_VOICE_DIR:-$HOME/Library/Application Support/SoulDock/Voice}"
mkdir -p "$folder/model"
if [[ ! -x "$folder/env/bin/python" ]]; then
  if command -v uv >/dev/null; then
    uv venv --python 3.12 "$folder/env"
  else
    python3.12 -m venv "$folder/env"
  fi
fi
if command -v uv >/dev/null; then
  uv pip install --python "$folder/env/bin/python" --only-binary :all: 'mlx-whisper==0.4.3'
else
  "$folder/env/bin/python" -m pip install --only-binary=:all: 'mlx-whisper==0.4.3'
fi
download() {
  local name="$1" hash="$2" out="$folder/model/$1"
  local primary="https://huggingface.co/mlx-community/whisper-base-mlx/resolve/1e3e249fb8d01c655324bd6841b1deadffd6d04c"
  local backup="https://modelscope.cn/models/mlx-community/whisper-base-mlx/resolve/master"
  if [[ -f "$out" && "$(shasum -a 256 "$out" | cut -d' ' -f1)" == "$hash" ]]; then return 0; fi
  for mirror in "$primary" "$backup"; do
    if curl --fail --location --silent --show-error --connect-timeout 9 --max-time 360 --proto '=https' --proto-redir '=https' "$mirror/$name" -o "$out.part" &&
      [[ "$(shasum -a 256 "$out.part" | cut -d' ' -f1)" == "$hash" ]]; then
      mv "$out.part" "$out"
      return 0
    fi
  done
  echo "Download or integrity check failed: $name" >&2
  return 1
}
download config.json 737220a6d958b3ad48e78f840fa991556266983c84ea2ca40e413389c62e4c2f
download weights.npz 2f57d5f3ef473054c638961f90716f4ee415e8108de81313eccb2c5fd62eff0b
"$folder/env/bin/python" -I -c 'import mlx_whisper'
echo 'Ready. Choose MLX Whisper under SoulDock → 偏好设置 → 语音.'
