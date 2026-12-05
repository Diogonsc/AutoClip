# Fase 1B.15B.1C — revisão e regressão local

**Resultado PARCIAL.** Correção local de disponibilidade comprovada; testes locais adicionais aprovados em containers sem rede. O contrato específico de token exchange Seller, a retenção dos logs remotos e a auditoria de infraestrutura permanecem não verificados. Seller Sandbox e deploy continuam NO-GO.

## Task 01 — revisão e correção

`b92a3b8` altera quatro módulos TypeScript, um teste novo e nove documentos. Registros fechados incluem timestamp UTC, operation/outcome/category, etapa, status HTTP, duração e correlation ID; sem payload, URL, state, code ou token. A correlação compartilha um ID ao longo da tentativa; o header externo pode fornecer 32 hexadecimais, portanto uma sequência com formato válido pode coincidir com um segredo: risco residual, não prova de ausência absoluta de segredos. Eventos são separados e sucesso de autorização só ocorre após persistência. Creator usa outro caminho no callback compartilhado; testes de regressão são sintéticos, não equivalem a homologação real.

Defeito reproduzido: stream com resposta >64 KiB cujo `cancel()` nunca conclui deixava a troca pendente por causa de `await reader.cancel()`. Teste sintético detectou `stuck`; alterado para cancelamento best-effort sem aguardar, rejeitando imediatamente sem retry. O teste passou após correção. Não há campos novos, migration ou alteração de Creator.

## Task 02 — contrato oficial

