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
