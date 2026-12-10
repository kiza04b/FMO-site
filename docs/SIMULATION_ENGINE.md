# Motor de simulação de partidas

> **Status: PROPOSTA de arquitetura.** Nenhum código do motor existe. Os trechos de TypeScript são
> ilustrações de contrato, não implementação. Faixas estatísticas "realistas" (gols por jogo, cartões,
> etc.) **precisam vir de dados reais que você fornecer**; não inventei nenhuma.

## Requisitos que moldam o desenho

1. **Determinístico:** mesma entrada + mesma semente + mesma versão do motor = mesma partida, bit a bit.
2. **Estatísticas vêm da mesma simulação:** não existe número gerado "ao lado". Estatística é uma
   função do registro de eventos.
3. **Servidor autoritativo:** o resultado oficial só é calculado em Cloud Function.
4. **Auditável e reproduzível:** disputa de resultado se resolve repetindo a simulação.

## Estrutura

```
Entrada (snapshot imutável)  ──►  simulateMatch(input, rng)  ──►  Registro de eventos
                                                                  │
                                      derivações puras (reducers) ─┴─►  placar, estatísticas,
                                                                        notas, condição, moral
```

Módulo **puro**: sem I/O, sem `Date.now()`, sem `Math.random()`, sem acesso ao Firestore. Vive em um
pacote compartilhado (`packages/engine`, via npm workspaces) usado pelas Functions. A classificação
**não** fica no motor: um módulo de competição aplica o resultado à tabela
(`applyResult(tabela, resultado)`), de forma idempotente por `fixtureId`.

## Determinismo na prática

- **PRNG com semente:** gerador pequeno e rápido (por exemplo `sfc32` ou `xoshiro128**`), **não**
  criptográfico. A semente é calculada no servidor: `hash(universeId, fixtureId, rulesetVersion)`.
- **Fluxos de aleatoriedade independentes** (sub-sementes por assunto: jogadas, lesões, árbitro,
  progressão). Assim, adicionar um sorteio de lesão não altera a sequência das jogadas, e as partidas
  antigas continuam reproduzíveis.
- **Aritmética reprodutível:** usar apenas `+ − × ÷` e `sqrt` (exatos pelo IEEE 754) ou tabelas.
  Evitar `Math.exp/log/pow/sin`, cujos resultados podem variar entre versões do motor JavaScript.
  Probabilidades em inteiros (por exemplo, base 10.000) ou ponto fixo.
- **Ordem estável:** nada que dependa da ordem de iteração de objetos ou de `Set`/`Map` não
  determinísticos; ordenar por ID antes de sortear.
- **Versão gravada:** `engineVersion` (semver) e `rulesetVersion` em cada partida. Partida terminada
  **nunca** é re-simulada com outra versão: guardam-se os eventos.

## Entrada (snapshot no momento do início)

```ts
type MatchInput = {
  fixtureId: string;
  seed: string;
  engineVersion: string;
  rulesetVersion: string;
  home: TeamInput;
  away: TeamInput;
  referee: { strictness: number; consistency: number; advantage: number };
  venue: { homeAdvantage: number };
};
type TeamInput = {
  clubId: string;
  lineup: PlayerInput[]; // 11 titulares + banco
  tactics: Tactics; // mentalidade, largura, pressão, ritmo, linha defensiva
  plan: ConditionalPlan[]; // "se perdendo aos 60', mudar para X" (técnico humano)
};
type PlayerInput = {
  id: string;
  position: string;
  technical: Record<string, number>; // atributos técnicos
  mental: Record<string, number>;
  physical: Record<string, number>;
  condition: { fitness: number; sharpness: number };
  morale: number;
  injuryProneness: number;
};
```

Técnicos humanos enviam o **plano antes** do início (incluindo gatilhos condicionais). O servidor
congela uma cópia na hora do jogo. Técnico de IA usa regras determinísticas. Isso elimina latência e
confiança no cliente.

## Modelo de partida

