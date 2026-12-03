# Observatório do Cerrado (Back-end)

API HTTP em TypeScript feita com AsterFlow 3.0.0-beta.0, TypeORM, PostgreSQL 16, kfg e MinIO (S3 local). Recebe observações do aplicativo móvel, valida os metadados, salva os registros no banco e processa as fotos JPEG em segundo plano para gerar a imagem tratada e a miniatura.

## Pré-requisitos

- Bun 1.4 ou superior
- Docker e Docker Compose

As dependências do ecossistema (`asterflow`, `@asterflow/*`, `reminist` e `url-ast`) são instaladas direto do npm.

## Como subir o ambiente local

1. Copie o arquivo de variáveis de ambiente:

```bash
cp .env.example .env
```

Os valores do `.env.example` já batem com as credenciais e portas do `docker-compose.yml`. A validação e o carregamento dessas variáveis (incluindo limites de imagem, CORS, rate limit e cache) ficam a cargo do `kfg` em `src/config/EnvConfig.ts`.

2. Suba o PostgreSQL 16 e o MinIO:

```bash
docker compose up -d
```

O Compose sobe o PostgreSQL em `127.0.0.1:5432` (banco `cerrado`, schema `observatorio`), a API S3 do MinIO em `127.0.0.1:9100`, o console web em `127.0.0.1:9101` e um container de inicialização que cria o bucket privado `observatorio-uploads`.

3. Instale as dependências e inicie o servidor:

```bash
bun install
bun run dev
```

O `predev` roda `bun run generate` (`asterflow generate`) para montar o manifesto de rotas em `src/routes.gen.ts` antes de subir o servidor. Por padrão, a API escuta em `http://localhost:3333`.

Ao iniciar, o servidor garante a existência do schema no PostgreSQL (`DatabaseBootstrap`), aplica as migrations pendentes (`migrationsRun: true`, com `synchronize: false`) e cadastra as categorias padrão (`flora`, `fauna` e `landscape`) se ainda não existirem.

## Scripts disponíveis

| Comando | O que faz |
| --- | --- |
| `bun run generate` | Gera o manifesto de rotas em `src/routes.gen.ts` |
| `bun run dev` | Gera o manifesto e sobe o servidor em desenvolvimento |
| `bun run build` | Gera o manifesto e empacota o servidor em `dist/index.mjs` com `tsdown` |
| `bun run start` | Executa o build de produção em `dist/index.mjs` |
| `bun run typecheck` | Gera o manifesto e roda `tsc --noEmit` |
| `bun run test` | Gera o manifesto e executa os testes unitários em `tests/unit` |
| `bun run migration:generate src/database/migrations/Nome` | Gera uma migration comparando as entidades com o banco |
| `bun run migration:create src/database/migrations/Nome` | Cria uma migration vazia |
| `bun run migration:run` | Aplica migrations pendentes |
| `bun run migration:revert` | Reverte a última migration aplicada |
| `bun run migration:show` | Lista o estado das migrations |

## Rotas da API

As respostas JSON seguem o formato `{ message, data }` em sucesso e `{ error, code, message, details? }` em erro. As rotas de mídia respondem `302 Found` apontando para uma URL pré-assinada do MinIO/S3 (ou para `CDN_BASE_URL` quando configurado), com objetos versionados por hash e `Cache-Control` configurável via `IMMUTABLE_CACHE_CONTROL`. Nenhuma rota exige autenticação.

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/v1/stats` | Retorna totais do acervo (`records`, `pending`, `failed`, `categories`) |
| `GET` | `/v1/records` | Lista observações com filtros (`q`, `category`) e paginação por cursor (`limit`, `cursor`) |
| `POST` | `/v1/records` | Cadastra uma observação com fotografia (`multipart/form-data`) e responde `202` |
| `GET` | `/v1/records/:id` | Retorna os detalhes de uma observação pelo ID numérico |
| `PATCH` | `/v1/records/:id/location` | Atualiza localização e coordenadas usando `expected_revision` |
| `DELETE` | `/v1/records/:id` | Faz soft-delete da observação |
| `GET` | `/v1/records/:id/media/processed` | Redireciona (`302`) para a URL assinada do S3/CDN da imagem processada |
| `GET` | `/v1/records/:id/media/thumbnail` | Redireciona (`302`) para a URL assinada do S3/CDN da miniatura |

No cadastro (`POST /v1/records`), o servidor grava o JPEG original no bucket S3, salva o registro com status `queued` e devolve HTTP `202`. O `ImageProcessor` processa a foto em segundo plano com `sharp`, gera a versão redimensionada (`PROCESSED_MAX_SIDE` / `PROCESSED_QUALITY`) e a miniatura (`THUMBNAIL_WIDTH` / `THUMBNAIL_QUALITY`), envia ambas para o S3 e muda o status para `ready` (ou `failed` se houver erro). Antes do processamento terminar, `/media/processed` e `/media/thumbnail` respondem `409 Conflict`.

Na listagem (`GET /v1/records`), a busca por título (`q`) ignora maiúsculas, minúsculas e acentos via extensão `unaccent` do PostgreSQL. Os itens saem em ordem `createdAt DESC, id DESC`, com `data.next_cursor` para continuar a paginação.

## Testando as rotas com Bruno

A pasta `bruno/` contém uma coleção pronta para o [Bruno](https://github.com/usebruno/bruno) com asserções e scripts pós-resposta.

1. Abra o Bruno e clique em Open Collection apontando para `bruno/`.
2. Ative o ambiente `development` (`baseUrl` em `http://localhost:3333`).
3. Com o Docker e `bun run dev` rodando, execute `Records / Cadastrar Observação`. O script da requisição salva `recordId` e `metadataRevision` no ambiente.
4. Rode as demais requisições em `Stats`, `Records` e `Media`, incluindo os casos de MIME inválido (`415`) e conflito de revisão (`409`).

Os arquivos usados nos uploads (`sample.jpg` e `invalid.txt`) ficam em `bruno/files/`.

## Estrutura do projeto

```text
bruno/               Coleção OpenCollection do Bruno para testar as rotas
src/
├── config/          Configuração tipada com kfg (EnvConfig)
├── database/
│   ├── DatabaseBootstrap.ts   Criação do schema antes da inicialização do TypeORM
│   ├── datasource.ts          Instância do DataSource do TypeORM
│   ├── entity/                Entidades Active Record (Base, Category, Observation, ImageFile)
│   ├── migrations/            Migrations do TypeORM (InitSchema)
│   └── seeds/                 Carga inicial de categorias (CategorySeeder)
├── middlewares/     Validação de ID (RecordId) e filtros de listagem (ListQuery)
├── routes/v1/       Rotas registradas via @asterflow/fs
├── schemas/         Schemas Zod e tipos DTO (record, location, cursor e validators/)
├── services/        Storage S3 e processamento de imagem (ImageProcessor)
├── utils/           CursorCodec e MediaRedirect
└── index.ts         Inicialização do banco, plugins do AsterFlow e servidor HTTP
```

## Testes

Os testes unitários cobrem configuração `kfg`, schemas Zod, cursor de paginação, processamento JPEG com `sharp` e registro das 8 rotas via `@asterflow/fs`:

```bash
bun run test
```
