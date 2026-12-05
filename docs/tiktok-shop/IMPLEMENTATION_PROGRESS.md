# TikTok Shop — acompanhamento de implementação

## Fase 1A — infraestrutura Seller local

**Status:** CONCLUÍDA LOCALMENTE / NO-GO PARA HOMOLOGAÇÃO

### Evidências externas

- O Partner Center Sandbox BR confirmou `GET /authorization/202309/shops` e
  `POST /product/202502/products/search` com `code: 0`.
- Search Products retornou catálogo quando `page_size` foi 20; zero é inválido.
- Get Product foi validado na ferramenta oficial, mas o endpoint/versionamento
  específico do aplicativo ainda precisa ser congelado pelo SDK/API reference.

### Implementado

- Cliente Seller interno com assinatura HMAC, token somente backend, classificação
  de erros e timeout delegado ao chamador.
- Builder de URL Seller com `service_id`, `state` e Redirect URI configurados.
- Get Authorized Shops e Search Products (`POST`, página padrão 20).
- Adaptador de Get Product deliberadamente bloqueado até confirmação da rota
  específica do SDK do aplicativo.
- Variáveis Sandbox sem valores reais no arquivo de exemplo.

### Segurança e gates

- `TIKTOK_SHOP_ENABLED` continua `false`; nenhuma Edge Function foi habilitada.
- Nenhuma migration foi criada/aplicada: a migration de lançamento revoga Shop
  inclusive para `service_role`, e sua reativação requer revisão separada.
- Nenhum token, segredo ou chamada autenticada foi usado nos testes.

### Testes locais

- `bun test supabase/functions/_tests/tiktok_shop_seller.test.ts` — 5 aprovados.
- `node --test scripts/test_tiktok_shop_isolation.mjs` — 5 aprovados.
- frontend typecheck, testes (51) e build — aprovados.

### Fase 1B — bloqueadores

1. Secrets Sandbox configurados exclusivamente no Supabase.
2. `service_id`, host regional e Redirect URI Seller confirmados.
3. Contrato de troca/refresh Seller e endpoint Get Product confirmados no SDK.
4. Migration de reativação/RLS revisada em Supabase local/disposable.
5. Callback e catálogo homologados pelo backend contra Sandbox.

## Fase 1A.1 — correção de contratos Seller

**Status:** GO LOCAL / NO-GO SANDBOX

- Normalizado o contrato observado do Partner Center: `id`/`cipher` para
  `shop_id`/`shop_cipher`, sem descartar lojas válidas.
- Host fixado por allowlist HTTPS; nenhum host de configuração arbitrário é aceito.
- Paginação possui page size válido, limite de páginas, token repetido e AbortSignal.
- Get Product valida ID mas permanece bloqueado até confirmação de rota/versionamento.
- A assinatura HMAC ordena parâmetros e exclui `sign`/`access_token`; a regra do
  header para 202309+ foi confirmada na documentação, mas falta vetor oficial e
  validação Sandbox.

## Fase 1B.2B.3 — início autenticado do Seller OAuth

**Status:** GO LOCAL / NO-GO PARA SANDBOX E PRODUÇÃO

### Implementado localmente

- Edge Function `tiktok-shop-seller-start`, ainda não publicada, registrada em
  `supabase/config.toml`. Ela aceita exclusivamente `POST`, faz validação
  explícita do JWT e executa a RPC de criação de state no contexto do usuário.
- O navegador só envia `workspace_id` UUID. `service_id`, host de autorização e
  Redirect URI são derivados exclusivamente da configuração backend e do builder
  Seller ROW já aprovado; segredos nunca entram no bundle ou na resposta.
- A migration local `20261109000001_harden_seller_oauth_start.sql` exige
  membership com permissão de edição, estado SHA-256 válido e, por usuário e
  workspace, no máximo um state `PENDING` não expirado. O TTL continua sendo dez
  minutos; o state em claro não é persistido.
- `SellerOAuthConnectButton` é um componente isolado e acessível, mas permanece
  invisível e não acionável enquanto `SELLER_OAUTH_UI_ENABLED` e a flag backend
  `TIKTOK_SHOP_ENABLED` forem `false`. Ele não foi ligado a nenhuma tela ativa e
  valida `https://services.tiktokshop.com/open/authorize` antes de navegar.

