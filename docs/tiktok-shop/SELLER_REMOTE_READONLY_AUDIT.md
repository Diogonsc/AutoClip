# Auditoria remota Seller — somente leitura

**Data:** 2026-11-13. **Escopo executado:** metadados da Supabase Management
API/CLI e ledger de migrations remoto. Não houve deploy, chamada de Function,
OAuth, alteração de secret, SQL de escrita, backup, snapshot ou Partner Center.

## Identidade do alvo — CONFIRMADO

O alvo foi confirmado por duas fontes não secretas: `apps/web/vercel.json`
encaminha `/m/:token` ao project ref `djrwfvcxgpyknmizqumn`, e `supabase
projects list` autenticado lista o mesmo ref como **Autoclip**, ativo, região
`us-east-1`, PostgreSQL `17.11.0.003`. O repositório não possui vínculo CLI;
nenhum `supabase link` foi executado. Os comandos remotos usaram o ref explícito.

## Evidência remota disponível

### Migrations

O ledger remoto está confirmado até `20261104000002`. Existe a versão remota
`20261104000003` sem arquivo nesta branch. Seu conteúdo não foi consultado e
não se infere que seja segura, reversível ou relacionada ao Seller.

As migrations Seller/keyring/telemetria locais estão **pendentes no remoto**:
`20261108000001`, `...00002`, `...00003`, `20261109000001`,
`20261110000001`, `20261111000001`–`...00004`, `20261112000001`.
Logo, não existe evidência remota de schema, RPC, RLS, leases, keyring ou
telemetria Seller. A migration extra é bloqueador antes de qualquer deploy.

### Edge Functions

O inventário remoto retornou nove Functions ativas: `admin-users`,
`client-approval`, `media-cleanup`, `media-serve`, `media-validate`,
`publication-worker`, `tiktok-channel`, `tiktok-oauth-callback` e
`video-worker-api`. O callback Content Posting está ativo, versão 4, com
`verify_jwt=false`, coerente com callback público protegido por state.

Não há Functions Seller publicadas: `tiktok-shop`,
`tiktok-shop-oauth-callback`, `tiktok-shop-publish` e
`tiktok-shop-seller-start` estão ausentes. Isso preserva o Content Posting hoje,
mas não prova compatibilidade de bundle/código do callback compartilhado.

## Catálogos PostgreSQL — NÃO VERIFICÁVEL

A credencial PostgreSQL dedicada metadata-only não estava no ambiente. Não foi
lido `.env`, solicitado segredo, usado role alternativa, nem executado `link`,
`db pull`, `db push` ou SQL arbitrário. Portanto são **NÃO VERIFICÁVEIS**, não
ausentes: schemas/tabelas Seller, constraints, índices, RLS, ACLs, grants,
roles, RPCs, `SECURITY DEFINER`, `search_path`, Auth, Storage, filas, workers,
rotação, telemetria, retenção de logs, dashboards, alertas e exportadores.

Para completar, o owner deve disponibilizar em sessão aprovada a credencial
temporária `autoclip_cloud_auditor` para o host direto do project ref confirmado,
com TLS `verify-full`, `default_transaction_read_only=on` e somente os
privilégios do pacote `scripts/cloud-audit/readonly-audit.mjs`. O resultado
bruto deve permanecer local e protegido; apenas síntese sanitizada entra no repo.

## Comparação local × remoto

| Recurso | Local | Remoto confirmado | Risco/Ação futura |
|---|---|---|---|
| PostgreSQL | stack local PG 17 | PG 17.11.0.003 | validar extensões/catálogos |
| Ledger | até `20261112000001` | até `20261104000002` + `...00003` remoto-only | obter corpo/autor da divergência |
| Seller schema/RLS/RPC | versionado/testado localmente | não verificável, migrations pendentes | inventário metadata-only |
| Keyring/rotação | migrations `...110001–004` | não verificado/não aplicado | backend e janela controlada |
| Telemetria | `...120001`, opt-in desligado | não verificado/não aplicado | validar retenção/agenda/acesso |
| Callback compartilhado | código local não publicado | callback v4 ativo | diff de artefato e smoke Content Posting |

## Backup, recuperação e Content Posting

**PENDENTE DE AUTORIZAÇÃO/EVIDÊNCIA.** Recursos de backup da plataforma não
provam backup recuperável ou restore ensaiado. Antes de janela futura, exigir
evidência sanitizada de política/último backup, RPO/RTO, restore isolado e
impacto sobre jobs, Storage e Functions. Não foi iniciado backup/export/restore.

