# ATA Gen

Este repositório contém utilitários e serviços para transcrição, diarização e geração de atas.

## Sequência (scripts)

![Diagrama sequencial](sequence.png)

## Arquitetura (API/Frontend)

![Diagrama de arquitetura API/Frontend](diagrams/architecture-api-frontend.png)

## Exemplo

![Exemplo](exemplo.png)

## Documentação dos serviços

- `ollama-server/README.md`
- `whisper-server/README.md`
- `audio-server/README.md`
- `convert-server/README.md`
- `scripts/README.md`

## Tornar scripts executáveis

Na raiz do projeto:

```bash
chmod +x run.sh scripts/*.sh
```

## Arquivo de entrada

Antes de rodar os scripts, adicione o arquivo `reuniao.mp4` na pasta `build`.

## Rodar todos os scripts

```bash
./run.sh
```
