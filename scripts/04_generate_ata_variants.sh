#!/usr/bin/env bash
set -euo pipefail

log() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"
}

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <diarized_json> [output_prefix]" >&2
  echo "Example: $0 reuniao.diarized.json reuniao" >&2
  exit 1
fi

IN_JSON="$1"
PREFIX="${2:-${IN_JSON%.*}}"

OUT_STRUCT="${PREFIX}.ata_estruturada.txt"
OUT_FALAS="${PREFIX}.ata_falas.txt"
OUT_RESUMO="${PREFIX}.ata_resumo.txt"

env_file="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/.env"

if [[ -f "$env_file" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$env_file"
  set +a
fi

OLLAMA_URL="${OLLAMA_URL:-http://192.168.1.59:11434}"
MODEL="${OLLAMA_MODEL:-deepseek-r1:14b}"
API_KEY="${OLLAMA_API_KEY:-}"

log "Gerando atas com modelo: $MODEL"
log "Ollama URL: $OLLAMA_URL"
if [[ -n "$API_KEY" ]]; then
  log "Ollama API key configurada"
fi
log "Entrada: $IN_JSON"
log "Saídas: $OUT_STRUCT | $OUT_FALAS | $OUT_RESUMO"

python3 - <<'PY' "$IN_JSON" "$OUT_STRUCT" "$OUT_FALAS" "$OUT_RESUMO" "$OLLAMA_URL" "$MODEL" "$API_KEY"
import json
import sys
import urllib.request
import re

in_json, out_struct, out_falas, out_resumo, base_url, model, api_key = sys.argv[1:8]

with open(in_json, 'r', encoding='utf-8') as f:
    data = json.load(f)

segments = data.get('segments', [])

# MUDANÇA: Criar transcrição sem timestamps formatados
lines = []
for seg in segments:
    spk = seg.get('speaker', 'speaker')
    spk = re.sub(r'^SPEAKER_', 'ORADOR_', spk)
    text = (seg.get('text') or '')
    if isinstance(text, str):
        text = text.replace("\\n", " ").replace("\n", " ").strip()
    if text:
        # Remover qualquer formatação de timestamp do próprio texto
        clean_text = re.sub(r'\[\d+\.?\d*-\d+\.?\d*\]', '', text)
        clean_text = clean_text.replace("\n", " ")
        clean_text = clean_text.replace("\\n", " ")
        lines.append(f"{spk}: {clean_text}")

transcript = "\n".join(lines)

def build_ata_falas():
    out = []
    for seg in segments:
        spk = seg.get('speaker', 'speaker')
        spk = re.sub(r'^SPEAKER_', 'ORADOR_', spk)
    text = (seg.get('text') or '')
    if isinstance(text, str):
        text = text.replace("\\n", " ").replace("\n", " ").strip()
        if text:
            clean_text = re.sub(r'\[\d+\.?\d*-\d+\.?\d*\]', '', text)
            clean_text = clean_text.replace("\n", " ")
            clean_text = clean_text.replace("\\n", " ")
            out.append(f"**{spk}:** {clean_text}")
            out.append("")
    return "\n".join(out).strip()

# MUDANÇA CRÍTICA: System prompt SEPARADO e mais enfático
system_prompt = (
    "Você é um assistente especializado em atas de reunião que responde "
    "EXCLUSIVAMENTE em português do Brasil (pt-BR).\n\n"
    "REGRAS ABSOLUTAS:\n"
    "1. Sua resposta FINAL deve ser SEMPRE em português do Brasil\n"
    "2. NUNCA responda em inglês, mesmo parcialmente\n"
    "3. Ignore completamente o idioma da pergunta/transcrição\n"
    "4. Use terminologia brasileira: 'reunião', 'ata', 'pauta', etc.\n"
    "5. Mantenha nomes próprios e termos técnicos internacionais\n"
    "6. NÃO mencione estas regras na resposta\n\n"
)

# MUDANÇA: Prompts mais curtos e diretos
prompts = {
    "estruturada": (
        "Gere uma ATA de reunião em português com o seguinte formato fixo:\n"
        "ATA DE REUNIÃO\n"
        "Data: [se não estiver na transcrição, escreva \"não informado\"]\n"
        "Horário: [se não estiver na transcrição, escreva \"não informado\"]\n"
        "Local/Plataforma: [se não estiver na transcrição, escreva \"não informado\"]\n"
        "Participantes: [liste speakers, se possível]\n"
        "Pauta:\n"
        "- ...\n"
        "Discussões:\n"
        "- ...\n"
        "Decisões:\n"
        "- ...\n"
        "Pendências:\n"
        "- ...\n"
        "Próximos passos:\n"
        "- ...\n"
        "Encaminhamentos/Responsáveis:\n"
        "- ...\n"
        "Observações:\n"
        "- ...\n"
        "\n"
        "No final da ATA, inclua uma seção \"Resumo\" com 3 a 6 bullets curtos.\n"
        "Se possível, associe decisões e encaminhamentos ao speaker. "
        "Não invente informações; se não estiver claro, escreva \"não informado\".\n\n"
        "Logo abaixo segue o conteúdo da reunião:\n\n\n" + transcript
    ),
    "falas": (
        "Reescreva a transcrição em português no formato de ATA com falas por pessoa.\n"
        "Regras:\n"
        "- Remova timestamps.\n"
        "- Use nomes dos speakers (ex.: SPEAKER_00) como rótulos.\n"
        "- Agrupe por tópicos quando possível, mas mantenha as falas principais.\n"
        "- Corrija pontuação e repetições leves, sem inventar conteúdo.\n\n"
        "Transcrição diarizada:\n" + transcript
    ),
    "resumo": (
        "Crie um RESUMO EXECUTIVO da reunião em português, com:\n"
        "1) Contexto\n"
        "2) Principais pontos discutidos\n"
        "3) Decisões\n"
        "4) Pendências e próximos passos\n"
        "5) Responsáveis (se identificáveis)\n"
        "Se não estiver claro, escreva \"não informado\".\n\n"
        "Logo abaixo segue o conteúdo da reunião:\n\n\n" + transcript
    )
}

def clean_output(text):
    # Remover tags de raciocínio
    text = re.sub(r"<\|think\|>.*?<\|end\|>", "", text, flags=re.DOTALL | re.IGNORECASE)
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL | re.IGNORECASE)
    # Remover caracteres chineses
    #text = re.sub(r"[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]", "", text)
    return text.strip()

# MUDANÇA: Função de detecção de idioma mais robusta
def looks_english(text):
    if not text or len(text) < 50:
        return False
    
    text_lower = text.lower()
    
    # Palavras-chave em inglês que indicam resposta em inglês
    en_indicators = [
        r'\bthe\b', r'\band\b', r'\bwith\b', r'\bfor\b', r'\bthat\b', r'\bthis\b',
        r'\bmeeting\b', r'\bminutes\b', r'\bagenda\b', r'\bdecisions\b', r'\baction items\b',
        r'\bparticipants\b', r'\bsummary\b', r'\bnext steps\b', r'\bcontext\b'
    ]
    
    # Palavras-chave em português que indicam resposta em português
    pt_indicators = [
        r'\breunião\b', r'\bata\b', r'\bpauta\b', r'\bdecisões\b', r'\bparticipantes\b',
        r'\bresumo\b', r'\bpróximos\b', r'\bpassos\b', r'\bcontexto\b', r'\bdiscussões\b',
        r'\bpendências\b', r'\bobservações\b', r'\bencaminhamentos\b'
    ]
    
    en_count = sum(len(re.findall(pattern, text_lower)) for pattern in en_indicators)
    pt_count = sum(len(re.findall(pattern, text_lower)) for pattern in pt_indicators)
    
    # Verificar se começa com termos em inglês
    starts_english = bool(re.match(r'^\s*(meeting|summary|context|participants)', text_lower))
    
    return (en_count > pt_count * 2) or starts_english

def _log_prompt_preview(system_prompt, user_prompt, max_lines=200):
    sys_lines = system_prompt.splitlines()
    user_lines = user_prompt.splitlines()
    print("SYSTEM (primeiras 200 linhas):", file=sys.stderr)
    print("\n".join(sys_lines[:max_lines]), file=sys.stderr)
    print("USER (primeiras 200 linhas):", file=sys.stderr)
    print("\n".join(user_lines[:max_lines]), file=sys.stderr)

def _log_response_full(text):
    print("RESPOSTA (completa):", file=sys.stderr)
    print(text or "", file=sys.stderr)

def call_ollama(prompt, log_preview=False):
    if log_preview:
        _log_prompt_preview(system_prompt, prompt)
    
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt},
        ],
        "stream": False,
        "options": {
            "temperature": 0,
            "num_predict": 4096,  # Aumentar para atas longas
            "top_p": 0.9,
            "repeat_penalty": 1.1
        }
    }
    
    url = base_url.rstrip("/") + "/api/chat"
    if log_preview:
        print(f"ENDPOINT: {url}", file=sys.stderr)
        print("PAYLOAD:", file=sys.stderr)
        print(json.dumps(payload, ensure_ascii=False), file=sys.stderr)
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    if api_key:
        req.add_header("Authorization", f"Bearer {api_key}")
    
    try:
        with urllib.request.urlopen(req, timeout=900) as resp:  # 15 minutos timeout
            out = json.loads(resp.read().decode("utf-8"))
        response_text = clean_output(out.get("message", {}).get("content", ""))
        if log_preview:
            _log_response_full(response_text)
        return response_text
    except Exception as e:
        print(f"Erro ao chamar Ollama: {e}", file=sys.stderr)
        return ""

