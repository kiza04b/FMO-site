# Football Manager Online

Simulador de gerenciamento de futebol online, inspirado em Football Manager.

> **Estado atual:** fundação técnica auditada (estrutura, Firebase, autenticação, rotas, qualidade,
> testes e documentação). Os sistemas do jogo ainda **não** foram implementados.

## Stack

| Camada         | Tecnologia                                                 |
| -------------- | ---------------------------------------------------------- |
| Framework      | Next.js 16 (App Router, Turbopack, Cache Components)       |
| UI             | React 19, TypeScript estrito, Tailwind CSS 4               |
| Autenticação   | Firebase Authentication (e-mail e senha)                   |
| Banco de dados | Cloud Firestore                                            |
| Backend        | Firebase Cloud Functions (pacote separado em `functions/`) |
| Qualidade      | ESLint, Prettier, Vitest + Testing Library, E2E, axe       |
| Hospedagem     | Netlify                                                    |

## Como executar

Pré-requisitos: Node.js 22+ (`.nvmrc`) e npm.

```bash
npm install
cp .env.example .env.local   # preencha com os dados do SEU projeto Firebase
npm run dev                  # http://localhost:3000
```

Sem `.env.local` o app compila e abre, mas login, cadastro e painel mostram "Firebase não
configurado".

### Scripts

| Comando                  | O que faz                                                            |
| ------------------------ | -------------------------------------------------------------------- |
| `npm run dev`            | Servidor de desenvolvimento                                          |
| `npm run build`          | Build de produção                                                    |
| `npm start`              | Serve o build de produção                                            |
| `npm run lint`           | ESLint                                                               |
| `npm run typecheck`      | Gera tipos de rotas e roda `tsc --noEmit`                            |
| `npm run format`         | Formata com Prettier (`format:check` só verifica)                    |
| `npm test`               | Testes unitários (Vitest)                                            |
| `npm run test:functions` | Testes das Cloud Functions (domínio de universos, handler)           |
| `npm run test:rules`     | Regras do Firestore no emulador (exige Java; ver `docs/TESTING.md`)  |
| `npm run perf:budget`    | Orçamento de JavaScript inicial por rota (após o build)              |
| `npm run test:e2e`       | E2E em navegador real contra o Auth Emulator (ver `docs/TESTING.md`) |
| `npm run verify`         | Lint, tipos, formatação, testes (app e functions), build e orçamento |

## Configuração do Firebase (depende de você)

1. Crie um projeto em <https://console.firebase.google.com>.
2. **Authentication:** habilite **E-mail/senha**.
3. **Firestore Database:** crie o banco (anote a região).
4. **Seus apps:** registre um app da Web e copie os valores para `.env.local`.
5. `npx firebase-tools login` e `npx firebase-tools use --add` (gera o `.firebaserc`).
6. **Antes de publicar as regras**, rode `npm run test:rules` (emulador; ainda não foi executado no
   ambiente de desenvolvimento).
7. `npx firebase-tools deploy --only firestore:rules,firestore:indexes`.
8. Importe o catálogo de clubes (exemplo ou real): veja `docs/MODULE_UNIVERSES.md` e
   `functions/src/cli/import-catalog.ts` (simula por padrão; só grava com `--apply`).

A configuração web do Firebase **não é segredo**; a segurança vem das regras (só leitura por
membros verificados; toda escrita passa pelas functions), da autenticação e do App Check. Nunca coloque chaves privadas em `NEXT_PUBLIC_*` nem no git.

Emuladores: `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true` e `npx firebase-tools emulators:start`
(portas em `firebase.json`). O emulador do Firestore exige Java.

## Cloud Functions

```bash
npm run test:functions   # sincroniza src/shared, compila e roda os testes
```

Deploy exige projeto com faturamento (plano Blaze): `npx firebase-tools deploy --only functions`.
Copie `functions/.env.example` para `functions/.env.<projeto>`; mantenha `ENFORCE_APP_CHECK=false`
até configurar o App Check (ver `docs/SECURITY.md`). A função `universes` recebe todos os comandos.

## Documentação

| Documento                                       | Assunto                                               |
| ----------------------------------------------- | ----------------------------------------------------- |
| [Arquitetura](docs/ARCHITECTURE.md)             | Camadas, rotas, autenticação, decisões                |
| [Banco de dados](docs/DATABASE.md)              | Modelo do Firestore, transações, backup (proposta)    |
| [Segurança](docs/SECURITY.md)                   | Controles, lacunas, anti-fraude                       |
| [Escalabilidade](docs/SCALABILITY.md)           | Concorrência, filas, custos, testes necessários       |
| [Motor de simulação](docs/SIMULATION_ENGINE.md) | Arquitetura determinística (proposta)                 |
| [Deploy na Netlify](docs/DEPLOY_NETLIFY.md)     | Publicação, rollback, limitações                      |
| [Testes](docs/TESTING.md)                       | Resultados, como rodar, lacunas                       |
| [Convenções](docs/CONVENTIONS.md)               | Padrões de código                                     |
| [Relatório da auditoria](docs/AUDIT_REPORT.md)  | Achados, correções, pendências, riscos                |
| [Módulo Universos](docs/MODULE_UNIVERSES.md)    | Universos, membros, clubes: modelo, permissões, custo |
| [Relatório da Fase 2](docs/PHASE2_REPORT.md)    | Entrega, testes, pendências suas, próxima fase        |
