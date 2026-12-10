# Testes

Resultados abaixo são da execução de **2026-12-10** (Fase 2), neste ambiente de desenvolvimento em nuvem.

## Como rodar

| Comando                  | O que faz                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `npm test`               | Testes unitários e de componentes (Vitest + Testing Library)                          |
| `npm run verify`         | ESLint, `tsc`, Prettier, testes, build de produção e orçamento de bundle              |
| `npm run perf:budget`    | Só o orçamento de bundle (precisa de `npm run build` antes)                           |
| `npm run test:functions` | Sincroniza `src/shared`, compila as Cloud Functions e roda os testes (`node --test`)  |
| `npm run test:rules`     | Regras do Firestore no **emulador** (`firestore-tests/`); exige Java e firebase-tools |
| `npm run test:e2e`       | E2E em navegador real contra o Auth Emulator (`e2e/run.sh`)                           |

O E2E exige Node 22, `python3` com `playwright`, Chrome ou Chromium (use `CHROME_PATH` se não estiver
no padrão) e acesso ao npm (baixa `axe-core` e `firebase-tools` temporariamente, sem tocar no
`package.json`). Usa um projeto `demo-*` com credenciais falsas: **nunca acessa um Firebase real**.

## Resultados

| Suíte                                | Resultado                                                                                                                                             |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vitest (raiz)                        | **84 de 84** testes, 17 arquivos (inclui matriz de permissões, validação, e-mail, senha 8+, regras estruturais)                                       |
| Funções (`node --test`)              | **41 de 41** (domínio: permissões, **isolamento entre universos**, convites, idempotência, cotas, rate limit, exclusão; handler; adaptador; catálogo) |
| ESLint, `tsc`, Prettier              | Sem erros nem avisos                                                                                                                                  |
| `next build`                         | Sucesso; 9 rotas estáticas                                                                                                                            |
| Orçamento de bundle                  | home 177 KB; login/cadastro 215 (era 333); painel 214; universos 360-364; join 220                                                                    |
| E2E (navegador real + Auth Emulator) | **28 de 28** asserções                                                                                                                                |
| `npm audit`                          | 0 vulnerabilidades (raiz e `functions/`)                                                                                                              |
| **Regras no emulador do Firestore**  | **NÃO EXECUTADO** neste ambiente (JAR bloqueado). 13 testes escritos; sintaxe validada (`node --check`)                                               |
| Build local da Netlify               | `netlify build --offline` concluiu (sem deploy)                                                                                                       |

**Controle por mutação:** enfraquecer uma permissão (`invite.create` aceitando treinador) fez os testes
das funções e os de `src/shared` **falharem**; ao restaurar, voltaram a passar.

Controle negativo do orçamento: com o limite da home reduzido artificialmente para 100 KB, o check
**reprovou** (saída 1), então ele não é decorativo.

## O que cada suíte cobre

