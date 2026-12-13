# Qualidade do código (2026-12-12)

Medido sobre `src` (155 arquivos, cerca de 6.200 linhas, sem o código gerado do Prisma).

## Comandos
- `npm run test:coverage`: cobertura (unitários e integração).
- `npm run deps:cycles`: ciclos de dependência (madge).
- `npm run test:mutation`: teste de mutação (Stryker). Edite `mutate` em `stryker.config.json` para escolher os arquivos. Roda com 1 processo porque os testes de integração dividem o banco. O `argon2` é trocado por um dublê só nesse modo (`STRYKER_ACTIVE`), porque o módulo nativo derruba o processo do Stryker.

## Cobertura (unitários e integração, 223 testes)
Total: 64% das linhas, porque páginas e rotas (`src/app`, 16%) só são exercitadas pelos 29 testes e2e, que não entram na medição. Fora de `src/app`:

| Área | Linhas |
|---|---|
| analytics, availability, bookings, calendar, public-booking, subscriptions, infrastructure/security, storage, vercel | 100% |
| tenants | 99% |
| domains | 95% |
| courts | 94% |
| customers | 92% |
| employees | 90% |
| auth | 82% |
| infrastructure/email | 42% (driver de desenvolvimento) |
| proxy.ts | 0% (coberto só por e2e) |

## Dependências
- Nenhum ciclo entre arquivos (madge, 154 arquivos).
- Nenhum módulo, infraestrutura ou `shared` importa de `app`.
- `infrastructure` e `shared` não importam de `modules`, exceto `shared/constants/menu.ts`, que importa só um tipo.
- Entre módulos, o sentido é único, com uma exceção de tipo: `auth/session` usa `subscriptions/access` e `subscriptions` usa tipos de `auth`.
- `auth` e `audit` são a base; `bookings`, `public-booking` e `tenants` são os mais dependentes.

## Tamanho
Maior arquivo: `bookings/service.ts` com 256 linhas. Nenhum módulo de domínio passa de 260 linhas. Os maiores arquivos de página têm 197 linhas (`courts/[id]/page.tsx`).

## Complexidade ciclomática
302 funções medidas. 35 têm 8 ou mais e 22 têm 10 ou mais. Nenhuma passa de 3 níveis de aninhamento; só `validatePlacement` tem mais de 4 parâmetros (6). As mais altas:

| Complexidade | Função |
|---|---|
| 25 → 14 | `CourtPage`, seções movidas para `courts/court-sections.tsx` |
| 24 | `BookPage` |
| 21 → 15 | `getCalendar`, dividida em `rangeOf`, `clipTo` e `buildColumn` (13); o ESLint conta cada `?.` e `??` |
| 20 | `CalendarPage` |
| 14 | `authenticate` |

Quase tudo acima de 10 é página, onde o JSX condicional soma ramos. `getCalendar` e `CourtPage` foram refatoradas em 2026-12-12; os números novos estão na tabela. A próxima é `BookPage` (24).

## Teste de mutação (Stryker)
Primeira rodada, lógica pura:

| Arquivo | Pontuação |
|---|---|
| availability/engine | 96% |
| subscriptions/access | 100% |
| calendar/grid | 88% |
| shared/utils/time | 86% |
| analytics/metrics | 82% |
| analytics/period | 76%, depois 91% com testes novos |
| shared/utils/phone | 67%, depois 75% |

Rodada final, serviços com banco, depois de testes de fronteira (`booking-boundaries.test.ts`, `calendar.test.ts`):

| Arquivo | Pontuação |
|---|---|
| calendar/service | 81% |
| bookings/service | 71% |
| public-booking/service | 73% |

Sobram 7 mutantes de condição em `bookings/service` e `calendar/service`, todos equivalentes (guardas redundantes cobertas por outra verificação, como o `count !== 1` depois do `updateMany` atômico) ou sem efeito observável. O restante são textos de mensagem e formato de payload, que não valem teste.

## Achados da revisão e destino
Corrigidos:
- `setBookingStatus` não era atômico: agora reivindica a transição com `updateMany` condicionado ao status lido (teste de corrida com 10 pedidos).
- O job que conclui reservas registrava evento para reservas que não foram concluídas por corrida com cancelamento: agora usa `updateManyAndReturn`.
- Removida a página `[section]`, sem uso.

Aceitos ou para depois:
- `clientIp` confia no primeiro `x-forwarded-for`. Na Vercel o cabeçalho é reescrito pela plataforma. Fora dela, o limite de taxa por IP seria contornável.
- O limite de login por e-mail conta tentativas certas e erradas: quem souber o e-mail consegue travar o login dele por 15 minutos.
- A recuperação de senha tem diferença de tempo entre e-mail existente e inexistente (envio do e-mail).
- 18 usos de `as never` nos `create` por causa da tipagem da extensão `tenantDb`; o escopo é garantido em execução e testado.
- Convite de funcionário revela se o e-mail já existe em outro estabelecimento (e-mail único global).
