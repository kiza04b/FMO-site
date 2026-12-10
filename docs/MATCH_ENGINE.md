# Motor de partidas (Fase 3)

Código: `src/shared/engine/`. Módulo puro (sem rede, sem Firebase, sem relógio): roda igual no
navegador e nas Cloud Functions.

## Princípio central

O placar, os eventos e as estatísticas vêm do **mesmo** log de eventos (`MatchRecord.events`).
`derive.ts` calcula placar, estatísticas de times e jogadores, notas, craque do jogo, linha do
tempo e relatório **a partir do log**; nada é sorteado separadamente. Os testes verificam essa
consistência (placar = gols no log, chutes = eventos de chute, etc.).

## Determinismo

`simulateMatch(input)` com a mesma entrada (incluindo `seed`) devolve exatamente o mesmo resultado.
PRNG sfc32 com sementes de texto e sub-fluxos (`jogada`, `falta`, `lesão`, `árbitro`), só aritmética
inteira. `ENGINE_VERSION` e `RULESET_VERSION` ficam no registro para reproduzir partidas antigas.

## O que o resultado considera

Atributos e posição (`overallAt`, `positionFit`), qualidade do elenco, condição física, moral,
entrosamento, mando de campo, formação, mentalidade, estilo (posse/equilibrado/contra-ataque/direto),
pressão, linha defensiva, tempo, largura, batedor de bolas paradas, funções individuais, substituições
(planejadas, automáticas e forçadas por lesão), cartões (expulsão deixa o time com menos jogadores),
pênaltis e escanteios.

## Calibração (LEIA)

Medida em 1.500 jogos entre times iguais: ≈2,7 gols, ≈31 chutes, ≈3,4 amarelos, ≈0,22 vermelhos,
≈23 faltas, ≈7 escanteios por jogo. São **ordens de grandeza do modelo**, ajustadas por mim; **não foram
validadas contra dados reais**. O efeito do mando (≈ +0,2 gol de saldo) é menor que o observado no futebol
real. Ajustar exige dados reais e é uma tarefa futura.

## Limites conhecidos

- Sem rastreio 2D completo (os eventos têm `x`,`y` apenas para chutes/ocorrências) nem interface.
- Sem validação formal de entrada (`validateMatchInput` pendente): quem chamar deve garantir 11 titulares
  únicos, formação válida e níveis 0–100.
- Nenhuma persistência: a partida ainda não é gravada no Firestore nem atualiza a tabela sozinha
  (a tabela é derivada por `competitions/standings.ts` a partir de resultados).
- Testes estatísticos de RNG entre prefixos de semente ainda não escritos (variação observada, não provada defeito).
