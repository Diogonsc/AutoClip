# Fase 1B.15B.1B — implementação local de diagnóstico

**PARCIAL:** diagnóstico local de etapas e status HTTP implementado; contrato Seller específico de request_id/código do provedor não confirmado e extração intencionalmente não implementada. A prontidão remota e Sandbox permanecem NO-GO.

## Arquitetura e segurança

`_shared/tiktok-shop-seller-observability.ts` mantém schema fechado com evento, operação, resultado, categoria, correlation ID, duração, contador opcional, timestamp UTC, etapa enumerada e status HTTP inteiro 100–599 opcional. Rejeita chaves desconhecidas e valores fora da allowlist; nenhum campo textual livre ou resposta bruta é aceito. Correlation ID mantém contrato existente: valor hexadecimal validado pode vir do header ou é gerado; não se afirma que um valor aceito é impossível de coincidir com um segredo. Não registrar codes, state, tokens, secrets, URLs, cabeçalhos, mensagens, payloads, workspace ou dados pessoais. Falhas síncronas e assíncronas do sink não alteram o fluxo.

`_shared/tiktok-shop-seller-oauth.ts` lê no máximo 65536 bytes da resposta, não registra seu conteúdo, captura somente HTTP status e duração até receber headers, e emite etapas de identidade/escopos; chamadas recebem adapter fetch mockado nos testes e não há retry de authorization code. Campos do provedor não confirmados são descartados. `tiktok-oauth-callback/index.ts` passa o mesmo observador ao exchange. `_shared/tiktok-shop-seller-flow.ts` diferencia callback, claim/rejeição de state, início/resultado de exchange, início/resultado de persistência e conclusão/interrupção; conclusão ocorre após persistência. A validação real de state, user_type, escopos, expiração, criptografia e isolamento continua no caminho existente. A classificação do motivo específico de state expirado/replay e expiração inválida ainda é genérica; eventos de identidade e escopos só são emitidos quando o adapter Seller é usado. Falha de cifra antes da chamada ao banco é agrupada na falha da etapa de persistência.

## Telemetria persistente

A RPC e tabela históricas não foram modificadas; o sink projeta apenas os campos anteriores e mantém idempotência, timeout, até duas tentativas, 30 dias previstos, RLS e privilégios existentes. Etapas adicionais não geram eventos novos na RPC nem nas métricas anteriores; somente os quatro eventos terminais equivalentes aos antigos mantêm persistência. Timestamp/etapa/status novos são **somente logs estruturados**, não persistidos pela RPC; `occurred_at` do banco é independente. Nenhuma migration necessária para o escopo implementado; se persistência desses campos for exigida, é necessária avaliação futura de migration aditiva e compatibilidade. Flag persistente continua default false; valores remotos não verificados.

## Contrato e evidências

A documentação oficial geral de erros [TikTok Shop](https://partner.tiktokshop.com/docv2/page/678e3a45786253031531b942) menciona request_id; a resposta específica do endpoint de troca Seller BR, formato/localização e requisitos não foram confirmados. Nenhum request_id ou código do provedor é extraído, presumido ou registrado nesta fase. É necessário obter contrato antes de declará-los prontos. A política TSP 1B.16 permanece pendente de texto integral e análise.

## Validação e limitações

Testes Bun sintéticos Seller, callback compartilhado, Creator e Content Posting: 113 aprovados, 0 falhas na execução final; testes novos cobrem schema fechado, HTTP/status, campos descartados, erro de rede/timeout simulado, JSON inválido/grande, ausência de retry, identity/scope e falha de persistência. Node de auditoria local: 19 aprovados; manifesto encontra 44 migrations rastreadas, consistente com a expectativa e teste de inventário. `deno check --cached-only` nos três módulos compartilhados passou; check completo do callback foi bloqueado pela dependência npm ausente no cache. Não foram executados pgTAP, concorrência real, Playwright, Vitest, build e typecheck web: dependências web ausentes e stack descartável isolada não comprovada. Lint não consta nos scripts web consultados. Testes de mock não comprovam integração remota, nem regressão integral.

Rollback local futuro: reverter o commit da implementação em branch isolada e executar os testes; sem schema novo, nenhuma reversão DDL. Qualquer deployment ou rollback remoto exige autorização posterior, reconciliação do alvo, callback e backup. Nenhuma alteração remota, OAuth ou token real executado nesta fase.

## Continuação 1B.15B.1C

Teste demonstrou que esperar cancelamento do stream oversized podia travar; cancelamento é agora best-effort sem await. Contrato Seller específico permanece não confirmado. Bun 182/182, Node 19/19, Vitest 57/57, typecheck/build e Deno check dos dois entrypoints passaram em Docker sem rede; pgTAP telemetria 10/10 e teste de duas sessões passaram em PostgreSQL isolado com bootstrap sintético limitado. RLS geral, concorrência Seller de banco e Playwright continuam não executados. Ver `SELLER_OAUTH_DIAGNOSTICS_CLOSURE_REPORT.md`.
