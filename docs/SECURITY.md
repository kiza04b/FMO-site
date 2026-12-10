# Segurança

Legenda: **[verificado]** = executei e vi o resultado; **[proposta]** = desenho, não implementado;
**[não confirmado]** = não consegui verificar neste ambiente.

## Modelo de ameaça (resumido)

| Ameaça                                            | Quem                     | Impacto                                   |
| ------------------------------------------------- | ------------------------ | ----------------------------------------- |
| Alterar saldo, elenco, resultado ou transferência | Jogador mal-intencionado | Fraude e perda de integridade do universo |
| Ler dado oculto (potencial, tática do rival)      | Jogador                  | Vantagem injusta                          |
| Várias contas para burlar limites ou trapacear    | Jogador, bots            | Economia e rankings corrompidos           |
| Conluio (A "vende" para B por valor absurdo)      | Dois jogadores           | Transferência de riqueza                  |
| Abuso de funções públicas                         | Bots                     | Custo financeiro ("negação de carteira")  |
| Roubo de credenciais ou segredos no código        | Qualquer um              | Comprometimento do projeto                |
| XSS, clickjacking, open redirect                  | Atacante externo         | Sequestro de sessão                       |
| Dependência vulnerável                            | Cadeia de suprimentos    | Execução de código                        |

## Controles existentes

| Controle                                                                                     | Evidência                                                                                                       |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Regras do Firestore negam tudo                                                               | Teste `repo-hygiene.test.ts` passa [verificado]. **Não executado contra o emulador** [não confirmado]           |
| Nenhum segredo no repositório                                                                | Busca por padrões de chave (`AIza…`, chave privada, `sk_live`, token GitHub): 0 ocorrências [verificado]        |
| `.env*` e `service-account*.json` ignorados pelo git                                         | `git check-ignore` e teste de higiene [verificado]                                                              |
| `.env.example` só tem variáveis públicas e vazias                                            | Teste de higiene [verificado]                                                                                   |
| Dependências sem vulnerabilidades conhecidas                                                 | `npm audit`: 0 na raiz e em `functions/` [verificado em 2026-12-09]                                             |
| Sem sinks de XSS                                                                             | Busca por `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`: nenhum [verificado]                   |
| Open redirect bloqueado                                                                      | Teste unitário e E2E com `?next=//evil.example` [verificado]                                                    |
| Login não revela se o e-mail existe                                                          | Teste unitário da tradução de erros [verificado]                                                                |
| Cabeçalhos: nosniff, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS, CSP parcial | Teste unitário e `curl` no servidor de produção local [verificado]. **Aplicação pela Netlify** [não confirmado] |
| Funções callable exigem login                                                                | `requireAuth` com 3 testes [verificado]                                                                         |
| Limite de instâncias das funções                                                             | `maxInstances: 10` em `functions/src/index.ts` (configuração, não testado sob carga)                            |

### CSP: o que está e o que falta

Hoje a CSP só tem `base-uri`, `object-src`, `form-action` e `frame-ancestors`: bloqueia clickjacking,
`<base>`/`<object>` injetados e envio de formulário para outro domínio. **Não há `script-src`**, porque
o Next injeta scripts inline e uma política com nonce exige renderização dinâmica (`proxy.ts` +
páginas dinâmicas), o que contraria o site estático atual e esbarra no suporte da Netlify a `proxy.ts`,
que a documentação consultada não menciona. Como não há `dangerouslySetInnerHTML` nem conteúdo gerado
por usuário renderizado como HTML, o risco atual é baixo; reavaliar quando houver chat, nomes
livres exibidos ou conteúdo rico.

## Lacunas e riscos (por prioridade)

