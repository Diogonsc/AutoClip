# Seller — matriz de divergência remota

Fase 1B.15B.1, atualização 04/12/2026. VERIFIED significa evidência atual específica; histórico de 13/11 é indicado como tal, não como estado atual. O projeto `djrwfvcxgpyknmizqumn` é um candidato forte, mas a associação completa ao runtime do frontend continua NOT VERIFIED.

| Item / ordem | Local | Remoto | Risco e ação |
|---|---|---|---|
| 20261104000003 | sem arquivo nesta branch; outra versão existe no worktree principal, sem inferir equivalência | ledger histórico indicou versão presente; atual NOT VERIFIED | HIGH: obter fonte e hash do artefato aplicado, reconciliar antes de qualquer migration |
| 20261108000001 | foundation: state, conexões, credenciais, shops, auditoria, RLS/RPCs | histórico: pendente; atual NOT VERIFIED | HIGH: verificar ledger e catálogos do alvo |
| 20261108000002 | conclusão atômica de credenciais; depende da foundation | histórico: pendente; atual NOT VERIFIED | HIGH: verificar ordem e schema |
| 20261108000003 | leases/fencing de refresh; depende da foundation | histórico: pendente; atual NOT VERIFIED | HIGH: validar concorrência |
| 20261109000001 | hardening do start | histórico: pendente; atual NOT VERIFIED | HIGH: testar migração em ambiente descartável |
| 20261110000001 | advisory lock para concorrência no start | histórico: pendente; atual NOT VERIFIED | HIGH: respeitar sequência |
| 20261111000001 | keyring/rotação | histórico: pendente; atual NOT VERIFIED | HIGH: preservar compatibilidade de chave |
| 20261111000002 | correção do claim de rotação | histórico: pendente; atual NOT VERIFIED | HIGH: aplicar somente após dependências, em fase autorizada |
| 20261111000003 | contrato de refresh do keyring | histórico: pendente; atual NOT VERIFIED | HIGH: validar contrato |
| 20261111000004 | hardening da conclusão | histórico: pendente; atual NOT VERIFIED | HIGH: validar atomicidade |
| 20261112000001 | telemetria com retenção 30 dias, idempotência e purge | histórico: pendente; atual NOT VERIFIED | HIGH: confirmar scheduling, RLS e retenção reais |
| Functions Seller | código local e funções `tiktok-shop`, `tiktok-shop-oauth-callback`, `tiktok-shop-publish`, `tiktok-shop-seller-start` | ausentes no inventário atual do projeto candidato | HIGH: deployment e equivalência não verificados; não publicar nesta fase |
| Callback compartilhado | código local evoluiu | `tiktok-oauth-callback` ACTIVE v4, verify_jwt=false; conteúdo não comparado | HIGH: preservar Content Posting, comparar artefato e ensaiar rollback |
| Flags | padrões locais e controles em código | valores efetivos NOT VERIFIED | HIGH: exigir false comprovado por método que não exponha secrets |
| RLS, grants, RPC, schema | migrations e evidências locais anteriores | catálogo atual BLOCKED | HIGH: sessão metadata-only em transação READ ONLY |
| Vercel | rewrite versionado para projeto candidato | branch, SHA, configuração, preview e associação do runtime NOT VERIFIED | HIGH: metadados Vercel autorizados em leitura |

## Atualização 1B.15B.1A

- `20261104000003`: há arquivo **untracked** no worktree principal com SHA-256 `9145e1b3811233ba3bfcba0aacd8a60a23a29a10a3e4925d917fdef28cc60461`, sem commit correspondente encontrado nas refs Git locais. Envolve grace mínimo e claim de cleanup. Relatos históricos divergem conforme momento; ledger e conteúdo atuais permanecem bloqueados. Mesma versão não confirma mesmo SQL.
- Callback: download direcionado do candidato retornou 12 dependências `_shared` idênticas localmente e `index.ts` com hash remoto `9f305d6c5badc95172460bf847de90e9d696334639210b0b880cd4a6077d79b2`, diferente do local. Não prova comportamento.
- Backup candidato: lista retornada null e PITR false; não prova ausência de outros backups. Restore e política seguem desconhecidos.
