# Plano de Desenvolvimento

Base: `docs/PRD.md` v1.2 mais as decisões da seção 1, que prevalecem sobre o PRD quando divergem. Código em inglês (identificadores, tabelas, colunas, erros, testes, arquivos). Texto de tela e docs em português.

## 1. Decisões fechadas

### Tomadas pelo dono do produto

| # | Tema | Decisão |
|---|---|---|
| D1 | URL pública | Domínio próprio por tenant, só isso. Sem rota `/t/{slug}`. Dev e testes usam hosts locais (`x.localhost`) |
| D2 | Autenticação | JWT assimétrico ES256 (chave privada assina, pública verifica). `accessToken` 15 min e `refreshToken` 7 dias com rotação, ambos em cookie HttpOnly. Refresh guardado por hash em `refresh_tokens`, revogável, reuso detectado |
| D3 | Hospedagem | Vercel (app) + Supabase (Postgres e Storage). Usa-se só o Postgres e o Storage do Supabase, sem o Auth deles. Prisma com conexão direta para migrations e pooler para runtime |
| D4 | Imagens | Supabase Storage com URL assinada de upload (substitui o S3 do PRD) |
| D5 | Abuso na rota pública | Rate limit no Postgres (tabela `rate_limits`), sem captcha. Teto de 3 reservas futuras ativas por telefone, configurável por tenant. Funcionário não tem esse teto |
| D6 | E-mail transacional | Resend |
| D7 | Cadastro de tenant | Auto cadastro público com e-mail verificado |
| D8 | Painel e login | Domínio da plataforma (`app.<plataforma>`), tenant vem do usuário logado. O domínio do tenant serve só a página pública |
| D9 | Domínio do tenant | Dono informa em Configurações. Sistema adiciona na Vercel pela API, mostra o registro DNS e verifica até ativar. Página pública fica inativa até lá |
| D10 | Assinatura no MVP | Sem gateway. Trial de 14 dias sem cartão, aplicado. Planos por faixa de quadras (valores definidos por você depois, ficam na tabela `plans`). Plano pago liberado só por você num Painel de Plataforma mínimo (trocar plano e validade por tenant) |
| D11 | Fim do trial ou vencimento | Carência de 5 dias, depois painel em leitura (consulta e exporta, não cria nem edita) e página pública suspensa. Nada é apagado. Reativa ao você liberar |
| D12 | Slug | Gerado do nome, único, editável só por você. Uso interno, não aparece em URL |
| D13 | Horários na página pública | Grade fixa pela duração padrão da quadra (ex.: 60 min gera 08:00, 09:00). Duração mín/máx vale só na reserva manual |
| D14 | CONFIRMED vira COMPLETED | Job agendado (Vercel Schedules) após `end_at`. NO_SHOW é manual |
| D15 | Telefone | Só Brasil, celular com DDD, normalizado para `+55DDD9XXXXXXXX` |
| D16 | Política de cancelamento | Texto informativo mais campo de horas mínimas de aviso. Cancelamento fora do prazo exige permissão e justificativa e fica marcado como tardio. Sem multa |
| D17 | Reserva retroativa | Permissão `bookings.backdate` (Super Admin e Gerente por padrão, Atendente não, público nunca). Auditado |

### Decisões técnicas minhas (sem ação sua)

