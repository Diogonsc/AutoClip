# Checklist local — Seller OAuth Fase 1B.10

**Estado atual:** preparação local concluída; **NO-GO** para Sandbox e produção.

## Controles verificados localmente

- [x] `TIKTOK_SHOP_ENABLED=false` no backend; CTA real indisponível no cliente.
- [x] Start Seller autenticado, state hash, TTL, uso único e concorrência
  cobertos por testes locais existentes.
- [x] Callback compartilhado separa Content Posting e Seller por state
  persistido; desconhecido, expirado, ambíguo ou replay falham fechados.
- [x] Tokens Seller exigem `user_type=0` e ambos os escopos mínimos antes de
  qualquer persistência cifrada.
- [x] RLS/RPCs de Seller e Creator permanecem separados; Content Posting não
  foi alterado nesta fase.
- [x] A UI tem estados desconectado, pendente, conectado, recusado, expirado,
  revogado, erro de refresh, replay rejeitado e escopos insuficientes.
- [x] DEMO é explícita, sintética, em memória, vinculada ao workspace atual e
  não contém tokens, service ID ou chamadas externas.
- [x] Layout responsivo (`sm:`), regiões/controles acessíveis e mensagens de
  estado testados por renderização estática.

## Evidência de execução local — 2026-11-11

| Runner | Resultado |
|---|---|
| Vitest web | PASS — 57 testes, incluindo modelo/painel DEMO. |
| TypeScript web | PASS. |
| Build Vite | PASS. |
| Bun Seller/callback/shared router/refresh | PASS — 37 testes. |
| Isolamento Shop/Creator/Content Posting | PASS — Node 5 testes; permite somente a rota DEMO sem API/Function/storage. |
| pgTAP/RLS | PASS — 20 arquivos/327 testes. |
| Deno check | PASS — módulos produtivos Seller/start/callback/refresh/router. |
| Playwright E2E local descartável | PASS — desktop e mobile: autenticação, nove cenários DEMO, CTA bloqueado, teclado, troca de workspace e ausência de chamadas Seller durante a interação. |
| Regressão navegada Content Posting | PASS — autenticação, callback existente e endpoints Shop fail-closed. Nenhuma publicação TikTok real foi executada. |

Esses resultados são locais e não substituem a homologação OAuth real ou o
smoke remoto obrigatório antes de qualquer deploy.

### Evidência visual local

O Playwright gerou capturas sintéticas em
`apps/web/test-results/smoke-Seller-DEMO-percorre-67141-orkspace-e-não-inicia-OAuth-{desktop,mobile}-chromium/seller-demo.png`.
O diretório é ignorado pelo Git e não contém conta, token, state, code ou dados
de loja reais. A revisão visual confirmou aviso DEMO, CTA real desabilitado,
escopos e o layout desktop; os dois viewports concluíram o mesmo roteiro.

### Correções da Fase 1B.11

O produto não apresentou chamada externa ou quebra de isolamento. Foram
corrigidas três fragilidades do novo teste E2E: seletor de escopo ambíguo,
seletor de workspace duplicado por sidebar desktop oculto no mobile e menu
mobile aberto bloqueando o painel após a troca de workspace. O teste agora
seleciona elementos exatos, limita o combobox ao container correto e fecha o
Sheet antes de continuar.

## Bloqueadores externos obrigatórios

- Ticket TikTok sobre o Partner Center que encaminha a primeira autorização
  para Renovar. Não contornar, recriar ou excluir a Development Shop.
- Confirmação manual de conta principal, service ID, Redirect URI e aptidão de
  primeira autorização para BR.
- Janela aprovada para secrets, migrations e Functions remotas.
- OAuth Sandbox real, consulta de lojas, refresh real e smoke de Content
  Posting após publicação.

## GO / NO-GO

| Escopo | Decisão |
|---|---|
| Revisão de UI/demo e testes locais | GO |
| Deploy, migration ou alteração de secrets | NO-GO |
| Primeira autorização Development Shop | NO-GO |
| Produção e avaliação TikTok | NO-GO |
