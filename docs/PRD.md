# PRD — Plataforma SaaS de Gestão e Agendamento de Quadras Esportivas

**Versão:** 1.2  
**Status:** Especificação de Produto  
**Tipo:** SaaS Web  
**Arquitetura:** Monólito Modular Full-Stack  
**Banco de Dados:** PostgreSQL  
**Idioma:** Português (Brasil)  
**Timezone:** Configurável por estabelecimento  
**Escopo:** Aplicação Web responsiva

---

# 1. Visão Geral do Produto

## 1.1 Objetivo

Desenvolver uma plataforma SaaS para gerenciamento de espaços esportivos, permitindo que estabelecimentos administrem suas quadras, funcionários, horários de funcionamento e reservas em um único ambiente.

O sistema deverá disponibilizar uma página pública de agendamento, permitindo que qualquer cliente consulte a disponibilidade das quadras e realize uma reserva diretamente, sem necessidade de entrar em contato com funcionários pelo WhatsApp, criar uma conta ou efetuar pagamento online.

A plataforma deverá centralizar a operação do estabelecimento, oferecendo ferramentas administrativas, controle de acesso e indicadores para acompanhamento do desempenho do negócio.

## 1.2 Problemas que o produto resolve

- Dependência de funcionários para consultar horários disponíveis.
- Reservas realizadas manualmente pelo WhatsApp.
- Conflitos de horários e reservas duplicadas.
- Dificuldade para administrar múltiplas quadras.
- Falta de visibilidade sobre a ocupação das quadras.
- Ausência de indicadores de desempenho.
- Dificuldade para acompanhar clientes recorrentes.
- Falta de controle de acesso por funcionário.
- Falta de histórico centralizado das reservas.

## 1.3 Objetivos principais

1. Automatizar o processo de agendamento.
2. Permitir reservas públicas sem autenticação.
3. Centralizar a gestão de múltiplas quadras.
4. Implementar controle de acesso baseado em funções (RBAC).
5. Facilitar a administração da agenda diária, semanal e mensal.
6. Disponibilizar indicadores de desempenho do estabelecimento.
7. Garantir integridade dos agendamentos.
8. Preparar a plataforma para atender múltiplos estabelecimentos (multi-tenant).

## 1.4 Público-alvo

- Arenas esportivas.
- Quadras de futebol.
- Quadras de beach tennis.
- Quadras de tênis.
- Espaços de vôlei.
- Centros esportivos.
- Estabelecimentos que trabalham com aluguel de espaços esportivos.

---

# 2. Escopo da Plataforma

A primeira versão será exclusivamente Web.

O sistema deverá oferecer:

- Painel administrativo.
- Dashboard gerencial.
- Calendário de agendamentos.
- Gestão de reservas.
- Gestão de quadras.
- Gestão de clientes.
- Gestão de funcionários.
- Controle de permissões.
- Configurações do estabelecimento.
- Página pública de agendamento.
- Relatórios operacionais.

## 2.1 Plataformas contempladas

- Desktop.
- Tablet.
- Smartphone através do navegador.

## 2.2 Fora do escopo do MVP

- Aplicativo Android.
- Aplicativo iOS.
- React Native.
- Aplicativo exclusivo para funcionários.
- Aplicativo exclusivo para clientes.
- Pagamentos online.
- Integração com gateways de pagamento.
- Integração obrigatória com WhatsApp.
- Reservas recorrentes avançadas.
- Programa de fidelidade.

A arquitetura deverá permitir futuras integrações externas, mas nenhuma implementação mobile deverá fazer parte desta etapa.

---

# 3. Stack Tecnológica

## 3.1 Frontend e Backend

| Camada | Tecnologia |
|---|---|
| Framework | Next.js |
| Arquitetura | App Router |
| Linguagem | TypeScript |
| Backend | Next.js Route Handlers |
| Comunicação | API REST |
| Estilização | Tailwind CSS |
| Componentes | shadcn/ui |
| Formulários | React Hook Form |
| Validação | Zod |

## 3.2 Banco de Dados

| Camada | Tecnologia |
|---|---|
| Banco | PostgreSQL |
| ORM | Prisma |
| Migrations | Prisma Migrate |
| Identificadores | UUID |
| Datas | TIMESTAMPTZ |
| Integridade de reservas | EXCLUDE CONSTRAINT + GiST |

## 3.3 Autenticação e Segurança