| # | Tema | Decisão |
|---|---|---|
| T1 | `buffer_minutes` vs EXCLUDE | Reserva guarda `buffer_minutes` (cópia da quadra na criação) e `occupied_range tstzrange`, preenchido por trigger BEFORE INSERT/UPDATE (`start_at` até `end_at` + buffer). `timestamptz + interval` não é IMMUTABLE e não entra em índice. A aplicação precisa gravar `buffer_minutes` ao criar a reserva |
| T2 | Bloqueio vs reserva | EXCLUDE em cada tabela. Conflito entre as duas é checado na mesma transação com `pg_advisory_xact_lock(court_id)`. Funciona com pooler em modo transação |
| T3 | Consulta pública da reserva | Coluna `public_token` aleatória (128 bits) em `bookings`. Resposta sem dados de terceiros, 404 uniforme |
| T4 | Cliente único | `phone_normalized` com UNIQUE `(tenant_id, phone_normalized)` |
| T5 | Histórico de reserva | Tabela `booking_events`. `audit_logs` cobre o resto |
| T6 | Campos faltando no PRD | `tenant_settings` (antecedência mínima, prazo máximo, política de cancelamento, tema público, teto por telefone), `courts.min_duration`, `courts.max_duration` |
| T7 | Reset de senha e convite | Tabela `auth_tokens` (hash, expiração, uso único) |
| T8 | Receita realizada | Sem pagamento, o dashboard mostra receita prevista e receita de reservas COMPLETED, ambas rotuladas como previstas |
| T9 | Platform Admin | Papel fora de qualquer tenant (`tenant_id` nulo), criado por seed. Usa o mesmo JWT |
| T10 | LGPD | Aviso e aceite na reserva pública, política de privacidade por tenant, exclusão e anonimização de cliente sob pedido |
| T11 | Observabilidade | Logs JSON, Vercel Observability e Sentry |

## 1.1 Convenções de código

- Todo código em inglês: identificadores, tabelas, colunas, erros, testes, nomes de arquivo e pastas de rota (`bookings`, `courts`, `customers`, `employees`, `calendar`, `reports`, `settings`, `book`), no lugar dos nomes em português do PRD 4.2. Só texto de tela e docs em português.
- Server-first no Next: Server Components, Server Actions e Route Handlers por padrão. `"use client"` só onde a interação exige (ex.: grade do calendário, seleção de slot), no menor componente folha possível. Sem biblioteca de fetch nem estado global no cliente. Formulários com Server Actions e validação Zod no servidor, React Hook Form só onde a UX pedir.
- Para usar RHF, o componente do formulário é client. Preferir `<form action>` nativo com `useActionState` e validação no servidor nos formulários simples.

## 2. Fases

Ordem pensada para provar a integridade das reservas cedo. Tamanhos em dias úteis de 1 dev, só ordem de grandeza.

### Fase 0: Fundação (2 a 3 dias)
- Next.js (App Router, TS), Tailwind, shadcn/ui, React Hook Form, Zod.
- Prisma + Postgres local (Supabase CLI ou docker). `.env` validado com Zod em `lib/env.ts`.
- Estrutura `src/modules/*`, `infrastructure`, `shared` conforme PRD 4.2.
- Vitest (integração em Postgres real), Playwright, lint, CI (typecheck, lint, test).
- Padrão `{data, meta, error}`, classes de erro (400, 401, 403, 404, 409, 422), helper de Route Handler.
- Pronto quando: CI verde com `/api/v1/health` testado.

### Fase 1: Dados e multi-tenancy (4 a 5 dias) [CONCLUÍDA em 2026-12-12]
- Schema Prisma completo: PRD 8.1 a 8.11 mais `tenant_domains`, `plans`, `tenant_subscriptions` (status, `trial_ends_at`, `valid_until`), `refresh_tokens`, `auth_tokens`, `rate_limits`, `booking_events`, `tenant_settings`, `bookings.public_token`, `bookings.occupied_range`, `customers.phone_normalized`.
- Migration SQL à mão: `btree_gist`, EXCLUDE em `bookings` (só status que ocupam horário) e em `court_blocks`, CHECK `end_at > start_at`.
- Isolamento: toda consulta passa por repositório que exige `tenantId`. Teste que falha se alguma query ignorar o tenant.
- Seed: permissões (incluindo `bookings.backdate`), perfis de sistema, Platform Admin, tenant demo (`America/Manaus`).
- Pronto quando: teste prova que inserções concorrentes na mesma quadra e horário resultam em uma só.
- Feito: schema com FKs compostas `(tenant_id, id)` (reserva, bloqueio, horário e evento não aceitam quadra, cliente ou reserva de outro tenant), `tenantDb(tenantId)` (extensão Prisma que injeta o tenant em toda operação e recusa modelos sem escopo), `provisionTenant`, seed, normalização de telefone. Horário de funcionamento guardado em minutos desde 00:00 (`opening_minute`, `closing_minute`), porque o tipo `Time` do Prisma vira `DateTime`.
- Regra de uso: código de tenant usa só `tenantDb`. O `prisma` raiz é para autenticação, plataforma e jobs, e SQL cru não passa pelo escopo.

