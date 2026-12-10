# Relatório técnico da Fase 2

Data: 2026-12-10. Escopo: pendências técnicas + primeiro módulo completo (universos, membros, clubes).

## 1. Resumo

Entregue e verificado aqui: módulo de universos ponta a ponta (função de servidor, regras, telas),
verificação de e-mail, senha de 8+ no cadastro, limite de uso e proteção contra abuso, App Check
**preparado** (desligado por padrão), CI **escrito**, Netlify validado por build local, documentação.

**Não foi possível executar neste ambiente** (e por isso não declaro como comprovado):

1. **Testes das regras do Firestore no emulador**: o download do emulador (`storage.googleapis.com`)
   é bloqueado (HTTP 403, reconfirmado hoje). Os 13 testes existem e têm sintaxe válida, mas **nunca
   rodaram**.
2. **Fluxos de universo contra Firestore + Functions reais ou emulados**: a lógica foi testada com
   um armazenamento em memória que imita as regras de transação; o adaptador real do Firestore só
   tem teste da conversão de datas.
3. **CI no GitHub** (só YAML validado) e **deploy** (não autorizado, não feito).

## 2. Funcionalidades realmente concluídas

| Funcionalidade                                                                           | Prova                                                              |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Criar universo (privado/compartilhado) com clubes do catálogo e clube do criador         | 41 testes de domínio                                               |
| Editar, arquivar/reativar, excluir (cascata, confirmação por nome)                       | testes de domínio                                                  |
| Convites com hash, validade, usos, revogação, limite de vagas, erro uniforme             | testes de domínio                                                  |
| Entrar, sair, remover, mudar papel, transferir propriedade                               | testes de domínio                                                  |
| Clubes: assumir, atribuir, liberar, 1↔1 treinador/clube                                  | testes de domínio                                                  |
| Isolamento entre universos (leitura/escrita/convite/papel)                               | testes de domínio                                                  |
| Idempotência (`requestId`), cotas, rate limit por hora                                   | testes de domínio                                                  |
| E-mail verificado: envio no cadastro, reenvio com espera, tela de bloqueio, função exige | testes unitários + **E2E real (Auth Emulator)** + teste do handler |
| Senha ≥ 8 no cadastro                                                                    | testes unitários + E2E                                             |
| Telas: lista, criar, detalhe (config, clubes, membros, convites, zona de risco), entrar  | build + axe (0 violações) + testes de componentes                  |
| Redução do bundle de login/cadastro de 333 → 215 KB (Firestore fora)                     | `perf:budget`                                                      |
| Importador de catálogo (simula por padrão) + catálogo de exemplo rotulado                | testes de validação; simulação executada                           |
| `netlify build --offline` conclui                                                        | executado, sem deploy                                              |

## 3. Decisões e justificativas

- **Uma função callable (`universes`)** em vez de ~14: menos cold starts e uma única superfície para
  App Check, rate limit e autenticação.
- **Domínio puro + armazenamento em memória** para testar sem emulador (bloqueado). Custo assumido:
  divergências sutis entre o fake e o Firestore real só aparecem no emulador.
- **Escrita só por funções**: o cliente não consegue forjar papéis, contadores ou vagas.
- **Sem dependência de esquema (zod)** e **uma dependência nova**: `@firebase/rules-unit-testing`
  (dev, versão 6.0.0 pois a 5.x exige Firebase 12), indispensável para testar regras.
- **Rotas estáticas com `?id=` e `#token`** (compatíveis com Netlify; token fora de logs).
- **Dados**: catálogo de exemplo com nomes **obviamente fictícios** ("Clube de Exemplo 01") e
  rotulado "Dados de exemplo" na tela; clubes reais exigem fonte licenciada (pendência sua).

## 4. Testes executados e resultados

Ver [TESTING.md](TESTING.md). Resumo da execução final de `npm run verify` (saída 0):
Vitest 84/84; funções 41/41; lint, `tsc` e Prettier limpos; build com 9 rotas; orçamento OK;
`npm audit` 0 vulnerabilidades; E2E 28/28; mutação de permissão detectada pelos testes.

## 5. Pendências que dependem de você

1. **Rodar `npm run test:rules`** na sua máquina (Java 21 + internet) ou no CI. Se algo falhar, é
   defeito de regra a corrigir antes de publicar.
2. Criar um projeto Firebase de **homologação**; habilitar Auth e-mail/senha; **plano Blaze** para
   publicar functions (**billing: não ativei nada**; precisa da sua autorização).
3. Publicar regras/índices (`firestore:rules,firestore:indexes`) e ativar **TTL** (`rateLimits`,
   `operations`, campo `expiresAt`).
4. **App Check**: criar chave reCAPTCHA Enterprise, definir `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY`
   e só então `ENFORCE_APP_CHECK=true`. Obrigatório antes de abrir ao público.
5. **Política de senha** (8+) no console do Firebase para valer também no servidor.
6. Alertas de orçamento no Google Cloud.
7. Catálogo de clubes real: fornecer fonte/licença; importar com `--apply` (hoje só exemplo).
8. Enviar o projeto ao GitHub e rodar o CI uma vez; domínio do Auth (Netlify) em "domínios autorizados".
9. Autorizar o primeiro deploy na Netlify (não foi feito).

## 6. Como rodar e validar

```bash
npm ci && npm --prefix functions ci
npm run verify                 # lint, tipos, formato, testes, functions, build, orçamento
npm run test:e2e               # precisa de python3+playwright e Chrome (CHROME_PATH)
npm run test:rules             # precisa de Java; AINDA NÃO EXECUTADO por mim
```

Teste manual completo (emuladores): `npx firebase-tools emulators:start` (auth, functions,
firestore), `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true npm run dev`, importar o catálogo de exemplo com
`FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node functions/lib/cli/import-catalog.js --file
functions/data/catalog.sample.json --project demo-fmo --apply`, e criar duas contas para testar o
convite (no emulador de Auth o link de verificação aparece em `/emulator/v1/projects/<id>/oobCodes`).

## 7. Riscos conhecidos

- Regras não executadas (item 1 acima) e adaptador do Firestore sem teste de integração.
- Limites das cotas (5 universos, 20 convites etc.) são pontos de partida, não medidos.
- Sem listeners em tempo real: a tela só atualiza após uma ação do próprio usuário.
- Exclusão em uma transação (≤ ≈ 205 escritas): o limite de escritas por transação **não foi
  confirmado** na documentação; os tetos de cota mantêm abaixo de 500, o limite clássico.
- Sem recuperação de conta/e-mail alterado além do padrão do Firebase.

## 8. Próxima fase recomendada

Antes: executar os itens 1–4 das pendências (regras no emulador, projeto de homologação, App
Check). Depois, **Elencos e jogadores**: fonte/licença de dados reais, modelo `players` embaixo de
`universes/{u}/clubs/{c}`, importação em lote do catálogo, e a primeira tela de elenco (somente
leitura); em seguida competições/calendário. O motor de simulação (SIMULATION_ENGINE.md) só depois
de existir estado de elenco para simular.