- Autenticação administrativa utilizando Auth.js ou solução própria baseada em sessão segura.
- Controle de acesso RBAC.
- Hash de senhas utilizando Argon2id.
- Proteção de rotas administrativas.
- Validação de permissões no backend.
- Rate limiting nas rotas públicas.
- Proteção contra bots e abuso.
- Isolamento multi-tenant.
- Logs de auditoria.

## 3.4 Testes

| Tipo | Tecnologia |
|---|---|
| Unitários | Vitest |
| Integração | Vitest |
| End-to-End | Playwright |

---

# 4. Arquitetura da Aplicação

O projeto deverá utilizar arquitetura de monólito modular.

O Next.js será responsável por:

- Renderização das interfaces.
- Painel administrativo.
- Página pública de agendamento.
- API REST.
- Autenticação.
- Autorização.
- Integração com PostgreSQL.

As regras de negócio deverão ficar isoladas em módulos independentes.

Não deverá existir acoplamento entre componentes visuais e operações de negócio.

## 4.1 Diagrama lógico

```text
              USUÁRIOS DO SISTEMA
                       |
                       v
                  NEXT.JS APP
                       |
          +------------+------------+
          |                         |
          v                         v
    PAINEL ADMINISTRATIVO      PÁGINA PÚBLICA
          |                         |
          +------------+------------+
                       |
                       v
                    API REST
                       |
                       v
               CAMADA DE SERVIÇOS
                       |
       +---------------+---------------+
       |       |       |       |       |
       v       v       v       v       v
   BOOKINGS COURTS  USERS CUSTOMERS DASHBOARD
       |       |       |       |       |
       +-------+-------+-------+-------+
                       |
                       v
                   PRISMA ORM
                       |
                       v
                   POSTGRESQL
```

## 4.2 Estrutura de diretórios

```text
src/
├── app/
│   ├── (public)/
│   │   └── agendar/
│   │
│   ├── (admin)/
│   │   ├── dashboard/
│   │   ├── calendario/
│   │   ├── reservas/
│   │   ├── quadras/
│   │   ├── clientes/
│   │   ├── funcionarios/
│   │   ├── relatorios/
│   │   └── configuracoes/
│   │
│   └── api/
│       └── v1/
│           ├── auth/
│           ├── bookings/
│           ├── courts/
│           ├── customers/
│           ├── users/
│           ├── dashboard/
│           └── availability/
│
├── modules/
│   ├── bookings/
│   ├── courts/
│   ├── customers/
│   ├── users/
│   ├── dashboard/
│   ├── calendar/
│   ├── reports/
│   ├── auth/
│   └── tenants/
│
├── infrastructure/
│   ├── database/
│   ├── security/
│   └── storage/
│
├── shared/
│   ├── errors/
│   ├── utils/
│   ├── types/
│   └── constants/
│
└── lib/
    ├── prisma.ts
    ├── auth.ts
    └── env.ts

prisma/
├── schema.prisma
└── migrations/

tests/
├── unit/
├── integration/
└── e2e/
```

---

# 5. Perfis de Usuários e RBAC

O sistema deverá implementar Role-Based Access Control (RBAC).

A autorização deverá ser validada no backend, não apenas ocultando funcionalidades na interface.

## 5.1 Super Admin

Responsável pela administração completa do estabelecimento.

Permissões:

- Acessar todos os módulos.
- Visualizar dashboard completo.
- Cadastrar, editar e desativar funcionários.
- Criar e configurar quadras.
- Configurar horários de funcionamento.
- Gerenciar todas as reservas.
- Cancelar e editar reservas.
- Configurar preços e duração dos horários.
- Consultar relatórios.
- Configurar parâmetros gerais.
- Gerenciar permissões.

## 5.2 Gerente

Responsável pela operação do estabelecimento.

Permissões:

- Visualizar dashboard.
- Gerenciar reservas.
- Consultar calendário.
- Cadastrar reservas manualmente.
- Gerenciar disponibilidade das quadras.
- Consultar relatórios operacionais.
- Consultar clientes.

Não poderá:

- Alterar configurações críticas do estabelecimento.
- Gerenciar usuários com privilégios superiores.
- Alterar permissões do Super Admin.

## 5.3 Atendente

Responsável pelo atendimento e operação diária.

Permissões:

- Visualizar calendário.
- Consultar disponibilidade.
- Criar reservas manualmente.
- Editar reservas conforme autorização.
- Cancelar reservas conforme autorização.
- Consultar informações dos clientes.
- Consultar histórico de reservas.

