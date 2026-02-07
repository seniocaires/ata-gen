#!/usr/bin/env bash
set -euo pipefail

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
build_dir="$root_dir/build"
env_file="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.env"

if [[ -f "$env_file" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$env_file"
  set +a
fi
input_file="$build_dir/reuniao.mp4"
output_file="$build_dir/reuniao.mp3"
server_url="${AUDIO_SERVER_URL:-http://localhost:8002/convert}"

log "Verificando arquivo de entrada: $input_file"
if [[ ! -f "$input_file" ]]; then
  echo "Arquivo não encontrado: $input_file" >&2
  echo "Adicione o arquivo reuniao.mp4 na pasta build antes de continuar." >&2
  exit 1
fi

log "Enviando para o servidor de áudio: $server_url"
curl -f -sS -F "file=@${input_file}" "$server_url" --output "$output_file"

log "Saved audio to: $output_file"