### Evidências locais

- Novo teste da Edge Function cobre JWT ausente/inválido, método inválido,
  workspace inválido ou não autorizado, hash/state únicos, serviço confiável e
  fail-closed da feature flag.
- O teste de callback compartilhado agora reutiliza um state persistido pelo
  fluxo real e confirma conclusão atômica e rejeição de replay.
- pgTAP inclui autorização por workspace, unicidade de tentativa pendente, hash
  inválido e negação de `anon` para a RPC de criação.

### Bloqueadores para qualquer ativação

1. Aplicar as migrations somente após aprovação, em ambiente remoto controlado.
2. Publicar a Edge Function e configurar, exclusivamente no backend,
   `TIKTOK_SHOP_SELLER_SERVICE_ID` e os demais secrets Seller já documentados.
3. Confirmar no Partner Center a Redirect URI compartilhada e executar
   homologação OAuth/Sandbox autorizada, inclusive callback e refresh.
4. Revisar a integração da ação em uma tela Seller autorizada antes de ligar a
   flag; a UI deliberadamente não expõe o botão hoje.

## Fase 1B.2B.4 — hardening e preparação para homologação

**Status:** GO LOCAL PARA REVISÃO / NO-GO PARA SANDBOX E PRODUÇÃO

- Corrigida a corrida na criação de state: a RPC usa advisory transaction lock
  por usuário e workspace antes de verificar ou inserir state `PENDING`.
- Um ensaio PostgreSQL com duas sessões independentes comprova que apenas uma
  transação cria state ativo; a concorrente é serializada e recebe `23505`.
- O botão Seller agora requer a constante fail-closed **e** a permissão do
  workspace; nenhuma prop do consumidor pode habilitá-lo com a flag desligada.
- A revisão de callback, criptografia, RLS, replay e isolamento está registrada
  em `SELLER_OAUTH_START_HARDENING.md`, incluindo runbook, secrets por nome e
  critérios GO/NO-GO.

## Fase 1B.2B.5 — preparação de homologação OAuth Seller

**Status:** CONCLUÍDA LOCALMENTE / NO-GO PARA SANDBOX E PRODUÇÃO

- Contratos Seller foram confrontados com a documentação oficial consultada em
  2026-11-10; não foi identificada divergência confirmada no cliente local.
- Criado `verify_seller_oauth_configuration.mjs`: verificador read-only que
  informa apenas o estado de nomes de secrets e da origem/callback, sem imprimir
  valores. Ele não habilita a feature nem é executado com secrets reais nesta fase.
- Removidas do exemplo de ambiente as variáveis Seller de host/Redirect URI que
  o builder não consome, evitando falsa configuração dinâmica.
- `SELLER_OAUTH_SANDBOX_EXECUTION_CHECKLIST.md` reúne fontes, roteiro E2E,
  regressão Content Posting, sequência de deploy/rollback e bloqueadores.

## Fase 1B.2B.7 — preparação final de homologação Seller Sandbox

**Status:** GO PARA REVISÃO LOCAL / NO-GO PARA DEPLOY E SANDBOX

- Confirmada nos requisitos desta fase a ativação de `seller.authorization.info`
  e `seller.product.basic` no Partner Center. A cobertura agora diferencia esses
  escopos habilitados dos escopos efetivamente devolvidos em `granted_scopes`.
- Tokens com apenas um dos dois escopos são rejeitados antes de cifragem ou
  persistência; nenhum requisito de escopo foi relaxado.
- Criado preflight read-only baseado em evidência sanitizada e diagnóstico
  operacional para o cenário de renovação/acesso negado no Partner Center.
- Persistem bloqueadores externos: estado do serviço, conta principal, Redirect
  URI, `service_id`, secrets, migrations/Functions remotas e autorização para
  OAuth Sandbox.

## Fase 1B.2B.8 — prontidão operacional antes da primeira autorização

