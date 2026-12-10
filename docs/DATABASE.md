# Banco de dados (Cloud Firestore)

> **Status (2026-12-10):** a parte de **universos, membros e clubes está IMPLEMENTADA** com estrutura
> definitiva, regras e testes: veja [MODULE_UNIVERSES.md](MODULE_UNIVERSES.md). O restante deste
> documento (jogadores, competições, partidas, finanças...) continua sendo **PROPOSTA**. Limites e cotas citados vêm da documentação oficial do Firebase consultada em
> 2026-12-09; o que não consegui confirmar está marcado como **[não confirmado]**.
>
> **Dados reais de futebol:** o banco de clubes e jogadores (nomes, atributos) precisa vir de uma
> fonte e licença que você escolher. Este projeto não inventa dados nem os apresenta como reais.

## Princípios

1. **Estado do jogo só é escrito por Cloud Functions** (Admin SDK). O cliente lê (por regras) e escreve
   apenas o mínimo validado (perfil, rascunho de tática).
2. **Tudo do jogo mora em `universes/{universeId}`.** Isso isola dados, simplifica regras por
   membro, custo, backup e exclusão. Jogo solo é um universo com 1 membro: um único modelo.
3. **Dado oculto em documento separado.** As regras do Firestore valem por documento, não por campo:
   potencial oculto de jogador e tática do adversário não podem ficar no mesmo documento do que é
   público.
4. **Fonte única.** Sem arrays de IDs duplicando relações. O elenco de um clube é a consulta
   `players where clubId == X`, não uma lista guardada no clube (listas guardadas divergem).
5. **Dinheiro em livro-razão append-only**, com saldo atualizado na mesma transação.
6. **Documentos pequenos e estáveis.** Eventos de uma partida ficam em **um** documento, não em um
   por evento.
7. **`schemaVersion` em todo documento**, para migrações graduais.

## Estrutura

| Caminho                                             | Conteúdo                                                                 | Escrita   | Leitura           |
| --------------------------------------------------- | ------------------------------------------------------------------------ | --------- | ----------------- |
| `users/{uid}`                                       | Perfil (nome, preferências). **Sem papéis.**                             | cliente\* | próprio usuário   |
| `users/{uid}/memberships/{universeId}`              | Índice "meus universos" (evita consulta de grupo de coleções)            | servidor  | próprio usuário   |
| `universes/{u}`                                     | Nome, modo (solo/multi), dono, status, relógio de jogo, `rulesetVersion` | servidor  | membros           |
| `universes/{u}/members/{uid}`                       | Papel no universo, `clubId`, reputação, histórico de cargos              | servidor  | membros           |
| `universes/{u}/clubs/{clubId}`                      | Dados públicos do clube, saldo atual, `managerUid` (null = IA)           | servidor  | membros           |
| `universes/{u}/clubs/{c}/private/{doc}`             | Tática, escalação, planos de jogo, orçamento interno                     | cliente\* | só o técnico      |
| `universes/{u}/players/{playerId}`                  | Atributos públicos, posição, nascimento, `clubId`, condição, lesão       | servidor  | membros           |
| `universes/{u}/playerPrivate/{playerId}`            | Potencial oculto, traços internos                                        | servidor  | só servidor       |
| `universes/{u}/players/{p}/seasonStats/{s}`         | Estatísticas agregadas por temporada                                     | servidor  | membros           |
| `universes/{u}/contracts/{contractId}`              | Jogador, clube, salário, início/fim, cláusulas, status                   | servidor  | membros           |
| `universes/{u}/seasons/{seasonId}`                  | Datas e status                                                           | servidor  | membros           |
| `universes/{u}/competitions/{compId}`               | Tipo (pontos corridos, mata-mata, grupos), formato, participantes        | servidor  | membros           |
| `universes/{u}/competitions/{c}/standings/{clubId}` | Linha da tabela de um clube (um documento por clube)                     | servidor  | membros           |
| `universes/{u}/fixtures/{fixtureId}`                | Confronto, data, estado, `seed`, `engineVersion`, placar, `clubIds`      | servidor  | membros           |
| `universes/{u}/matchEvents/{fixtureId}`             | Lista de eventos da partida; estatísticas são derivadas dela             | servidor  | membros           |
| `universes/{u}/transfers/{transferId}`              | Máquina de estados da negociação, `version`                              | servidor  | partes envolvidas |
| `universes/{u}/clubs/{c}/ledger/{entryId}`          | Lançamentos financeiros imutáveis                                        | servidor  | técnico do clube  |
| `universes/{u}/seasonSummaries/{seasonId}`          | Campeão, artilheiros, resumo: histórico barato de ler                    | servidor  | membros           |
| `universes/{u}/operations/{opId}`                   | Registro de idempotência (resultado de cada operação)                    | servidor  | ninguém           |
| `universes/{u}/runtime/clock`                       | Data do jogo, trava (lease) de processamento                             | servidor  | servidor          |