Não poderá:

- Gerenciar funcionários.
- Criar ou excluir quadras.
- Alterar configurações gerais.
- Visualizar indicadores financeiros restritos.

## 5.4 Cliente

Não necessita de cadastro com autenticação.

Permissões:

- Acessar página pública.
- Consultar quadras disponíveis.
- Consultar datas e horários.
- Realizar reservas.
- Consultar confirmação da reserva.

## 5.5 Estrutura de permissões

Implementar permissões granulares.

Exemplos:

```text
dashboard.view

calendar.view

bookings.view
bookings.create
bookings.update
bookings.cancel

courts.view
courts.create
courts.update
courts.delete

users.view
users.create
users.update
users.deactivate

customers.view
customers.create
customers.update

reports.view

settings.manage
```

Os perfis padrão deverão possuir permissões previamente definidas.

A arquitetura deverá permitir futuramente a personalização de permissões por perfil.

---

# 6. Módulos Funcionais

# 6.1 Dashboard

O dashboard será a página inicial do ambiente administrativo.

Deverá apresentar os principais indicadores do negócio.

## KPIs principais

### Reservas de hoje

- Quantidade de reservas para o dia atual.
- Comparativo com período anterior.

### Reservas futuras

- Total de reservas confirmadas para os próximos dias.

### Taxa de ocupação

Percentual de horas reservadas em relação às horas disponíveis.

Fórmula:

`Horas reservadas / Horas disponíveis × 100`

O cálculo deverá considerar os horários efetivamente disponibilizados para reserva, excluindo bloqueios administrativos.

### Receita prevista

Soma dos valores associados às reservas futuras e confirmadas.

Não representa necessariamente dinheiro recebido.

### Receita realizada

Valores das reservas concluídas no período, apresentados como valores previstos ou realizados conforme o controle financeiro disponível.

### Cancelamentos

- Quantidade de reservas canceladas.
- Percentual de cancelamento.

### Clientes

- Total de clientes cadastrados.
- Novos clientes no período.
- Clientes recorrentes.

## Gráficos

- Reservas por dia.
- Ocupação por quadra.
- Reservas por horário.
- Evolução das reservas no mês.
- Distribuição de reservas por status.
- Desempenho individual das quadras.

## Filtros

- Hoje.
- Últimos 7 dias.
- Últimos 30 dias.
- Este mês.
- Mês anterior.
- Período personalizado.
- Quadra específica.

---

# 6.2 Calendário de Agendamentos

Este será um dos módulos mais importantes da plataforma.

O calendário deverá oferecer três visualizações:

- Mensal.
- Semanal.
- Diária.

## Visualização mensal

Apresentar todos os dias do mês em formato de calendário.

Cada dia deverá exibir:

- Quantidade de reservas.
- Indicador visual de ocupação.
- Quantidade de horários disponíveis.
- Destaque para o dia atual.

### Interação principal

Ao clicar em um dia, deverá expandir uma área abaixo do calendário ou abrir uma visualização detalhada, apresentando todas as reservas daquele dia.

Exemplo:

**12 de dezembro de 2026**

| Horário | Quadra | Cliente | Status |
|---|---|---|---|
| 08:00 - 09:00 | Quadra 01 | João Silva | Confirmada |
| 09:00 - 10:00 | Quadra 01 | Maria Santos | Confirmada |
| 10:00 - 11:00 | Quadra 02 | Pedro Costa | Confirmada |
| 14:00 - 15:00 | Quadra 01 | Carlos Lima | Confirmada |

## Visualização semanal

Exibir os dias da semana com horários distribuídos em uma grade.

Permitir identificar:

- Horários ocupados.
- Horários livres.
- Reservas canceladas.
- Quadras disponíveis.

## Visualização diária

Exibir uma linha do tempo com todas as quadras e seus respectivos horários.

Cada reserva deverá apresentar:

- Nome do cliente.
- Horário inicial e final.
- Quadra.
- Status.
- Valor da reserva.

## Funcionalidades

- Navegar entre meses.
- Selecionar datas.
- Filtrar por quadra.
- Filtrar por status.
- Criar reserva manualmente.
- Editar reservas.
- Cancelar reservas.
- Consultar detalhes.
- Identificar conflitos.
- Atualizar informações após alterações.

---

# 6.3 Página Pública de Agendamento

Criar uma página pública e responsiva, acessível sem autenticação.

