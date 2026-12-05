# Fase 1B.15B.1 — prontidão Seller Sandbox BR

**Decisão: NO-GO. Auditoria parcial, não integralmente concluída.** Evidências atuais corroboram projeto Supabase candidato e ausência de Functions Seller nesse projeto; não demonstram a associação completa ao deployment Vercel, catálogo/ledger atuais, flags, capacidade de recuperação ou condição da autorização TikTok. Uma permissão do TikTok para tentar não é autorização operacional do proprietário.

## Matriz de controles

| ID | Controle | Local | Remoto | Evidência / risco / dependência / ação / aceite | Severidade | Status |
|---|---|---|---|---|---|---|
| R01 | Identidade alvo e deployment | rewrite versionado | projeto ativo, frontend não associado ao runtime | listar metadata Vercel Production/Preview e URL efetiva; aceite SHA e projeto correlacionados | HIGH | PARTIALLY VERIFIED |
| R02 | Ordem e ledger migrations | dez migrations 08–12/11 | histórico antigo indica pendentes e 04000003 remoto-extra; atual desconhecido | consultar ledger metadata-only e reconciliar fonte/hash extra; aceite sequência compatível | HIGH | BLOCKED |
| R03 | RLS, isolamento, grants e RPC | migrations e testes históricos | catálogo inacessível com acesso comprovadamente seguro | inventário restrito, READ ONLY; aceite ACL, RLS, funções e search_path revisados | HIGH | BLOCKED |
| R04 | State/CSRF/replay | SHA-256, 10 minutos, claim atômico, advisory lock | não verificado | inspecionar código e schema implantados e validar concorrência em ambiente descartável | HIGH | PARTIALLY VERIFIED |
| R05 | Segregação e criptografia | AES-256-GCM/AAD, keyring, rotação e testes históricos | implantação e chaves não verificadas | comprovar key IDs/compatibilidade e isolamento, sem expor segredo | HIGH | PARTIALLY VERIFIED |
| R06 | Refresh concorrente | lease, fencing, version/CAS documentados | não verificado | validar funções/código publicado e concorrência descartável | HIGH | PARTIALLY VERIFIED |
| R07 | Functions / callback | versão local | 9 ativas; Seller ausentes no projeto candidato; callback v4 não comparado | comparar artefatos, JWT/CORS e smoke autorizado de Creator | HIGH | PARTIALLY VERIFIED |
| R08 | Configuração e flags | exemplos e fail-closed no código | nomes App Key/Secret, redirect e service ID presentes; valores e flags NOT VERIFIED; keyring/legacy/active ID ausentes da lista consultada | verificar valor por método seguro e ambiente correto; aceite flags false, chaves prontas | HIGH | PARTIALLY VERIFIED |
| R09 | Diagnóstico OAuth | operações/categorias/correlation ID e persistência opt-in | não verificado; request_id, código fornecedor e HTTP não fazem parte do registro local | projetar captura sanitizada e testar com dados sintéticos; aceite suporte recebe evidência necessária | HIGH | PARTIALLY VERIFIED |
| R10 | Telemetria retenção | schema 30 dias, UUID idempotente, purge paginado | scheduling, persistência e acesso não verificados | comprovar job, retenção e disabled; aceite cleanup e ACL auditados | HIGH | PARTIALLY VERIFIED |
| R11 | Backup/recuperação | runbooks existentes | política, PITR e restore não verificados | obter metadados e ensaio aprovado, chaves recuperáveis; aceite RPO/RTO e evidência de restore | HIGH | BLOCKED |
| R12 | Escopos e identidade Seller | código exige ambos os escopos e user_type=0 | configuração Partner Center e concessões não verificadas | confirmar configuração e concessão válida na futura janela; aceite ambos presentes | HIGH | NOT VERIFIED |
| R13 | Regressão Content Posting | testes históricos descartáveis relatados | saúde atual não testada | comparar callback e executar smoke somente em fase autorizada | HIGH | PARTIALLY VERIFIED |
| R14 | Política TSP | comunicação informada pelo proprietário | documento oficial integral não obtido | fase 1B.16: analisar requisitos e evidências; aceite gaps e decisões aprovados | MEDIUM | NOT VERIFIED |
| R15 | Billing | fora de escopo | não auditado | fase específica se solicitada | INFORMATIONAL | NOT APPLICABLE |