### Fase 2: Autenticação e RBAC (4 a 5 dias) [CONCLUÍDA em 2026-12-12]
- Login, logout, refresh com rotação, forgot password, verificação de e-mail. ES256, cookies HttpOnly, Secure em produção, SameSite adequado, CSRF nas rotas com cookie.
- Chaves por variável de ambiente, `kid` no cabeçalho para rotação futura.
- Usuário desativado bloqueado em toda requisição.
- `requirePermission(code)` em todo Route Handler. Menu e páginas usam as mesmas permissões.
- Pronto quando: matriz perfil x endpoint testada e acesso cruzado entre tenants retorna 404.
- Feito: access e refresh JWT ES256 em cookies HttpOnly (path `/`, SameSite=Lax, Secure em produção). Refresh rotativo com reuso detectado (janela de 10 s para corridas legítimas, depois a família inteira é revogada). Permissões lidas do banco a cada requisição, então desativar usuário vale na hora. `proxy.ts` redireciona sem sessão e renova via `/auth/refresh`. Rate limit no Postgres (`rate_limits`) em login e recuperação de senha. CSRF por checagem de Origin nas rotas POST. Telas server-first (Server Actions, sem `"use client"`): login, recuperar senha, definir senha (reset e convite), confirmar e-mail (botão, para scanners de e-mail não consumirem o token), layout do painel com menu filtrado por permissão.
- Envio de e-mail atrás de `sendEmail` (transportes `log`, `memory` e `resend`). Falta conta Resend e domínio de envio para `EMAIL_TRANSPORT=resend`.
- `cacheComponents` do Next foi desligado: o app é quase todo dinâmico e a opção exigia Suspense em cada leitura de cookie ou searchParams. E2E roda contra o build de produção, porque o overlay do `next dev` intercepta cliques.
- Páginas do menu ainda sem tela mostram um placeholder (`(admin)/[section]`), que cada fase seguinte substitui.

### Fase 3: Plataforma, cadastro, domínio e trial (6 a 8 dias) [CONCLUÍDA em 2026-12-12]
- Auto cadastro: dono, estabelecimento, timezone, e-mail verificado, cria tenant, perfis e Super Admin, inicia trial de 14 dias.
- Domínio próprio: cadastro em Configurações, Vercel Domains API, instruções DNS, verificação periódica, estados (pendente, ativo, erro).
- Middleware de host: resolve tenant pelo domínio ativo. Host desconhecido ou suspenso retorna 404.
- Painel de Plataforma mínimo: listar tenants, trocar plano, definir `valid_until`, suspender.
- Regras de assinatura num único módulo: trial, carência de 5 dias, modo leitura, limite de quadras por plano. Avisos por e-mail antes de vencer. Job diário.
- Pronto quando: tenant em modo leitura não consegue criar nem editar, mas exporta, e a página pública responde suspensa.
- Feito: `/signup` (e `POST /api/v1/auth/signup`) cria tenant, trial de 14 dias, perfis e dono não verificado. E-mail já cadastrado devolve a mesma resposta e não cria nada. Domínio em Configurações (`/settings`), um por tenant, com provider Vercel (testado com fetch simulado) e provider `fake` para dev (`DOMAIN_PROVIDER`). Em `proxy.ts`, host que não é o da plataforma só serve `/book` e `/api/v1/public/*`, o resto responde 404; `/book` resolve o tenant pelo host, sem consulta ao banco no proxy. Estados de acesso em `modules/subscriptions/access.ts`: TRIAL ou ACTIVE, GRACE (5 dias, tudo funciona com aviso), READ_ONLY (só leitura, página pública suspensa). `requireWrite(ctx, ...perms)` é o guard para toda mutação de tenant (Fases 4 em diante). Painel de plataforma em `/platform` (conta, assinatura, plano, validade, fim do teste), com auditoria. Avisos por e-mail (faltam 3 dias, carência, leitura) enviados uma vez por vencimento, deduplicados em `audit_logs`.
- Jobs em `vercel.json` com alvo `path` e `CRON_SECRET`: domínios a cada 15 min e manutenção diária (avisos e limpeza de `rate_limits`). O alvo `function` privado, recomendado pela Vercel, não pôde ser validado sem deploy. Trocar depois do primeiro deploy.
- Limite de quadras por plano: planos de exemplo na seed (starter 3, pro 8, ilimitado). O teste não tem limite. A checagem entra na criação de quadra (Fase 4). Valores e preços reais ainda pendentes.
- Fora desta fase: aceite de termos no cadastro (falta o texto), cobrança.

