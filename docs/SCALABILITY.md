# Escalabilidade e multiplayer

> **Status: PROPOSTA com estimativas.** Não há backend de jogo ainda, então **nenhum número abaixo é
> medição de desempenho**: são contas sobre premissas explícitas. Este documento não promete
> capacidade ilimitada; ele lista o que precisa ser medido antes de assumir qualquer capacidade.

## Limites verificados (documentação oficial do Firebase, 2026-12-09)

| Item                              | Valor                                              |
| --------------------------------- | -------------------------------------------------- |
| Cota gratuita diária do Firestore | 50.000 leituras, 20.000 escritas, 20.000 exclusões |
| Armazenamento gratuito            | 1 GiB                                              |
| Tamanho máximo de documento       | 1 MiB                                              |
| Entradas de índice por documento  | 40.000                                             |
| Transação                         | 270 s no máximo, 60 s ociosa                       |
| Índices compostos                 | 200 sem faturamento, 1.000 com faturamento         |
| Cloud Functions                   | Exige plano com faturamento (Blaze)                |

**Não confirmado** nas páginas consultadas: escritas sustentadas por documento, escritas máximas por
transação, número de tentativas automáticas de transação, limites de tempo e memória das funções do
Netlify. **Preços por região não foram obtidos** (a página oficial remete à calculadora do Google
Cloud); por isso as estimativas abaixo são em **operações**, e você multiplica pelo preço da região
escolhida.

## Modelo de carga

Premissas ilustrativas (altere conforme o produto): liga de 20 clubes (380 partidas por temporada),
1 rodada de 10 partidas por dia por universo, 4 usuários por universo, 300 leituras por usuário por
dia.

Escritas por partida, **modelo base** (tudo na hora): fixture ×2 (início e fim), eventos ×1, tabela
×2, finanças de clube ×2, razão ×2, estatísticas de jogador ×22, condição física ×22, extras ×3 =
**56**. **Modelo otimizado** (estatísticas e condição agregadas por rodada, ver
[DATABASE.md](DATABASE.md)): **15**.

| Cenário            | Partidas/dia | Escritas/dia (base) | Escritas/dia (otimizado) | Leituras/dia |
| ------------------ | -----------: | ------------------: | -----------------------: | -----------: |
| A: 1 universo solo |           10 |                 560 |                      150 |          300 |
| B: 100 universos   |        1.000 |              56.000 |                   15.000 |      120.000 |
| C: 1.000 universos |       10.000 |             560.000 |                  150.000 |    1.200.000 |

Leituras: o cenário B já passa da cota gratuita (50.000) e o base também passa a de escritas
(20.000). **A otimização de agregar por rodada reduz as escritas em ~73% (56 → 15 por partida)** e é a
alavanca de custo mais importante do desenho. Escritas por temporada por universo: ~21.300 (base) ou
~5.700 (otimizado).

Custo = (leituras × preço de leitura) + (escritas × preço de escrita) + armazenamento + invocações e
tempo de função + tráfego. Os dois primeiros dominam em jogos com muita consulta.

## Fan-out de leitura (o custo escondido)

Listeners em tempo real cobram leitura **por ouvinte** a cada documento alterado. Se 20 usuários
assistem à tabela e uma partida atualiza 2 linhas, são 40 leituras por partida só nessa tela. Regras:

- Listener só em documento pequeno e relevante (ex.: placar de uma partida ao vivo), não em coleções.
- Tabela e calendário por leitura única com cache no cliente; atualizar ao entrar na tela ou ao fim da
  rodada.
- Resumos pré-calculados (`seasonSummaries`) em vez de varrer partidas.
- Paginação com cursor; nada de "listar tudo".

## Concorrência e integridade

| Risco                                    | Defesa                                                                                            |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Duas compras do mesmo jogador            | Transação com leitura de `player.clubId` e `version` da transferência; só uma vence               |
| Duplo clique / retry / reentrega de fila | Idempotência por `operations/{uid}_{requestId}` e IDs determinísticos com `create`                |
| Partida processada duas vezes            | Estado `scheduled → simulating → finished`; só aplica se não for `finished`                       |
| Função cai no meio do processamento      | Trava com validade (`lease`) em `runtime/clock`; outra execução retoma as partidas não terminadas |
| Saldo divergente do razão                | Saldo e lançamento na mesma transação; tarefa de conferência: soma do razão == saldo              |
| Documento quente (contador global)       | Sem contadores globais; um documento por linha de tabela; contadores fragmentados se necessário   |
| Clientes concorrentes editando a tática  | Última escrita vence no rascunho; o servidor congela uma cópia na hora do início da partida       |

## Avanço do tempo e filas [proposta]

1. Um agendador dispara `advanceUniverse(universeId)` por universo (ou uma fila de tarefas com uma
   tarefa por universo).
2. A função toma a **trava** em `runtime/clock` (transação: se `leaseUntil` expirou, grava dono e novo
   prazo e incrementa `epoch`).
3. Processa as partidas vencidas em lotes pequenos; cada partida é idempotente (acima).
4. Libera a trava. Se a função morrer, a trava expira e a próxima execução continua do ponto parado.
5. Universos diferentes rodam em paralelo; `maxInstances` limita o total e protege o custo.
6. Deduplicação nativa de tarefas por nome em fila **[não confirmado]**: não depender dela; a
   idempotência no Firestore é a garantia real.

Multiplayer assíncrono (técnicos enviam planos antes do horário e o servidor simula no horário) evita
latência e confiança no cliente. Tempo real de partida ao vivo não está previsto.

## Testes necessários (nenhum executado ainda: não há backend)

| Teste                                         | Critério de aceite                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| N transferências simultâneas do mesmo jogador | Exatamente 1 conclui, as demais falham de forma limpa; razão e saldos consistentes |
| Replay da mesma operação (mesmo `requestId`)  | 1 efeito, mesmo resultado devolvido                                                |
| Matar a função no meio de uma rodada          | Reexecução termina a rodada sem partidas duplicadas nem faltando                   |
| Carga: M universos avançando juntos           | Sem erro de contenção acima do limite; latência e custo por partida medidos        |
| Medir escritas reais por partida              | Confirma (ou corrige) o modelo de 56 e de 15                                       |
| Medir tamanho real de documentos              | Confirma as estimativas de armazenamento                                           |
| Conferência do razão                          | Divergência zero após todos os testes acima                                        |

Ferramentas sugeridas: emulador (Auth, Firestore e Functions) para correção e contenção; um projeto
Firebase de staging com carga controlada para custo e latência, **com orçamento e alerta antes de
rodar**. O emulador do Firestore exige Java e download que este ambiente bloqueou.

## Estratégia por fase

1. **Fundação (hoje):** estática, sem backend de jogo; custo ≈ zero.
2. **Primeiro módulo de dados:** modelo de [DATABASE.md](DATABASE.md), regras com testes,
   idempotência desde a primeira função.
3. **Simulação:** motor puro e determinístico, estatísticas agregadas por rodada.
4. **Multiplayer:** trava de processamento, antifraude, App Check, cotas por usuário.
5. **Escala:** só depois de medir. Possíveis passos: fragmentar contadores, dividir universos grandes,
   mover processamento pesado para Cloud Run/Tasks, avaliar outro banco para relatórios analíticos.