Exemplo:

`https://dominio.com/agendar`

O objetivo é permitir que o cliente realize todo o processo de reserva sozinho.

## Etapa 1 — Escolher a quadra

Exibir todas as quadras disponíveis para reserva.

Informações:

- Nome da quadra.
- Modalidade esportiva.
- Imagem.
- Descrição.
- Preço por hora.
- Características adicionais.

## Etapa 2 — Escolher a data

Apresentar calendário com:

- Dias disponíveis.
- Dias indisponíveis.
- Dias sem horários.
- Data selecionada.

Não permitir selecionar datas passadas ou datas fora do período permitido para agendamento.

## Etapa 3 — Escolher o horário

Após selecionar quadra e data, consultar os horários disponíveis.

Exemplo:

- 08:00 às 09:00.
- 09:00 às 10:00.
- 10:00 às 11:00.
- 14:00 às 15:00.
- 15:00 às 16:00.

Os horários ocupados não deverão ser selecionáveis.

## Etapa 4 — Identificação do cliente

Solicitar somente os dados necessários.

Campos obrigatórios:

- Nome completo.
- Telefone celular.

Campo opcional:

- E-mail.

Não exigir:

- Criação de senha.
- Cadastro de conta.
- Login.
- Pagamento.
- Contato pelo WhatsApp.

## Etapa 5 — Confirmação

Apresentar resumo:

- Nome da quadra.
- Data.
- Horário.
- Duração.
- Nome do cliente.
- Telefone.
- Valor da reserva.

Ao confirmar, o sistema deverá criar a reserva automaticamente.

**Regra:** se o horário ainda estiver disponível, a reserva será confirmada automaticamente, sem necessidade de aprovação de funcionário.

Exibir uma tela de sucesso com:

- Número identificador da reserva.
- Dados da reserva.
- Status de confirmação.
- Orientações do estabelecimento.

O cliente deverá conseguir consultar sua reserva posteriormente por meio de um identificador seguro.

## Regras da página pública

- Não permitir reservas duplicadas.
- Consultar disponibilidade no backend.
- Validar disponibilidade novamente no momento da confirmação.
- Não permitir reservas em datas passadas.
- Respeitar horários de funcionamento.
- Respeitar bloqueios administrativos.
- Implementar proteção contra bots e abuso.
- Aplicar rate limiting.
- Não expor dados pessoais de outros clientes.
- Não revelar informações de reservas de terceiros.

---

# 6.4 Gestão de Reservas

Área administrativa para gerenciamento de todas as reservas.

## Funcionalidades

- Listar reservas.
- Buscar por nome do cliente.
- Buscar por telefone.
- Filtrar por data.
- Filtrar por quadra.
- Filtrar por status.
- Criar reserva manualmente.
- Editar reserva.
- Cancelar reserva.
- Consultar histórico.

## Status das reservas

| Status | Descrição |
|---|---|
| CONFIRMED | Confirmada |
| CANCELLED | Cancelada |
| COMPLETED | Realizada |
| NO_SHOW | Cliente não compareceu |

Reservas confirmadas deverão ocupar o horário.

Reservas canceladas deverão liberar o horário automaticamente.

## Cadastro manual

Funcionários autorizados poderão criar reservas diretamente pelo painel administrativo.

O formulário deverá permitir:

- Selecionar cliente existente ou cadastrar novo.
- Selecionar quadra.
- Selecionar data.
- Selecionar horário.
- Informar duração.
- Informar valor.
- Adicionar observações.

---

# 6.5 Gestão de Quadras

O sistema deverá suportar múltiplas quadras dentro de um mesmo estabelecimento.

## Cadastro de quadra

Campos:

- Nome.
- Descrição.
- Modalidade esportiva.
- Imagem.
- Capacidade de pessoas.
- Preço por hora.
- Duração padrão da reserva.
- Intervalo entre reservas.
- Status (ativa/inativa).

## Configurações individuais

Cada quadra deverá possuir configurações independentes:

- Horários de funcionamento.
- Dias de funcionamento.
- Preços.
- Duração mínima.
- Duração máxima.
- Antecedência mínima para reserva.
- Limite máximo de dias futuros.
- Intervalo entre reservas.
- Bloqueios de horários.

## Bloqueios

Permitir bloquear períodos específicos por:

- Manutenção.
- Evento particular.
- Indisponibilidade.
- Uso interno.

Um bloqueio deverá impedir novas reservas no período correspondente.