### Fase 4: Quadras, horários, bloqueios, configurações (4 a 5 dias) [CONCLUÍDA em 2026-12-12]
- CRUD de quadras com upload ao Supabase Storage. Limite do plano aplicado no cadastro.
- `court_schedules` por dia da semana e regras por quadra (duração mín/máx, antecedência, limite de dias, buffer).
- Bloqueios com recusa em conflito, salvo ação explícita (lista as reservas afetadas e cancela com motivo).
- Tela de configurações e identidade visual pública.
- Feito: módulo `courts` (criar, editar, excluir com soft delete, horário semanal, imagem, bloqueios) com REST em `/api/v1/courts/*` e `/api/v1/settings*`, e telas `/courts`, `/courts/new`, `/courts/[id]` e `/settings` (dados, regras, logo, cor, domínio). Todas as mutações passam por `requireWrite` e geram `audit_logs`. Quadra nova nasce com agenda seg a dom, 08:00 a 22:00. Exclusão recusada com reservas futuras. Limite de quadras do plano aplicado na criação (`PLAN_LIMIT`).
- Bloqueio que atinge reservas devolve 409 com a lista; com `cancelAffected` mais motivo e permissão `bookings.cancel`, cancela as reservas, registra `booking_events` e cria o bloqueio na mesma transação, sob `lockCourt` (advisory lock por quadra, a mesma função que a Fase 5 usa ao criar reserva). O conflito usa o horário real da reserva, sem o intervalo entre reservas.
- Imagens: PNG, JPEG ou WebP até 2 MB, validadas pelos bytes. Driver `local` grava em `.uploads` e serve por `/uploads/*`. Driver `supabase` (`STORAGE_DRIVER=supabase`) sobe por REST com a service role e devolve a URL pública. O driver Supabase foi testado só com `fetch` simulado, falta criar o bucket público `media` e testar de verdade. `bodySizeLimit` das Server Actions subiu para 3 MB.
- Limites conhecidos: o campo de hora do navegador não mostra 24:00, então um fechamento à meia-noite aparece como 23:59 e vira 23:59 ao salvar. Data e hora dos bloqueios são interpretadas no fuso do estabelecimento.

### Fase 5: Disponibilidade e reservas admin (6 a 8 dias) [caminho crítico] [CONCLUÍDA em 2026-12-12]
- Módulo `availability`: função pura que recebe funcionamento, schedule da quadra, reservas, bloqueios, buffer e regras, e devolve slots em grade fixa. Cálculo no calendário local do tenant (IANA), convertendo para UTC.
- Testes obrigatórios: virada de dia, DST, buffer, bloqueio parcial, cancelamento liberando slot, antecedência e limite de dias.
- Módulo `bookings`: criar, editar, cancelar (motivo, aviso mínimo, marca tardio), mudar status, backdate. Transação, advisory lock, revalidação, violação de EXCLUDE vira HTTP 409.
- Preço gravado em `total_amount` na criação.
- `booking_events` e `audit_logs` em toda mutação.
- Endpoints de disponibilidade e CRUD. Tela de Reservas com criação manual.
- Job de COMPLETED automático.
- Pronto quando: 50 requisições simultâneas ao mesmo slot criam exatamente 1 reserva.