**Status:** GO PARA REVISÃO LOCAL / NO-GO PARA DEPLOY E SANDBOX

- Foi registrada a evidência manual de serviço público BR em Rascunho,
  Development Shop disponível, URI compartilhada e ambos os escopos ativos,
  sem confundir esses fatos com `granted_scopes` ou uma concessão OAuth.
- O preflight sanitizado passou a expor contexto operacional e `oauth_grant`
  como pendente até o callback real; `ready` significa somente pré-requisitos
  estáticos para uma primeira tentativa.
- A matriz E2E define aceite/recusa/replay/expiração/escopos/refresh/isolamento
  e smoke de Content Posting. O procedimento exige workspace e conta de
  avaliação dedicados, confirmação da conta principal e aprovação explícita.
- A hipótese de que o status Rascunho, a avaliação pendente ou a tela de
  renovação sejam a causa permanece não comprovada.

## Fase 1B.2B.9 — preparação operacional controlada

**Status:** GO PARA REVISÃO LOCAL / NO-GO PARA SANDBOX E PRODUÇÃO

- Registrada a ordem de migrations/Functions, secrets backend por nome,
  checklist de conta/workspace isolados e matriz E2E com dependências remotas.
- A documentação oficial indica que Development Shop suporta contas de teste
  para apps não publicados; isso reduz a hipótese de Rascunho a contexto, sem
  provar elegibilidade do serviço BR específico.
- A avaliação futura permanece bloqueada: não há conta demonstrativa criada,
  rota Seller ativa, OAuth Sandbox concluído ou evidências para revisor.

- Reexecução local em 2026-11-11: pgTAP 20 arquivos/327 testes, Bun Seller
  37 testes, integração de callback compartilhado, concorrência PostgreSQL,
  isolamento/configuração/preflight (12), frontend typecheck/Vitest 54/build e
  `deno check` dos módulos de produção passaram. `deno test` não é o runner
  desses testes porque os arquivos usam `bun:test`; a incompatibilidade foi
  registrada no plano B.9, sem classificá-la como falha OAuth.
- Corrigido somente o estreitamento estático da lease Seller Refresh e os
  doubles tipados dos testes. Não houve mudança em migrations, Edge Function
  publicada, flag, segredo, callback remoto ou Content Posting.

## Fase 1B.13 — hardening criptográfico e rotação segura

**Status:** CONCLUÍDA LOCALMENTE / NO-GO PARA SANDBOX REAL E PRODUÇÃO

- Implementado keyring backend versionado para Seller: key ID explícito, uma
  chave ativa, chaves anteriores apenas para decrypt e falha fechada para
  material/key ID/formato inválido. A credencial legada v1 somente aceita a
  chave `legacy-v1` configurada explicitamente; não existe trial-decrypt.
- Novo envelope v2 autentica o key ID na AAD juntamente com workspace,
  connection e tipo de token. IV, ciphertext, tag, AAD ou key ID adulterados
  são rejeitados antes do uso do plaintext.
- As migrations locais `20261111000001`–`...00004` adicionam key ID, leases e
  fencing de rotação, lote limitado com `SKIP LOCKED`, CAS atômico e RPC v2 de
  refresh que persiste key ID. O refresh e a rotação se excluem mutuamente;
  `credential_version` impede restaurar token renovado.
- Documentados design e runbook de retomada/rollback operacional. Não há job
  publicado nem execução sobre credenciais reais; logs previstos contêm apenas
  contadores seguros.
- Evidências desta fase: `supabase test db --local` 21 arquivos/341 testes;
  Bun direcionado crypto/rotação/refresh/callback 18/18; E2E descartável
  Playwright 32/32 (desktop/mobile). Todos usam material sintético. O Bun
  global não é verde: 169 passaram, mas media validation não encontrou
  `npm:@jsquash/jpeg@1.6.0/decode.js`, falha fora do caminho Seller que deve ser
  saneada antes de tratá-lo como gate integral. Ainda faltam verificações de keyring, backup, observabilidade e
  rotação em ambiente remoto autorizado, além da liberação TikTok da primeira
  autorização BR.

## Fase 1B.14 — observabilidade, recuperação e regressão global