O sistema não deverá permitir bloqueios que conflitem com reservas existentes sem uma ação administrativa explícita para tratar os agendamentos afetados.

---

# 6.6 Gestão de Usuários e Funcionários

Área exclusiva para administração dos funcionários.

## Funcionalidades

- Cadastrar funcionário.
- Editar funcionário.
- Desativar funcionário.
- Reativar funcionário.
- Definir perfil de acesso.
- Redefinir senha.
- Consultar último acesso.

## Cadastro

Campos:

- Nome completo.
- E-mail.
- Telefone.
- Senha inicial ou convite.
- Perfil de acesso.
- Status.

## Segurança

- Senhas armazenadas com hash seguro.
- Autenticação obrigatória.
- Controle de sessão.
- Recuperação de senha.
- Bloqueio de usuários desativados.
- Registro de atividades administrativas.

---

# 6.7 Gestão de Clientes

O cadastro de clientes deverá ocorrer automaticamente durante a primeira reserva pública.

## Campos

- Nome.
- Telefone.
- E-mail.
- Data de cadastro.
- Histórico de reservas.

## Funcionalidades

- Listar clientes.
- Buscar por nome.
- Buscar por telefone.
- Consultar histórico.
- Consultar frequência de reservas.
- Editar dados conforme permissão.

O sistema deverá identificar clientes pelo telefone normalizado dentro de cada estabelecimento, evitando cadastros duplicados desnecessários.

A normalização não deverá implicar exposição de informações pessoais.

---

# 6.8 Configurações do Estabelecimento

Área para configuração geral do negócio.

Campos:

- Nome do estabelecimento.
- Logotipo.
- Descrição.
- Telefone.
- E-mail.
- Endereço.
- Horário de funcionamento padrão.
- Fuso horário.
- Política de cancelamento.
- Prazo máximo para agendamento.
- Antecedência mínima para agendamento.

Também deverá permitir configurar a identidade visual da página pública.

---

# 6.9 Relatórios

Disponibilizar relatórios gerenciais:

- Reservas por período.
- Reservas por quadra.
- Ocupação por quadra.
- Horários mais procurados.
- Dias com maior movimento.
- Cancelamentos.
- Clientes recorrentes.
- Receita prevista por período.

Permitir exportação CSV.

---

# 7. Regras de Negócio

## 7.1 Disponibilidade

A disponibilidade deverá ser calculada considerando:

1. Horário de funcionamento.
2. Configuração individual da quadra.
3. Reservas existentes.
4. Bloqueios administrativos.
5. Intervalos entre reservas.
6. Regras de antecedência.
7. Duração mínima e máxima.

## 7.2 Integridade dos agendamentos

O sistema deverá garantir que duas reservas não ocupem simultaneamente a mesma quadra.

A validação deverá ocorrer no backend e no PostgreSQL.

Implementar:

- Transações de banco de dados.
- Restrições de integridade.
- Locks quando necessários.
- Constraint de exclusão para intervalos sobrepostos.
- Tratamento de concorrência.

Recomenda-se utilizar PostgreSQL EXCLUDE CONSTRAINT com GiST e `tstzrange`.

A constraint deverá considerar apenas reservas que efetivamente ocupam horários, excluindo reservas canceladas.

A implementação deverá ser realizada por migration SQL versionada, caso a funcionalidade não seja representada integralmente pelo Prisma Schema.

## 7.3 Cancelamento

- Reservas poderão ser canceladas por funcionários autorizados.
- O cancelamento deverá liberar o horário.
- Registrar motivo do cancelamento.
- Manter histórico da operação.
- Aplicar política de cancelamento configurada.

## 7.4 Preços

O preço deverá ser configurável por quadra.

A estrutura deverá permitir futuramente:

- Preços por dia da semana.
- Preços por faixa de horário.
- Preços diferenciados em feriados.
- Promoções.
- Pacotes de horas.

No MVP, o preço poderá ser fixo por quadra.

O valor deverá ser registrado na reserva no momento da confirmação, evitando que alterações futuras de preço modifiquem reservas antigas.

## 7.5 Pagamentos

O MVP não terá integração com pagamentos.

A reserva será realizada sem cobrança online.

O sistema deverá armazenar o valor previsto da reserva para fins de controle gerencial.

Esse valor não deverá ser automaticamente considerado como dinheiro recebido.

A arquitetura deverá permitir adicionar pagamentos posteriormente.

