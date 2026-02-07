# Audio Server (MP4 -> MP3)

Este servidor recebe um arquivo `.mp4` via HTTP e retorna o áudio em `.mp3`.
A conversão usa a mesma configuração do `scripts/01_extrair_audio.sh`:

- MP3
- 16 kHz
- mono
- qualidade `-q:a 4`

## Como subir o servidor

No diretório `audio-server`:

```bash
docker compose up -d
```

Para ver o status:

```bash
docker compose ps
```

## Como usar

```bash
curl -F "file=@/caminho/para/reuniao.mp4" http://localhost:8002/convert --output reuniao.mp3
```

Health check:

```bash
curl http://localhost:8002/health
```
