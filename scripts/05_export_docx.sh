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

if [[ $# -eq 0 ]]; then
  inputs=(
    "$build_dir/reuniao.ata_estruturada.txt"
    "$build_dir/reuniao.ata_falas.txt"
    "$build_dir/reuniao.ata_resumo.txt"
  )
  outputs=(
    "$build_dir/reuniao.ata_estruturada.docx"
    "$build_dir/reuniao.ata_falas.docx"
    "$build_dir/reuniao.ata_resumo.docx"
  )
elif [[ $# -ge 2 ]]; then
  inputs=("$1")
  outputs=("$2")
else
  echo "Usage: $0 <ata_txt> <output_docx>" >&2
  echo "Example: $0 reuniao.ata.txt reuniao.ata.docx" >&2
  exit 1
fi
COMPANY_NAME="PDCase Informática"
LOGO_PATH="logo.jpeg"
REF_DOC="$build_dir/modelo.docx"
CONVERT_URL="${CONVERT_SERVER_URL:-http://localhost:8003/convert}"

log "Convert server URL: $CONVERT_URL"

for i in "${!inputs[@]}"; do
  IN_TXT="${inputs[$i]}"
  OUT_DOCX="${outputs[$i]}"

  log "Convertendo: $IN_TXT -> $OUT_DOCX"
  if [[ ! -f "$IN_TXT" ]]; then
    echo "Input not found: $IN_TXT" >&2
    exit 1
  fi

  if [[ -f "$REF_DOC" ]]; then
    log "Usando modelo: $REF_DOC"
    curl -f -sS \
      -F "txt=@${IN_TXT}" \
      -F "modelo=@${REF_DOC}" \
      "$CONVERT_URL" \
      --output "$OUT_DOCX"
  else
    log "Sem modelo local; usando referência padrão do convert-server"
    curl -f -sS \
      -F "txt=@${IN_TXT}" \
      "$CONVERT_URL" \
      --output "$OUT_DOCX"
  fi

  log "Saved DOCX to: $OUT_DOCX"
done
