# Fase 1B.15B.1E — fechamento da regressão local

**PARCIAL / NO-GO para homologação.** Concorrência multi-workspace Seller verificada em banco sintético isolado; pgTAP geral, stack completo e Playwright continuam bloqueados. Não se declara regressão integral nem associação/configuração remota.

## Plano e execução

| Task | Estado | Evidência / pendência |
|---|---|---|
| 01 contexto | CONCLUÍDA | HEAD inicial 5800071, branch de homologação limpa, PR #19 aberto/draft 3b6db35, doze commits locais à frente |
| 02 stack completo | PARCIAL | banco `--network none` e canário em rede interna comprovados; stack Auth/Storage/gateway/browser completo não integrado nem isolado |
| 03 migrations | PARCIAL | 44 versões rastreadas distintas e ordenadas inventariadas; 12 aplicadas em banco sintético, outras 32 não aplicadas |
| 04 pgTAP/RLS | PARCIAL | Seller 77/77, metadados de 18 RPCs e RLS Seller; suíte geral não executada |
| 05 concorrência workspaces | CONCLUÍDA PARA ESCOPO SELLER | lock observado no catálogo, workspace B completa com lock A retido, concorrente A bloqueia e após commit falha por duplicidade; RLS nos dois sentidos |
| 06 Playwright | BLOQUEADA | runner existente usa bridge e processos no host, sem comprovação de egress bloqueado; desktop/mobile não executados |
| 07 regressão | PARCIAL | Bun, Node, Deno, Vitest e build aprovados; pgTAP geral e E2E ausentes |
| 08 documentação | CONCLUÍDA PARA RESULTADO PARCIAL | este relatório, progresso, matriz e plano atualizados |

## Ambiente e prova de isolamento

`scripts/test_seller_isolated_db.py` reutilizado e ampliado. Docker local via socket Unix, imagem Supabase PostgreSQL já presente, `--pull never --network none`, nome aleatório, senha e identidades sintéticas, worktree montado somente leitura. Inspeção Docker confirmou apenas rede none, IP e gateway vazios. Todas as sessões SQL usam `docker exec` e socket local. O container criado é removido no finally; nenhuma credencial ou dado real usado. O ambiente usa bootstrap sintético de `auth.users`, `auth.uid` e `auth.role`; não prova equivalência do Auth Supabase completo.

Experimento separado criou rede Docker `--internal`, verificou `Internal=true`, dois containers locais comunicando por TCP (`peer=local-ok`) e zero rotas padrão em `/proc/net/route`; os recursos de canário foram removidos. Isso prova comunicação interna do canário, **não prova** que o runner E2E atual ou todos os componentes do stack estejam nessa rede. O runner `apps/web/e2e/run-local-e2e.mjs` cria validador em `--network bridge` e inicia processos no host; não foi executado. Loopback por si só não é prova de bloqueio de egress. Não se substituíram Auth/Storage/serviços críticos por stubs para alegar sucesso integral.

## Migrations

`git ls-files 'supabase/migrations/*.sql'` identificou 44 arquivos, sem versões duplicadas e ordem cronológica válida, de `20261020000001_schema.sql` a `20261112000001_seller_telemetry_persistence.sql`. A inspeção de referências encontrou dependências Auth, Storage (`objects`, `buckets`, `foldername`), `pg_cron`, `net` e Vault, além de roles e funções. O banco isolado aplicou duas migrations base (`20261020000001`, `20261020000002`) e dez migrations Seller `20261108000001`–`20261112000001`: 12/44, em ordem dos arquivos escolhidos; as 32 intermediárias não foram aplicadas e o teste não é replay integral.

A versão não rastreada `20261104000003` do worktree principal não foi copiada, alterada nem executada. Sua ausência impede concluir paridade de schema com o remoto candidato, além de o ledger/conteúdo remoto permanecerem não verificados.

## Concorrência e RLS

O teste mantém transação de A aberta após `create_seller_oauth_state`; usa `pg_stat_activity` e `pg_locks` para confirmar advisory lock concedido. Enquanto esse lock está confirmado, o mesmo usuário A, temporariamente membro EDITOR do workspace B, cria state em B e commita. A concorrência no mesmo workspace A expira por `lock_timeout`; após commit de A, uma nova tentativa A é rejeitada por state pendente. `pg_sleep` mantém a janela, mas o início e a continuidade do cenário são verificados pelo catálogo e pelas respostas, não por comparação de tempos. Após remover a associação temporária de A a B, RLS com identidades A e B: cada uma leu uma conexão própria e zero da outra. Falha inicial do experimento com marker interativo não entregou dados de teste; o recurso foi removido e a versão observando `pg_locks` passou.

Também passaram corridas pré-existentes do harness: criação Seller, claim/replay (uma aceita/uma rejeitada), refresh lease (ACQUIRED/BUSY), fence e versão antigos false, CAS correto true com versão 2, rotação SKIP LOCKED e telemetria idempotente t/f com uma linha. Cobrem o schema parcial sintético, não RLS geral ou todos os pares possíveis de workloads.

## Resultados

| Verificação | Resultado |
|---|---|
| pgTAP 19 Seller OAuth persistence | 48/48 |
| pgTAP 20 Seller OAuth Start | 5/5 |
| pgTAP 21 Seller key rotation | 14/14 |
| pgTAP 22 Seller telemetry | 10/10 |
| Total pgTAP Seller | 77/77 |
| pgTAP geral e outras 32 migrations | NÃO EXECUTADOS |
| Bun Functions, incluindo timeout, abort, stream, Seller/Creator | 186/186, Docker network none |
| Node auditoria | 19/19, Docker network none |
| Deno check dos entrypoints | PASS, cache local, Docker network none |
| Vitest frontend | 57/57, Docker network none |
| Typecheck e build | PASS, Docker network none |
| Playwright desktop/mobile | NÃO EXECUTADO: stack E2E não comprovadamente isolado |
| `git diff --check` | PASS |

A correção de produto não foi necessária nesta fase. O contrato do request_id Seller e retenção remota de logs seguem pendentes. Valores efetivos remotos das duas flags não foram consultados ou alterados; o estado pretendido continua false. Não houve deploy, OAuth, chamada TikTok ou alteração remota.

## Próximas dependências

Projetar stack com redes internas restritas para todos os serviços e navegador/processos de teste, verificar ausência de egress incluindo acesso ao host, preservar Auth e Storage reais de teste, imagens já disponíveis/obtidas de fontes autorizadas e cleanup por identificação; então aplicar 44 migrations rastreadas e executar pgTAP geral e Playwright completos. Separadamente reconciliar 20261104000003 com ledger e fonte remota, sem copiá-la ou aplicá-la por inferência. Obter contrato oficial Seller e completar auditoria remota somente leitura antes de qualquer proposta de deployment.
