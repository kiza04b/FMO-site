# Relatório da auditoria técnica

Data: 2026-12-09. Escopo: fundação existente (Next.js 16, Firebase, Netlify). Nenhum deploy real e
nenhum dado real do Firebase foram tocados.

## 1. Resumo executivo

A fundação é sólida e pequena (cerca de 1.050 linhas de código, 1.540 com testes), sem `any`, sem `eslint-disable`, sem sinks de
XSS, sem segredos e com 0 vulnerabilidades no `npm audit`. A auditoria encontrou **1 bug funcional**,
**1 regressão de desempenho de design**, **2 falhas de acessibilidade e segurança de defesa em
profundidade**, **código morto** e **uma documentação minha que induzia a erro**; todos corrigidos e
cobertos por teste ou guarda. O que **não** pôde ser validado aqui, e que é o maior risco restante, é
o comportamento das **regras do Firestore no emulador** e o **deploy real na Netlify**. Os documentos
de banco de dados, multiplayer, escalabilidade e motor de simulação são **propostas** com premissas
explícitas; os números de custo são estimativas de volume de operações, não medições.

## 2. Problemas encontrados

| #   | Problema                                                                                                                               | Severidade | Evidência                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------- |
| 1   | Após o cadastro, o cabeçalho mostrava o **e-mail** em vez do nome (o Firebase notifica antes do `updateProfile` e não notifica depois) | Média      | E2E em navegador real       |
| 2   | **SDK do Firebase (149 KB gzip) carregado na página inicial**, que não usa autenticação (carga inicial ~329 KB)                        | Média      | Medição dos scripts do HTML |
| 3   | Borda dos campos com contraste **1,48:1** (WCAG 1.4.11 exige 3:1); o axe não detecta                                                   | Média      | Cálculo de contraste        |
| 4   | Função `healthcheck` **anônima**: endpoint público gerando custo sem controle                                                          | Média      | Revisão do código           |
| 5   | Sem CSP (clickjacking e injeção de `<base>`/`<object>`) e sem HSTS                                                                     | Baixa      | `curl -I`                   |
| 6   | **Código morto**: `isProtectedPath`, `isGuestOnlyPath`, `PROTECTED_PREFIXES`, `GUEST_ONLY_PATHS`, `AuthStatus`; 3 exports sem uso      | Baixa      | `knip`                      |
| 7   | Minha documentação dizia para registrar rotas em `PROTECTED_PREFIXES`, que **não protegia nada** (a proteção vem do layout)            | Média      | Leitura do código           |
| 8   | Tailwind 4.3.3 (patch atrasado)                                                                                                        | Baixa      | `npm outdated`              |
| 9   | Sem teste para segurança do repositório, cabeçalhos nem orçamento de bundle                                                            | Baixa      | Revisão                     |
| 10  | E2E existia só como script solto, não reprodutível                                                                                     | Baixa      | —                           |

## 3. Problemas corrigidos

| #   | Correção                                                                                       | Verificação                                                                          |
| --- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1   | `auth-service` avisa os assinantes quando o `updateProfile` termina                            | 2 testes unitários novos; E2E: nome aparece em ~90 ms (4 execuções)                  |
| 2   | `AuthProvider` movido do layout raiz para o grupo `(app)`; páginas públicas ficam sem Firebase | Home 329 → 177 KB gzip; E2E com controle positivo no `/login`; orçamento no `verify` |
| 3   | Token `--border-strong` (3,71:1) nos campos                                                    | Cálculo; axe segue com 0 violações                                                   |
| 4   | `healthcheck` exige login via `requireAuth`                                                    | 3 testes                                                                             |
| 5   | CSP parcial (`base-uri`, `object-src`, `form-action`, `frame-ancestors`) e HSTS                | Teste unitário e `curl -I`                                                           |
| 6   | Código morto removido; 3 exports internalizados                                                | `tsc`, ESLint, testes                                                                |
| 7   | Documentação reescrita; proteção descrita como "layout do grupo de rotas"                      | Revisão                                                                              |
| 8   | Tailwind e `@tailwindcss/turbopack` 4.3.5                                                      | `npm audit`, build, testes                                                           |
| 9   | `repo-hygiene.test`, `security-headers.test`, `scripts/check-bundle-budget.mjs` (no `verify`)  | Controle negativo do orçamento: reprovou como esperado                               |
| 10  | `e2e/` versionado e `npm run test:e2e`                                                         | 19/19, 4 execuções + 1 final, sem processos sobrando                                 |

Decisões de **não** alterar: duplicação entre os formulários de login e cadastro (3,14%, só
boilerplate; abstrair agora seria prematuro); `getFirestoreDb`, `Spinner` e `FirebaseClientConfig`
sem uso hoje (infraestrutura preparada); TypeScript 5.9 (a 7.0 é versão maior, sem evidência de
suporte do Next 16.5).

## 4. Problemas ainda pendentes

| #   | Pendência                                                                                        | Quem / quando                                       |
| --- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| 1   | **Testar regras do Firestore no emulador** (bloqueado aqui)                                      | Você, na sua máquina, **antes de qualquer coleção** |
| 2   | **App Check** nas funções                                                                        | Console do Firebase + código                        |
| 3   | Política de senha mínima 8+ e **verificação de e-mail**                                          | Console + código                                    |
| 4   | **Orçamento e alertas de custo** no Google Cloud                                                 | Você, antes de abrir ao público                     |
| 5   | **Primeiro deploy na Netlify** e conferência dos cabeçalhos no site publicado                    | Você (autoriza) / próxima etapa                     |
| 6   | **CSP com `script-src`** (nonce): exige renderização dinâmica; reavaliar com conteúdo de usuário | Depois, se necessário                               |
| 7   | CI (verify, testes das funções, audit a cada PR)                                                 | Próxima etapa                                       |
| 8   | Migrar o E2E para `@playwright/test` (hoje é script Python)                                      | Quando houver CI                                    |
| 9   | Conferir o console em `npm run dev` (hidratação) e outros navegadores                            | Você, rápido                                        |
| 10  | Remover o override de `@grpc/grpc-js` quando o Firebase atualizar a dependência                  | Rotina de atualização                               |