Os metadados também não estabelecem retenção de logs, métricas, alertas ou
dashboard. A telemetria local não torna observabilidade remota ativa.

O risco confirmado para Content Posting é alterar o callback público ativo sem
diff de artefato e smoke remoto. A migration remota `20261104000003` também
precisa reconciliação, especialmente por possível impacto em mídia/cleanup.
Não houve publicação, worker, Storage ou OAuth; sua saúde funcional é **NÃO
VERIFICADA** por esta auditoria.

## Decisão e próxima ação

- Revisão local: **GO**.
- Reconciliação remota de metadados de plataforma: **PARCIALMENTE CONFIRMADA**.
- Deploy controlado, Sandbox Seller e produção: **NO-GO**.

Próximo passo: obter explicação/fonte versionada de `20261104000003`, aprovar a
credencial metadata-only e executar o inventário de catálogos; depois registrar
backup/restore, keyring backend e observabilidade remota antes de propor janela.

---

## Atualização 04/12/2026 — escopo e validade das evidências

A identificação anterior por rewrite local mais projeto CLI **não prova** que a configuração em runtime do frontend publicado aponta ao mesmo projeto. A conclusão anterior de identidade confirmada deve ser lida como identificação do projeto candidato, não confirmação integral Vercel. Ledger e Functions de 13/11 são evidências históricas; não inferir aplicação atual de migrations ou ausência atual de objetos do catálogo.

Nesta revisão: `supabase projects list` confirmou `djrwfvcxgpyknmizqumn` Autoclip ACTIVE_HEALTHY, us-east-1, PostgreSQL 17.11.0.003. GET da página pública retornou HTTP 200; inspeção limitada do script principal não identificou project ref. Sem metadata Vercel: branch, SHA, deployment, separação de ambientes e associação runtime NOT VERIFIED. CLI não vinculada; nenhum link foi executado.

`supabase functions list --project-ref …` retornou ACTIVE: media-validate v3, publication-worker v3, tiktok-channel v3, video-worker-api v3, tiktok-oauth-callback v4, media-serve v3, client-approval v3, admin-users v3 e media-cleanup v3. Apenas client-approval declarou verify_jwt=true; os demais false. Isso é metadado, não prova ausência de autenticação interna ou equivalência de código. Nenhuma Function Seller estava na lista. CORS e dependências implantadas não verificados.

`supabase secrets list --project-ref …`, filtrado para nomes apenas, mostrou TIKTOK_SHOP_APP_KEY, TIKTOK_SHOP_APP_SECRET, TIKTOK_SHOP_REDIRECT_URI e TIKTOK_SHOP_SELLER_SERVICE_ID, além dos nomes padrão Supabase e Creator. Os nomes TIKTOK_SHOP_SELLER_TOKEN_ENCRYPTION_KEY, TIKTOK_SHOP_SELLER_ACTIVE_KEY_ID, TIKTOK_SHOP_SELLER_KEYRING, TIKTOK_SHOP_ENABLED e TIKTOK_SHOP_TELEMETRY_PERSISTENCE_ENABLED não constavam dessa lista específica: MISSING apenas como nomes de secrets Edge nesse projeto; sua existência em outro mecanismo ou ambiente e seus valores efetivos são NOT VERIFIED. Nome presente não prova conteúdo correto. Nenhum valor/digest foi registrado.

Ledger atual e catálogos: BLOCKED; não se executou `migration list` remoto porque não se demonstrou que a CLI não cria ou altera uma role auxiliar. Não foram feitas consultas de registros nem utilizadas credenciais com privilégios não comprovados. Backup, PITR, logs, alertas, flags, Partner Center e Vercel permanecem NOT VERIFIED. Nenhum OAuth, deploy, DDL/DML, teste remoto ou backup realizado.

A inspeção do código local mostra que `SellerLogRecord` contém operação, resultado, categoria, correlation ID, duração e contador; não possui timestamp explícito, status HTTP, código do provedor ou request_id. Timestamp pode existir na infraestrutura de logs, mas não foi verificado. O token adapter descarta request_id e converte rejeição em categoria genérica. Portanto a capacidade de atender ao diagnóstico solicitado pelo TikTok é insuficiente/não demonstrada; exige desenho e teste sanitizado futuros, sem alteração de código nesta fase. Eventos de troca/persistência existem no modelo, mas cobertura ponta a ponta e validações de escopo/expiração por evento não estão demonstradas.