Passos discretos (por exemplo, 1 minuto de jogo, mais acréscimos). Em cada passo o estado
(posse, zona do campo, jogadores envolvidos) avança por uma máquina de estados cujas probabilidades
vêm de atributos, tática, condição e moral. Cada decisão relevante vira um **evento**:

```ts
type MatchEvent =
  | {
      minute: number;
      type: 'shot';
      playerId: string;
      outcome: 'goal' | 'saved' | 'missed' | 'blocked';
    }
  | { minute: number; type: 'foul'; playerId: string; victimId: string }
  | { minute: number; type: 'card'; playerId: string; color: 'yellow' | 'red' }
  | { minute: number; type: 'injury'; playerId: string; severity: number }
  | { minute: number; type: 'substitution'; outId: string; inId: string };
// ...demais tipos (passe-chave, escanteio, impedimento, pênalti etc.)
```

| Fator           | Como entra                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------- |
| Atributos       | Definem probabilidade de cada tipo de jogada                                                       |
| Táticas         | Alteram a distribuição de posse, zonas, pressão e risco                                            |
| Condição física | `fitness` cai a cada passo conforme esforço e ritmo; desempenho = função em tabela por faixas      |
| Moral           | Efeito pequeno e limitado no desempenho; atualizada **depois**, com fluxo de aleatoriedade próprio |
| Lesões          | Risco por passo = base × propensão × fadiga × eventos de contato; fluxo isolado                    |
| Arbitragem      | Rigor e consistência alteram a chance de falta virar cartão; cada decisão é um evento registrado   |

## Estatísticas: uma única fonte

```ts
const stats = deriveStats(events); // posse, chutes, chutes no alvo, faltas, cartões, escanteios...
const score = deriveScore(events); // contagem de eventos 'goal'
const ratings = deriveRatings(events, input); // notas por jogador
```

Não existe `generateStats()` independente. Invariantes que os testes devem checar em toda partida
simulada:

- placar == número de eventos `shot` com resultado `goal` por time;
- chutes == gols + defendidos + para fora + bloqueados;
- cartões e faltas coerentes (todo cartão tem uma falta ou ação associada);
- substituições respeitam o limite do regulamento; ninguém joga após cartão vermelho.

## Resultado

```ts
type MatchResult = {
  fixtureId: string; engineVersion: string; inputsHash: string;
  events: MatchEvent[];
  score: { home: number; away: number };       // derivado
  stats: TeamStats;                            // derivado
  conditionDeltas: ...; moraleDeltas: ...; injuries: ...; // derivados / fluxo próprio
};
```

Persistência: ver [DATABASE.md](DATABASE.md) (um documento de eventos por partida, aplicação do
resultado em transação, estatísticas por jogador em etapa idempotente separada).

## Testes e calibração (a construir junto com o motor)

| Teste                      | O que garante                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Determinismo               | Duas execuções com a mesma entrada produzem eventos idênticos (comparar hash)                                   |
| "Golden" tests             | Entradas fixas + semente → hash esperado. Qualquer mudança exige subir `engineVersion` e atualizar de propósito |
| Independência dos fluxos   | Mudar o fluxo de lesões não muda as jogadas                                                                     |
| Invariantes (propriedades) | As regras da seção anterior valem em milhares de partidas aleatórias                                            |
| Monte Carlo de calibração  | Distribuição de gols, cartões e lesões dentro das faixas definidas **por você**, com dados reais                |
| Desempenho                 | Tempo por partida e memória medidos; orçamento definido a partir da medição                                     |

## Riscos

- Tornar o motor complexo cedo demais. Começar pequeno (poucos tipos de evento), com as invariantes e
  os golden tests desde o primeiro dia.
- Deriva silenciosa: sem `engineVersion` e golden tests, uma alteração "inocente" muda resultados
  antigos. Por isso eventos finais são guardados.
- Realismo: sem dados reais de referência, "parece certo" é opinião. Defina as faixas de calibração
  antes de ajustar os pesos.