## 7.6 Datas e horários

- Armazenar instantes em UTC.
- Utilizar TIMESTAMPTZ no PostgreSQL.
- Utilizar timezone IANA por estabelecimento.
- Converter datas para o timezone do estabelecimento na apresentação.
- Considerar o calendário local no cálculo de disponibilidade.
- Não utilizar offsets fixos como substitutos de timezones.

Exemplo para Boca do Acre:

`America/Manaus`

---

# 8. Modelagem de Dados

O banco de dados deverá utilizar PostgreSQL.

A plataforma deverá nascer preparada para multi-tenancy.

Todas as entidades operacionais deverão estar vinculadas a um estabelecimento por `tenant_id`.

## 8.1 tenants

Representa os estabelecimentos.

Campos:

- id
- name
- slug
- logo_url
- phone
- email
- address
- timezone
- status
- created_at
- updated_at

## 8.2 users

Funcionários com acesso ao painel.

Campos:

- id
- tenant_id
- name
- email
- phone
- password_hash
- role_id
- status
- last_login_at
- created_at
- updated_at

## 8.3 roles

Perfis de acesso.

Campos:

- id
- tenant_id
- name
- description
- is_system
- created_at

## 8.4 permissions

Permissões disponíveis.

Campos:

- id
- code
- description

## 8.5 role_permissions

Relacionamento entre perfis e permissões.

Campos:

- id
- role_id
- permission_id

## 8.6 courts

Quadras cadastradas.

Campos:

- id
- tenant_id
- name
- description
- sport_type
- image_url
- capacity
- hourly_price
- default_duration
- buffer_minutes
- status
- created_at
- updated_at

## 8.7 customers

Clientes que realizam reservas.

Campos:

- id
- tenant_id
- name
- phone
- email
- created_at
- updated_at

## 8.8 bookings

Reservas.

Campos:

- id
- tenant_id
- court_id
- customer_id
- start_at
- end_at
- status
- total_amount
- source (PUBLIC, ADMIN)
- cancellation_reason
- notes
- created_at
- updated_at

## 8.9 court_schedules

Horários de funcionamento das quadras.

Campos:

- id
- tenant_id
- court_id
- day_of_week
- opening_time
- closing_time
- is_available

## 8.10 court_blocks

Bloqueios de disponibilidade.

Campos:

- id
- tenant_id
- court_id
- start_at
- end_at
- reason
- created_by
- created_at

## 8.11 audit_logs

Registro de operações administrativas.

Campos:

- id
- tenant_id
- user_id
- action
- entity_type
- entity_id
- old_values
- new_values
- created_at

## 8.12 Requisitos adicionais de banco

- UUID como identificador principal.
- Índices para consultas por data, quadra e status.
- Índices para clientes por telefone.
- Migrations versionadas.
- Integridade referencial.
- Isolamento multi-tenant.
- Transações para operações críticas.
- Valores monetários com NUMERIC/Decimal, nunca FLOAT.
- Estratégia de exclusão lógica quando necessária para preservar histórico.

---

# 9. Estratégia de API REST

A API deverá ser independente da interface visual.

Todos os endpoints deverão possuir versionamento.

Prefixo:

`/api/v1`

## 9.1 Autenticação

- POST /api/v1/auth/login
- POST /api/v1/auth/logout
- POST /api/v1/auth/refresh
- POST /api/v1/auth/forgot-password

## 9.2 Reservas

- GET /api/v1/bookings
- GET /api/v1/bookings/:id
- POST /api/v1/bookings
- PATCH /api/v1/bookings/:id
- POST /api/v1/bookings/:id/cancel

## 9.3 Quadras

- GET /api/v1/courts
- GET /api/v1/courts/:id
- POST /api/v1/courts
- PATCH /api/v1/courts/:id
- DELETE /api/v1/courts/:id

## 9.4 Disponibilidade

- GET /api/v1/courts/:id/availability
- GET /api/v1/availability

## 9.5 Clientes

- GET /api/v1/customers
- GET /api/v1/customers/:id
- POST /api/v1/customers
- PATCH /api/v1/customers/:id

## 9.6 Funcionários

- GET /api/v1/users
- POST /api/v1/users
- PATCH /api/v1/users/:id
- POST /api/v1/users/:id/deactivate

## 9.7 Dashboard

- GET /api/v1/dashboard/overview
- GET /api/v1/dashboard/bookings
- GET /api/v1/dashboard/occupancy
- GET /api/v1/dashboard/revenue

