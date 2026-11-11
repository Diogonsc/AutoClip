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
| Média | Rotação operacional de chave Seller não está implementada/verificada: a versão é vinculada na AAD, mas o runtime importa uma única chave. | `tiktok-shop-seller-crypto.ts`; não há keyring/re-encrypt job. | **BLOCKED** para produção; definir procedimento de rotação antes de produção. |
| Média | Métricas/alertas remotos e correlação ponta a ponta não possuem evidência local verificável. | Eventos DB geram `correlation_id`; não há pipeline de métricas/alerta provisionado. | **NOT VERIFIED/BLOCKED** para operação Sandbox controlada. |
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
