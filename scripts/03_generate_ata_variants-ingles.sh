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

log "Gerando atas com modelo: $MODEL"
log "Ollama URL: $OLLAMA_URL"
log "Entrada: $IN_JSON"
log "Saídas: $OUT_STRUCT | $OUT_FALAS | $OUT_RESUMO"

python3 - <<'PY' "$IN_JSON" "$OUT_STRUCT" "$OUT_FALAS" "$OUT_RESUMO" "$OLLAMA_URL" "$MODEL"
import json
import sys
import urllib.request
import re

in_json, out_struct, out_falas, out_resumo, base_url, model = sys.argv[1:7]

with open(in_json, 'r', encoding='utf-8') as f:
    data = json.load(f)

segments = data.get('segments', [])

# MUDANÇA: Criar transcrição sem timestamps formatados
lines = []
for seg in segments:
    spk = seg.get('speaker', 'speaker')
    text = (seg.get('text') or '').strip()
    if text:
        # Remover qualquer formatação de timestamp do próprio texto
        clean_text = re.sub(r'\[\d+\.?\d*-\d+\.?\d*\]', '', text)
        lines.append(f"{spk}: {clean_text}")

transcript = "\n".join(lines)

def build_ata_falas():
    out = []
    for seg in segments:
        spk = seg.get('speaker', 'speaker')
        text = (seg.get('text') or '').strip()
        if text:
            clean_text = re.sub(r'\[\d+\.?\d*-\d+\.?\d*\]', '', text)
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
        "Gere uma ATA de reunião completa em PORTUGUÊS DO BRASIL com base na transcrição abaixo.\n\n"
        "FORMATO EXATO:\n"
        "ATA DE REUNIÃO\n"
        "Data: [extraia da transcrição ou 'não informado']\n"
        "Horário: [extraia da transcrição ou 'não informado']\n"
        "Local/Plataforma: [extraia da transcrição ou 'não informado']\n"
        "Participantes: [liste todos os speakers]\n"
        "Pauta:\n- [tópicos principais]\n"
        "Discussões:\n- [pontos discutidos]\n"
        "Decisões:\n- [decisões tomadas]\n"
        "Pendências:\n- [itens pendentes]\n"
        "Próximos passos:\n- [ações futuras]\n"
        "Encaminhamentos/Responsáveis:\n- [responsáveis por ações]\n"
        "Observações:\n- [observações relevantes]\n\n"
        "RESUMO (3-6 tópicos):\n- ...\n\n"
        "TRANSCRIÇÃO:\n" + transcript
    ),
    
    "resumo": (
        "Crie um RESUMO EXECUTIVO da reunião em PORTUGUÊS DO BRASIL.\n\n"
        "ESTRUTURA:\n"
        "1) CONTEXTO: Objetivo da reunião\n"
        "2) PRINCIPAIS PONTOS: Tópicos discutidos\n"
        "3) DECISÕES: Decisões tomadas\n"
        "4) PENDÊNCIAS: Itens em aberto\n"
        "5) PRÓXIMOS PASSOS: Ações futuras e responsáveis\n\n"
        "TRANSCRIÇÃO:\n" + transcript
    ),
    
    "falas": (
        "Converta a transcrição para formato de ATA com falas por pessoa em PORTUGUÊS DO BRASIL.\n\n"
        "REGRAS:\n"
        "- Use o nome do speaker como cabeçalho\n"
        "- Remova repetições e hesitações\n"
        "- Organize por tópicos quando possível\n"
        "- Mantenha o significado original\n\n"
        "TRANSCRIÇÃO:\n" + transcript
    ),
}

def clean_output(text):
    # Remover tags de raciocínio
    text = re.sub(r"<\|think\|>.*?<\|end\|>", "", text, flags=re.DOTALL | re.IGNORECASE)
    text = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL | re.IGNORECASE)
    # Remover caracteres chineses
    text = re.sub(r"[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]", "", text)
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

def call_ollama(prompt):
    # MUDANÇA: Combinar system prompt com user prompt
    full_prompt = system_prompt + "TAREFA DO USUÁRIO:\n" + prompt
    
    payload = {
        "model": model,
        "prompt": full_prompt,
        "stream": False,
        "options": {
            "temperature": 0,
            "num_predict": 4096,  # Aumentar para atas longas
            "top_p": 0.9,
            "repeat_penalty": 1.1
        }
    }
    
    url = base_url.rstrip("/") + "/api/generate"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    
    try:
        with urllib.request.urlopen(req, timeout=900) as resp:  # 15 minutos timeout
            out = json.loads(resp.read().decode("utf-8"))
        return clean_output(out.get("response", ""))
    except Exception as e:
        print(f"Erro ao chamar Ollama: {e}", file=sys.stderr)
        return ""

def call_with_retry(prompt, max_retries=2):
    for attempt in range(max_retries):
        resp = call_ollama(prompt)
        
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
