#!/usr/bin/env bash
set -euo pipefail

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
build_dir="$root_dir/build"
mkdir -p "$build_dir"
input_file="$build_dir/reuniao.mp4"
env_file="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.env"

if [[ -f "$env_file" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$env_file"
  set +a
fi

log "Verificando arquivo de entrada: $input_file"
if [[ ! -f "$input_file" ]]; then
  echo "Arquivo obrigatório não encontrado: $input_file" >&2
  echo "Adicione o arquivo reuniao.mp4 na pasta build antes de continuar." >&2
  exit 1
fi

log "OK: arquivo encontrado"

ollama_url="${OLLAMA_URL:-http://localhost:11434}"
ollama_model="${OLLAMA_MODEL:-deepseek-r1:14b}"
whisper_url="${WHISPER_API_URL:-http://localhost:8000}"
audio_convert_url="${AUDIO_SERVER_URL:-http://localhost:8002/convert}"
convert_url="${CONVERT_SERVER_URL:-http://localhost:8003/convert}"

audio_base_url="$(python3 - <<'PY' "$audio_convert_url"
from urllib.parse import urlparse
import sys
u = urlparse(sys.argv[1])
base = f"{u.scheme}://{u.netloc}"
print(base)
PY
)"

convert_base_url="$(python3 - <<'PY' "$convert_url"
from urllib.parse import urlparse
import sys
u = urlparse(sys.argv[1])
base = f"{u.scheme}://{u.netloc}"
print(base)
PY
)"

log "Verificando whisper-server: $whisper_url"
curl -fsS "$whisper_url/health" >/dev/null || {
  echo "whisper-server indisponível em: $whisper_url" >&2
  exit 1
}

log "Verificando audio-server: $audio_base_url"
curl -fsS "$audio_base_url/health" >/dev/null || {
  echo "audio-server indisponível em: $audio_base_url" >&2
  exit 1
}

log "Verificando convert-server: $convert_base_url"
curl -fsS "$convert_base_url/health" >/dev/null || {
  echo "convert-server indisponível em: $convert_base_url" >&2
  exit 1
}

log "Verificando ollama-server: $ollama_url"
tags_json="$(curl -fsS "$ollama_url/api/tags" || true)"
if [[ -z "$tags_json" ]]; then
  echo "ollama-server indisponível em: $ollama_url" >&2
  exit 1
fi

log "Verificando modelo no ollama-server: $ollama_model"
python3 - <<'PY' "$tags_json" "$ollama_model"
import json
import sys

data = json.loads(sys.argv[1])
model = sys.argv[2]
models = [m.get("name") for m in data.get("models", [])]
if model not in models:
    print(f"Modelo não encontrado no ollama-server: {model}", file=sys.stderr)
    sys.exit(1)
PY

log "Verificações concluídas"
