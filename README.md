# Observatório do Cerrado (Back-end)

Back-end HTTP em TypeScript construído com AsterFlow 3.0.0-beta.1, TypeORM, PostgreSQL 16, kfg e MinIO. A API recebe as observações enviadas pelo aplicativo móvel, grava os registros no PostgreSQL e processa as fotos em segundo plano para gerar a imagem redimensionada e a miniatura em JPEG.

## Pré-requisitos

- Bun 1.4 ou superior
- Docker e Docker Compose

Os pacotes do ecossistema (`asterflow`, `@asterflow/*`, `reminist` e `url-ast`) vêm direto do npm.

## Como subir o ambiente local

1. Copie o arquivo de variáveis de ambiente:

```bash
cp .env.example .env
```

O `.env.example` já vem com as credenciais e portas usadas no `docker-compose.yml`. O `kfg` carrega e valida essas variáveis em `src/config.ts`, incluindo limites de imagem, CORS, rate limit e cache.

2. Suba o PostgreSQL 16 e o MinIO:

```bash
docker compose up -d
```

O Compose inicia o PostgreSQL em `127.0.0.1:5432` (banco `cerrado`, schema `observatorio`), a API S3 do MinIO em `127.0.0.1:9100` e o console web em `127.0.0.1:9101`. Um container auxiliar também cria o bucket privado `observatorio-uploads`.

3. Instale as dependências e rode o servidor:

```bash
bun install
bun run dev
```

Antes de subir o servidor, o `predev` executa `bun run generate` (`asterflow generate routes`) para gerar o manifesto em `src/routes.gen.ts` a partir da pasta `routes/`. A API escuta em `http://localhost:3333` por padrão.

Na inicialização, o servidor cria o schema no PostgreSQL caso ainda não exista (`DatabaseBootstrap`), aplica as migrations pendentes (`migrationsRun: true`, `synchronize: false`) e garante as categorias iniciais (`flora`, `fauna` e `landscape`).

## Scripts disponíveis

| Comando | O que faz |
| --- | --- |
| `bun run generate` | Gera o manifesto de rotas em `src/routes.gen.ts` |
| `bun run dev` | Gera o manifesto e inicia o servidor em desenvolvimento |
| `bun run build` | Gera o manifesto e empacota o servidor em `dist/index.mjs` com `tsdown` |
| `bun run start` | Roda o build de produção em `dist/index.mjs` |
| `bun run typecheck` | Gera o manifesto e executa `tsc --noEmit` |
| `bun run test` | Gera o manifesto e roda os testes unitários em `tests/unit` |
| `bun run migration:generate src/database/migrations/Nome` | Gera uma migration a partir das entidades |
| `bun run migration:create src/database/migrations/Nome` | Cria uma migration vazia |
| `bun run migration:run` | Aplica migrations pendentes |
| `bun run migration:revert` | Reverte a última migration aplicada |
| `bun run migration:show` | Mostra o status das migrations |

## Rotas da API

Respostas JSON usam `{ message, data }` em sucesso e `{ error, code, message, details? }` em erro. Parâmetros de rota, query e corpo são validados declarativamente pelo AsterFlow via `.params()`, `.query()` e `.schema()` (retornando `422` quando algum campo falha). A rota de mídia responde `302 Found` para uma URL pré-assinada do S3/MinIO (ou para `CDN_BASE_URL`, se configurado), com objetos versionados por hash e `Cache-Control` definido em `IMMUTABLE_CACHE_CONTROL`. Nenhuma rota exige autenticação.

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/v1/stats` | Totais do acervo (`records`, `pending`, `failed`, `categories`) |
| `GET` | `/v1/records` | Lista observações com filtros (`q`, `category`) e paginação por cursor (`limit`, `cursor`) |
| `POST` | `/v1/records` | Cadastra uma observação com foto (`multipart/form-data`) e responde `202` |
| `GET` | `/v1/records/:id` | Detalhes de uma observação pelo ID numérico |
| `PATCH` | `/v1/records/:id/location` | Atualiza localização e coordenadas usando `expected_revision` |
| `DELETE` | `/v1/records/:id` | Faz soft-delete da observação |
| `GET` | `/v1/records/:id/media` | Redireciona (`302`) para a URL assinada do S3/CDN (`?variant=processed` padrão ou `?variant=thumbnail`) |

No `POST /v1/records`, o servidor inspeciona o arquivo enviado com `sharp` (aceitando JPEG, PNG, WebP, AVIF, GIF, HEIF/HEIC e TIFF), salva o original no S3, cria o registro como `queued` e devolve HTTP `202`. Em seguida, o `ImageProcessor` roda em segundo plano: gera a imagem redimensionada (`PROCESSED_MAX_SIDE`, `PROCESSED_QUALITY`) e a miniatura (`THUMBNAIL_WIDTH`, `THUMBNAIL_QUALITY`) em JPEG (`mozjpeg`), envia as duas para o S3 e marca o registro como `ready` (ou `failed` se algo der errado). Enquanto a imagem não fica pronta, `/v1/records/:id/media` devolve `409 Conflict`.

Na listagem (`GET /v1/records`), o filtro de busca (`q`) ignora acentos e maiúsculas usando a extensão `unaccent` do PostgreSQL. Os registros saem em ordem `createdAt DESC, id DESC`, com `data.next_cursor` para pedir a próxima página.

## Testando as rotas com Bruno

A pasta `bruno/` traz a coleção pronta do [Bruno](https://github.com/usebruno/bruno), já com asserções e scripts que salvam variáveis entre uma chamada e outra.

1. Abra o Bruno e use Open Collection apontando para `bruno/`.
2. Selecione o ambiente `development` (`baseUrl` em `http://localhost:3333`).
3. Com o Docker e `bun run dev` rodando, execute `Records / Create Record`. O script pós-resposta grava `recordId` e `metadataRevision` no ambiente.
4. Execute as demais requisições em `Stats`, `Records` e `Media`, incluindo os testes de MIME inválido (`415`) e conflito de revisão (`409`).

Os arquivos de exemplo para upload (`sample.jpg` e `invalid.txt`) ficam em `bruno/files/`.

## Estrutura do projeto

```text
bruno/               Coleção OpenCollection do Bruno para testar as rotas
routes/v1/           Rotas da API registradas via @asterflow/fs (fora de src/)
src/
├── database/
│   ├── DatabaseBootstrap.ts   Criação do schema antes da inicialização do TypeORM
│   ├── datasource.ts          Instância do DataSource do TypeORM
│   ├── entity/                Entidades Active Record (Base, Category, Observation, ImageFile)
│   ├── migrations/            Migrations do TypeORM (InitSchema)
│   └── seeds/                 Carga inicial de categorias (CategorySeeder)
├── schemas/         Schemas Zod e tipos DTO (record, location, cursor, media e validators/)
├── services/        Storage S3 e processamento de imagem (ImageProcessor)
├── types/           Tipagens TypeScript por domínio (image, storage, observation, cursor)
├── utils/           CursorCodec
├── config.ts        Configuração tipada com kfg
└── index.ts         Inicialização do banco, plugins do AsterFlow e servidor HTTP
```

## Testes

Os testes unitários cobrem `src/config.ts` (`kfg`), schemas Zod, paginação por cursor, processamento multi-formato com `sharp`, assinatura de URLs no S3/CDN e registro das 7 rotas pelo `@asterflow/fs`:

```bash
bun run test
```
