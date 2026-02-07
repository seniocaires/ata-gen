#!/usr/bin/env bash
set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
scripts_dir="$root_dir/scripts"
build_dir="$root_dir/build"

if [[ ! -d "$scripts_dir" ]]; then
  echo "Diretório de scripts não encontrado: $scripts_dir" >&2
  exit 1
fi

mkdir -p "$build_dir"

scripts=(
  "$scripts_dir/01_verify.sh"
  "$scripts_dir/02_extrair_audio.sh"
  "$scripts_dir/03_whisper_transcribe_diarize.sh"
  "$scripts_dir/04_generate_ata_variants.sh"
  "$scripts_dir/05_export_docx.sh"
)

labels=(
  "01_verify"
  "02_extrair_audio"
  "03_whisper_transcribe_diarize"
  "04_generate_ata_variants"
  "05_export_docx"
)

for script in "${scripts[@]}"; do
  if [[ ! -f "$script" ]]; then
    echo "Script não encontrado: $script" >&2
    exit 1
  fi
done

run_script() {
  local name="$1"
  local path="$2"
  echo "Executando: $path"
  case "$name" in
    01_verify)
      bash "$path"
      ;;
    02_extrair_audio)
      bash "$path" "$build_dir/reuniao.mp4" "$build_dir/reuniao.mp3"
      ;;
    03_whisper_transcribe_diarize)
      bash "$path" "$build_dir/reuniao.mp3" "$build_dir/reuniao.diarized.json"
      ;;
    04_generate_ata_variants)
      bash "$path" "$build_dir/reuniao.diarized.json" "$build_dir/reuniao"
      ;;
    05_export_docx)
      bash "$path"
      ;;
    *)
      echo "Script desconhecido: $name" >&2
      exit 1
      ;;
  esac
}

echo "Escolha o script para executar:"
echo "0) Todos"
for i in "${!labels[@]}"; do
  printf "%d) %s\n" "$((i + 1))" "${labels[$i]}"
done

read -r -p "Opção: " choice

if [[ "$choice" == "0" ]]; then
  for i in "${!labels[@]}"; do
    run_script "${labels[$i]}" "${scripts[$i]}"
  done
elif [[ "$choice" =~ ^[1-5]$ ]]; then
  idx=$((choice - 1))
  run_script "${labels[$idx]}" "${scripts[$idx]}"
else
  echo "Opção inválida. Use 0 para todos ou 1-5 para escolher um script." >&2
  exit 1
fi