Ver detalhes e limites em `SELLER_REMOTE_DRIFT_MATRIX.md`, `SELLER_SANDBOX_BR_READINESS_REPORT.md`, `SELLER_SANDBOX_BR_AUTHORIZATION_RUNBOOK.md` e `SELLER_SUPPORT_TICKET_HISTORY.md`. Resultado: auditoria parcial; NO-GO deployment, Sandbox e produção.

## Execução por tarefa e comandos sanitizados

| Task | Resultado e evidência | Comandos / pendência |
|---|---|---|
| 01 | PARCIAL: projeto candidato e página pública; identidade Vercel incompleta | `supabase projects list`, GET da página e inspeção limitada de assets; obter metadados Vercel |
| 02 | PARCIAL/BLOQUEADA: dez arquivos locais; ledger histórico, não atual | `git ls-tree`, leitura das migrations; obter ledger com sessão comprovadamente READ ONLY |
| 03 | BLOQUEADA: catálogo/RLS/grants reais desconhecidos | revisão de SQL versionado; obter credencial restrita e inventário em transação READ ONLY |
| 04 | PARCIAL: nove Functions atuais, Seller ausentes no candidato | `supabase functions list --project-ref <ref>`; comparar bundles, CORS e autenticação interna |
| 05 | PARCIAL: nomes de secrets Edge apenas | `supabase secrets list --project-ref <ref>` filtrado em memória para nomes; valores, flags e Vercel desconhecidos |
| 06 | PARCIAL: controles locais e testes históricos, não implantação | `rg`, leitura de código/migrations e auditoria local anterior; validar catálogos e artefatos |
| 07 | BLOQUEADA: backup/PITR e restore não comprovados | leitura de runbooks; obter metadados e evidência de recuperação |
| 08 | PARCIAL: modelo local não captura request_id, status e código do provedor | inspeção `tiktok-shop-seller-observability.ts` e `tiktok-shop-seller-oauth.ts`; projetar captura sanitizada |
| 09 | CONCLUÍDA para planejamento | runbook separado; não executado |
| 10 | PARCIAL: evidência histórica de testes descartáveis, saúde atual desconhecida | leitura de progresso e auditoria anterior; nenhum teste remoto |
| 11 | CONCLUÍDA para registro | histórico do ticket registra fase 1B.16; obter política oficial |
| 12 | CONCLUÍDA para registro, com controles bloqueados | matriz de prontidão e drift; manter NO-GO |

Testes nesta revisão: `git diff --check` passou; nenhuma suíte funcional executada porque não houve mudança de código e não se confirmou stack descartável desconectada. Evidências anteriores relatam Bun 175/175, pgTAP 351, Vitest 57/57 e Playwright 32/32, sem reexecução atual; não são provas de saúde remota. O worktree principal não foi modificado por esta auditoria. A recriação do worktree isolado usou `git worktree prune --expire now` apenas após dry-run identificar registro cujo diretório havia desaparecido e `git worktree add` na mesma branch. Nenhum push/merge/commit foi feito.

## Continuação 1B.15B.1A — 04/12/2026

**Resultado PARCIAL / NO-GO.** Commit inicial `3c9226a`, pai `60cb11a`. A diferença contém três documentos e um teste: `scripts/cloud-audit/readonly-audit.test.mjs` alterou a expectativa de 32 para 44 migrations; não houve alteração de código de produção nesse commit. As nove alterações de documentação anteriores foram revisadas e preservadas em `04e525f`. PR #19 segue aberto/draft com HEAD `3b6db35`. O worktree principal foi apenas consultado e preservado.

### Vercel, banco e migrations

Sem CLI Vercel instalada, vínculo `.vercel/project.json` ou ferramenta conectada disponível, não há acesso autenticado de metadados da conta/projeto/deployment. A associação frontend/Supabase permanece PARTIALLY VERIFIED e nenhuma escrita no candidato é recomendada. [Checklist do proprietário](SELLER_OWNER_READONLY_CHECKLIST.md) especifica dados sanitizados. Não foi feita consulta ao banco: identidade do alvo e credencial metadata-only não estão estabelecidas; evitou-se inicialização automática de role. Ledger atual e catálogos permanecem BLOCKED.

