# Plano de consolidação da branch Seller

**Não executar este plano sem autorização.** A branch local
`feat/tiktok-shop-seller-homologation-local` está cinco commits à frente de
`origin/feat/tiktok-shop-seller-start` (base conhecida da PR #19):

| Commit | Domínio | Dependência/risco de integração |
|---|---|---|
| `2bc699f` | UI DEMO, rota e Playwright | requer frontend completo; não representa conexão real |
| `576fde9` | E2E/isolamento DEMO | depende do painel anterior e stack local |
| `350a1c8` | auditoria/documentação | depende dos contratos já existentes, sem schema |
| `9514df0` | keyring, refresh/rotação, migrations `...110001–004` | aplicar migrations estritamente em ordem; não cherry-pick parcial |
| `823dd43` | observabilidade local e correção WASM Bun | depende do keyring e dos lockfiles |
| fase 1B.15 local | telemetria persistente `...120001` | depende de todas as migrations Seller anteriores |

## Classificação do delta

- Seller OAuth: callback compartilhado, start, state e escopos.
- Criptografia: envelope/keyring, leases, fencing e rotação.
- Frontend: DEMO isolada, sem I/O Seller.
- Testes: Bun, pgTAP, isolamento, Playwright e concorrência.
- Migrations: `20261108000001`–`...00003`, `20261109000001`,
  `20261110000001`, `20261111000001`–`...00004`, depois `20261112000001`.
- Media/Content Posting: somente a resolução Bun/Deno dos decoders WASM;
  validação real foi preservada. Não houve mudança funcional pretendida em
  Creator ou Content Posting.
- Documentação: readiness, rotação, incidente, telemetria e Sandbox.

## Sequência futura segura

1. Atualizar referências remotas somente por fetch/read-only e revisar a PR
   Draft contra sua base então vigente.
2. Confirmar que nenhuma migration com o mesmo timestamp já existe no alvo.
3. Executar ensaio descartável com a cadeia integral de migrations e pgTAP.
4. Revisar lockfile e bundle Deno/Bun; não separar o commit WASM das
   dependências npm fixadas.
5. Preferir PR/merge normal preservando ordem; squash só após validar que a
   ferramenta de release mantém todas as migrations em ordem lexical.
6. Aplicar somente migrations forward em janela autorizada, publicar Functions
   com Seller desligado e fazer smoke de Content Posting antes de Sandbox.

Não foram detectadas mudanças locais fora desses domínios nesta branch. Não há
push, merge, rebase, reset ou alteração da PR nesta fase.
