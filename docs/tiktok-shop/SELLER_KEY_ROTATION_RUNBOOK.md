# Runbook local/controlado — rotação de chaves Seller

## Pré-condições obrigatórias

1. Ticket TikTok resolvido e janela aprovada; isto **não** foi feito nesta fase.
2. Backup e inventário remoto autorizados, incluindo contagem por
   `encryption_key_id`; validar que não há credenciais sem backup.
3. Nova chave criada e armazenada somente no cofre backend; key ID estável,
   minúsculo e validado. A chave antiga permanece disponível.
4. Migrations e Functions publicadas com Seller ainda desligado; preflight
   sanitizado confirma nomes de secrets, sem exibir seus valores.

## Execução futura (não executada)

1. Configure o keyring com chave ativa nova e chave(s) anterior(es).
2. Inicie um único worker service-role, com correlation ID não sensível.
3. Chame o processamento paginado com limite conservador (máximo 100), aguarde
   o resultado e registre apenas `claimed`, `migrated`, `skipped`, `concurrent`
   e `failed`.
4. Repita até que a consulta operacional sanitizada não encontre key IDs
   antigos. Retente concorrências/falhas após expiração de 90s do lease.
5. Faça smoke de leitura/refresh com conta Sandbox autorizada somente após a
   autorização OAuth real ser liberada. Não alegar sucesso por teste local.
6. Mantenha a chave antiga por período de transição acordado; só então solicite
   revisão de remoção, com backup testado e contagem zero independente.

## Interrupção e incidente

- Para pausar, pare o worker: leases expiram; nenhuma linha parcialmente
  concluída é marcada como nova chave.
- Em erro de decrypt, não altere ciphertext/key ID. Preserve evidência
  sanitizada, confirme se a chave antiga está presente e retome somente após
  revisão.
- Em erro de persistência/conflito, não faça escrita manual. O CAS protege
  token renovado; aguarde lease e reexecute o lote.
- Em suspeita de chave inválida, restaure o keyring anterior (não remova chaves)
  e mantenha Seller desligado. Recuperação é nova rotação corretiva, jamais
  downgrade automático ou rollback SQL destrutivo.

## Evidências de aceite

- logs estruturados sem token/ciphertext/chave/AAD;
- contagens por key ID antes/depois, e zero linhas antigas;
- backup e teste de descriptografia por chave ativa;
- refresh/callback Sandbox reais quando o Partner Center liberar, mais regressão
  de Content Posting. Sem essas evidências, Sandbox e produção permanecem NO-GO.