**Status:** CONCLUÍDA LOCALMENTE / NO-GO PARA SANDBOX REAL E PRODUÇÃO

- Corrigida a resolução Bun dos decoders `@jsquash`: o runtime Bun usa pacotes
  npm fixados e Deno preserva os specifiers `npm:`/WASM. A validação real de
  imagem não foi removida ou simulada; a suíte global Bun passou localmente.
- Implementada observabilidade local sanitizada: `x-correlation-id` opaco,
  operações/resultados/categorias fechadas e métricas apenas process-local.
  Start, callback, exchange, persistência, refresh e rotação emitem eventos sem
  token, code, segredo, ciphertext, URL OAuth ou identificador de tenant.
- Documentado runbook de incidente para lease, fencing, rotação interrompida,
  chave ausente, persistência ambígua, revogação e configuração. Não há alerta,
  dashboard, sink de logs central ou recuperação TikTok real configurados.
- Permanecem bloqueadores externos: Partner Center BR, inventário/backup remoto,
  keyring backend, observabilidade remota, janela aprovada e OAuth Sandbox real.
- Evidências 1B.14: Bun global 174/174 (4,33 s); pgTAP 21 arquivos/341 testes;
  Node isolation/preflight 13/13; Deno check; Vitest 57/57; typecheck/build;
  Playwright E2E descartável 32/32 (16 desktop/16 mobile). A primeira execução
  E2E revelou `IMAGE_VALIDATION_FAILED` pelo import dinâmico não empacotável;
  imports literais por runtime corrigiram o problema sem remover o WASM ou
  reduzir a validação de imagem.

## Fase 1B.15A — consolidação e telemetria persistente pré-Sandbox

**Status:** IMPLEMENTADA LOCALMENTE / NO-GO PARA DEPLOY, SANDBOX E PRODUÇÃO

- O worktree isolado da branch Seller foi confirmado no commit `823dd43`; o
  worktree principal continha trabalho de terceiros e não foi alterado. O
  plano de consolidação registra os cinco commits locais sobre a base conhecida
  da PR #19 e a cadeia completa de migrations Seller.
- Criada a migration local `20261112000001_seller_telemetry_persistence.sql`:
  trilha operacional de schema fechado, RPC apenas `service_role`, RLS sem
  leitura por usuários, idempotência por UUID e retenção de 30 dias com purge
  paginado. Não armazena tokens, mensagens livres, PII, tenant ou conexão.
- O sink TypeScript é desacoplado, allowlisted, com timeout e duas tentativas;
  é opt-in por `TIKTOK_SHOP_TELEMETRY_PERSISTENCE_ENABLED=false` e não é
  aguardado por OAuth, refresh ou rotação. Não há infraestrutura remota,
  dashboard ou alerta ativo.
- Evidências locais atuais: Bun global 175/175; pgTAP 22 arquivos/351;
  concorrência de state, rotação e telemetria em duas sessões; verificadores
  Node Seller 7/7 e isolamento 6/6; Deno check; Vitest 57/57; typecheck/build;
  Playwright descartável 32/32. Não houve OAuth, deploy, migration, secret ou
  chamada TikTok remota.
- Pendências para qualquer Sandbox/deploy: inventário e backup remoto,
  migration ensaiada no alvo, keyring backend, telemetria remota com retenção,
  janela aprovada, smoke Content Posting e resolução TikTok da primeira
  autorização BR. Testes locais não comprovam OAuth Seller real.

## Fase 1B.15B.1 — auditoria remota somente leitura

**Status:** PARCIALMENTE CONCLUÍDA / NO-GO PARA DEPLOY, SANDBOX E PRODUÇÃO

- CLI Management e rewrite Vercel confirmam o projeto AutoClip
  `djrwfvcxgpyknmizqumn`, PostgreSQL 17.11. O repositório não foi vinculado nem
  modificado para a auditoria.
- Ledger remoto confirmado até `20261104000002`, com `20261104000003` remoto
  sem arquivo nesta branch. As migrations Seller `...080001` a `...120001`
  continuam pendentes remotamente.