## 5. Arquivos alterados

**Criados:** `src/app/(app)/layout.tsx`; `src/config/security-headers.ts` (+ teste), `repo-hygiene.test.ts`;
`src/features/auth/services/auth-service.test.ts`; `functions/src/lib/require-auth.ts` (+ teste);
`scripts/check-bundle-budget.mjs`; `e2e/{run.sh,smoke.py,firebase.json}`;
`docs/{DATABASE,SECURITY,SCALABILITY,SIMULATION_ENGINE,TESTING,CONVENTIONS,AUDIT_REPORT}.md`.

**Modificados:** `src/app/layout.tsx` (provedor saiu); `src/app/(auth)` e `(game)` movidos para
`src/app/(app)/`; `src/config/routes.ts` e teste (código morto removido); `src/config/firebase.ts`,
`register-form.tsx`, `auth-service.ts`, `types.ts`; `globals.css` e `input.tsx` (contraste);
`next.config.ts`; `functions/src/index.ts` e `functions/package.json`; `package.json` (scripts,
Tailwind 4.3.5); `README.md`, `docs/ARCHITECTURE.md`, `docs/DEPLOY_NETLIFY.md` (reescritos).

## 6. Testes executados e resultados

Executados em 2026-12-09; detalhes e lacunas em [TESTING.md](TESTING.md).

| Suíte                   | Resultado                                               |
| ----------------------- | ------------------------------------------------------- |
| Vitest                  | 39/39 (10 arquivos)                                     |
| Funções                 | 3/3                                                     |
| ESLint, `tsc`, Prettier | Limpos                                                  |
| Build de produção       | Sucesso (5 rotas estáticas)                             |
| Orçamento de bundle     | home 177 KB (≤200), demais ≤333 KB (≤380)               |
| E2E (Chrome headless)   | 19/19; repetido 5 vezes                                 |
| axe (WCAG A/AA)         | 0 violações em `/`, `/login`, `/register`, `/dashboard` |
| `npm audit`             | 0 (raiz e `functions/`)                                 |

**Não executados:** regras e banco no emulador do Firestore, concorrência, carga, deploy na Netlify,
Firebase real, outros navegadores, CI.

## 7. Riscos técnicos restantes

1. **Regras do Firestore sem teste em emulador.** Hoje negam tudo (risco baixo); coleção nova sem
   teste de regras é o maior risco do projeto.
2. **Funções públicas sem App Check** e **sem limite de taxa**: custo e abuso.
3. **Autenticação só no cliente:** serve enquanto os dados ficam atrás de regras e funções; mudar
   exige cookie de sessão e CSRF.
4. **Netlify + Next 16 + `proxy.ts`/cabeçalhos não validados** em produção.
5. **Modelo de dados e custos são propostas**; premissas de escrita por partida (56 vs 15) e de
   escritas sustentadas por documento **precisam ser medidas**.
6. **Dependência da cadeia Firebase:** override de gRPC fora da faixa declarada pelo Firebase.
7. **Dados reais de futebol** dependem de fonte e licença suas.
8. **Sem CI:** nada impede um commit que quebre as verificações.

## 8. Custos e limitações previstos

- **Hoje:** custo ≈ zero (site estático; sem leitura/escrita no Firestore). Cloud Functions exige
  plano com faturamento.
- **Cota gratuita do Firestore:** 50.000 leituras, 20.000 escritas e 20.000 exclusões por dia; 1 GiB.
- **Volume estimado** (premissas em [SCALABILITY.md](SCALABILITY.md)): 100 universos de 20 clubes,
  1 rodada/dia, 4 usuários: ~56.000 escritas/dia no modelo "tudo na hora" e ~15.000 no modelo
  otimizado (agregar por rodada), mais ~120.000 leituras/dia. A diferença entre os dois modelos é
  a principal alavanca de custo.
- **Preços por região não foram obtidos** (a página remete à calculadora do Google Cloud): multiplique
  as operações pelo preço da região escolhida. Não há valor em dinheiro neste relatório de propósito.
- **Não confirmados:** escritas sustentadas por documento, escritas por transação, limites das
  funções da Netlify, retenção de PITR/backups, cotas de plano da Netlify.

## 9. Próxima etapa recomendada

1. **Você:** criar o projeto Firebase de **homologação**, preencher `.env.local`, rodar
   `npm run dev` e `npm run test:e2e` na sua máquina; configurar orçamento e alertas de custo.
2. **Primeiro módulo com dados (menor possível):** `universes` + `members` + `clubs`, com
   **regras escritas junto de testes no emulador do Firestore** (rodando na sua máquina ou em CI),
   idempotência e `requireAuth` desde a primeira função. Sem simulação ainda.
3. **CI** com `verify`, testes das funções, `npm audit` e testes de regras.
4. Só então: motor de simulação (puro, com golden tests) e, depois, multiplayer.
5. Fazer o **primeiro deploy na Netlify** para validar compatibilidade e cabeçalhos (com sua
   autorização).