## 9.8 Padrão de respostas

As APIs deverão possuir padrão consistente de respostas e erros.

Exemplo:

```json
{
  "data": {},
  "meta": {},
  "error": null
}
```

Para conflitos de agendamento, retornar HTTP 409.

Erros de validação deverão retornar HTTP 400 ou 422, conforme o padrão definido.

Rotas administrativas deverão exigir autenticação e permissões apropriadas.

Rotas públicas deverão possuir validação específica e proteção contra abuso.

---

# 10. Segurança

## 10.1 Autenticação

- Login administrativo.
- Sessões seguras.
- Cookies HttpOnly.
- Secure em produção.
- SameSite adequado.
- Recuperação de senha.
- Expiração de sessão.
- Logout e invalidação de sessão.

## 10.2 Autorização

- RBAC no backend.
- Verificação de permissões em cada operação.
- Isolamento por tenant.
- Bloqueio de usuários desativados.
- Proteção contra acesso horizontal indevido.

## 10.3 API pública

- Rate limiting.
- Proteção contra bots.
- Validação de dados.
- Proteção contra enumeração de reservas.
- Identificadores públicos seguros.
- Não exposição de dados de terceiros.
- Proteção contra reservas automatizadas abusivas.

## 10.4 Auditoria

Registrar:

- Criação de reservas.
- Alteração de reservas.
- Cancelamentos.
- Criação e alteração de quadras.
- Alterações de usuários.
- Alterações de permissões.
- Alterações de configurações.

---

# 11. Experiência e Interface (UX/UI)

O produto deverá apresentar uma interface moderna, profissional e intuitiva.

## 11.1 Painel administrativo

Menu lateral:

1. Dashboard.
2. Calendário.
3. Reservas.
4. Quadras.
5. Clientes.
6. Funcionários.
7. Relatórios.
8. Configurações.

Os menus deverão respeitar as permissões do usuário.

## 11.2 Página pública

Deverá possuir uma experiência simples e objetiva.

Prioridades:

- Facilidade para encontrar horários.
- Poucos campos.
- Excelente experiência mobile.
- Confirmação imediata.
- Clareza nas informações.
- Poucas etapas para finalizar a reserva.

## 11.3 Identidade visual

- Design clean e profissional.
- Hierarquia visual clara.
- Componentes consistentes.
- Feedback visual para ações.
- Estados vazios bem trabalhados.
- Skeleton loading.
- Mensagens de erro claras.
- Calendário com indicadores de disponibilidade.
- Layout responsivo.

---

# 12. Requisitos Não Funcionais

## 12.1 Performance

- Dashboard com consultas otimizadas.
- Paginação nas listagens.
- Índices adequados.
- Consultas de disponibilidade eficientes.
- Carregamento progressivo do calendário.
- Evitar consultas desnecessárias ao navegar entre datas.
- Cache apenas onde não comprometer a consistência da disponibilidade.

## 12.2 Responsividade

O sistema deverá funcionar adequadamente em:

- Desktop.
- Tablet.
- Smartphone.

A página pública deverá priorizar dispositivos móveis.

## 12.3 Disponibilidade

- Tratamento de erros.
- Logs estruturados.
- Backup periódico do PostgreSQL.
- Estratégia de recuperação de dados.
- Monitoramento da aplicação.

## 12.4 Qualidade

- Testes unitários.
- Testes de integração.
- Testes E2E.
- Cobertura dos fluxos críticos.
- Documentação técnica.
- Migrations versionadas.

---

# 13. Infraestrutura e Deploy

A infraestrutura deverá ser preparada para execução em ambiente cloud.

Componentes previstos:

- Aplicação Next.js.
- PostgreSQL gerenciado.
- Armazenamento de imagens em S3.
- Variáveis de ambiente protegidas.
- Logs estruturados.
- Monitoramento.
- Backups.
- Pipeline CI/CD.

A escolha definitiva dos serviços de infraestrutura deverá ocorrer durante o planejamento técnico.

---

# 14. Escopo do MVP

