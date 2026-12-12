# Operação e entrega

## O que falta de fora do código

| Item | Quem | Para quê |
|---|---|---|
| Domínio da plataforma e `APP_URL` | Felipy | login, painel e plataforma |
| Projeto Vercel (`VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` se houver) | Felipy | domínios próprios por tenant (`DOMAIN_PROVIDER=vercel`) |
| Projeto Supabase: Postgres e bucket público `media` | Felipy | banco e imagens (`STORAGE_DRIVER=supabase`) |
| Conta Resend e domínio de envio | Felipy | e-mails (`EMAIL_TRANSPORT=resend`, `RESEND_API_KEY`, `EMAIL_FROM`) |
| Sentry (opcional) | Felipy | monitoramento de erros |
| Valores reais dos planos | Felipy | tabela `plans` |
| Texto de termos e privacidade | Felipy | aceite do cadastro |

## Variáveis de ambiente de produção

`DATABASE_URL` (pooler) e `DIRECT_URL` (conexão direta, usada pelas migrations), `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `JWT_KEY_ID`, `APP_URL` (https), `CRON_SECRET` (16 ou mais caracteres), `EMAIL_TRANSPORT=resend`, `RESEND_API_KEY`, `EMAIL_FROM`, `STORAGE_DRIVER=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_BUCKET=media`, `DOMAIN_PROVIDER=vercel`, `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`.
Chaves JWT: `npx tsx scripts/generate-keys.ts`. Guardar só no cofre da Vercel, nunca no git. Em produção o app registra um aviso `production configuration is not final` enquanto algum driver ainda for o de desenvolvimento.

## Ordem do primeiro deploy

1. Criar o banco e rodar `npx prisma migrate deploy` com `DIRECT_URL`.
2. Rodar o seed (`npx prisma db seed`): permissões, planos e `syncSystemRoles`. Repetir o seed depois de qualquer deploy que adicione permissão nova.
3. Criar o admin da plataforma pelo seed (`PLATFORM_ADMIN_EMAIL` e `PLATFORM_ADMIN_PASSWORD`, só na primeira vez).
4. Criar o bucket público `media` no Supabase.
5. Deploy na Vercel. Conferir `/api/v1/health`.
6. Testar o redirect de Server Actions no domínio de um tenant (cadastrar uma reserva pela página pública). Localmente o redirect interno usa o host da plataforma, por isso `/book/[token]` resolve o tenant pelo token.
7. Trocar os agendamentos de `vercel.json` de `path` com `CRON_SECRET` para `function` privada (skill vercel-schedules), depois de validar um deploy.

## Agendamentos

| Rota | Frequência | Função |
|---|---|---|
| `/api/v1/jobs/domains` | a cada 15 minutos | verifica domínios pendentes |
| `/api/v1/jobs/bookings` | de hora em hora | conclui reservas que já terminaram |
| `/api/v1/jobs/daily` | 07:00 UTC | avisos de assinatura, limpeza de rate limit, conclusão de reservas |

Todos exigem `Authorization: Bearer $CRON_SECRET` e são idempotentes.

## Backup e recuperação

- Supabase faz backup diário no plano pago e permite recuperação para um ponto no tempo (PITR) quando ativado. Ativar PITR antes de ter clientes pagantes.
- Exportação manual: `pg_dump "$DIRECT_URL" -Fc -f backup.dump`. Restaurar em banco novo com `pg_restore`.
- As imagens ficam no bucket `media`; o Supabase não as inclui no dump do banco. Copiar o bucket periodicamente se as imagens importarem.
- Teste de restauração: restaurar o dump num banco vazio e rodar `npm test` apontando para ele.

## Logs e monitoramento

- Logs em JSON uma linha por evento (`level`, `msg`, `time`, campos). Erros não tratados registram método, rota, erro e início da pilha. A Vercel guarda e filtra por `level`.
- Rota de saúde: `/api/v1/health` (checa o banco).
- Sentry ainda não foi ligado: falta a conta. Quando houver, `@sentry/nextjs` entra em `instrumentation.ts` e o logger passa a enviar `log.error`.

## Segurança operacional

- IP do cliente: `clientIp` lê `x-forwarded-for`. Na Vercel o cabeçalho é reescrito pela plataforma e não vem do cliente. Fora da Vercel (proxy próprio), só aceitar o cabeçalho de um proxy confiável.
- Rotação de chave JWT: gerar par novo com outro `JWT_KEY_ID`; os tokens antigos (15 minutos de acesso) expiram sozinhos e a sessão renova pelo refresh.
- LGPD: anonimização de cliente (`/customers/[id]`) apaga nome, telefone e e-mail e mantém o histórico. Pedido de exportação dos dados de um cliente ainda é manual (consulta ao banco).