| Área               | Cobertura                                                                                                                                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação       | Tradução de erros (sem revelar se o e-mail existe), serviço (nome após cadastro, cancelamento de assinatura), guards `RequireAuth`/`GuestOnly`; E2E: cadastro, sessão persistente, logout, senha errada, login              |
| Permissões         | Visitante não vê conteúdo protegido nem durante o carregamento; redireciona com `?next=`; função exige login                                                                                                                |
| Universos          | Papéis e permissões por ação, isolamento (A não lê/altera B), convites (hash, expiração, revogação, esgotamento, vagas), idempotência, cotas, rate limit, exclusão em cascata; e-mail não verificado bloqueado (unit + E2E) |
| Segurança          | `?next=` externo/`//`/`\`/controle bloqueados (unit e E2E); cabeçalhos; `.env.example` sem valores; `.gitignore`; regras negam tudo (lidas como texto)                                                                      |
| Validação de dados | Leitura do ambiente do Firebase (ausentes, vazias, espaços); `sanitizeRedirectPath`                                                                                                                                         |
| Integração         | SDK do Firebase inicializa só com configuração completa e reaproveita o app; E2E contra o **Auth Emulator**                                                                                                                 |
| Acessibilidade     | axe (WCAG 2.0/2.1 A e AA + boas práticas) em 4 telas: 0 violações; sem rolagem horizontal em 375 px                                                                                                                         |
| Build e desempenho | Build de produção e orçamento de JavaScript inicial por rota                                                                                                                                                                |

## O que **não** foi testado, e por quê

| Lacuna                                        | Motivo                                                                                                                                                 | Impacto                                                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Regras do Firestore no emulador**           | O emulador do Firestore exige download de um JAR que este ambiente bloqueia (HTTP 403, reconfirmado em 2026-12-10)                                     | **Crítico antes de publicar as regras**: rode `npm run test:rules`. Cobertas só por análise estrutural (sem `if true`, escrita sempre `false`, negar-tudo no fim, e-mail verificado)                |
| **Fluxos completos de universo no navegador** | Dependem do emulador do Firestore + Functions (indisponível); o E2E cobre verificação de e-mail, bloqueio e telas, não criar/convidar de ponta a ponta | A lógica é testada no domínio (memória); o adaptador do Firestore só tem teste de conversão. **Rode o fluxo no emulador** (veja o guia na entrega)                                                  |
| **Banco de dados e concorrência**             | Ainda não existe camada de dados nem funções de jogo                                                                                                   | Testes planejados em [SCALABILITY.md](SCALABILITY.md)                                                                                                                                               |
| **Carga e custo reais**                       | Sem backend de jogo; exige projeto de homologação e orçamento                                                                                          | Estimativas são contas, não medições                                                                                                                                                                |
| **Deploy real na Netlify**                    | Sem autorização e sem site vinculado                                                                                                                   | Primeiro deploy é o teste                                                                                                                                                                           |
| **Firebase real** (login com projeto real)    | Sem credenciais, e a regra é não inventá-las                                                                                                           | Só o emulador foi exercitado                                                                                                                                                                        |
| **Outros navegadores e dispositivos reais**   | E2E rodou só em Chrome headless (viewport de celular emulado)                                                                                          | Safari/Firefox não verificados                                                                                                                                                                      |
| **Integração contínua**                       | Workflow criado, mas não há GitHub aqui; só o YAML foi validado                                                                                        | Rode uma vez e corrija o que aparecer                                                                                                                                                               |
| **Hidratação em modo dev**                    | Meu E2E em modo dev travou por motivo de ambiente e não foi concluído; o E2E válido rodou no build de produção, sem erros de console inesperados       | Não verificado em dev; o estado inicial do `AuthProvider` vem de variáveis embutidas no build (igual no servidor e no cliente), então o risco é baixo, mas confira o console ao rodar `npm run dev` |

## Falhas encontradas durante a auditoria (para registro)

- **Nome do treinador aparecia como e-mail logo após o cadastro** (bug real). Corrigido; teste
  unitário reproduz o comportamento do SDK e o E2E espera o nome em até 5 s (leva ~90 ms).
- O E2E falhou uma vez por **corrida do próprio teste** (lia o cabeçalho antes do `updateProfile`
  terminar). Corrigido esperando o nome com limite de tempo; 4 execuções seguidas passaram.
- Uma asserção de senha errada falhou uma vez e **não reproduziu** com o seletor restrito ao
  formulário; causa não confirmada.
- O primeiro `e2e/run.sh` deixava processos vivos (defeito do meu script, não do app). Corrigido
  com `setsid` e encerramento por grupo de processos; verificado.

## Fase 3 (executado)

- `src/shared/engine/engine.test.ts` (34), `src/shared/players/players.test.ts`, `src/shared/competitions/competitions.test.ts`: Vitest.
- `functions/src/integrations/api-football/api-football.test.ts`: `node --test`, sem rede.
- NÃO executados aqui: testes de regras do Firestore (emulador bloqueado), integração Firestore/Functions, CI no GitHub, deploy.
