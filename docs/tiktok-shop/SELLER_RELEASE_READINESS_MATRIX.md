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
| Migrations 0801–1001 | ordem local e E2E descartável | PASS local | Alta | DBA/Plataforma | backup, inventory e ensaio alvo | Sim |
| Compatibilidade remota/locks | nenhuma evidência remota permitida | BLOCKED | Média | DBA/Plataforma | leitura remota aprovada | Sim |
| Flag/backend fail-closed | Node 13, Bun start, endpoints 404 E2E | PASS local | Alta | Engenharia | manter false até janela | Não |
| DEMO sem I/O sensível | source isolation + Playwright desktop/mobile | PASS local | Média | Engenharia | revisão visual aprovada | Não |
| Logs/métricas/alertas | eventos DB sanitizados; pipeline não auditado | NOT VERIFIED | Média | SRE/Segurança | dashboards/alertas e retenção confirmados | Sim |
| Partner Center primeira autorização | ticket ainda pendente; tela Renovar | BLOCKED | Alta | Owner TikTok | resposta oficial e evidência sanitizada | Sim, TikTok |
| Produção | pré-requisitos acima incompletos | NO-GO | Alta | Release owner | todos os BLOCKED resolvidos | Sim |

`PASS local` não equivale a homologação TikTok nem a aprovação de deploy.
