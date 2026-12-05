# Rotação de chaves — Seller OAuth

**Status:** implementada e testada apenas localmente; não executada sobre
credenciais reais. A flag `TIKTOK_SHOP_ENABLED` continua `false`.

## Formato e keyring

Credenciais legadas permanecem no formato `v1:<iv-b64>:<ciphertext-e-tag-b64>`
e têm `encryption_key_id = NULL`. Elas só podem ser abertas pela chave
explicitamente declarada como `legacy-v1`; não há tentativa com as demais
chaves. Novas escritas usam:

`v2:<key-id>:v1:<iv-b64>:<ciphertext-e-tag-b64>`

`key-id` é validado por allowlist, persistido separadamente e incluído na AAD.
A AAD v2 é `tiktok-shop-seller:v1:<workspace-id>:<connection-id>:<kind>:key:<key-id>`.
Logo, troca de workspace, conexão, tipo (`access`/`refresh`), key ID, IV,
ciphertext ou tag faz AES-256-GCM rejeitar o registro antes de qualquer uso.
IVs continuam sendo gerados por WebCrypto; nenhuma chave, token ou AAD é
registrado em logs.

O keyring existe apenas no backend: `TIKTOK_SHOP_SELLER_ACTIVE_KEY_ID` aponta
uma entrada de `TIKTOK_SHOP_SELLER_KEYRING` (JSON de secretos backend). A chave
legada pode ficar temporariamente em `TIKTOK_SHOP_SELLER_TOKEN_ENCRYPTION_KEY`.
Configuração malformada, key ID ausente, tamanho inválido ou chave não existente
falham fechados. Materiais secretos nunca são colocados no banco, frontend,
resposta HTTP ou repositório.

## Compatibilidade e refresh

`encryption_key_version` continua sendo versão do formato/AAD e não é versão
da chave. `encryption_key_id` é o seletor de chave. Callback e refresh escrevem
o key ID junto com os dois ciphertexts. A RPC `complete_seller_credential_refresh_v2`
preserva fencing, versão de credencial e lease; o RPC legado permanece somente
para callers legados durante rollout.

## Rotação paginada e concorrência

`claim_seller_credential_key_rotation` seleciona no máximo 100 registros com
`FOR UPDATE SKIP LOCKED`, somente de conexões `CONNECTED`, sem lease de refresh
ou rotação vigente. A claim recebe worker, lease de 90 segundos e fencing token.
O worker de domínio processa uma página (padrão 25), mantém plaintext apenas na
iteração corrente e usa `complete_seller_credential_key_rotation` como CAS em
connection, credential version, worker e fencing token. A conclusão troca os
dois ciphertexts/key ID e incrementa `credential_version` atomicamente.

Refresh não inicia enquanto uma rotação estiver vigente; a conclusão da rotação
também exige não haver refresh vigente. Assim uma rotação não pode restaurar um
refresh token antigo. Falha de decrypt ou persistência libera somente o lease
que lhe pertence e deixa o key ID antigo para retomada. Reexecutar é idempotente:
registros já na chave ativa não são reclamados.

## Limites

Não há job agendado/deploy nesta fase. A chave anterior deve continuar no
keyring até consulta operacional comprovar zero credenciais referenciando-a e
até o período de recuperação aprovado terminar. Não existe rollback SQL
destrutivo: rollback significa reintroduzir a chave antiga no keyring, manter a
capacidade de leitura e usar nova rotação corretiva se necessário.
