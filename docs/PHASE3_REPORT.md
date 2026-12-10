# Relatório da Fase 3 — primeira entrega consolidada (2026-12-10)

O plano mestre tem 16 seções; **esta entrega cobre só a base de domínio testável offline**. O resto
NÃO está pronto e é listado abaixo sem maquiagem.

## Implementado e testado (executado)

| Sistema                                                                                                                            | Onde                                       | Testes                   |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------ |
| Jogadores: atributos, posições, nota por posição, aproveitamento fora de posição, validação                                        | `src/shared/players/`                      | Vitest                   |
| Elencos: limites, números de camisa, capitão, disponibilidade (lesão/suspensão), escalação automática                              | `src/shared/players/squad.ts`              | Vitest                   |
| Motor de partidas determinístico (placar, eventos, estatísticas, notas, craque, relatório, substituições, cartões, lesões, tática) | `src/shared/engine/`                       | 34 testes                |
| Calendário de pontos corridos (turno/returno, mando alternado, grupos em cobrinha)                                                 | `competitions/fixtures.ts`                 | Vitest                   |
| Classificação derivada e idempotente, desempates configuráveis, promoção/rebaixamento, artilharia                                  | `competitions/standings.ts`                | Vitest                   |
| Mata-mata: chaveamento com folgas, jogo único/ida e volta, pênaltis                                                                | `competitions/knockout.ts`                 | Vitest                   |
| Adaptador API-Football server-side (sem rede, chave só por parâmetro, orçamento, cache, erros)                                     | `functions/src/integrations/api-football/` | 5+2 testes `node --test` |

Verificação final executada: `npm run verify` saiu com código 0 — Vitest 150/150 (20 arquivos), functions 48/48,
lint, tsc, prettier, build e orçamento de bundle OK; `npm audit` e E2E de Fase 2 não foram repetidos
porque o código do app não mudou nesta entrega.

## NÃO executado (impedimentos reais)

- Testes de regras do Firestore e integração Firestore/Functions: o emulador não baixa neste ambiente (HTTP 403).
- CI no GitHub, deploy, App Check real, staging/produção: dependem de você (projeto Firebase, repositório, domínio).
- API-Football: nenhuma chamada real (sem chave). Termos consultados; ver `docs/API_FOOTBALL.md`.

## Não iniciado (seções do plano mestre)

Persistência de jogadores/partidas no Firestore e funções, telas (elenco, partida, visualização 2D, tática),
treino, transferências e contratos, finanças, IA dos clubes, multiplayer por turnos e calendário sincronizado,
base/staff/olheiros/departamento médico/torcida/imprensa/patrocínios/histórico, integração do pacote de
design (**fmo-pacote-design-final.zip ainda não recebido**), monitoramento, backup, controle de custos,
beta funcional, E2E de partidas.

## Ressalvas do motor

Calibração não validada com dados reais; `validateMatchInput` e teste estatístico do RNG pendentes (ver `MATCH_ENGINE.md`).

## Pendências suas

1. Enviar o pacote de design da Cláudia.
2. Decidir plano/chave da API-Football e confirmar direitos de publicação dos dados reais (sem autorização, nada é contratado).
3. Criar projeto Firebase (staging) e repositório GitHub para rodar regras e CI.

## Próxima etapa sugerida

Persistência + Cloud Function `matches.play` (usa o motor, grava partida e tabela em transação idempotente),
tela de elenco/escalação, depois treino e finanças.