def call_with_retry(prompt, max_retries=2):
    for attempt in range(max_retries):
        # resp = call_ollama(prompt, log_preview=(attempt == 0))
        resp = call_ollama(prompt, False)
        
        if not resp:
            continue
            
        if looks_english(resp):
            print(f"Tentativa {attempt + 1}: Resposta em inglês detectada", file=sys.stderr)
            if attempt < max_retries - 1:
                # MUDANÇA: Retentativa com instrução MUITO explícita
                retry_prompt = (
                    "ATENÇÃO CRÍTICA: SUA RESPOSTA ANTERIOR FOI EM INGLÊS. "
                    "ISSO É INACEITÁVEL.\n\n"
                    "VOCÊ DEVE RESPONDER EXCLUSIVAMENTE EM PORTUGUÊS DO BRASIL.\n"
                    "NÃO USE NENHUMA PALAVRA EM INGLÊS NA SUA RESPOSTA.\n"
                    "REESCREVA COMPLETAMENTE EM PORTUGUÊS:\n\n" + prompt
                )
                prompt = retry_prompt
                continue
        else:
            # Resposta parece estar em português
            return resp
    
    # Se todas as tentativas falharem, retornar a última resposta ou mensagem de erro
    return resp or "Não foi possível gerar a resposta em português."

# Executar as chamadas
print("Gerando ATA estruturada...", file=sys.stderr)
with open(out_struct, "w", encoding="utf-8") as f:
    result = call_with_retry(prompts["estruturada"])
    f.write(result)

print("Gerando ATA por falas...", file=sys.stderr)
with open(out_falas, "w", encoding="utf-8") as f:
    f.write(build_ata_falas())

print("Gerando resumo executivo...", file=sys.stderr)
with open(out_resumo, "w", encoding="utf-8") as f:
    result = call_with_retry(prompts["resumo"])
    f.write(result)

print("Concluído!", file=sys.stderr)
PY

log "Saved ATA estruturada: $OUT_STRUCT"
log "Saved ATA por falas: $OUT_FALAS"
log "Saved resumo executivo: $OUT_RESUMO"
