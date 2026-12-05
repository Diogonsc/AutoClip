# Fase 1B.15B.1D — regressão isolada Seller

**Resultado PARCIAL; regressão integral não concluída.** Não houve escrita remota, deploy ou OAuth real. A associação Vercel/Supabase, ledger, flags, recuperação e contrato Seller de request_id continuam não verificados; Sandbox/produção seguem NO-GO.

## Correções locais

1. O exchange antes dependia exclusivamente do AbortSignal do chamador e podia aguardar headers ou corpo indefinidamente. Agora usa AbortController, prazo padrão 10 segundos (limite configurável de 1–30000 ms para testes/chamadas internas), propaga cancelamento externo, libera timer/listeners, tenta cancelar leitura e não aguarda cancelamento que não conclui. Um fetch tardio após abort recebe cancelamento de corpo best-effort. Não faz retry do code; timeout é categorizado como `network` e cancelamento externo como `cancelled`. A API subjacente deve respeitar abort para liberar recursos de rede: não se pode garantir encerramento físico de uma implementação fetch que o ignore.
2. `sellerCorrelationId` gera UUID interno opaco e não utiliza header público, mesmo se for hexadecimal válido. Há uma quebra intencional da antiga aceitação de `x-correlation-id` em requests públicos, necessária para não registrar um valor escolhido pelo cliente. A resposta ainda expõe o novo ID em header para diagnóstico; a mesma instância o compartilha entre etapas. `correlationId` explícito em `createSellerObservability` continua disponível somente para propagação confiável em processo; não usá-lo com dados de requisição. Sem schema/migration nova.

Testes sintéticos cobrem ausência/header válido, inválido, longo, malicioso e valor com formato de segredo, IDs duplicados, 100 requisições, correlação das etapas, limite 64 KiB, cancelamento que nunca resolve, cancelamento externo, timeout de fetch/corpo, fechamento e erro do stream, liberação de lock e resposta tardia com cancelamento rejeitado. O teste existente que esperava eco do header foi atualizado para exigir ID gerado, em razão da mudança intencional de contrato, não para ocultar falha.

## Arquitetura e isolamento dos testes

`python3 scripts/test_seller_isolated_db.py` utiliza daemon Docker local Unix, imagem local `public.ecr.aws/supabase/postgres:17.6.1.167` com `--pull never --network none`; `docker inspect` verifica apenas rede `none`, IP/gateway vazios. Container tem nome aleatório, senha sintética, worktree montado somente leitura, sessões SQL via `docker exec`/socket e é removido apenas se criado pelo script. Aguarda inicialização completa antes de executar. Não usa `.env`, flags, banco remoto ou credenciais reais.

Aplica **somente neste banco** migrations base `20261020000001`, `20261020000002` e dez migrations Seller `20261108000001`–`20261112000001`, 12 ao todo. `auth.users`, `auth.uid` e `auth.role` são bootstrap sintético; não há todos os serviços, migrations e comportamento de um stack Supabase completo. A inspeção de catálogo dos 18 RPCs públicos Seller confirmou `SECURITY DEFINER` e `search_path=''` nesse banco. As permissões/RLS avaliadas são as do ambiente sintético, não prova do remoto.

## Resultados

| Teste | Resultado | Limite |
|---|---|---|
| pgTAP Seller 19–22 | 77/77 | 48 persistência/state, 5 start, 14 keyring, 10 telemetria; bootstrap sintético |
| Concorrência state Start | PASS | script existente; uma criação e uma rejeição após serialização |
| Claim state / replay | PASS | duas sessões independentes, uma aceita, uma rejeitada |
| Refresh lease / fencing / CAS | PASS | duas sessões ACQUIRED/BUSY; fence e versão incorretos retornam false, corretos true e versão 2 |
| Key rotation | PASS | script existente, SKIP LOCKED e fencing |
| Telemetria | PASS | duas sessões, um true/um false e um registro |
| Isolamento de workspaces Seller | PARCIAL | pgTAP Seller cobre isolamento; locking simultâneo entre workspaces distintos não foi comprovado |
| pgTAP geral / todas as 44 migrations / RLS geral | NÃO EXECUTADO | exige stack completo e serviços Auth/Storage, não substituídos por bootstrap sintético |
| Playwright / navegador E2E | NÃO EXECUTADO | runner cria stack com rede não comprovadamente isolada; não apontado para produção |
| Bun Functions | 186/186 | 20 arquivos, Docker rede none, mocks |
| Node auditoria | 19/19 | Docker rede none |
| Vitest | 57/57 | Docker rede none; frontend unitário não é Playwright |
| Deno check | PASS | callback compartilhado e Seller Start, cache local, Docker rede none |
| Typecheck e build web | PASS | Docker rede none; build sem publicação |
| `git diff --check` | PASS | whitespace |

Contrato Seller específico para request_id/código do provedor permanece pendente; nenhum parser foi criado. Logs estruturados não têm retenção operacional comprovada; campos detalhados não estão na RPC. O prazo de rede introduz mudança comportamental local para operações que demoram mais de dez segundos; exige validação operacional antes de deployment. Fase 1B.16 de conformidade TSP continua pendente. Não declarar GO global baseado nos testes sintéticos.

Durante a revisão final, uma edição temporária do novo teste referenciou uma variável fora do escopo; a execução Bun registrou 185 PASS / 1 FAIL. A fixture foi corrigida, e a execução integral final retornou 186 PASS / 0 FAIL. A resposta tardia após timeout é cancelada sem emitir `exchange_response` posterior; um cancelamento rejeitado é tratado sem rejeição não tratada observada.

## Plano 1B.15B.1E

Sequência: 01 contexto e inventário; 02 preparar stack descartável e comprovar isolamento; 03 conferir ordem/dependências das 44 migrations; 04 pgTAP geral; 05 locking multi-workspace determinístico; 06 Playwright; 07 regressões anteriores; 08 relatório e revisão. Tasks 03–04 e 06 dependem de stack fiel, sem egress; executar 05 em banco isolado independente. Aceite integral requer todas as migrations aplicáveis, pgTAP geral, concorrência multi-tenant, Playwright e regressões aprovados. Onde isolamento ou componentes críticos não puderem ser provados, bloquear somente a tarefa dependente e manter resultado parcial. A migration não rastreada 20261104000003 está excluída e não deve ser copiada ou aplicada. Estado final: 01 concluída; 02–04 parciais; 05 concluída para Seller em bootstrap sintético (mesmo usuário em dois workspaces); 06 bloqueada; 07 parcial; 08 concluída para documentação. Ver SELLER_FULL_ISOLATION_CLOSURE_REPORT.md.
