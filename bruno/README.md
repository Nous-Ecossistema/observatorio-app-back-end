# Coleção Bruno

Coleção no formato OpenCollection do [Bruno](https://github.com/usebruno/bruno) para testar as rotas da API.

## Como usar

1. Abra o Bruno e clique em Open Collection.
2. Selecione a pasta `bruno/` deste repositório.
3. Ative o ambiente `development` no canto superior direito (`baseUrl` em `http://localhost:3333`).
4. Execute `Records / Cadastrar Observação` primeiro. O script pós-resposta grava `recordId` e `metadataRevision` no ambiente para as requisições seguintes.

## Pastas incluídas

- `Stats`: consulta estatísticas do acervo (`GET /v1/stats`).
- `Records`: cadastro com upload JPEG, rejeição de MIME inválido (`415`), listagem com filtros e cursor, consulta individual, atualização de localização, conflito de revisão (`409`) e exclusão lógica.
- `Media`: redirecionamento (`302`) para a URL assinada da imagem processada e da miniatura (`image/jpeg`).
- `files`: arquivos de teste (`sample.jpg` e `invalid.txt`) usados nos uploads.