- Feito: `availability/engine.ts` (função pura: grade fixa pela duração padrão, buffer nos dois lados, bloqueios, antecedência mínima e prazo máximo por quadra ou padrão, fuso e horário de verão, fechamento à meia-noite), `availability/service.ts`, `bookings/service.ts` (criar, editar, cancelar, status, listar com filtros e paginação, job de conclusão), `customers/resolve.ts` (cliente por telefone normalizado).
- Concorrência: `lockCourt` mais a EXCLUDE do banco; 50 requisições simultâneas ao mesmo horário geram 1 reserva e 49 respostas 409 (teste de integração). Reserva guarda o `buffer_minutes` da quadra no momento da criação.
- Regras do painel: ignora antecedência mínima e prazo máximo; passado só com `bookings.backdate`; cancelar depois do prazo de aviso exige `bookings.cancel_late` (nova permissão, só SUPER_ADMIN e MANAGER) e marca `cancelled_late`. Valor recalculado ao mudar duração ou quadra, salvo valor informado. `syncSystemRoles` (no seed) acrescenta permissões novas aos papéis de sistema de tenants existentes.
- REST: `/api/v1/bookings` (GET, POST), `/bookings/[id]` (GET, PATCH), `/bookings/[id]/cancel`, `/bookings/[id]/status`, `/availability?date=`, `/courts/[id]/availability?date=`, `/jobs/bookings` (cron de hora em hora, e também no job diário). Telas `/bookings`, `/bookings/new`, `/bookings/[id]`.
- Pendente: o campo `publicToken` só é usado na Fase 6; a listagem não o expõe.

### Fase 6: Página pública (4 a 5 dias) [CONCLUÍDA em 2026-12-12]
- Fluxo de 5 etapas, mobile first, servido no domínio do tenant.
- `POST` público: Zod, rate limit por IP e por telefone no Postgres, teto de 3 reservas futuras por telefone, revalidação, cliente por telefone normalizado, aceite LGPD, devolve `public_token`.
- Tela de sucesso e consulta posterior por token, sem enumeração.
- E2E Playwright do fluxo feliz e do conflito (dois navegadores no mesmo slot).

- Feito: módulo `public-booking` e telas sem JavaScript no cliente: `/book` (quadra, dia, horário, dados com aceite da política) e `/book/[token]` (status e cancelamento). REST em `/api/v1/public/{info,slots,bookings,bookings/[token],bookings/[token]/cancel}`, só no domínio do tenant.
- Regras: horário precisa estar na grade e livre pelas regras públicas (antecedência mínima e prazo máximo); valor e duração vêm da quadra; limite de reservas futuras ativas por telefone com advisory lock por telefone (teste com 8 pedidos simultâneos libera só 3); limite por IP (20 por hora) e por telefone (10 por hora) no Postgres; assinatura em modo leitura devolve 403 e a página mostra "indisponível". A resposta da API pública só diz AVAILABLE ou UNAVAILABLE, sem dados de outros clientes.
- Cancelamento pelo cliente: só confirmadas e até o prazo de aviso; depois disso a página mostra o telefone do estabelecimento. Cancelamento do cliente não marca `cancelled_late`.
- Decisão técnica: a página `/book/[token]` resolve o tenant pelo token (128 bits), não pelo host, porque o redirect interno de Server Actions do Next faz um fetch com o host da plataforma e a página dava 404.
- Pendente: e-mail de confirmação ao cliente (quando houver e-mail) fica para quando a conta Resend existir; sem captcha, conforme decisão D13.

### Fase 7: Clientes e funcionários (3 a 4 dias) [CONCLUÍDA em 2026-12-12]
- Clientes: lista, busca, histórico, frequência, edição por permissão, anonimização.
- Funcionários: cadastro com convite (Resend), desativar e reativar, trocar perfil, redefinir senha, último acesso. Gerente não mexe em perfil superior.
- Feito: módulos `customers` e `employees`, REST em `/api/v1/customers*`, `/employees*` e `/roles`, telas `/customers`, `/customers/[id]` e `/employees`.
- Clientes: lista com busca (nome, e-mail, telefone) e paginação, cadastro, edição, histórico de reservas, duplicidade de telefone devolve 409. Anonimização LGPD com a nova permissão `customers.anonymize` (Super Admin e Gerente): apaga nome, telefone e e-mail, mantém as reservas, libera o telefone, recusa com reservas futuras confirmadas. Migration `customer_anonymization` relaxa o CHECK do telefone só para anonimizados.
- Funcionários: convite por e-mail (token de 7 dias, define a senha em `/set-password`), reenvio enquanto pendente, troca de papel, desativar e reativar. Desativar revoga os refresh tokens na hora e `authenticate` já recusa usuário inativo. Regras: não se desativa nem muda o próprio papel, nunca fica sem Super Admin ativo (advisory lock por tenant, testado com dois admins se rebaixando ao mesmo tempo), só atribui papel com permissões que o convidante também tem.
- Ao deployar com permissões novas, rodar o seed (`syncSystemRoles`) para acrescentá-las aos papéis de tenants existentes. O seed do e2e já faz isso.
- Fora de escopo, por decisão minha: papéis personalizados (`roles.manage`); só os 3 papéis de sistema.

