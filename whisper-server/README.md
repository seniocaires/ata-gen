# Whisper Server (Docker Compose)

Este diretório contém o servidor WhisperX exposto via FastAPI.

## 1) Token do Hugging Face e .env

É necessário criar um token no Hugging Face e adicioná-lo ao `.env`.

- Crie um token com permissão de leitura em:
  `https://huggingface.co/settings/tokens`
- Crie o arquivo `.env` (no mesmo diretório deste README) com o token:

```env
HF_TOKEN=hf_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Opcionalmente, você pode ajustar outras variáveis:

```env
DEFAULT_LANGUAGE=pt
DIARIZE_MODEL=pyannote/speaker-diarization-community-1
```

## 2) Aceitar termos dos modelos

Antes de rodar, é necessário aceitar os termos dos modelos no Hugging Face
(usando a mesma conta do token):

- Diarização (obrigatório quando `diarize=true`):
  `pyannote/speaker-diarization-community-1`
  URL para aceitar termos: `https://huggingface.co/pyannote/speaker-diarization-community-1`

- Transcrição (Whisper): o modelo é definido pelo parâmetro `model` da API.
  Os modelos Whisper mais comuns são:
  - `openai/whisper-large-v2`
    URL: `https://huggingface.co/openai/whisper-large-v2`
  - `openai/whisper-large-v3`
    URL: `https://huggingface.co/openai/whisper-large-v3`

Aceite os termos do(s) modelo(s) que você pretende usar.

## 3) Subir o servidor

No diretório `whisper-server`:

```bash
docker compose up -d
```

Para ver o status:

```bash
docker compose ps
```