Risco CRITICAL: nenhum demonstrado por esta auditoria limitada; ausência de evidência não demonstra ausência de risco crítico. LOW: nenhum achado independente. Informational: histórico do ticket e billing fora de escopo.

## GO/NO-GO

| Decisão | Técnica | Operacional nesta fase |
|---|---|---|
| Desenvolvimento/revisão local | GO restrito a revisão; não equivale a release | GO para documentação permitida |
| Auditoria remota | PARCIAL; conclusão NO-GO | leitura segura autorizada; catálogos bloqueados |
| Preparação de deployment | NO-GO para execução; planejamento GO | escrita não autorizada |
| Migrations / deployment controlado | NO-GO | não autorizado |
| Habilitação Seller / OAuth Sandbox BR | NO-GO | não autorizado |
| Telemetria persistente remota | NO-GO | não autorizada |
| Publicação app / produção Seller | NO-GO | não autorizada |
| Billing | NOT APPLICABLE nesta fase | não autorizado |

## Próxima fase recomendada

Fechar reconciliação read-only com acesso de metadados verificado, identificar deployment e alvo, esclarecer `20261104000003`, obter evidências de backup e resposta TikTok, e desenhar diagnóstico seguro do request_id. Dependências: acesso seguro Vercel e PostgreSQL metadata-only, evidências de recuperação, procedimento TikTok e decisão do proprietário. Aceite: matriz sem lacunas críticas para a janela, sequência ensaiada, rollback validado, controles de logs e aprovação operacional explícita para cada ação. Riscos: perda de diagnóstico, erro de alvo, dano a Content Posting e falha de restauração/chaves. Rollback futuro: flags Seller desativadas, versão anterior de callback/Functions e procedimento de dados previamente ensaiado e autorizado. Não iniciar 1B.15B.2 automaticamente.

## Atualização 1B.15B.1A

R01/R02/R03 permanecem bloqueados/parciais: Vercel e ledger/catálogos não comprovados. R07: callback remoto difere do index local, 12 dependências retornadas coincidem; função comportamentalmente não verificada. R11: metadata do candidato informa PITR false e `backups: null`; plano, retenção, ponto recuperável e restore continuam não verificados. R09: plano de implementação futuro em `SELLER_OAUTH_DIAGNOSTICS_IMPLEMENTATION_PLAN.md`; contrato específico do token Seller segue pendente. Continua NO-GO para escrita, OAuth e produção. Desenvolvimento futuro de observabilidade exige aprovação explícita para iniciar 1B.15B.1B; nesta fase somente planejamento está autorizado.

## Atualização 1B.15B.1B

Diagnóstico local parcialmente implementado e testado sinteticamente; status HTTP e etapas somente em logs estruturados, request_id e código do provedor ainda não capturados. Regressões e remoto ainda incompletos. NO-GO Sandbox, migrations, deploy e produção mantido.

## Atualização 1B.15B.1C

O travamento do cancelamento de resposta oversized foi corrigido e validado localmente. Contrato Seller de resposta/request_id, retenção real de logs, stack completo e auditoria remota permanecem não verificados. pgTAP isolado cobriu somente telemetria com bootstrap sintético. NO-GO deployment, OAuth Sandbox e produção permanece.

## Atualização 1B.15B.1D

ID de correlação público não é reutilizado; exchange local possui prazo/abort. Banco Seller sintético isolado passou 77 testes pgTAP e corridas selecionadas. Não comprova stack integral, Playwright nem configurações remotas. Seller Sandbox continua NO-GO; contrato request_id ainda não confirmado.

## Atualização 1B.15B.1E

Concorrência de Start entre workspaces e isolamento Seller verificados em banco parcial sem rede; pgTAP geral e Playwright não executados. Stack completo, contrato Seller e auditoria remota seguem incompletos; NO-GO Sandbox/deploy permanece.
