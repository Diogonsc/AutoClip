# Matriz de readiness — release Seller pré-Sandbox

| Controle | Evidência verificável | Resultado | Severidade | Responsável | Condição de GO | Dependência externa |
|---|---|---|---|---|---|---|
| Isolamento/RLS Seller | catálogo local: RLS/grants/policies; pgTAP 327 | PASS local | Alta | Engenharia | repetir em banco alvo autorizado | Sim, banco remoto |
| IDOR e state workspace | `create_seller_oauth_state`, pgTAP e teste concorrente | PASS local | Alta | Engenharia | smoke remoto com dois workspaces | Sim |
| Claim/replay/expiração | router Bun/shared callback e RPC condicional | PASS local | Alta | Engenharia | callback Sandbox real | Sim, TikTok |
| Callback Content Posting | testes router + E2E local de callback | PASS local | Alta | Engenharia | smoke remoto após publicação | Sim |
| `user_type` e scopes concedidos | Bun 37 rejeita tipo/scopes inválidos | PASS local | Alta | Engenharia | token Seller real observado | Sim, TikTok |
| Cifra/AAD e acesso a token | testes crypto/refresh; sem grants diretos | PASS local | Alta | Segurança | chave backend e inspeção sanitizada | Sim, secrets remoto |
| Rotação de chaves | keyring v2, migrations `...110001–004`, pgTAP/Bun e runbook | PASS local | Alta | Segurança/Plataforma | keyring remoto, backup e execução controlada | Sim, secrets/banco remoto |
| Refresh lease/fencing | Bun + pgTAP + duas sessões PostgreSQL | PASS local | Alta | Engenharia | refresh TikTok real e revogação | Sim, TikTok |
| Migrations 0801–120001 | ordem local, keyring e telemetria versionada | PASS local | Alta | DBA/Plataforma | backup, inventário e ensaio alvo | Sim |
| Compatibilidade remota/locks | projeto/ref e ledger lidos; `20261104000003` remoto-only | BLOCKED | Alta | DBA/Plataforma | reconciliar migration extra e inventário de catálogos | Sim |
| Flag/backend fail-closed | Node 13, Bun start, endpoints 404 E2E | PASS local | Alta | Engenharia | manter false até janela | Não |
| DEMO sem I/O sensível | source isolation + Playwright desktop/mobile | PASS local | Média | Engenharia | revisão visual aprovada | Não |
| Regressão global Bun/mídia | Bun 174/174; decoder WASM real em Bun e Deno | PASS local | Alta | Engenharia | manter lockfile e E2E descartável no gate | Não |
| Logs/correlação local | eventos `seller.operation`, correlação opaca, testes de sanitização | PASS local | Alta | Engenharia | manter esquema/sanitização no deploy | Não |
| Telemetria persistente | RPC/tabela/RLS/retenção testadas localmente; sink opt-in | PASS local | Alta | Engenharia/SRE | aplicar migration e validar retenção no alvo | Sim |
| Métricas/alertas remotos | nenhum dashboard, exportador ou alerta provisionado | BLOCKED | Média | SRE/Segurança | centralização e alertas testados | Sim |
| Functions remotas/Content Posting | 9 Functions ativas; callback v4; nenhuma Function Seller | PASS inventário / BLOCKED compatibilidade | Alta | Engenharia/Release | diff de artefato e smoke autorizado | Sim |
| Backup/restore remoto | nenhum backup/restore foi iniciado ou comprovado | BLOCKED | Alta | DBA/Plataforma | evidência de backup e ensaio de recuperação | Sim |
| Partner Center primeira autorização | ticket ainda pendente; tela Renovar | BLOCKED | Alta | Owner TikTok | resposta oficial e evidência sanitizada | Sim, TikTok |
| Produção | pré-requisitos acima incompletos | NO-GO | Alta | Release owner | todos os BLOCKED resolvidos | Sim |

`PASS local` não equivale a homologação TikTok nem a aprovação de deploy.

## Atualização 04/12/2026

NO-GO para deployment, Seller Sandbox e produção. A associação do projeto Supabase ao runtime Vercel, ledger/catálogos atuais, flags, backups e equivalência de callback não estão comprovados; Functions Seller ausentes no inventário do projeto candidato. A telemetria local não demonstra captura de request_id/status/código do provedor. Consultar `SELLER_SANDBOX_BR_READINESS_REPORT.md` para riscos, critérios e autorização operacional separada.

## Continuação 1B.15B.1A

NO-GO mantido: callback publicado diverge do index local; PITR do projeto candidato reportado false e lista de backups null, sem restore comprovado. Ledger, catálogo, associação Vercel e flags não verificados. Ver plano futuro de observabilidade e checklist do proprietário na pasta `docs/tiktok-shop`.

## Atualização 1B.15B.1B

NO-GO remoto mantido. Diagnóstico local parcial: sem request_id/código do provedor, sem persistência de etapa/status, com verificações de regressão ainda bloqueadas. Ver `SELLER_OAUTH_DIAGNOSTICS_IMPLEMENTATION_REPORT.md`.

## Atualização 1B.15B.1C

Regressão local parcial e correção de cancelamento concluídas; contrato Seller, retenção remota de logs, RLS geral e infraestrutura seguem pendentes. Não atribuir GO de Sandbox a resultados de mocks/stack mínimo.

## Atualização 1B.15B.1D

Regressão Seller parcial com banco sintético sem rede e correções de diagnóstico locais. pgTAP geral, Playwright, contrato de token Seller e auditoria remota bloqueiam conclusão integral e deployment. Sem GO operacional.

## Atualização 1B.15B.1E

NO-GO remoto e regressão integral parcial. O teste multi-workspace Seller passou em banco sintético; não substitui pgTAP geral nem Playwright. `SELLER_FULL_ISOLATION_CLOSURE_REPORT.md` registra dependências de Auth/Storage e isolamento.
