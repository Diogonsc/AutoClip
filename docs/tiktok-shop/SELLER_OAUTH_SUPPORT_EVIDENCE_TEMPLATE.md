# Modelo sanitizado — Seller OAuth BR

Preencher apenas em uma futura tentativa autorizada; exemplos abaixo são sintéticos. Nunca incluir token, authorization code, state, secret, cookie, URL completa, headers, payload bruto, workspace ou dados pessoais.

| Campo | Exemplo sintético |
|---|---|
| Ticket | 2026111121120200002 |
| Hora UTC | 2026-01-01T12:00:00Z |
| Ambiente | Sandbox BR (exemplo) |
| Etapa | exchange_response |
| Correlation ID | aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa |
| Request ID | indisponível / somente se obtido por mecanismo autorizado e validado |
| HTTP | 503 (exemplo) |
| Código do provedor | indisponível / somente após contrato e mecanismo confirmados |
| Callback | recebido; state validado (exemplo) |
| Troca | rejeitada (exemplo) |
| Escopos | não validados (exemplo) |
| Persistência | não iniciada (exemplo) |
| Resultado final | interrompido (exemplo) |

O código atual **não captura request_id nem código do provedor**, e os detalhes de etapa/status não são persistidos pela RPC; não apresentar esta tabela como evidência de uma tentativa real.

## Modelo inglês — menos de 500 caracteres

> Ticket 2026111121120200002: a controlled BR sandbox authorization attempt failed at [stage] on [UTC time]. Callback: [sanitized result]. HTTP: [status]. Request ID: [if available]. Exchange: [result]; credential persistence: [result]. Please confirm the first-authorization procedure and investigate using the available trace ID.

Não enviar automaticamente. Preencher somente com evidência real e sanitizada, após autorização explícita.