- Há nove Functions ativas e nenhuma Function Seller; o callback Content
  Posting ativo é versão 4. Nenhum endpoint foi invocado.
- Catálogos de banco, RLS/grants/RPCs, backup/restore e observabilidade remota
  são NÃO VERIFICÁVEIS porque não há credencial PostgreSQL metadata-only. O
  bloqueio foi registrado sem tentativa de contorno.

## Fase 1B.10 — interface e demonstração local Seller

**Status:** GO PARA REVISÃO LOCAL / NO-GO PARA SANDBOX E PRODUÇÃO

- A rota autenticada `/tiktok-shop` substitui o placeholder por uma prévia
  Seller responsiva. A conexão real é apresentada como indisponível, com CTA
  desabilitado, enquanto as flags backend e cliente permanecem `false`.
- `SellerDemoPanel` cobre desconectada, pendente, conectada, recusada,
  expirada, revogada, erro de refresh, replay rejeitado e escopos ausentes.
  Ela usa somente estado React em memória e identificador sintético derivado
  do workspace atual: não importa Supabase, não persiste token, não usa
  service ID e não chama TikTok.
- A visualização exige os dois escopos mínimos no cenário conectado e torna
  explícito que escopo parcial não é conexão válida. Creator e Content Posting
  não foram alterados.
- Criados o guia de revisão `SELLER_DEMO_REVIEW_GUIDE.md` e o checklist local
  `SELLER_LOCAL_HOMOLOGATION_CHECKLIST.md`. A resposta ao ticket TikTok para a
  tela Renovar continua bloqueador externo e não foi contornada.

## Fase 1B.11 — validação funcional e operacional local

**Status:** GO PARA REVISÃO LOCAL / NO-GO PARA SANDBOX E PRODUÇÃO

- Executado Playwright real em stack Supabase descartável, com autenticação e
  dois workspaces sintéticos: os nove cenários DEMO, CTA Seller desabilitado,
  interação por teclado, responsividade desktop/mobile e troca de workspace
  passaram. A instrumentação não observou chamada a hosts/Functions Seller
  durante interações DEMO.
- O fluxo mobile expôs três fragilidades no **teste** (não no runtime): texto
  de escopo duplicado, combobox duplicado por sidebar oculto e Sheet aberto
  sobre o painel. O caso E2E foi corrigido para selecionar elementos exatos e
  containers visíveis, e passou nos dois viewports.
- Regressão E2E local de autenticação e callback Content Posting passou; os
  endpoints Shop retornaram `404 feature_unavailable`. Bun Seller/shared
  OAuth (37), isolamento Node (5), pgTAP (327) e Deno check também passaram.
- Capturas sintéticas locais foram geradas em `apps/web/test-results/`,
  diretório ignorado. Nada nesta fase prova OAuth, refresh, lojas ou publicação
  reais do TikTok; o bloqueio Renovar no Partner Center permanece externo.

## Fase 1B.12 — auditoria de segurança pré-Sandbox

**Status:** GO PARA REVISÃO LOCAL / NO-GO PARA DEPLOY, SANDBOX E PRODUÇÃO

- Auditoria atual confirmou no catálogo PostgreSQL local RLS, grants e
  `SECURITY DEFINER`/`search_path` das tabelas e RPCs Seller. Credenciais/state
  não têm leitura direta por cliente; refresh/claim/completion são
  `service_role` e o start autentica e vincula workspace pelo banco.
- Foram repetidos pgTAP (327), concorrência de duas sessões, Bun Seller/shared
  OAuth (37), Node/configuração/preflight (13), Deno check, typecheck, Vitest
  (57), build e Playwright local desktop/mobile. O verificador de isolamento
  passou a cobrir explicitamente Seller Start fail-closed antes de JWT/body/RPC.
- Não foi encontrado bypass crítico local. Permanecem bloqueadores: Partner
  Center, compatibilidade/backup remoto, observabilidade/alertas implantados e
  rotação operacional de chaves. Eles são BLOCKED/NOT VERIFIED, não PASS.
