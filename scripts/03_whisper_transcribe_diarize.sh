#!/usr/bin/env bash
set -euo pipefail

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <input_mp3> <output_json> [api_url]" >&2
  echo "Example: $0 reuniao.mp3 reuniao.diarized.json http://localhost:8000" >&2
  exit 1
fi

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.env"

if [[ -f "$env_file" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$env_file"
  set +a
fi

IN_AUDIO="$1"
OUT_JSON="$2"
API_URL="${3:-${WHISPER_API_URL:-http://localhost:8000}}"

log "Verificando arquivo de entrada: $IN_AUDIO"
if [[ ! -f "$IN_AUDIO" ]]; then
  echo "Input not found: $IN_AUDIO" >&2
  exit 1
fi

log "Enviando para whisper-server: $API_URL"
curl --connect-timeout 10 --max-time 7200 -sS "$API_URL/transcribe" \
  -F "file=@${IN_AUDIO}" \
  -F "model=medium" \
  -F "compute_type=float16" \
  -F "diarize=true" \
  -o "$OUT_JSON"

log "Saved diarized transcript to: $OUT_JSON"