### Fase 8: Calendário (5 a 6 dias) [CONCLUÍDA em 2026-12-12]
- Visões mensal, semanal e diária, filtros por quadra e status.
- Mensal com contagem, ocupação, horários livres, clique expande o dia.
- Criar, editar e cancelar reutilizando `bookings`. Conflito vem do 409.
- Uma query agregada por visão, não por dia.
- Feito: `calendar/grid.ts` (grade pura de 30 em 30 minutos com células livres, fechadas e itens com rowSpan, mais estatísticas do dia) e `calendar/service.ts` (uma consulta de reservas e uma de bloqueios por visão). Tela `/calendar` sem JavaScript no cliente: dia (uma coluna por quadra), semana (7 dias de uma quadra, a primeira por padrão) e mês (reservas, ocupação e horas livres por dia, clique abre o dia). Filtros por quadra e status; canceladas ficam ocultas até filtrar por Cancelada. Navegação anterior, próximo e hoje pela URL.
- Clique em célula livre abre `/bookings/new` já com quadra, data e hora; clique na reserva abre `/bookings/[id]` (editar e cancelar reaproveitam `bookings`, e o 409 vem de lá); clique no bloqueio abre a quadra. Atendente sem `bookings.create` vê as células livres sem link.
- Ocupação = minutos reservados / (minutos abertos menos bloqueios), como no PRD.
- Limite conhecido: a grade tem linhas fixas de 30 min, então reservas que não começam em hora cheia ou meia hora ocupam a linha inteira; o horário correto aparece no texto.

### Fase 9: Dashboard e relatórios (4 a 5 dias) [CONCLUÍDA em 2026-12-12]
- KPIs e gráficos do 6.1 com filtros. Ocupação = horas reservadas / horas disponíveis, excluindo bloqueios.
- Relatórios do 6.9 e exportação CSV (funciona também em modo leitura).
- Indicadores financeiros restritos fora do Atendente.
- Feito: módulo `analytics` (`period`, `dataset`, `metrics`, `reports`, `service`). Uma carga por requisição (reservas e bloqueios do período, contagens do anterior, de hoje e ontem), cálculo em memória; período limitado a 366 dias.
- Dashboard `/dashboard`: reservas de hoje (contra ontem), reservas do período (contra o período anterior de mesmo tamanho), futuras confirmadas, ocupação, receita realizada e prevista, cancelamentos com percentual, clientes (total, novos, recorrentes) e gráficos em barras HTML sem JavaScript (por dia, por horário, por status, ocupação e desempenho por quadra). Filtros: hoje, 7 dias, 30 dias, este mês, mês anterior, personalizado e quadra.
- Regras: ocupação = horas de reservas não canceladas / horas abertas menos bloqueios; receita realizada = reservas concluídas no período; receita prevista = confirmadas ainda futuras no período; canceladas e não compareceu ficam fora dos dois; recorrente = cliente com 2 ou mais reservas não canceladas no período.
- `finance.view`: sem ele, nenhum campo de dinheiro sai (cards, colunas, API); `/dashboard/revenue` e o relatório de receita prevista dão 403.
- API: `/api/v1/dashboard/{overview,bookings,occupancy,revenue}` e `/api/v1/reports/[type]` (JSON ou `?format=csv`). Relatórios: reservas, por quadra, ocupação, horários, dias de maior movimento, cancelamentos, clientes recorrentes e receita prevista.
- CSV: UTF-8 com BOM, separador `;`, decimal com vírgula, cabeçalhos em português, células que começam com `=`, `+`, `-` ou `@` ganham apóstrofo (injeção de fórmula). Exportação usa só leitura, então funciona com a assinatura em modo leitura (testado).
- Limite: a tela mostra até 200 linhas por relatório; o CSV traz todas.

