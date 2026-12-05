# Seller OAuth — auditoria pré-Sandbox 1B.12

**Data:** 2026-11-11  
**Escopo:** código, banco e ambiente local descartável. Não houve chamada TikTok,
deploy, alteração de secret ou consulta ao ambiente remoto.

## Baseline

- Branch auditada: `feat/tiktok-shop-seller-homologation-local`.
- Base solicitada confirmada: `576fde9`; árvore estava limpa antes da auditoria.
- PR #19 continua Draft em `feat/tiktok-shop-seller-start` (`3b6db35`). Os
  commits `2bc699f` e `576fde9` são locais e não foram enviados à PR.
- Migrations Seller inventariadas, em ordem: `20261108000001`, `...00002`,
  `...00003`, `20261109000001`, `20261110000001`.

## Achados por severidade

| Severidade | Achado | Evidência atual | Decisão |
|---|---|---|---|
| Crítica | Nenhum achado local confirmado. | RLS/grants e testes negativos abaixo. | Sem correção emergencial. |
| Alta | Nenhum bypass local confirmado de workspace, state ou ciphertext. | pgTAP, concorrência real e Bun. | Manter smoke remoto obrigatório. |
| Média | Rotação operacional de chave Seller estava ausente. | Keyring versionado, CAS/leases, pgTAP e Bun adicionados nesta fase. | **PASS local**; execução remota continua bloqueada. |
| Média | Métricas/alertas remotos e correlação ponta a ponta não possuem evidência local verificável. | Eventos locais sanitizados com correlação opaca; não há pipeline/alerta remoto provisionado. | **BLOCKED** para operação Sandbox controlada. |
| Média | Compatibilidade, backup e locks no banco remoto não foram verificados. | Migrations aplicadas somente em stacks locais descartáveis. | **BLOCKED** até inventário/backup remoto autorizado. |
| Baixa | Flag visual do cliente é uma barreira de UX; a autoridade é a flag compilada no backend. | testes de isolamento e handler fail-closed. | Não usar flag cliente como controle de segurança. |

## Controles confirmados localmente

- Todas as cinco tabelas Seller relevantes possuem RLS; `seller_credentials` e
  `seller_oauth_states` não concedem `SELECT` a `anon`/`authenticated`.
- `seller_connections`, `seller_shops` e eventos possuem políticas por
  workspace; eventos exigem administrador.
- Funções Seller `SECURITY DEFINER` auditadas usam `search_path=''`. Apenas
  `create_seller_oauth_state` é executável por `authenticated`; claim,
  completion e refresh são exclusivos de `service_role`.
- O start deriva autorização de `auth.uid()` via `private.can_edit`; a RPC
  serializa uma tentativa pendente por usuário/workspace com advisory lock.
- State é aleatório, somente SHA-256 é persistido, TTL máximo é 10 minutos e
  `claim` condicional impede replay. Router compartilhado recusa state
  desconhecido, expirado, ambíguo e mistura de provedores.
- Troca/refresh validam `user_type=0`, timestamps absolutos e ambos os scopes
  efetivamente retornados. Escopos ativos no Partner Center não substituem
  `granted_scopes`.
- Credenciais são AES-256-GCM com AAD de workspace/conexão/tipo/versão; o
  refresh usa lease, fencing e `credential_version`.
- Keyring Seller tem key ID autenticado na AAD, formato v2, leitura legada
  explícita e recriptografia paginada com CAS. O key ID é distinto da versão de
  credencial e da versão do formato.
- `TIKTOK_SHOP_ENABLED=false` mantém endpoints fechados. A DEMO não importa
  Supabase, não chama Function/TikTok e não persiste credenciais.

## Limites e riscos não verificados

- Não há prova local de contrato TikTok real, rotação real de refresh, consulta
  de lojas, erro de revogação real ou consentimento da Development Shop.
- Não há evidência de logs, analytics, alertas, secrets ou migrations já
  implantados remotamente; portanto não são classificados como PASS.
- Não há rollback SQL destrutivo aprovado. Recuperação deve ser por migration
  corretiva compatível, após backup e inventário.

## Ensaios locais

O runner E2E descartável cria banco novo e aplica as migrations versionadas;
o pgTAP foi executado no stack local com ledger até `20261110000001`. A ordem
funcional é foundation → completion atômica → refresh leases → hardening do
start → lock concorrente. Migrations não são idempotentes para reaplicação
manual, como esperado para ledger versionado; isso torna obrigatórios o
inventário e a reconciliação remota antes de qualquer janela.

## Complemento 1B.13 — 2026-11-11

Aplicadas somente no stack local as migrations `20261111000001` a `...00004`.
O pgTAP passou com 21 arquivos/341 testes; Bun de crypto/refresh/callback passou
18/18. O E2E descartável passou 32/32 (16 desktop e 16 mobile), incluindo DEMO
Seller isolada, rota Shop fechada, troca de workspace e regressão de Content
Posting. Não houve rotação de credencial real, secret remoto, deploy ou OAuth.

O comando Bun global foi executado, mas não é PASS integral: 169 testes passaram
e um arquivo de media validation não carregou `npm:@jsquash/jpeg@1.6.0/decode.js`.
Esse erro ocorre fora do caminho Seller/keyring; os testes Seller direcionados
passaram. A dependência deve ser corrigida/reinstalada antes de usar aquele
comando como gate global de release.

## Complemento 1B.14 — observabilidade e regressão global

O adaptador local `seller.operation` registra somente operação, resultado,
categoria, duração, contador e correlation ID opaco. Start, callback,
exchange/persistência, refresh e rotação foram conectados ao adaptador; os
testes garantem que valores OAuth fornecidos no request não aparecem no log.
Não existe coletor remoto, dashboard ou alerta ativo.

A falha Bun foi reproduzida e corrigida: Bun não resolvia imports `npm:` de
`@jsquash/*`, embora Deno resolvesse pelo lock. Dependências fixadas e carregador
dual-runtime mantêm os mesmos decoders WASM. A suíte global passou localmente;
isso não altera o requisito de validação em ambiente alvo.

Na validação E2E inicial, o import dinâmico por variável não foi pré-empacotado
pelo runtime Edge e a fixture falhou com `IMAGE_VALIDATION_FAILED`. A correção
usa imports dinâmicos literais por runtime; ela mantém a validação WASM real.
Nova execução descartável passou 32/32 (16 desktop, 16 mobile). Evidência local
adicional: Bun global 174/174, pgTAP 341/341, Node 13/13, Deno check e Vitest
57/57, typecheck e build aprovados.

## Complemento 1B.15A — telemetria persistente local

A migration local `20261112000001` acrescenta `seller_telemetry_events` com
schema fechado, retenção máxima de 30 dias, RLS e nenhum grant a usuários. As
duas RPCs (`record` e `purge`) exigem `service_role`, usam `search_path=''` e
rejeitam correlação, categoria ou payload fora da allowlist. O registro não
tem campos livres, tenant, conexão, loja, PII ou segredo; por isso usuários de
dois workspaces distintos não podem enumerar eventos um do outro.

O sink é opt-in, limitado a duas tentativas e 250 ms por padrão. O UUID torna
retry idempotente; falha de telemetria não bloqueia refresh nem rotação. O
ensaio local aplicou somente esta migration e passou pgTAP 22 arquivos/351
testes, Bun global 175/175, Deno check, concorrência, Node, Vitest 57/57,
typecheck/build e Playwright descartável 32/32. Persistência remota,
agendamento de retenção, exportação, dashboard e alerta continuam BLOCKED.
