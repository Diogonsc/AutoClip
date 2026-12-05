# Telemetria persistente Seller — desenho pré-Sandbox

**Estado:** implementada e testada apenas no banco/local stack. A gravação fica
desligada por padrão (`TIKTOK_SHOP_TELEMETRY_PERSISTENCE_ENABLED=false`) e a
flag Seller também permanece `false`. Não há dashboard, exportador ou alerta
remoto configurado.

## Decisão

Manter logs estruturados nativos da Edge Function como evidência imediata e
adicionar `seller_telemetry_events` como trilha operacional de baixo volume.
O sink chama somente a RPC service-role `record_seller_telemetry_event`; a
tabela não concede `SELECT`, `INSERT`, `UPDATE` ou `DELETE` a `anon` ou
`authenticated`. Assim a telemetria não vira uma API de inspeção entre tenants.

Cada evento contém apenas UUID idempotente, horário do banco, expiração,
`correlation_id` opaco, operação, resultado, categoria, duração e contador.
Não há workspace, conexão, loja, usuário, URL, headers, mensagem livre, token,
code OAuth, ciphertext, AAD ou segredo. A allowlist é validada tanto em
TypeScript quanto na RPC SQL.

## Entrega e retenção

O adaptador faz no máximo duas tentativas com timeout de 250 ms (configurável
somente entre limites restritos). O UUID do evento torna timeout seguido de
retry idempotente. A chamada é *best-effort* e não é aguardada pelo fluxo de
OAuth, refresh ou rotação: indisponibilidade, timeout ou erro parcial não muda
o estado da credencial.

O banco atribui 30 dias de retenção. A RPC service-role
`purge_expired_seller_telemetry_events` remove somente eventos já expirados e
em páginas de até 10.000. Não existe cron nesta fase; agendamento, backup e
confirmação de retenção remota são pendências de operação.

## Trade-offs e evolução

Esta alternativa evita serviço externo, labels de alta cardinalidade e payload
sensível, mas não oferece agregação de longo prazo, dashboard ou alerta ativo.
Logs nativos podem ter retenção/configuração própria do provedor e não são
substituídos pela tabela. Uma exportação futura deve consumir o esquema fixo
com identidade de serviço mínima e sem ampliar o payload. Não foram assumidos
preços ou limites de plano.

Eventos que alteram credenciais continuam auditados pelas RPCs transacionais
existentes (`seller_audit_events`). A telemetria é diagnóstica e não reivindica
atomicidade com OAuth/refresh/rotação; uma outbox transacional só deve ser
considerada se uma exigência futura demandar garantia de auditoria forte.

## Evidências locais

`22_seller_telemetry.test.sql` cobre privilégios, idempotência, allowlist,
payload nulo, retenção e negação de leitura para duas identidades autenticadas.
O script local de duas sessões confirma que retries concorrentes gravam um só
UUID. Os testes Bun cobrem timeout, payload inesperado, duplicação, retry
limitado e falha de telemetria durante refresh e rotação.

## 1B.15B.1B — compatibilidade local

Eventos de diagnóstico estruturados ganharam timestamp UTC, etapa enumerada e HTTP status opcional; o sink persiste apenas a projeção anterior, sem novos campos nem migration. Assim, não é possível recuperar esses detalhes da tabela existente. A flag continua default false. Contrato TikTok do request_id/código permanece não confirmado e esses dados não são capturados. Ver `SELLER_OAUTH_DIAGNOSTICS_IMPLEMENTATION_REPORT.md`.

## Decisão de retenção 1B.15B.1C

Manter detalhes stage/status nos logs somente como solução provisória; retenção/acesso remoto não foram comprovados. Tabela atual armazena apenas projeção dos eventos terminais; expiração local de 30 dias não prova purge operacional remoto. Persistência mínima futura requer contrato confirmado, necessidade, ACL, retenção, migration aditiva e aprovação separada; nada disso foi implementado nesta fase. Detalhes em `SELLER_OAUTH_DIAGNOSTICS_CLOSURE_REPORT.md`.
