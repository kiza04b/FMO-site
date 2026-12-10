# Deploy na Netlify

## O que foi verificado e o que não foi

Fatos da documentação oficial da Netlify (consulta em 2026-12-09):

- Next.js 13.5+ é suportado pelo adaptador (OpenNext), **sem configuração obrigatória**; o adaptador é
  aplicado automaticamente e não se recomenda fixá-lo.
- Cache Components e App Router constam como suportados; a Netlify anunciou Next.js 16 pronto para
  deploy sem configuração.
- A documentação **não menciona `proxy.ts`**. Este projeto **não usa** `proxy.ts`.
- Para publicar um deploy antigo (rollback) a Netlify oferece **Publish deploy**; deploys antigos são
  mantidos por tempo limitado (confirmar o prazo do seu plano).

**Testado localmente (não na Netlify):** `next build` (5 rotas estáticas), `next start` (rotas e
cabeçalhos) e o E2E de 19 verificações em navegador real.

**Não validado: nenhum deploy real foi feito** (não há site Netlify vinculado e a regra era não
publicar sem autorização). O primeiro deploy é o teste de compatibilidade. Confirmar nele:
login/cadastro, redirecionamento de `/dashboard` para `/login` sem sessão e **se os cabeçalhos de
`next.config.ts` (incluindo CSP e HSTS) chegam ao navegador**. Se não chegarem, declarar também em
`netlify.toml` em `[[headers]]`.

## Evidência da Fase 2 (2026-12-10)

`npx netlify-cli build --offline` rodou aqui **sem deploy**: executou `npm run build`, aplicou o
adaptador do Next.js e empacotou a função de servidor (`___netlify-server-handler`) sem erros. Todas
as 9 rotas são estáticas (as telas de universos usam `?id=`/`#token`, sem segmentos dinâmicos).
Isso valida a compatibilidade do build; **não** valida o site publicado (não houve deploy).
A pasta `.netlify/` gerada é ignorada pelo git.

## Arquivos de deploy

- `netlify.toml`: `npm run build` e `NODE_VERSION = "22"`. Sem `publish` nem plugin: o adaptador cuida.
- `.nvmrc` e `engines.node >= 22`.

## Execução no servidor e limitações

- **Hoje as 5 rotas são estáticas.** Não há função da Netlify em uso: o site é arquivos estáticos.
- Quando houver SSR, Route Handlers ou ISR, eles rodam como funções da Netlify, com limites de tempo,
  memória e cota do plano **[não verificados: consultar a documentação do seu plano]**.
- **Lógica de jogo não deve rodar na Netlify.** Fica nas Cloud Functions do Firebase, perto do banco.
- `NEXT_PUBLIC_*` é **embutido no build**: trocar um valor exige novo deploy. Consequência para
  rollback: um deploy antigo carrega os valores que existiam quando foi construído.
- Build exige acesso de rede só aos registros de pacotes (as fontes do Google foram removidas por isso).
- Cotas de build, banda e funções variam por plano **[não verificado]**.

## Variáveis de ambiente

| Variável                             | Obrigatória | Onde                              | Observação               |
| ------------------------------------ | ----------- | --------------------------------- | ------------------------ |
| `NEXT_PUBLIC_FIREBASE_API_KEY`       | Sim         | Netlify (antes do primeiro build) | Pública; não é segredo   |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`   | Sim         | idem                              |                          |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID`    | Sim         | idem                              |                          |
| `NEXT_PUBLIC_FIREBASE_APP_ID`        | Sim         | idem                              |                          |
| `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` | Não         | **Nunca em produção**             | Só desenvolvimento local |

Use **projetos Firebase separados** para desenvolvimento, homologação e produção, e valores
diferentes por contexto de deploy na Netlify (produção × prévia de PR). Segredos de servidor futuros
ficam em variáveis **sem** `NEXT_PUBLIC_` ou no Secret Manager das Cloud Functions.

## Procedimento de publicação

1. `npm run verify` e `npm run test:e2e` passando (local ou em CI).
2. Abrir PR; conferir a **prévia de deploy** apontando para o projeto Firebase de homologação.
3. Se a mudança envolve Firebase, publicar **primeiro** regras e funções compatíveis com a versão
   antiga do site, **depois** o site:
   `npx firebase-tools deploy --only firestore:rules,firestore:indexes` e
   `npx firebase-tools deploy --only functions`.
4. Mesclar na branch principal (a Netlify publica) e conferir: página inicial, cadastro, login,
   redirecionamento do painel e cabeçalhos (`curl -I`).
5. Em Auth > Configurações > Domínios autorizados, o domínio do site precisa estar listado.

## Rollback

| O que voltar        | Como                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Site                | Netlify > Deploys > escolher um deploy anterior bom > **Publish deploy**; isso trava a publicação automática, então corrija na branch e reative a publicação |
| Regras do Firestore | `git revert` do commit e `npx firebase-tools deploy --only firestore:rules`                                                                                  |
| Cloud Functions     | `git revert` e novo deploy das funções (não há "um clique" para voltar versão)                                                                               |
| Dados               | PITR/backup (ver [DATABASE.md](DATABASE.md)); **nunca** como parte de um rollback de código sem decisão                                                      |

Ordem para reverter uma mudança que mexeu em site e backend: voltar o **site** primeiro (rápido),
depois as funções e as regras. Mudanças de esquema devem ser compatíveis para frente e para trás
(campos novos opcionais) para que um rollback do site não quebre.

## Segurança do deploy

- Não coloque chaves privadas nem `service-account*.json` no repositório ou em `NEXT_PUBLIC_*`.
- Deploy real só com autorização explícita; este projeto não fez nenhum.