### Fase 10: Endurecimento e entrega (4 a 5 dias) [PARTE LOCAL CONCLUÍDA em 2026-12-12]
- Revisão de segurança (OWASP, headers, CSRF), auditoria completa (10.4), LGPD.
- Logs estruturados, Sentry, backup (Supabase), CI/CD, preview e produção.
- Responsividade em desktop, tablet e celular.
- Checklist dos 18 critérios de aceitação do PRD, cada um ligado a um teste.
- Feito (parte local, 2026-12-12): cabeçalhos de segurança em produção (CSP com frame-ancestors none, nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS, sem X-Powered-By); logger JSON (`shared/log.ts`) no tratamento de erros, e-mail e saúde; `/api/v1/health` agora consulta o banco e devolve 503 se cair; aviso de configuração de produção ainda em modo de desenvolvimento; `noindex` no painel e na página de acompanhamento; layout do painel responsivo (menu no topo no celular, filtros que quebram linha); revisão: toda escrita da API passa por `assertSameOrigin`, `writeGuard` ou `assertCron`, nenhuma consulta SQL crua insegura em `src`.
- Testes novos: `e2e/responsive.spec.ts` (sem rolagem horizontal em 375, 768 e 1280 px), cabeçalhos em `e2e/health.spec.ts`, `int/acceptance.test.ts` (critério 18).
- Documentos: `docs/CRITERIOS.md` liga os 18 critérios e os itens de segurança aos testes; `docs/OPERACAO.md` traz variáveis, ordem do primeiro deploy, agendamentos, backup e logs.
- Pendente, depende de contas suas: deploy na Vercel, Supabase (banco e bucket `media`), Resend, Sentry, domínio da plataforma, trocar os agendamentos para `function` privada, ativar PITR. `npm audit` mostra 3 avisos na cadeia da CLI do Prisma (`effect`), registrados em `docs/CRITERIOS.md`.

Total estimado: 46 a 58 dias úteis com 1 dev. Fases 7, 8 e 9 podem andar em paralelo com segunda pessoa.

## 3. Dependências

```text
0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 6
                        \-> 7
                         \-> 8 -> 9 -> 10
```

Se o prazo apertar, o corte é: CSV, relatórios além do básico, visão semanal, painel de plataforma além de trocar plano e validade.

## 4. Testes

- Unitário: motor de disponibilidade, normalização de telefone, ocupação, permissões, regras de assinatura.
- Integração (Postgres real): EXCLUDE, concorrência, isolamento de tenant, matriz RBAC, rotação de refresh token, rate limit.
- E2E: cadastro e verificação, login e permissões, reserva pública feliz, conflito, cancelamento liberando slot, bloqueio, modo leitura.
- Nenhuma fase fecha sem os testes dos fluxos críticos dela.

## 5. Riscos

| Risco | Mitigação |
|---|---|
| Dupla reserva sob concorrência | EXCLUDE, advisory lock, teste de carga na Fase 5 |
| Bug de timezone/DST | Cálculo no calendário local do tenant, testes de borda |
| Vazamento entre tenants | Repositório exige `tenantId`, teste automatizado, 404 em acesso cruzado |
| Abuso da rota pública sem captcha | Rate limit por IP e telefone, teto de reservas ativas, token opaco. Se houver abuso real, adicionar Turnstile |
| Domínio próprio (DNS, SSL, verificação) | Estados explícitos, instruções claras, verificação periódica, testes com a API da Vercel mockada |
| Rate limit no Postgres pesa o banco | Tabela enxuta com limpeza por job, janela curta. Migrar para Redis se a carga pedir |
| Escopo cresceu (cadastro, domínio, trial) | Fase 3 isolada, painel de plataforma mínimo |
| Escopo do calendário | Mensal e diária primeiro, semanal depois |

## 6. Pendências suas (não bloqueiam o início)

- Valores e faixas dos planos (tabela `plans`). Necessário só na Fase 3.
- Domínio da plataforma (`app.<plataforma>`). Necessário só no deploy.
- Conta Resend e domínio de envio. Necessário só na Fase 2.

## 7. Próximo passo

Fase 0.
