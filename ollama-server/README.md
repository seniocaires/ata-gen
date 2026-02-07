# Ollama Server (Docker Compose)

Este diretório contém um `docker-compose.yml` para subir o servidor do Ollama.
Se você também subiu o Open WebUI, é necessário criar uma API key para usar a API.

## Como iniciar o servidor

No diretório `ollama-server`:

```bash
docker compose up -d
```

Para ver o status dos containers:

```bash
docker compose ps
```

## Como acessar o container

```bash
docker exec -it ollama bash
```

> Se a imagem não tiver `bash`, use:
>
> ```bash
> docker exec -it ollama sh
> ```

## Como fazer o pull do modelo deepseek-r1:14b

Dentro do container:

```bash
ollama pull deepseek-r1:14b
```

Opcionalmente, você pode testar via API local:

```bash
curl http://localhost:11434/api/tags
```

## Open WebUI: criar API key

Para usar a API do Open WebUI, crie uma API key:

1) No Open WebUI, um admin precisa habilitar o recurso de API keys.
2) No perfil do usuário, vá em **Settings → Account** e gere a key.

Depois, configure a variável `OLLAMA_API_KEY` no `scripts/.env`.
