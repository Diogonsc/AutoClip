# Runbook de incidente Seller OAuth

## Contenção imediata

1. Mantenha `TIKTOK_SHOP_ENABLED=false` ou desative-a pelo mecanismo backend
   aprovado. Isto não altera o callback de Content Posting.
2. Preserve somente `correlation_id`, operação, resultado, categoria e horário.
   Não copie URL de callback, headers ou mensagens brutas para ticket/log.
3. Não remova chaves do keyring e não faça rollback SQL destrutivo.

## Diagnóstico e recuperação

| Sintoma | Ação segura | Retomada |
|---|---|---|
| `lease_busy` | aguardar lease; não iniciar worker paralelo manual | retry limitado após expiração |
| `fencing_lost` | não persistir/reaplicar token | novo worker lê estado atual |
| `crypto` / chave antiga ausente | interromper lote, restaurar chave antiga no keyring backend | validar decrypt sintético e retomar lote |
| rotação interrompida | parar worker; leases vencem sem trocar key ID | executar novamente: registros ativos são ignorados |
| persistência falha após refresh | não reutilizar refresh token nem sobrescrever linha | usar CAS/lease novo, marcar reauth se resultado ambíguo |
| revogação/refresh permanente | marcar reconexão requerida, sem loop infinito | usuário faz OAuth após liberação TikTok |
| configuração inválida | manter feature desligada; corrigir somente secret backend aprovado | preflight sanitizado antes de novo start |
| telemetria indisponível | não repetir OAuth/refresh por causa do sink; manter logs nativos | investigar RPC/retencão em separado e reativar somente após teste |

## Limites de retry

O domínio não reenvia automaticamente token antigo após resposta ambígua. O
worker chamador deve usar backoff limitado e tratar erro permanente/revogação
como reconexão requerida. Nunca execute rotação sobre todos os tenants em
memória: use lotes de no máximo 100, leases e retomada idempotente.

Telemetria persistente é best-effort, com no máximo duas tentativas e timeout
curto. Ela não é uma outbox transacional: um evento diagnóstico pode faltar,
mas nunca deve bloquear ou duplicar uma mudança de credencial. O UUID do evento
impede duplicação quando uma tentativa expirada conclui no banco.

## Evidência e encerramento

- correlação sanitizada e contadores por categoria;
- backup/inventário autorizado antes de qualquer ação remota;
- confirmação de que não há key ID antigo antes da retirada de chave;
- smoke separado de Content Posting após qualquer publicação futura;
- OAuth/refresh TikTok reais somente após a resolução oficial do Partner Center.
