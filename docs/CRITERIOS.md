# Critérios de aceitação (PRD seção 15)

Cada critério aponta para o teste que o prova. `int` = `tests/integration`, `e2e` = `tests/e2e`, `unit` = `tests/unit`.

| # | Critério | Testes |
|---|---|---|
| 1 | Cadastrar várias quadras | `int/courts.test.ts` (criar, limite do plano), `e2e/courts.spec.ts` (owner manages a court end to end) |
| 2 | Cadastrar funcionários | `int/customers-employees.test.ts` (invites by e-mail), `e2e/people.spec.ts` (owner invites an employee) |
| 3 | Funcionário vê só o autorizado | `int/rbac.test.ts`, `e2e/auth.spec.ts` (attendant sees only permitted menu items), `e2e/courts.spec.ts` (attendant can see courts but not change them), `e2e/analytics.spec.ts` (attendant cannot open the dashboard) |
| 4 | Calendário mostra os dias do mês | `int/calendar.test.ts` (month view), `e2e/calendar.spec.ts` |
| 5 | Clicar no dia mostra as reservas | `e2e/calendar.spec.ts` (clique no dia do mês abre `view=day`) |
| 6 | Filtro por quadra no calendário | `int/calendar.test.ts` (week view courtId), `e2e/calendar.spec.ts` |
| 7 | Página pública sem login | `e2e/public-booking.spec.ts`, `e2e/auth.spec.ts` (the tenant domain serves only the public page) |
| 8 | Escolher quadra, data e horário | `e2e/public-booking.spec.ts` |
| 9 | Reservar só com nome e telefone | `int/public-booking.test.ts` (creates a booking on a grid slot), `e2e/public-booking.spec.ts` |
| 10 | Confirmação automática | `int/public-booking.test.ts` (status CONFIRMED sem aprovação) |
| 11 | Sem reservas simultâneas | `int/booking-integrity.test.ts` (EXCLUDE no banco), `int/bookings.test.ts` (50 pedidos, 1 vence), `int/public-booking.test.ts` (30 pedidos, 1 vence) |
| 12 | Cancelada libera o horário | `int/bookings.test.ts` (frees the slot), `int/public-booking.test.ts` (cap ignora canceladas), `e2e/bookings.spec.ts` (reserva de novo no mesmo horário) |
| 13 | Bloquear períodos | `int/courts.test.ts` (blocks), `e2e/courts.spec.ts` |
| 14 | Dashboard com indicadores atualizados | `int/analytics.test.ts`, `unit/analytics.test.ts`, `e2e/analytics.spec.ts` |
| 15 | Isolamento entre estabelecimentos | `int/tenant-scope.test.ts`, e os casos "other tenant" em `bookings`, `calendar`, `customers-employees`, `analytics` e `public-booking` |
| 16 | Desktop, tablet e celular | `e2e/responsive.spec.ts` (sem rolagem horizontal em 375, 768 e 1280 px, página pública e 10 telas do painel) |
| 17 | Rotas administrativas validam permissão no backend | `int/rbac.test.ts`, os testes REST de cada módulo (403 sem permissão, 401 sem login, 403 em modo leitura) |
| 18 | Histórico consistente após mudar preço e configurações | `int/acceptance.test.ts` (valor, buffer e horários ficam; relatório mantém o valor original) |

## Segurança (PRD seção 10)

| Item | Onde |
|---|---|
| Cookies HttpOnly, Secure em produção, SameSite=Lax, expiração, logout e rotação com revogação | `int/auth-service.test.ts`, `int/auth-api.test.ts` |
| Usuário desativado cai na hora | `int/customers-employees.test.ts` (deactivation ends sessions immediately) |
| CSRF | `assertSameOrigin` em toda escrita da API (testes de origem cruzada em `bookings`, `public-booking`); Server Actions usam a checagem de origem do Next |
| Cabeçalhos (CSP, frame-ancestors, nosniff, HSTS, Referrer-Policy, Permissions-Policy) | `next.config.ts`, `e2e/health.spec.ts` (responses carry the security headers) |
| Limite de taxa e proteção contra reserva abusiva | `int/public-booking.test.ts` (rate limits by ip, cap por telefone) |
| Enumeração de reservas e dados de terceiros | token de 128 bits, 404 para token ou domínio errados, resposta pública sem telefone (`int/public-booking.test.ts`) |
| Injeção de fórmula em CSV | `unit/analytics.test.ts` (toCsv) |
| Upload de imagem | `int/settings-storage.test.ts` (validação por bytes, tamanho) |
| Auditoria (reservas, quadras, usuários, configurações) | `audit_logs` em cada serviço; testes conferem as ações |

## Limites conhecidos

- Papéis personalizados e edição de permissões não existem (só os 3 papéis de sistema). A auditoria de "alterações de permissões" fica coberta pelas trocas de papel (`employee.updated`).
- Proteção contra bots é só limite de taxa no Postgres, sem captcha (decisão D13).
- `npm audit` aponta 3 avisos altos na cadeia `prisma` > `@prisma/config` > `effect` (ReDoS). É dependência da CLI de build, fora do caminho de requisição. A correção sugerida rebaixa o Prisma para a série 6, então fica registrada e não aplicada.
