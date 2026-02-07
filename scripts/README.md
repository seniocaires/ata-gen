# Scripts

Este diretório contém scripts para o pipeline de processamento de reunião.

## Dependências

O `scripts/01_extrair_audio.sh` usa:

- `curl`
- servidor `audio-server` em execução
- servidor `ollama-server` em execução
- servidor `whisper-server` em execução
- arquivo `.env` em `scripts/` com `AUDIO_SERVER_URL`, `WHISPER_API_URL`, `OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_API_KEY` e `CONVERT_SERVER_URL`

O `scripts/04_export_docx.sh` usa:

- servidor `convert-server` em execução
- arquivo `build/modelo.docx` (se existir); caso contrário, usa o `reference.docx` do `convert-server`

## Instalação

Ubuntu/Debian:

```bash
sudo apt-get update
sudo apt-get install -y curl pandoc
```

Para validar:

```bash
curl --version
pandoc --version
```

## Configuração

Copie o arquivo de exemplo e ajuste as URLs/variáveis conforme necessário:

```bash
cp scripts/.env.example scripts/.env
```
