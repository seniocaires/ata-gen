# Convert Server (TXT -> DOCX)

Este servidor recebe um arquivo `.txt` e um modelo `.docx` via HTTP e retorna um `.docx`
convertido usando o `pandoc`, replicando a lógica do `scripts/04_export_docx.sh`.

## Como subir o servidor

No diretório `convert-server`:

```bash
docker compose up -d
```

Para ver o status:

```bash
docker compose ps
```

## Como usar

```bash
curl \
  -F "txt=@/caminho/para/ata.txt" \
  -F "modelo=@/caminho/para/modelo.docx" \
  http://localhost:8003/convert \
  --output ata.docx
```

Se não enviar o `modelo`, o servidor usa `convert-server/reference.docx` (montado via volume).

Health check:

```bash
curl http://localhost:8003/health
```
