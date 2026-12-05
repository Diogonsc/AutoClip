# Runbook controlado — futura Sandbox Seller

**Não executar sem autorização explícita.** Este documento prepara uma janela;
não habilita flag, publica Functions, altera secrets nem inicia OAuth.

## Pré-condições e parada imediata

Parar e retornar ao estado fail-closed diante de: resposta Partner Center não
confirmada, URI/service ID divergente, preflight bloqueado, Content Posting
regredido, state inesperado, escopo parcial, ciphertext/log com dado sensível,
acesso cross-workspace, falha de backup ou métrica/alerta indisponível.

## Sequência futura autorizada

1. Registrar resposta oficial TikTok para a primeira autorização BR/ROW; não
   contornar a tela Renovar, nem recriar a Development Shop.
2. Executar preflight sanitizado; confirmar conta principal, Redirect URI fixa,
   service ID e ambos os scopes configurados sem salvar valores em evidência.
3. Obter aprovação explícita da janela, owner técnico, SRE/DBA e plano de
   comunicação/incidente.
4. Fazer backup e inventário remoto somente leitura: versão, ledger, RLS,
   grants, Functions atuais e saúde de Content Posting.
5. Aplicar migrations em ordem `20261108000001` a `20261112000001`, uma vez,
   com validação pós-etapa. Não executar rollback destrutivo; usar migration
   corretiva compatível se necessário.
6. Publicar callback compartilhado e Seller Start explicitamente, mantendo
   `TIKTOK_SHOP_ENABLED=false`; confirmar que nenhuma automação deploya todas
   as Functions.
7. Configurar secrets exclusivamente no backend, por nome, com acesso mínimo.
   Não imprimir valores e não expor no frontend. Manter telemetria persistente
   desligada até validar migration, retenção e acesso service-role.
8. Executar smoke remoto de Content Posting: login, callback e refresh
   controlado. Parar se houver regressão.
9. Só após gates anteriores, habilitar Seller exclusivamente na Sandbox pela
   mudança de código/configuração revisada e reversível.
10. Executar OAuth E2E real com conta/loja de teste: aceite, recusa, state
    expirado/replay, scopes concedidos, lojas autorizadas e refresh/rotação.
11. Ativar telemetria somente se aprovada, coletar eventos sanitizados/correlation IDs, revisar isolamento A/B,
    decidir GO/NO-GO e desabilitar Seller imediatamente em falha.

## Incidente e recuperação

- Desabilitar Seller primeiro; não alterar Content Posting.
- Preservar timestamps, IDs de evento e erros sanitizados; nunca token, code,
  secret ou ciphertext em ticket/log.
- Revogar/reatorizar apenas conforme orientação TikTok e após análise de
  escopo. Para schema, aplicar somente migration forward compatível.
- Reabrir a janela somente depois de causa, correção, testes locais e nova
  aprovação documentadas.

## Atualização 04/12/2026

Este runbook não autoriza execução. Antes de qualquer tentativa, observar `SELLER_SANDBOX_BR_AUTHORIZATION_RUNBOOK.md`, especialmente confirmação TikTok, reconciliação do alvo, lacuna de request_id e aprovação explícita do proprietário; primeira chamada API de leitura requer autorização específica. Flags remotas atuais não verificadas.

## Continuação 1B.15B.1A

Antes de propor janela, comparar callback publicado/local, estabelecer recuperação independente e reconciliar migration `20261104000003`; a consulta de backups do candidato retornou PITR false e lista null. Consultar `SELLER_OWNER_READONLY_CHECKLIST.md` e o plano de diagnóstico. Nenhuma ação de execução está autorizada.

## Atualização 1B.15B.1B

Não executar: instrumentação local não comprova implantação, captura de request_id ou disponibilidade remota de logs. Manter os portões e aprovações anteriores.