\* "cliente" = escrita direta permitida pelas regras, com validação de campos. Tudo o mais passa por
Cloud Functions.

### Mapeamento dos itens pedidos

| Item                  | Onde                                                                                         |
| --------------------- | -------------------------------------------------------------------------------------------- |
| Usuários              | `users/{uid}`                                                                                |
| Clubes                | `universes/{u}/clubs`                                                                        |
| Jogadores             | `players` (público) + `playerPrivate` (oculto)                                               |
| Elencos               | Consulta `players where clubId == X`; registro por competição em `competitions` (inscrições) |
| Temporadas            | `seasons` + `seasonSummaries`                                                                |
| Competições           | `competitions` + `standings`                                                                 |
| Partidas              | `fixtures` + `matchEvents`                                                                   |
| Carreiras             | `members/{uid}` (cargo atual, reputação) + `jobs` (histórico) + índice em `memberships`      |
| Universos multiplayer | `universes/{u}` com `mode: 'multi'` e vários `members`                                       |
| Transferências        | `transfers` (estado) + execução atômica por função                                           |
| Contratos             | `contracts` (o jogador guarda só o `contractId` atual)                                       |
| Finanças              | `clubs/{c}/ledger` + saldo no documento do clube                                             |
| Histórico             | `seasonSummaries`, `seasonStats`, `transfers`, `matchEvents` (todos imutáveis)               |

## Identificadores

- **IDs aleatórios (auto-id)** para documentos criados em volume. IDs sequenciais ou monotônicos
  tendem a concentrar escrita em uma faixa de índice **[boa prática conhecida; não confirmado nas
  páginas consultadas]**.
- **IDs determinísticos** onde a idempotência depende deles:
  `matchEvents/{fixtureId}`, `standings/{clubId}`, `ledger/{refType}_{refId}_{side}`,
  `operations/{uid}_{requestId}`. Criar duas vezes o mesmo ID falha, o que impede duplicação.

## Consultas e índices

| Consulta                           | Índice                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| Elenco de um clube                 | Campo único `players.clubId` (automático)                                       |
| Jogos de uma rodada                | Composto `fixtures(competitionId, round)`                                       |
| Calendário de um clube             | Composto `fixtures(clubIds array-contains, date)` (`clubIds=[casa,fora]`)       |
| Transferências abertas de um clube | Composto `transfers(toClubId, status, createdAt)` e o análogo para `fromClubId` |
| Extrato de uma temporada           | Composto `ledger(seasonId, createdAt)`                                          |

Regras de custo e desempenho: nunca consultar sem filtro, paginar com cursor (cursores e `limit` não
têm custo extra), evitar `offset` (cobra cada documento pulado) e não abrir listeners em coleções
grandes. Cada consulta cobra no mínimo 1 leitura, mesmo sem resultado.

Limites relevantes (documentação oficial): documento até 1 MiB; até 40.000 entradas de índice por
documento; transação com limite de 270 s (expira com 60 s ociosa); índices compostos: 200 sem
faturamento e 1.000 com faturamento. O limite de escritas por transação/lote **[não confirmado nas
páginas consultadas]**: projetar para menos de 500 por operação.

## Transações e concorrência

Toda mutação é uma Cloud Function callable que (1) exige login, (2) valida entrada, (3) verifica
permissão no universo, (4) executa **uma transação**.

**Idempotência (obrigatória em toda operação que muda estado).** O cliente envia um `requestId`
(UUID). Dentro da transação: se `operations/{uid}_{requestId}` existe, devolve o resultado guardado;
senão aplica o efeito e grava a operação. Duplo clique, retry de rede e reentrega de fila não duplicam
nada.

**Execução de transferência (uma transação):**

- Lê: transferência (`version`, estado), jogador, clube comprador, clube vendedor, contrato atual.
- Valida: estado `accepted`; `player.clubId == fromClub`; janela aberta; saldo suficiente; limite de
  elenco; faixa de valor plausível (anti-fraude); `version` esperada.