Busca `git log --all --full-history -- 'supabase/migrations/20261104000003*'` não encontrou commits nas refs locais; não se demonstra renomeação ou remoção. Existe arquivo **não rastreado no worktree principal**, `20261104000003_enforce_media_cleanup_minimum_grace.sql`, SHA-256 `9145e1b3811233ba3bfcba0aacd8a60a23a29a10a3e4925d917fdef28cc60461`: atualiza grace mínimo 24h, adiciona constraint e redefine claim de cleanup. Não está na branch Seller e não foi alterado. Um documento local histórico (revisão 05/11) relata ledger remoto até 04000003; outro o relata pendente em momento não estabelecido. Não há corpo nem hash remoto e o ledger atual não foi consultado: igualdade da versão ou nome **não prova** igualdade de conteúdo. Não reconstruir nem aplicar por suposição. Dependências incluem workspace_settings, media_assets, publication_jobs e função de cleanup; comparar com schema-alvo antes de uma decisão futura.

### Functions — metadados e comparação pontual

`supabase functions list --project-ref <ref> -o json` retornou nove ACTIVE; `client-approval` v3 verify_jwt=true; demais v3 e callback v4 verify_jwt=false. Datas UTC: callback 2026-11-04 22:38:38; demais 2026-11-04 entre 20:58:27 e 20:58:59. As quatro Functions Seller locais não constam do inventário do projeto candidato.

Leitura oficial pontual `supabase functions download tiktok-oauth-callback --project-ref <ref> --use-api` em diretório temporário descartável, sem invocação: 13 arquivos retornados; 12 `_shared` coincidem byte a byte com os respectivos arquivos locais; `tiktok-oauth-callback/index.ts` difere, SHA-256 remoto `9f305d6c5badc95172460bf847de90e9d696334639210b0b880cd4a6077d79b2`, sem versão exata encontrada no histórico Git local examinado. Apenas hash e igualdade foram examinados; fonte temporária foi removida e conteúdo não foi exibido. Isso não estabelece equivalência funcional, fail-closed, Seller/Creator ou CORS do código remoto; continua NOT VERIFIED. Diferença impede presumir que o callback compartilhado local já esteja publicado.

### Backup e flags

`supabase backups list --project-ref <ref> -o json` retornou `backups: null`, `physical_backup_data: {}`, `pitr_enabled: false`, `walg_enabled: true`, região us-east-1. É metadado do projeto candidato, não prova inexistência de todos os backups nem recuperação possível. Plano, frequência, retenção, último backup recuperável e restore testado continuam NOT VERIFIED. A documentação oficial explica que backups de banco não incluem objetos Storage; evidência de recuperação precisa cobrir dados e chaves separadamente.

Nenhum valor de flag foi consultado. Nomes de secrets da revisão anterior são evidência histórica da lista Edge, não configuração de Vercel, runtime ou valor correto. Verificação de false continua NOT VERIFIED.

### Execução resumida

| Task | Estado | Evidência/comando e pendência |
|---|---|---|
| 01 | CONCLUÍDA | `git show`, `git diff --check`, revisão dos nove documentos, commit local `04e525f`; HEAD/PR atualizados |
| 02 | BLOCKED | ausência de integração/CLI autenticada Vercel; dashboard no checklist |
| 03 | PARTIALLY VERIFIED | rewrite local e projeto candidato; deployment/runtime não correlacionados |
| 04 | BLOCKED/PARCIAL | `git log --all`, arquivo não rastreado e relatos históricos; ledger atual e conteúdo remoto pendentes |
| 05 | BLOCKED | sem acesso PostgreSQL comprovadamente seguro; sem SQL remoto |
| 06 | PARTIALLY VERIFIED | inventário e download pontual com hash; comportamento e equivalência funcional pendentes |
| 07 | NOT VERIFIED | nomes históricos, sem valores, ambientes ou runtime confirmados |
| 08 | PARTIALLY VERIFIED | `backups list`: PITR falso e lista null; plano e restore não verificados |
| 09 | CONCLUÍDA para planejamento | plano local, contrato exato do endpoint Seller ainda pendente |
| 10 | CONCLUÍDA para documentação parcial | matriz, runbooks e evidências atualizados; controles bloqueados não resolvidos |
| 11 | CONCLUÍDA para checklist | solicitações agrupadas, sem credenciais no chat |

Testes: inspeção estática, comparação SHA-256, leitura de metadados, `git diff --check` e revisão de secrets; nenhuma suíte funcional/SQL/OAuth remoto. As flags não foram alteradas. Sem deploy, push, merge, DDL, DML, mudanças de configuração, backup ou restore.