| #   | Lacuna                                                                                           | Situação (2026-12-10) / ação                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Regras ainda não executadas no emulador aqui** (download do emulador do Firestore é bloqueado) | Testes escritos (`firestore-tests/`, `npm run test:rules`) e ligados ao CI; **rode na sua máquina/CI antes de publicar as regras**    |
| 2   | **App Check**: funções callable são endpoints públicos                                           | Código pronto (`ENFORCE_APP_CHECK`, `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`); **falta o console** e ligar `true` antes do lançamento |
| 3   | **Senha mínima de 6 no servidor**                                                                | App exige 8 no cadastro; o servidor só passa a exigir com a **política de senha do console** (ação sua). Verificação de e-mail: feita |
| 4   | Limite de taxa por usuário                                                                       | Feito (contador transacional por uid/ação/hora). Falta ativar **TTL** nos índices e alertas de orçamento                              |
| 5   | **Sem orçamento/alerta de custo** no Google Cloud                                                | Ação sua; configure antes de abrir ao público                                                                                         |
| 6   | Autorização de universo                                                                          | Feito: papéis em `members`, matriz única, regras e testes de isolamento                                                               |
| 7   | CI                                                                                               | Workflow criado (`.github/workflows/ci.yml`); **nunca executado** (precisa do GitHub)                                                 |
| 8   | Validação de entrada das funções                                                                 | Feita à mão (sem biblioteca), com testes de payloads maliciosos; reavaliar um esquema formal se as entradas crescerem                 |
| 9   | Mensagem de convite não distingue motivo (de propósito) e o token vai em `#`                     | Mantido; confira que ninguém cola o link em canais públicos (o link é uma credencial até expirar)                                     |

## Multiplayer: fraude e abuso [proposta]

- **Servidor autoritativo.** Resultado, saldo, tempo e semente são gerados no servidor. O cliente nunca
  envia placar, valor final nem horário. Relógio: só `serverTimestamp`/hora da função.
- **Escrita só por funções.** O Admin SDK ignora as regras, então **cada função precisa autorizar por
  conta própria**: usar sempre o `uid` de `requireAuth`, nunca um `userId` do corpo da requisição, e
  conferir o papel em `members`.
- **Dado oculto separado** (`playerPrivate`, `clubs/{c}/private`): regras não filtram campos.
- **Idempotência** em toda operação (ver [DATABASE.md](DATABASE.md)): impede duplicar compra, prêmio
  ou evento por duplo clique, retry ou reentrega.
- **Conluio em transferências:** faixa de valor plausível calculada pelo servidor, limite de
  transações por janela e por par de contas, razão imutável para auditoria e tarefa periódica que
  sinaliza anomalias (valor muito acima da faixa, par recorrente, contas novas).
- **Múltiplas contas:** verificação de e-mail, App Check, limite de criação de contas por IP (IP via
  `request.rawRequest` nas funções, com cuidado por causa de proxies), revisão manual de padrões.
- **Bots:** App Check, `maxInstances`, cotas por usuário, alertas de custo. Auth com proteção contra
  enumeração de e-mails **[verificar a configuração do projeto no console]**.
- **Integridade da simulação:** semente gerada no servidor e gravada; a mesma entrada com a mesma
  versão do motor reproduz a mesma partida, o que permite auditar contestações
  ([SIMULATION_ENGINE.md](SIMULATION_ENGINE.md)).
- **Privilégio de administrador:** usar _custom claims_ definidas só pelo Admin SDK, nunca um campo
  gravável pelo cliente.

## Segredos

Hoje não há segredos. Quando houver: funções usam o Secret Manager (`defineSecret`); no app, segredos
de servidor ficam em variáveis da Netlify **sem** o prefixo `NEXT_PUBLIC_`. A configuração web do
Firebase não é segredo (vai para o navegador); a segurança vem de regras, Auth e App Check.

## Checklist antes de abrir ao público

- [ ] Testes de regras no emulador passando (`npm run test:rules`) e CI executado ao menos uma vez
- [ ] App Check ativo e imposto nas funções
- [x] Verificação de e-mail (tela + função + regras)
- [ ] Política de senha de 8+ no console do Firebase (o app já exige no cadastro)
- [ ] TTL ativo em `rateLimits.expiresAt` e `users/*/operations.expiresAt`
- [ ] Orçamento e alertas de custo no Google Cloud
- [ ] Domínios autorizados do Auth conferidos (Netlify e domínio próprio)
- [ ] Backups e PITR ligados e ensaio de restauração feito
- [ ] `npm audit` limpo e rotina de atualização definida
- [ ] Cabeçalhos de segurança conferidos no site publicado
