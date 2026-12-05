# Observabilidade Seller OAuth — desenho local

**Estado:** instrumentação local ativa no código. A fase 1B.15A adicionou uma
trilha SQL persistente local, mas ela é opt-in e permanece desligada; não há
backend remoto de métricas, dashboard ou alerta provisionado. Isso não comprova
observabilidade em Sandbox ou produção.

## Correlação e sanitização

Cada requisição Seller gera `x-correlation-id` com 32 caracteres hexadecimais.
Um valor recebido só é preservado se já obedecer a esse formato; qualquer outro
valor é descartado e substituído. O ID é opaco e não contém workspace, loja,
usuário ou conexão.

Os logs estruturados usam apenas este formato estável:

`{ event: "seller.operation", operation, outcome, category, correlation_id, duration_ms, count? }`

Não há campo livre de mensagem, URL, header, tenant, loja, conexão, código OAuth,
token, ciphertext, AAD, secret ou material de keyring. Erros desconhecidos viram
`internal`; mensagens de provider/banco não cruzam a fronteira de observabilidade.

## Eventos e métricas locais

| Operação | Resultados/categorias relevantes | Uso |
|---|---|---|
| `oauth_start` | sucesso, feature desligada, JWT inválido, configuração | Start Seller |
| `oauth_callback` | sucesso, recusa, estado inválido, erro interno | callback compartilhado Seller |
| `oauth_exchange` | sucesso/falha sem corpo do provider | troca de code |
| `credential_persist` | sucesso/falha | persistência cifrada |
| `credential_refresh` | sucesso, lease busy, fencing perdido, revogado | refresh fenced |
| `key_rotation` | início, sucesso, interrupção, concorrência, falha | lote paginado |
| `feature_flag` / `configuration` | recusa/falha fechada | flag e keyring/secrets |

`createSellerLocalMetrics()` mantém contadores em memória por
`operation:outcome:category`, sem labels de alta cardinalidade. É adaptador
testável e útil em execução local; reinicia com o processo e **não** é um
sistema de métricas remoto.

Quando explicitamente aprovado, o sink persistente grava somente o mesmo
schema fechado em `seller_telemetry_events`, por RPC exclusiva de `service_role`.
Ele tem retenção de 30 dias e idempotência por UUID, mas é best-effort e não
é uma outbox transacional. Consulte `SELLER_TELEMETRY_PERSISTENCE_DESIGN.md`.

## Alertas recomendados, ainda não ativos

- taxa de falha de callback/exchange acima de limiar por janela;
- refresh com `lease_busy`, `fencing_lost` ou `revoked` repetido;
- `crypto`/configuração ou falha de decrypt imediata;
- lotes de rotação interrompidos, ou credenciais em key ID antigo após janela;
- qualquer ativação inesperada da feature flag.

Antes de Sandbox, validar a migration no alvo, agendar retenção, encaminhar os
registros para um sink central, estabelecer acesso mínimo, alertas e runbook
testado. Não enviar token ou dados
identificáveis como label para tornar o painel mais detalhado.
