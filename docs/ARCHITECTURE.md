# Arquitetura

> Estado: fundação técnica auditada em 2026-12-09. Os sistemas do jogo ainda não existem; os
> documentos de banco de dados, escalabilidade e motor de simulação são **propostas** e dizem isso
> no topo.

## Índice dos documentos

| Documento                                    | Assunto                                                              |
| -------------------------------------------- | -------------------------------------------------------------------- |
| [DATABASE.md](DATABASE.md)                   | Modelo de dados do Firestore, índices, transações, backup (proposta) |
| [SECURITY.md](SECURITY.md)                   | Controles existentes, lacunas, anti-fraude do multiplayer            |
| [SCALABILITY.md](SCALABILITY.md)             | Concorrência, filas, limites, custos e testes necessários            |
| [SIMULATION_ENGINE.md](SIMULATION_ENGINE.md) | Arquitetura do motor de partidas determinístico (proposta)           |
| [DEPLOY_NETLIFY.md](DEPLOY_NETLIFY.md)       | Publicação, rollback, limitações                                     |
| [TESTING.md](TESTING.md)                     | O que é testado, como rodar, o que ainda não é possível testar       |
| [CONVENTIONS.md](CONVENTIONS.md)             | Convenções de código                                                 |
| [AUDIT_REPORT.md](AUDIT_REPORT.md)           | Relatório da auditoria                                               |

## Princípios

1. **Organização por funcionalidade.** Cada sistema do jogo vive em `src/features/<nome>/`.
2. **Dependências em um só sentido** (verificado por busca nos imports: nenhuma camada inferior
   importa de uma superior e nenhuma feature importa de outra).
3. **A UI não conhece o SDK do Firebase.** Só `lib/firebase` e os `services/` importam `firebase/*`.
4. **Segurança nos dados, não na tela.** Esconder uma rota no navegador é conforto de uso. A proteção
   real é `firestore.rules` e Cloud Functions que revalidam tudo.
5. **O servidor é a autoridade.** O cliente nunca decide resultado, saldo, transferência ou tempo.

## Estrutura de pastas

```
.
├── docs/                      Documentação
├── e2e/                       Teste E2E de fumaça (navegador + Auth Emulator)
├── functions/                 Cloud Functions (pacote separado, build e testes próprios)
│   └── src/{index.ts, lib/require-auth.ts}
├── scripts/                   Utilitários de build (orçamento de bundle)
├── src/
│   ├── app/                   Rotas (App Router); só composição de telas
│   │   ├── (public)/          Páginas públicas. NÃO carregam o SDK do Firebase.
│   │   └── (app)/             Tudo que depende de sessão; o AuthProvider mora aqui
│   │       ├── (auth)/        Login e cadastro (GuestOnly)
│   │       └── (game)/        Área autenticada do jogo (RequireAuth)
│   ├── components/{ui,layout} Componentes genéricos reutilizáveis
│   ├── features/auth/         components, hooks, providers, services, types
│   ├── config/                routes, site, firebase (env), security-headers
│   └── lib/{firebase,utils}   SDK web do Firebase (inicialização preguiçosa) e utilitários
├── firebase.json              Config do Firebase CLI e emuladores
├── firestore.rules            Regras (hoje: negar tudo)
└── netlify.toml
```

### Regra de dependência

```
app  →  features  →  components  →  lib / config
```

- `app/` apenas monta telas.
- `features/<a>` não importa de `features/<b>`. Código compartilhado sobe para `components/`, `lib/`
  ou `config/`.
- `components/ui` não conhece regras de negócio.

## Rotas e proteção

`src/config/routes.ts` guarda os caminhos (`ROUTES`) e `sanitizeRedirectPath`. **A proteção não é por
lista de caminhos; vem do layout do grupo de rotas:**

| Grupo          | Layout aplica | Comportamento                                        |
| -------------- | ------------- | ---------------------------------------------------- |
| `(public)`     | —             | Livre; sem Firebase no JavaScript inicial            |
| `(app)/(auth)` | `GuestOnly`   | Autenticados vão ao painel (ou ao `?next=` validado) |
| `(app)/(game)` | `RequireAuth` | Visitantes vão para `/login?next=<rota>`             |

Para proteger uma tela nova, coloque-a em `(app)/(game)`. O `AuthProvider` fica em `(app)` e não no
layout raiz porque o SDK do Firebase Auth pesa ~149 KB gzip e a página inicial não precisa dele
(medido: carga inicial da home de ~329 KB para ~177 KB gzip). Navegar entre `(auth)` e `(game)` não
desmonta o provedor, então a sessão é preservada.

Observação: `Link` pré-carrega a rota de destino (`/login`) depois da hidratação, então o chunk do
Firebase pode ser baixado em segundo plano a partir da home. É o comportamento padrão do Next
(login abre instantâneo). O que o orçamento mede é o HTML inicial.

## Autenticação

1. `AuthProvider` assina `onAuthStateChanged` e expõe `loading | authenticated | unauthenticated |
unconfigured`.
2. `useAuth()` lê esse estado.
3. `RequireAuth` e `GuestOnly` são a **única** fonte de redirecionamento; os formulários só chamam o
   serviço. Isso evita corridas entre dois redirecionamentos.
