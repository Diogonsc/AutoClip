# TikTok Content Posting API — checklist de auditoria e gravação da demonstração

> O status da auditoria é controlado pela plataforma e começa como `tiktok_audited=false`. Não altere para `true` até o TikTok confirmar a auditoria/aprovação. Este documento não substitui os requisitos atuais do portal de desenvolvedores.

## Preparação antes de gravar

- Use uma conta de teste real, com consentimento do titular, e dados que possam aparecer na gravação.
- Confirme no portal TikTok for Developers quais produtos, escopos e diretrizes se aplicam ao app e ao fluxo de publicação habilitado.
- Mantenha o aplicativo em modo de teste durante a demonstração. Não mostre tokens, segredos, chaves, IDs sensíveis ou dados de outros clientes.
- Prepare um vídeo de teste curto e autorizado, com áudio próprio/licenciado ou sem áudio, legenda e indicação de conteúdo comercial quando aplicável.
- O escopo `video.upload` permanece solicitado: o fluxo Inbox precisa ser testado de ponta a ponta antes da gravação e do reenvio. A publicação de vídeo e uma foto JPEG em modo privado no sandbox já foi observada; isso não comprova carrossel ou Inbox.
- Confirme que os títulos das páginas legais correspondem ao nome AutoClipe e revise seu conteúdo.

## Roteiro sugerido para a gravação

1. Mostrar o site e as páginas legais, com `https://autoclipe.vercel.app/` completo e legível na barra do navegador; apresentar o nome AutoClipe e o fluxo de login/consentimento/autorização do TikTok, incluindo as permissões solicitadas.
2. Mostrar a seleção do canal e a identificação do criador (apelido, @usuário e foto quando a API retornar a URL do avatar).
3. Mostrar a biblioteca, a prévia do vídeo e os metadados detectados: formato, duração e resolução.
4. Mostrar a confirmação explícita de direitos/consentimento do áudio antes de agendar.
5. Mostrar as opções reais retornadas pelo TikTok para privacidade, comentários, dueto e stitch.
6. Mostrar os controles de divulgação comercial: promoção da própria marca e parceria paga, marcados apenas quando aplicáveis.
7. Agendar no modo INBOX, mostrar o resultado e concluir o fluxo na interface do TikTok, se disponível; distinguir o envio à caixa de entrada da publicação final. Não apresentar esse fluxo como validado até ele ter sido concluído.
8. Se o portal exigir demonstração de Direct Post, demonstrar o comportamento permitido no estado atual do app de teste e deixar claro que apps não auditados podem ficar restritos a `SELF_ONLY`.
9. Mostrar uma foto e o histórico/resultado; mostrar como a interface explica erros e a ação recomendada. Demonstrar todos os produtos e escopos que permanecerem na solicitação.

## Antes de enviar ao TikTok

- Validar que o fluxo gravado corresponde exatamente ao build publicado e às URLs registradas no portal.
- Conferir os requisitos atuais de consentimento, preview, duração, disclosure comercial, identidade do criador e tratamento de erros diretamente no portal.
- Fazer a gravação completa com captura de tela real. Este projeto não gera uma gravação real do TikTok automaticamente.
- Só após aprovação confirmada, alterar `public.platform_flags.tiktok_audited` para `true` por uma operação administrativa controlada.

## Texto proposto para os escopos na submissão

Revisar os rótulos e os produtos no portal e ajustar o texto ao comportamento demonstrado antes de enviar:

- `user.info.basic`: identifies the TikTok account that the user explicitly connects to AutoClipe, so the user can select the intended creator for a post.
- `video.publish`: allows the user to configure and schedule an authorized video or photo post through Direct Post, subject to the creator's available settings and TikTok's restrictions.
- `video.upload`: allows the user to send an authorized video to their TikTok inbox as a draft, where the user completes the posting flow on TikTok.

Não declarar o fluxo Inbox como comprovado até observar o envio e a notificação ou estado correspondente no TikTok. A troca para Inbox deve ser temporária e a configuração original do workspace deve ser restaurada após o teste; não aceitar declarações de direitos ou autorizações em nome do titular.
