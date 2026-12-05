# Checklist do proprietário — evidências somente leitura

Não enviar senhas, tokens, cookies, chaves, URL completa de conexão, códigos OAuth, states nem tela com dados pessoais. Nunca clicar em criar, salvar, deploy, restore ou alterar flags. Capturas devem ocultar valores sensíveis antes de compartilhar. Não disponibilizar acesso administrativo amplo como atalho; um procedimento documentado não resolve o bloqueio.

| Plataforma / caminho | Informação e motivo | Evidência e captura | Risco enquanto faltar |
|---|---|---|---|
| Vercel: Team → projeto → Overview e Deployments; Settings → Domains/Git | Identificar qual deployment atende `autoclipe.vercel.app`: team, project ID, deployment ID, Production/Preview, status, data, domínio, repo, branch e SHA completo | Captura suficiente se exibir todos os itens e identidade do deployment; ocultar dados pessoais e variáveis | HIGH: alvo e artefato errados |
| Vercel: projeto → Settings → Environment Variables, filtro por ambiente | Informar nomes e ambientes Production/Preview; identificar project ref da URL pública Supabase quando comprovadamente não sensível; verificar se corresponde ao build do deployment em questão | Captura de nomes/ambientes suficiente para existência; ocultar todos valores de segredos, URLs com credenciais e tokens. Configuração atual não prova valores incorporados em deployment anterior | HIGH: configuração pode divergir do runtime |
| Supabase: projeto confirmado → Database → Backups / Point in Time | Plano, disponibilidade e data de backup, retenção, janela PITR, evidência de restore isolado já realizado e RPO/RTO | Captura sanitizada de metadados suficiente para existência; não prova recuperação. Ocultar dados pessoais | HIGH: recuperação não comprovada |
| Supabase / PostgreSQL: acesso existente de leitura restrita, sem criar role | Ledger e catálogo do projeto efetivo; obter confirmação de identidade, autenticação segura, role e ausência de objetos auxiliares antes de consultar | Resultado sanitizado de versões/nomes e catálogos, não prints de connection string ou registros; screenshot só se completo e legível | HIGH: schema/ACL e ordem desconhecidos |
| Supabase: Edge Functions → callback existente → detalhes e Download | Confirmar versão, código/fonte de release e parâmetros de deployment; código já foi comparado pontualmente nesta auditoria, sem prova de funcionalidade | Metadados sanitizados e hash/versão de release; não compartilhar source contendo credenciais; captura isolada não prova equivalência integral | HIGH: regressão Content Posting |
| TikTok Partner Center / ticket existente | Confirmação do procedimento inicial BR, comportamento Renew, estado do vínculo e contrato exato de diagnóstico do token endpoint | Resposta sanitizada, sem códigos/tokens/URLs de callback | HIGH: erro antes do callback permanece sem causa |

Referências oficiais de caminhos: [Vercel projetos](https://vercel.com/docs/projects), [variáveis](https://vercel.com/docs/environment-variables/managing-environment-variables), [Supabase backups](https://supabase.com/docs/guides/platform/backups). Nomes de itens podem variar por interface/permissão.

## Procedimento futuro de ledger metadata-only

Após comprovar o projeto efetivo, usar apenas sessão PostgreSQL **já existente**, autenticada por mecanismo seguro fora do chat, com role restrita ao necessário e sem criar objetos. Verificar com o administrador `current_database()`, `current_user`, host/identidade TLS e os privilégios; não imprimir connection string. Confirmar que role, cliente e acesso permitem exclusivamente consultas ao ledger e catálogos, sem função de negócio ou side effects. Se não houver acesso adequado, parar; criação de role e grants requerem fase e autorização próprias.

Em sessão com timeout e transação explicitamente READ ONLY, consultar somente `version` e `name` de `supabase_migrations.schema_migrations`, ordenados por version; não selecionar `statements` nem dados de negócio. Exemplo, após confirmação da identidade e privilégios:

```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '10s';
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
ROLLBACK;
```

Se a versão da tabela não tiver a coluna `name`, consultar o catálogo estrutural antes, não ampliar permissões por tentativa. A versão/nome do ledger não prova conteúdo: obter o artefato de origem versionado ou hash confiável separadamente. Para RLS, ACL e RPCs, preparar consulta de `pg_catalog` restrita a nomes e metadados, revisar SQL e acesso antecipadamente; não executar funções ou consultar tabelas de negócio. Não há credencial solicitada no chat.