4. `getAuthErrorMessage` traduz erros do Firebase; usuário inexistente e senha errada geram a mesma
   mensagem (não revela quais e-mails têm conta).
5. `?next=` passa por `sanitizeRedirectPath` (bloqueia open redirect).
6. **Nome do treinador no cadastro:** o Firebase notifica a criação da conta antes de `updateProfile`
   gravar o nome e não notifica de novo. `auth-service` avisa os assinantes ao concluir o
   `updateProfile`. Efeito observado: o e-mail aparece por ~90 ms e depois o nome.

Sem variáveis do Firebase, o estado é `unconfigured` e as telas mostram um aviso. O SDK só é
inicializado quando usado, então build e testes funcionam sem credenciais.

### Limitação conhecida (decisão consciente)

A autenticação é somente no cliente: não há cookie de sessão nem `proxy.ts`. O servidor não sabe quem
é o usuário; as páginas protegidas são casca estática que libera o conteúdo quando o Firebase confirma
a sessão. É suficiente enquanto os dados reais ficam atrás de regras e funções. Se surgir renderização
personalizada no servidor ou verificação em Route Handlers, será preciso cookie de sessão do Firebase
(Admin SDK), o que traz `firebase-admin` e um segredo de servidor para o app, e também CSRF (hoje o
Firebase usa token no cabeçalho, não cookie).

## Firebase

- **Cliente** (`lib/firebase/client.ts`): `getFirebaseApp`, `getFirebaseAuth`, `getFirestoreDb`;
  singleton, inicialização preguiçosa, Emulator Suite opcional. `getFirestoreDb` ainda não é usado:
  está pronto para a primeira feature com dados.
- **Ambiente** (`config/firebase.ts`): leitura literal (exigência do Next para embutir
  `NEXT_PUBLIC_*`) e validação que informa exatamente o que falta.
- **Firestore:** `firestore.rules` nega tudo. Ver [DATABASE.md](DATABASE.md).
- **Functions:** pacote isolado; toda função callable começa com `requireAuth`.

## Cache Components (Next.js 16)

`cacheComponents: true` está ativo. Ler dados de requisição fora de `<Suspense>` quebra o build; por
isso `GuestOnly` (usa `useSearchParams`) fica dentro de `<Suspense>` em `(auth)/layout.tsx`. A
referência para esta versão é `node_modules/next/dist/docs/` (o `AGENTS.md` gerado pelo Next lembra
disso).

## Decisões e justificativas

| Decisão                                                 | Motivo                                                                                                                                             |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fontes do sistema, sem Google Fonts                     | O template baixava a fonte Geist no build e falhava sem acesso à rede do Google; a pilha do sistema não tem custo de rede nem CLS.                 |
| `overrides` de `@grpc/grpc-js` para `^1.14.7`           | O Firebase 13.4.0 fixa `~1.9`, com vulnerabilidades altas no `npm audit`. Remova o override quando o Firebase atualizar. Hoje: 0 vulnerabilidades. |
| `@types/node` 22                                        | O template trazia 20, que conflita com o Vitest; o runtime alvo é Node 22.                                                                         |
| TypeScript 5.9 (não 7)                                  | A 7.0 é uma versão maior; não há evidência de suporte do Next 16.5 a ela. Atualizar só com teste.                                                  |
| `AuthProvider` em `(app)`, não no layout raiz           | Tira ~149 KB gzip da carga inicial de páginas públicas.                                                                                            |
| Sem `firebase-admin` na raiz                            | Não é necessário agora; fica em `functions/`.                                                                                                      |
| Formulários de login e cadastro não compartilham código | 3,14% de duplicação (só boilerplate). Abstrair agora deixaria os formulários mais rígidos sem ganho real.                                          |
| Sem biblioteca de componentes, estado ou formulários    | Não pedido; evita dependência desnecessária.                                                                                                       |
| Sem CSP de `script-src`                                 | Exige nonce e renderização dinâmica, o que conflita com o site estático e com o suporte não validado da Netlify. Ver [SECURITY.md](SECURITY.md).   |

## Como criar um módulo novo (ex.: `club`)

1. Crie `src/features/club/{components,hooks,services,types.ts}`.
2. Acesso ao Firestore **somente** em `services/` (via `getFirestoreDb()`).
3. Telas em `src/app/(app)/(game)/...` (herdam `RequireAuth`).
4. Escreva as regras em `firestore.rules` e os índices em `firestore.indexes.json`, **com testes**.
5. Lógica em que o cliente não pode ser confiável (simulação, saldo, transferência) vai para uma Cloud
   Function (`requireAuth` + validação + idempotência).
6. Testes ao lado do código e `npm run verify`.

## Atualização da Fase 2: módulo de universos

Primeiro módulo de dados ponta a ponta: veja [MODULE_UNIVERSES.md](MODULE_UNIVERSES.md). Padrão a
repetir nos próximos módulos: **domínio puro com porta de armazenamento** (`functions/src/domain`),
adaptador fino do Firestore (`functions/src/infra`), **uma função callable por módulo** com lista
fechada de ações, código compartilhado em `src/shared` (copiado para as functions no build) e SDKs
pesados (Firestore, Functions, App Check) em módulos separados de `lib/firebase/` para não entrarem
no bundle das telas que não os usam.
