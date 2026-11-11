# Seller Demo — guia de revisão local

## Finalidade e limites

Esta demonstração é uma prévia visual local da integração **TikTok Shop
Seller**. Ela não é uma Sandbox, não prova autorização TikTok e não habilita
nenhuma funcionalidade remota.

- Acesso: autentique-se no AutoClip, escolha um workspace e abra
  `/tiktok-shop`.
- A tela usa a sessão e o workspace existentes; não cria usuário, conta,
  credencial, token ou conexão paralela.
- O rótulo `DEMO LOCAL` é exibido em toda a visualização. Os dados são
  sintéticos, derivados somente do ID do workspace e existem apenas no estado
  React da página. Atualizar a página os descarta.
- Não há chamadas a Supabase, Edge Function ou TikTok no painel de demo. O
  CTA de conexão real permanece desabilitado enquanto
  `TIKTOK_SHOP_ENABLED=false`.

## Roteiro de revisão

1. Entre em `/app`, confirme o workspace exibido no seletor e abra **TikTok
   Shop (DEMO)** no menu.
2. Confirme o aviso de Sandbox bloqueado e o botão real desabilitado. Isso é
   esperado e não deve ser contornado.
3. Na seção **DEMO LOCAL**, alterne pelos cenários: Desconectada, Pendente,
   Conectada, Recusada, Expirada, Revogada, Erro de refresh, Replay rejeitado
   e Escopos ausentes.
4. Em **Conectada**, confirme os dois escopos mínimos:
   `seller.authorization.info` e `seller.product.basic`.
5. Em **Escopos ausentes**, confirme que somente o primeiro é apresentado como
   concedido e o segundo permanece ausente. A tela não trata isso como conexão
   válida.
6. Troque o workspace pelo seletor lateral. O rótulo sintético da loja muda e
   não há leitura/escrita entre workspaces.

## Evidência permitida

Capturas da UI podem ser usadas somente como evidência de revisão visual local,
incluindo o aviso DEMO e a flag desligada. Nunca registrar token, code, state,
service ID, e-mail pessoal ou dados de loja real. Não usar esta tela para
afirmar que o TikTok concedeu OAuth ou que refresh/lojas foram homologados.

## Pré-condições para revisão TikTok futura

Uma avaliação externa continua requerendo conta demonstrativa isolada criada
manualmente, autorização Seller real bem-sucedida, evidência sanitizada de
`granted_scopes`, callback/refresh Sandbox e uma janela de deploy aprovada.
