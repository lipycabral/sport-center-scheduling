# Qualidade do código (2026-12-19)

Medido sobre `src` (181 arquivos, sem o código gerado do Prisma).

## Comandos
- `npm run test:coverage`: cobertura (unitários, integração e telas).
- `npm run deps:cycles`: ciclos de dependência (madge).
- `npm run test:mutation`: teste de mutação (Stryker), 4 de concorrência, modo incremental (`reports/stryker-incremental.json`). A primeira rodada leva cerca de 16 min; as seguintes só refazem o que mudou (1 a 7 min).
- `npm run test:mutation:changed`: muta só os arquivos de `src/modules`, `src/shared` e `src/infrastructure` alterados no git (`npm run test:mutation:changed -- origin/main` compara com outra base).
- Cada worker do Stryker usa o próprio banco (`sport_center_test_w0`, `_w1`...), criado pelo `global-setup`. O `argon2` é trocado por um dublê só nesse modo (`STRYKER_ACTIVE`), porque o módulo nativo derruba o processo do Stryker.
- O `docker-compose.yml` sobe o Postgres com `fsync=off` e `max_connections=200`. Só para desenvolvimento e teste.

## Testes
343 testes unitários, de integração e de tela (43 arquivos) mais 34 e2e. Em rodada completa dos e2e o login pode estourar o rate limit; o teste que falha passa quando roda sozinho. Os de tela (`tests/ui`) chamam os componentes de servidor e as ações direto no Vitest, com `next/headers`, `next/navigation` e `next/cache` simulados em `tests/support/next-mocks.ts`. Chaves de rate limit ficam gravadas no banco de teste; testes novos usam IP e e-mail únicos.

## Cobertura (unitários, integração e telas)
Linhas 93,4%, instruções 91,1%, ramos 85,0%, funções 91,2%. Todas na meta de 85%, os ramos com folga mínima. Em 2026-12-19 os ramos estavam em 82,8% por causa das telas de série recorrente, do seletor de recorrência e do modal de reserva; os testes de `tests/ui/recurrence-pages.test.ts` e `tests/ui/employee-parts.test.ts` trouxeram de volta.

Maiores lacunas de ramos hoje: `employees/employee-parts` (ok depois dos testes), `bookings/service`, `public-booking/service`, `courts/actions`, `book-sections`, `recurrence-fields` e `day-picker` (os dois últimos são componentes de cliente, só a parte renderizada no servidor é testada), `get-form`. Rotas de API sem teste direto: várias em `src/app/api/v1` (0% de linhas, são finas).

## Dependências
- Nenhum ciclo entre arquivos (madge, 181 arquivos).
- Nenhum módulo, infraestrutura ou `shared` importa de `app`.
- `infrastructure` e `shared` não importam de `modules`, exceto `shared/constants/menu.ts`, que importa só um tipo.
- Entre módulos, o sentido é único, com uma exceção de tipo: `auth/session` usa `subscriptions/access` e `subscriptions` usa tipos de `auth`.
- `auth` e `audit` são a base; `bookings`, `public-booking` e `tenants` são os mais dependentes.

## Tamanho
Maior arquivo: `bookings/service.ts` com 256 linhas. Nenhum módulo de domínio passa de 260 linhas. Os maiores arquivos de página têm 197 linhas (`courts/[id]/page.tsx`).

## Complexidade ciclomática
Medida com o ESLint (`complexity` em 0, só relatório): 878 funções (conta também callbacks e arrows pequenos, por isso o total é maior que o das medições antigas), média 2,2, máxima 10. 806 funções com 1 a 5, 57 com 6 a 8, 15 com 9 ou 10 e nenhuma acima de 10. O ESLint falha acima de 10 (`eslint.config.mjs`). As de 10: `proxy`, `sniff` (storage/images), `updateBooking`, `refresh`, `resolvePeriod`, `RowActions`, `CustomersPage`, `BookingsPage`, `BookingPage`. `CalendarPage` foi dividida em `Body`, `CreateBooking` e `ErrorToast` ao ganhar o modal.

## Teste de mutação (Stryker)
Pontuação geral 92,4% em 2026-12-19 (meta 85%, `break` em 85), com 15 arquivos de regra de negócio e 2.145 mutantes. Rodada incremental de 7 min. O código novo (semana começando na segunda, quadra mais antiga como padrão) não deixou sobreviventes. A tabela abaixo é da medição de 12/12. Mutantes de texto (`StringLiteral`) ficam fora da conta; mensagens de erro e rótulos não valem teste.

| Arquivo | Pontuação |
|---|---|
| subscriptions/access, customers/resolve | 100% |
| analytics/reports | 98% |
| availability/engine | 97% |
| analytics/metrics | 96% |
| analytics/period, shared/utils/time, bookings/service | 94% a 95% |
| calendar/grid | 92% |
| customers/service, domains/service | 91% |
| employees/service, public-booking/service, shared/utils/phone | 89% |
| calendar/service | 87,5% |

Os sobreviventes restantes são equivalentes: guardas redundantes (filtro de curso e de período repetidos em `itemsFor`, `count !== 1` depois de `updateMany` atômico), `select: {}` que o Prisma trata como "todos os campos", caminhos de corrida de unicidade (`P2002`) e regex sem âncora que não muda o resultado.

Por que demora e como acelerar: 2.145 mutantes, cada um roda os testes que o cobrem contra um Postgres real. Em série eram cerca de 70 min. Com um banco por worker e 4 processos, a rodada completa cai para cerca de 16 min, e o modo incremental reduz as seguintes a minutos.

## Achados da revisão e destino
Corrigidos:
- `setBookingStatus` não era atômico: agora reivindica a transição com `updateMany` condicionado ao status lido (teste de corrida com 10 pedidos).
- O job que conclui reservas registrava evento para reservas que não foram concluídas por corrida com cancelamento: agora usa `updateManyAndReturn`.
- Removida a página `[section]`, sem uso.
- A página da plataforma listava todos os estabelecimentos; agora mostra os 200 mais recentes (com 19 mil no banco de teste levava 8,8 s).

Aceitos ou para depois:
- `clientIp` confia no primeiro `x-forwarded-for`. Na Vercel o cabeçalho é reescrito pela plataforma. Fora dela, o limite de taxa por IP seria contornável.
- O limite de login por e-mail conta tentativas certas e erradas: quem souber o e-mail consegue travar o login dele por 15 minutos.
- A recuperação de senha tem diferença de tempo entre e-mail existente e inexistente (envio do e-mail).
- 18 usos de `as never` nos `create` por causa da tipagem da extensão `tenantDb`; o escopo é garantido em execução e testado.
- Convite de funcionário revela se o e-mail já existe em outro estabelecimento (e-mail único global).