- Escreve (cerca de 8 documentos): transferência → `completed`, jogador (`clubId`, `contractId`),
  contrato antigo (encerrado), contrato novo, 2 lançamentos no razão, 2 saldos de clube.
- Falhou qualquer validação: nada é escrito.

**Fim de partida:** a partida passa por `scheduled → simulating → finished`. A função só aplica o
resultado se o estado ainda não for `finished`. Em uma transação: fixture (placar, estado),
`matchEvents/{fixtureId}` (`create`), 2 linhas de `standings`, lançamentos de receita. Atualização de
estatísticas por jogador e de condição física (cerca de 44 escritas) vai em uma **segunda etapa
idempotente**, marcada na fixture (`statsAppliedAt`), para poder ser repetida sem refazer a partida e
sem inflar a transação.

**Concorrência otimista:** documentos disputados (transferência, saldo) têm `version`; a transação
falha se a versão mudou. O SDK de servidor reexecuta transações em contenção; o número de tentativas é
configurável **[confirmar na documentação da versão usada]**.

**Documentos quentes:** não manter contadores globais no documento do universo. A tabela de
classificação tem um documento por clube, e `memberCount` só muda ao entrar ou sair. Limite de escrita
sustentada por documento: **[não confirmado nas páginas consultadas]**; validar em teste de carga.

## Tamanho (estimativa a medir, não medição)

Premissas: liga de 20 clubes, 30 jogadores por clube, ~2 KB por jogador, ~15 KB de eventos por partida.

| Item                      | Conta                  | Total aproximado |
| ------------------------- | ---------------------- | ---------------- |
| Jogadores                 | 600 × 2 KB             | 1,2 MB           |
| Partidas de uma temporada | 380 × (1,5 KB + 15 KB) | ~6,3 MB          |
| Razão e demais            | a medir                | a medir          |

Com esses números, a cota gratuita de 1 GiB comporta algumas dezenas a poucas centenas de
universo-temporadas; o valor real depende de medição com dados de verdade.

## Backup e recuperação

Segundo a página de preços, backups, restaurações e PITR (recuperação para um ponto no tempo) não
entram na cota gratuita e exigem faturamento. Retenção e limites exatos **[confirmar na documentação
antes de fixar metas]**. Plano proposto:

1. **PITR ligado** em produção: corrige erro humano recente (exclusão ou escrita errada).
2. **Backup agendado diário** com retenção definida e **exportação periódica** para um bucket do
   Cloud Storage, em outro projeto, com acesso restrito.
3. **Exportação do Authentication** (`firebase auth:export`) em rotina.
4. **Código e regras no git** (já é assim). Esquema versionado por `schemaVersion`.
5. **Ensaio de restauração** trimestral em um projeto separado, medindo o tempo real.
6. Metas propostas (a validar no ensaio): perda máxima de dados de minutos com PITR e de 24 h sem ele;
   tempo de recuperação de poucas horas. O razão append-only e a simulação determinística permitem
   reconstruir saldos e resultados a partir dos registros, e conferir a integridade
   (soma do razão == saldo do clube).
7. **Exclusão de universo:** exclusão recursiva por função administrativa; exclusões têm custo e entram
   na cota de 20.000 por dia na camada gratuita.

## Anexo: rascunho de regras para os módulos FUTUROS (NÃO publicado e NÃO testado)

As regras reais já publicadas no repositório (`firestore.rules`) cobrem só o módulo de universos.

Ilustra o desenho (membro lê, ninguém escreve estado do jogo, dado oculto inacessível). Só entra em
`firestore.rules` junto com testes que rodem no emulador, o que não consegui executar neste ambiente.

```
match /databases/{db}/documents {
  function isMember(u) { return exists(/databases/$(db)/documents/universes/$(u)/members/$(request.auth.uid)); }

  match /users/{uid} {
    allow read: if request.auth != null && request.auth.uid == uid;
    allow update: if request.auth != null && request.auth.uid == uid
                  && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['displayName', 'preferences']);
  }
  match /universes/{u}/{collection}/{doc=**} {
    allow read: if request.auth != null && isMember(u) && !(collection in ['playerPrivate', 'operations', 'runtime']);
    allow write: if false;
  }
  match /{document=**} { allow read, write: if false; }
}
```

Pontos que o teste de regras precisa provar: membro de outro universo não lê; não membro não lê;
ninguém escreve estado do jogo; `playerPrivate`, `operations` e `runtime` são ilegíveis; o usuário não
altera campos fora da lista permitida; cada `exists()` e `get()` nas regras cobra 1 leitura.