| Módulo | Funcionalidade | Prioridade |
|---|---|---|
| Autenticação | Login administrativo | Alta |
| RBAC | Controle de permissões | Alta |
| Dashboard | KPIs principais | Alta |
| Calendário | Visualização mensal | Alta |
| Calendário | Visualização semanal e diária | Alta |
| Calendário | Expandir dia para visualizar reservas | Alta |
| Reservas | CRUD completo | Alta |
| Agendamento público | Consulta de disponibilidade | Alta |
| Agendamento público | Reserva sem login | Alta |
| Quadras | Cadastro e configuração | Alta |
| Funcionários | Cadastro e gerenciamento | Alta |
| Clientes | Cadastro automático | Alta |
| Bloqueios | Bloquear horários e períodos | Alta |
| Multi-tenancy | Isolamento entre estabelecimentos | Alta |
| Relatórios | Indicadores básicos | Média |
| Exportação | CSV | Baixa |
| Pagamentos | Integração financeira | Fora do MVP |
| Mobile | Aplicativos nativos | Fora do MVP |

---

# 15. Critérios de Aceitação

O produto será considerado funcional quando:

1. Um administrador conseguir cadastrar múltiplas quadras.
2. Um administrador conseguir cadastrar funcionários.
3. Funcionários visualizarem apenas funcionalidades autorizadas.
4. O calendário apresentar os dias do mês.
5. Ao clicar em um dia, as reservas correspondentes forem exibidas.
6. O calendário permitir filtrar por quadra.
7. Um cliente conseguir acessar a página pública sem login.
8. Um cliente conseguir selecionar quadra, data e horário.
9. Um cliente conseguir realizar uma reserva informando apenas nome e telefone.
10. O sistema confirmar a reserva automaticamente quando o horário estiver disponível.
11. O sistema impedir duas reservas simultâneas para a mesma quadra.
12. Reservas canceladas liberarem os horários.
13. O administrador conseguir bloquear períodos.
14. O dashboard apresentar indicadores atualizados.
15. Os dados de estabelecimentos diferentes permanecerem isolados.
16. A aplicação funcionar em desktop, tablet e smartphone através do navegador.
17. As rotas administrativas validarem permissões no backend.
18. Os dados históricos das reservas permanecerem consistentes após alterações de preços e configurações.

---

# 16. Roadmap de Evolução

Após a entrega do MVP, poderão ser desenvolvidas as seguintes funcionalidades:

## Fase 2 — Automação

- Notificações automáticas.
- Integração com WhatsApp.
- Lembretes de reservas.
- Lista de espera.
- Reservas recorrentes.
- Cupons de desconto.

## Fase 3 — Financeiro

- Pagamentos online.
- Integração com gateways.
- Controle de caixa.
- Gestão de mensalistas.
- Relatórios financeiros avançados.
- Pacotes de horas.

## Fase 4 — Inteligência de negócio

- Previsão de demanda.
- Sugestões de preços.
- Análise de horários ociosos.
- Indicadores de retenção.
- Análise de comportamento dos clientes.

Aplicativos mobile poderão ser avaliados em uma fase posterior, conforme demanda comercial.

---

# 17. Diretrizes de Desenvolvimento

O desenvolvimento deverá respeitar as seguintes diretrizes:

1. Utilizar monólito modular.
2. Não implementar microserviços no MVP.
3. Não acoplar regras de negócio à interface.
4. Manter API REST versionada.
5. Manter contratos de API documentados.
6. Centralizar validações.
7. Não duplicar regras de negócio.
8. Priorizar integridade dos agendamentos.
9. Projetar desde o início para multi-tenancy.
10. Garantir isolamento de dados.
11. Implementar testes para fluxos críticos.
12. Manter migrations versionadas.
13. Não implementar React Native ou aplicativos mobile.
14. Garantir que a página pública seja rápida e responsiva.
15. Garantir que operações críticas sejam transacionais.

---

# 18. Considerações Finais

A plataforma deverá ser desenvolvida priorizando três pilares:

**1. Autoatendimento**

O cliente deve conseguir consultar a disponibilidade e reservar uma quadra sozinho, sem depender de atendimento pelo WhatsApp ou intervenção de funcionários.

**2. Controle operacional**

O estabelecimento deverá conseguir administrar quadras, reservas, clientes e funcionários em um único ambiente.

**3. Inteligência de negócio**

O administrador deverá ter informações suficientes para entender ocupação, demanda, desempenho das quadras e potencial de receita.

A arquitetura escolhida deverá permitir iniciar com baixo custo operacional, mantendo uma estrutura organizada, segura e escalável.

O objetivo do MVP é entregar uma plataforma Web completa, responsiva, funcional e comercializável, preparada para atender diferentes estabelecimentos esportivos através de uma arquitetura multi-tenant.