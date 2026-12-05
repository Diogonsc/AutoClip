# Fase 1B.15B.1 — plano de execução

Escopo: somente metadados remotos em leitura; documentação local apenas neste worktree. Proibidos deploy, escrita remota, OAuth, invocação de funções, exposição de segredos e alteração de flags. Em caso de dúvida sobre segurança de uma operação, interrompê-la e registrar o bloqueio.

| Ordem | Tarefa e dependência | Aceite | Risco e estado |
|---|---|---|---|
| 00 | Contexto Git e plano | HEAD, PR e worktrees identificados | Registro obsoleto de worktree; CONCLUÍDA |
| 01 | Identidade remota, após 00 | Vercel e Supabase vinculados por evidência ou bloqueio | associação runtime não comprovada; PARCIAL |
| 02 | Ledger de migrations, após 01 | matriz e dependências ou bloqueio | ledger atual bloqueado; PARCIAL |
| 03 | Catálogo, após 01 | metadados RLS/RPC/grants ou bloqueio | credencial metadata-only indisponível; BLOQUEADA |
| 04 | Functions, após 01 | inventário e equivalência ou bloqueio | código remoto não comprovado; PARCIAL |
| 05 | Configuração, após 01 | nomes/ambientes sem valores | nomes consultados, valores não verificados; PARCIAL |
| 06 | Segurança local e remota, após 02–05 | controles com evidências e lacunas | controles locais revisados, remoto não verificado; PARCIAL |
| 07 | Backup e recuperação, após 01 | metadados ou bloqueio | metadata/restore não verificados; BLOQUEADA |
| 08 | Diagnóstico, após 04–06 | campos seguros e lacunas | lacuna request_id identificada; PARCIAL |
| 09 | Runbook futuro, após 01–08 | pré-requisitos, falhas e autorização | runbook preparado sem execução; CONCLUÍDA |
| 10 | Regressão, após 04–06 | evidência histórica e limites | evidências históricas revisadas; PARCIAL |
| 11 | Política futura | registrar comunicação fornecida e limites | comunicação relatada registrada; CONCLUÍDA |
| 12 | Matriz e decisão, após 01–11 | risco, evidência, aceite e GO/NO-GO | matriz e decisões registradas; CONCLUÍDA |

Operações permitidas: leitura de arquivos/Git, consultas autenticadas de metadados comprovadamente sem efeitos colaterais, comparação de versões e edição de documentos locais. Não usar dumps de ambiente, registros de negócio, códigos OAuth nem RPCs operacionais. Nenhuma operação de escrita remota está autorizada.

## Continuação 1B.15B.1A — plano antes de consultas remotas

Escopo e proibições anteriores permanecem. Sequência: 01 preservar Git/documentos; 02 identificar deployment Vercel; 03 correlacionar frontend/Supabase; 04 investigar ledger e origem da migration; 05 avaliar catálogos; 06 atualizar Functions; 07 avaliar configuração; 08 avaliar backup; 09 planejar diagnóstico; 10 atualizar documentação; 11 checklist do proprietário. Tasks 02–05 dependem de identidade e acessos comprovadamente seguros; 06–09 podem continuar independentemente dos bloqueios. Aceite de cada consulta: fonte identificada, acesso efetivamente read-only, nenhuma exposição de dados sensíveis; na ausência, BLOCKED. Riscos: alvo errado, operação auxiliar com escrita, vazamento de segredo e conclusões por evidência histórica. Aceite geral: controles com evidência atual ou bloqueio explícito, sem alterar ambiente remoto; não declarar fase integral enquanto houver bloqueios.

Estado final: 01 CONCLUÍDA (commit local 04e525f); 02 BLOQUEADA; 03 PARCIAL; 04 PARCIAL/BLOQUEADA; 05 BLOQUEADA; 06 PARCIAL; 07 NÃO VERIFICADA; 08 PARCIAL; 09 CONCLUÍDA para planejamento; 10 CONCLUÍDA para documentação parcial; 11 CONCLUÍDA para checklist. A fase permanece PARCIAL. O worktree principal não foi alterado.