Pesquisa sem chamadas ao endpoint real. O [guia geral de erros TikTok](https://partner.tiktokshop.com/docv2/page/678e3a45786253031531b942) menciona request_id, mas é genérico; o [guia Creator](https://partner.tiktokshop.com/docv2/page/678e3a362dccb8030ea6f98c) não é contrato Seller. A página oficial referenciada `https://partner.tiktokshop.com/docv2/page/64ec52c993f5dc028ee91e4c` apresentou apenas shell JavaScript sem contrato acessível pelo mecanismo de leitura. [Get Authorized Shops](https://partner.tiktokshop.com/docv2/page/6507ead7b99d5302be949ba9) menciona Seller `user_type=0`, mas é outro endpoint.

Não foi localizada documentação oficial específica acessível para JSON de sucesso/erro do `GET /api/v2/token/get` Seller BR, status HTTP por cenário, tipo/localização/presença de request_id, nem comparação de versões. Não se extrapolou de Creator ou APIs genéricas. Extração request_id/código de provedor continua NÃO IMPLEMENTADA; confirmar com suporte/Partner Center antes de implementá-la. HTTP status capturado é o da resposta observada, não um mapeamento contratual.

## Task 03 — decisão de retenção

| Opção | Benefício | Limitação e decisão |
|---|---|---|
| Logs estruturados existentes | detalhes de etapa, status e timestamp, correlation ID, sem schema novo | retenção, controle de acesso e disponibilidade reais NOT VERIFIED; decisão provisória: manter até revisão operacional, sem considerar evidência durável |
| RPC/tabela existente | eventos terminais e correlation ID, idempotência e expiração de 30 dias no schema local | não armazena stage ou HTTP; purge/agendamento remoto e implantação NÃO VERIFICADOS; best-effort/flag false |
| Persistência mínima futura | poderia reter diagnóstico controlado | requer necessidade, contrato oficial, retenção/privacidade, ACL, schema/RPC aditivos, migração e rollback com aprovação; **não aprovada nem implementada** |

Suporte: preencher `SELLER_OAUTH_SUPPORT_EVIDENCE_TEMPLATE.md` apenas com evidências disponíveis e sanitizadas em futura tentativa aprovada. Sem captura de request_id/código, não prometer esses campos. Retenção no banco é expiração configurada, não prova de eliminação sem purge. Eventos com `exchange_response` descrevem status HTTP, não sucesso de autorização.

## Task 04 — ambiente reproduzível

`npm ci --ignore-scripts --no-audit --no-fund` com lockfiles existentes e registro oficial npm; todos os `resolved` dos lockfiles examinados usam `registry.npmjs.org`. Web: 149 entradas lock, única entrada com install script `fsevents` (suprimido); raiz: 16 entradas, nenhum install script marcado. A tentativa `npm ci --offline` foi bloqueada por tarball Vitest ausente e foi repetida somente no registro oficial. Sem alterações de lock. Deno e Bun existentes usados. Execução Bun/Node/Deno/Vitest/typecheck/build em containers Docker `postgres:17` com `--network none`, binários e worktree locais montados; sem credenciais reais.

## Task 05 — testes

| Verificação | Resultado | Escopo / limite |
|---|---|---|
| Bun `test supabase/functions/_tests` | 182/182 | 20 arquivos, mocks e rede Docker none; inclui Seller, Creator, vídeo/carrossel e router |
| Node `--test scripts/cloud-audit/readonly-audit.test.mjs` | 19/19 | rede none; primeira configuração do container teve 3 falhas por `node` fora do PATH de subprocesso, repetida com binário em `/usr/local/bin/node` e sem alterar assertions |
| Deno `check --cached-only` callback e Seller Start | passou | rede none, lock/cache e node_modules locais |
| Web typecheck | passou | Docker rede none |
| Vitest | 57/57 | 10 arquivos, Docker rede none |
| Web build | passou | Docker rede none; build local, sem publicação |
| Telemetria pgTAP `22_seller_telemetry.test.sql` | 10/10 | PostgreSQL Supabase descartável `--network none`; migration de telemetria aplicada apenas nele; bootstrap mínimo de auth/roles sintéticos, não stack Supabase completo |
| Concorrência de telemetria | passou | duas sessões locais independentes, respostas t/f e uma linha; não cobre lease/fencing reais |
| Seller state/lease/rotação concorrência PostgreSQL | NÃO EXECUTADO | requer stack completo descartável e autenticação/esquema fiéis; sem substituir por mocks |
| pgTAP completo / RLS cross-tenant geral | NÃO EXECUTADO | stack completo descartável não estabelecido |
| Playwright | NÃO EXECUTADO | runner cria stack com rede de containers; isolamento integral de egress não comprovado |
| Lint | NÃO EXECUTADO | nenhum script lint no package.json web consultado |
| `git diff --check` | passou | verificação de whitespace |

No primeiro ensaio PostgreSQL o bootstrap falhou porque o processo temporário de inicialização ainda estava em andamento; no segundo falhou por permissões do papel local. A execução válida aguardou `PostgreSQL init process complete` e usou `supabase_admin` somente no container sintético. Container removido após cada tentativa. A inicialização simulada não demonstra comportamento do ambiente remoto. Docker network none e endpoints simulados eliminam acesso externo durante os testes executados.

## Tasks 06 — riscos e critérios

HIGH: contrato Seller e request_id indisponíveis; associação Vercel/Supabase, ledger, RLS/grants, flags, callback e backup reais não comprovados. MEDIUM: retenção/acesso a logs e ID de correlação fornecido por cliente; cobertura pgTAP, concorrência e Playwright incompleta. LOW: erro de cifragem ainda se agrupa no estágio de persistência. Nenhum CRITICAL confirmado nesta revisão limitada. Não se afirma conformidade TSP; fase 1B.16 pendente.

Próxima ação: obter documentação oficial específica de token Seller por canal autorizado e comprovar retenção/acesso aos logs; completar auditoria remota somente leitura e regressões em stack interno descartável comprovadamente isolado. Sem avançar automaticamente ou executar deploy/OAuth.

## Plano de continuação 1B.15B.1D

Sequência e aceite: 01 Git/contexto (concluído); 02 stream (testes sintéticos de cancelamento, limites e erros); 03 correlation ID (origem interna, mesma tentativa e testes adversariais); 04 stack descartável (rede isolada e propriedade comprovada); 05 pgTAP/RLS; 06 concorrência real; 07 Playwright; 08 regressões de código; 09 relatório/diff/commit. Tasks 05–07 dependem de 04 e serão bloqueadas se não houver isolamento comprovado. Riscos: conexões externas involuntárias, perda de correlação, execução duplicada de code e exposição de identificadores. Apenas código/testes/documentos locais, sem schema novo nem operações remotas de escrita. Status inicial: 01 concluída, 02–09 pendentes.

## Resultado 1B.15B.1D

Headers externos não determinam mais o correlation ID; IDs internos são gerados aleatoriamente. Token exchange ganhou prazo de 10 segundos, abort e limpeza best-effort, sem retry. Em PostgreSQL rede none com bootstrap sintético, pgTAP Seller 77/77 e corridas de state/refresh/rotação/telemetria passaram; não equivalem ao stack completo. Bun 186/186, Node 19/19, Vitest 57/57, Deno check, typecheck e build passaram com rede none. pgTAP geral, locking entre workspaces e Playwright permanecem pendentes. Ver `SELLER_ISOLATED_REGRESSION_REPORT.md`.

Estado das tasks 1B.15B.1D: 01–03 concluídas localmente; 04 parcial (banco isolado, não stack completo); 05 parcial (77 Seller, não pgTAP geral); 06 parcial (corridas testadas, locking cross-workspace não comprovado); 07 bloqueada (Playwright); 08 parcial; 09 concluída para documentação. A fase segue PARCIAL.

## Atualização 1B.15B.1E

Em banco Seller sintético, pg_locks confirmou lock do workspace A enquanto B completou; concorrente A bloqueou e foi rejeitada após commit. RLS Seller confirmou próprio/outro em ambos sentidos. pgTAP geral, stack completo e Playwright permanecem bloqueados. Ver `SELLER_FULL_ISOLATION_CLOSURE_REPORT.md`.
