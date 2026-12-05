# Runbook futuro — Seller OAuth Sandbox BR

**Não executar nesta fase.** Prontidão técnica e aprovação operacional são decisões distintas. Uma autorização posterior explícita do proprietário é necessária para cada classe de ação remota; primeira chamada API de leitura exige autorização específica adicional.

## Portões prévios

1. Confirmar com TikTok o procedimento de primeira autorização BR, Renew, condição do vínculo, o mercado, app/service IDs e escopos aprovados; não atribuir causa raiz sem evidência. Registrar resposta e ambiente.
2. Identificar deployment Vercel, projeto Supabase efetivo, branch/SHA e isolamento Preview/Production. Reconciliar ledger, principalmente `20261104000003`, catálogo, RLS/grants/RPCs, Functions/JWT/CORS e código do callback. Ensaio de sequência em ambiente descartável.
3. Comprovar backup recuperável, retenção, RPO/RTO, restauração isolada, acesso ao keyring e recuperação segura das chaves, plano de rollback e responsáveis. Obter decisão sobre compatibilidade da telemetria e lacuna request_id antes da tentativa.
4. Aprovar plano de deployment, migrations, escopo, janela, monitoramento e rollback. Verificar nomes/configuração sem expor valores, incluindo app key/secret, redirect URI, service ID, service-role e keyring/ID ativo/legado. Manter Seller e telemetria desligados até aprovação separada para habilitá-los; registrar mudança controlada se autorizada.
5. Validar versão e saúde de Content Posting, autenticação, workspaces e callback existente; preparar comparação e reversão sem apagar dados ou sobrescrever credenciais.

## Tentativa controlada futura

6. Em workspace autorizado e usuário validado, abrir nova sessão Seller e registrar UTC, correlation ID e versão de ambiente, sem state/código/URL completa. Verificar redirecionamento e se permanece no fluxo Seller correto.
7. Receber novo código uma única vez no callback protegido por state, TTL e consumo atômico; não copiar nem armazenar o código. Rejeitar replays. Se não houver callback/código, não inventar troca.
8. Trocar código somente uma vez; preservar status, categoria e request_id sanitizado quando disponível. Não registrar headers, URL de requisição, tokens, segredo ou código. Confirmar de antemão que instrumentação segura realmente captura dados requeridos; implementação atual não garante isso.
9. Exigir `user_type=0`, tokens válidos, expirações coerentes, `seller.authorization.info` e `seller.product.basic` efetivamente concedidos; separar configuração Partner Center de concessão real. Persistir criptografado com AAD e keyring correto; conferir vínculo de workspace e loja autorizada sem expor PII.
10. Somente após autorização específica, efetuar primeira API Seller de leitura com escopo mínimo; registrar evidência sanitizada. Validar status de autorização com fonte adequada, sem presumir registro por vínculo BOUND.
11. Encerrar janela, retornar flags ao estado previamente aprovado e verificar saúde Creator/Content Posting. Preservar evidências seguras e plano de incidentes.

## Interrupção e falhas

| Situação | Ação futura |
|---|---|
| Renew, permissão negada, ausência de code antes do callback | parar, registrar UTC/etapa/tela sanitizada e correlation ID disponível; escalar ao TikTok sem afirmar causa |
| state inválido/expirado, callback duplicado | rejeitar, parar e investigar processamento AutoClip; nunca reutilizar código/state |
| troca rejeitada | não repetir o mesmo código; preservar status, categoria, código e request_id sanitizados se disponíveis, solicitar orientação |
| escopo insuficiente, user_type incorreto, expiração/token inválido | falhar fechado; não marcar conexão autorizada; investigar concessão |
| falha de persistência, workspace ou loja divergente, isolamento falho | interromper, conter Seller e acionar incidente; não afetar Creator; avaliar credenciais e rollback |
| ausência de authorization record após tentativa | parar e escalar suporte com evidências sanitizadas, sem inferir a causa |

Sucesso exige todos os portões, autorização explícita, callback único, validações de tipo/escopos/expiração/loja/workspace, persistência segura e evidência sanitizada, mais verificação de regressão; não depende apenas de obter tokens. Rollback: desabilitar Seller conforme plano aprovado, restaurar deployment anterior validado e compatibilidade de schema/keys; migrations só são revertidas por procedimento previamente ensaiado e autorizado, sem presumir que restore/DDL seja reversível. Escalar incidentes antes de qualquer ação destrutiva.

## Evidências adicionais 1B.15B.1A

PITR do projeto candidato reportado false, backups null; não interpretar como restore comprovado. O index do callback remoto tem hash diferente do local: exigir reconciliação do artefato e regressão Creator antes de qualquer janela. Diagnóstico request_id depende de contrato oficial específico e plano em `SELLER_OAUTH_DIAGNOSTICS_IMPLEMENTATION_PLAN.md`. O ledger remoto atual e o conteúdo de `20261104000003` permanecem bloqueados.

## Atualização 1B.15B.1B

O diagnóstico local captura etapas e status HTTP em logs estruturados, mas não request_id/código do provedor; a RPC não persiste as novas informações. Não executar tentativa até resolver contrato, destino de logs e demais portões. Usar `SELLER_OAUTH_SUPPORT_EVIDENCE_TEMPLATE.md` somente quando houver evidência real sanitizada.