- Criados `SELLER_PRE_SANDBOX_SECURITY_AUDIT.md`,
  `SELLER_RELEASE_READINESS_MATRIX.md` e
  `SELLER_CONTROLLED_SANDBOX_RUNBOOK.md`; o runbook prepara somente uma futura
  janela autorizada e preserva Content Posting em incidente Seller.


## Atualização 04/12/2026 — Fase 1B.15B.1

Auditoria somente leitura retomada; continua **PARCIAL / NO-GO**. O worktree ausente foi reconstituído a partir da branch local `3c9226a`. PR #19 aberto e draft no commit `3b6db35`; sete commits locais à frente. A identificação Supabase via rewrite e CLI é apenas associação candidata, não prova da configuração runtime da Vercel. Functions Seller ausentes no inventário atual do candidato; ledger atual, catálogo, valores de flags, backups e deployment Vercel não verificados. Telemetria local não demonstra captura de request_id TikTok. Resposta informada pelo proprietário, runbook futuro e riscos estão nos documentos da auditoria. Fase 1B.16 de análise da política TSP foi registrada; texto oficial e conformidade não verificados. Nenhuma mudança remota ou OAuth foi executado.

## Continuação 1B.15B.1A

Auditoria PARCIAL / NO-GO. Commit local `04e525f` preservou os nove documentos. Metadados do projeto candidato: PITR false e lista de backups null; recuperação não comprovada. Download pontual do callback: index difere do local, 12 dependências retornadas idênticas. Arquivo `20261104000003` não rastreado encontrado no worktree principal; igualdade com conteúdo remoto não comprovada. Vercel, ledger e catálogos permanecem bloqueados. Plano futuro de observabilidade e checklist do proprietário criados; não iniciar 1B.15B.1B sem aprovação explícita. Nenhuma alteração remota.

## Fase 1B.15B.1B — diagnóstico local parcial

Implementadas etapas Seller correlacionadas e status HTTP sanitizado em logs fechados, resposta limitada a 64 KiB e testes sintéticos. Schema persistente/RPC não mudou; detalhes novos não persistem ali. Contrato Seller de request_id/código não confirmado e extração pendente. Testes e bloqueios estão no relatório de implementação; sem deploy/OAuth real. NO-GO Sandbox e produção, flags remotas não verificadas; fase 1B.16 continua pendente.

## Fase 1B.15B.1C — revisão e regressão local parcial

Corrigido bloqueio comprovado no cancelamento de resposta oversized. Testes em Docker sem rede: Bun 182/182, Node 19/19, Vitest 57/57, typecheck/build e Deno entrypoints; pgTAP telemetria 10/10 e corrida de duas sessões em banco sintético mínimo. Contrato de token Seller, stack completo, Playwright e infraestrutura remota permanecem pendentes. NO-GO Sandbox e produção; ver `SELLER_OAUTH_DIAGNOSTICS_CLOSURE_REPORT.md`.

## Fase 1B.15B.1D — regressão isolada parcial

Header público não determina correlation ID; troca Seller tem prazo e abort best-effort. pgTAP Seller 77/77 e concorrência state, refresh/CAS, rotação e telemetria passaram em banco sintético `--network none`, com apenas duas migrations base e dez Seller. Bun 186/186, Node 19/19, Vitest 57/57, Deno check e build/typecheck passaram sem rede. pgTAP geral, locking cross-workspace e Playwright não foram executados; contrato Seller e auditoria remota permanecem pendentes. Ver `SELLER_ISOLATED_REGRESSION_REPORT.md`. NO-GO Sandbox/produção.

## Fase 1B.15B.1E — regressão parcial e locking entre workspaces

Banco sintético sem rede: Seller pgTAP 77/77 e concorrência A/B com `pg_locks`, bloqueio no mesmo workspace e RLS bidirecional passaram. Canário interno comunicou entre containers sem rota padrão; runner E2E real usa bridge e host, portanto Playwright não executado. Das 44 migrations rastreadas, 12 aplicadas no banco parcial; 20261104000003 fora da branch não foi copiada nem executada. Bun 186/186, Node 19/19, Vitest 57/57 e Deno/build/typecheck passaram em rede none. Fase permanece parcial; Sandbox e produção NO-GO.
