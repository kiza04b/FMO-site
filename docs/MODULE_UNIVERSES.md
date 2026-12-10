# Módulo Universos, Membros e Clubes

Primeiro módulo completo de ponta a ponta (Fase 2). Tudo aqui está implementado e testado, com as
ressalvas de **o que não pôde ser executado** em [TESTING.md](TESTING.md).

## O que existe

| Área     | Capacidades                                                                                                                                                                      |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Universo | Criar (carreira privada ou compartilhado), editar nome/descrição/configurações, arquivar/reativar, excluir (só arquivado + digitar o nome)                                       |
| Membros  | Convites por link (uso único ou múltiplo, validade, revogação), entrar, sair, remover, mudar papel, transferir propriedade                                                       |
| Papéis   | `owner` (Proprietário), `admin` (Administrador), `manager` (Treinador)                                                                                                           |
| Clubes   | Catálogo (`clubCatalog`), clubes escolhidos na criação, treinador assume clube livre (se permitido), administrador atribui/libera; 1 clube por treinador e 1 treinador por clube |

Fora de escopo (próximas fases): elencos, jogadores, competições, partidas, finanças.
Os clubes do universo já são documentos próprios (`universes/{id}/clubs/{clubId}`), prontos para
receberem elenco como subcoleção.

## Arquitetura

```
Navegador (Next.js)                  Cloud Function `universes` (callable)            Firestore
  telas /universes/*  ── comando ─►  requireVerifiedUser → rate limit → comando  ──►  transação
  leituras pontuais   ◄── regras ───────────────────────────────────────────────────  (Admin SDK)
```

- **Leitura**: o navegador lê direto do Firestore (regras exigem e-mail verificado + vínculo).
- **Escrita**: sempre pela função `universes` (`{ action, payload }`, lista fechada de 14 ações). As
  regras negam toda escrita de cliente. O Admin SDK ignora as regras, então **cada comando se
  autoriza sozinho** com `uid` do token (nunca do corpo).
- **Domínio puro** (`functions/src/domain`): fala com uma porta `Store`/`Tx`; o Firestore é só um
  adaptador (`infra/firestore-store.ts`). Isso permitiu testar toda a lógica com um armazenamento
  em memória que imita transações do Firestore (leitura após escrita é erro; commit atômico).
- **Código compartilhado** (`src/shared`): tipos, matriz de permissões, validação e limites. A pasta
  `functions/src/shared` é uma **cópia gerada** (`scripts/sync-shared.mjs`, roda no build das
  functions) e não é versionada.

## Matriz de permissões

| Ação                                  |  Proprietário  | Administrador | Treinador                  |
| ------------------------------------- | :------------: | :-----------: | -------------------------- |
| Ver universo, membros, clubes         |       ✔        |       ✔       | ✔                          |
| Ver convites                          |       ✔        |       ✔       | ✘                          |
| Editar nome/descrição/auto-escolha    |       ✔        |       ✔       | ✘                          |
| Limite de membros                     |       ✔        |       ✘       | ✘                          |
| Criar/revogar convite de treinador    |       ✔        |       ✔       | ✘                          |
| Criar convite de administrador        |       ✔        |       ✘       | ✘                          |
| Remover treinador                     |       ✔        |       ✔       | ✘                          |
| Remover administrador                 |       ✔        |       ✘       | ✘                          |
| Mudar papéis / transferir propriedade |       ✔        |       ✘       | ✘                          |
| Atribuir/liberar clube de outro       |       ✔        |       ✔       | ✘                          |
| Assumir clube livre                   |       ✔        |       ✔       | só se `allowSelfClubClaim` |
| Liberar o próprio clube               |       ✔        |       ✔       | ✔                          |
| Sair                                  | ✘ (transferir) |       ✔       | ✔                          |
| Arquivar / excluir                    |       ✔        |       ✘       | ✘                          |

Regras que não cabem na tabela: ninguém remove o proprietário; convite nunca concede `owner`;
carreira privada tem 1 membro e não tem convites; universo arquivado é somente leitura (exceto
sair, arquivar/reativar e excluir). Uma matriz única (`src/shared/universes/permissions.ts`) alimenta
servidor e interface; a interface **não** é barreira de segurança.

## Proteção contra acesso indevido

- Quem não é membro recebe **a mesma resposta** ("não encontrado") para universo inexistente e para
  universo alheio (não revela existência).
- Convites: o token é `universeId.segredo` (32 bytes aleatórios, base64url). **Só o SHA-256 do
  segredo é gravado**; vazamento do banco não vaza convites. Convite expirado, revogado, esgotado ou
  inexistente respondem com a mesma mensagem. O token vai no fragmento da URL (`#`), que não é
  enviado a servidores nem a logs.
- E-mail verificado exigido em: tela, função (claim `email_verified` do token) e regras.
- Idempotência: `createUniverse` e `createInvite` usam `requestId` (`users/{uid}/operations`);
  repetir não duplica (e o token de convite nunca é reemitido).
- Anti-abuso: limite por usuário/hora (`rateLimits`: criar universo 5, convite 20, aceitar 20,
  demais 60), cotas (5 universos próprios, 20 convites ativos, 100 convites por universo, 2–40
  clubes, até 32 membros), validação rígida de tipos/formatos/tamanhos, `maxInstances: 10` e App Check
  (ver SECURITY.md).

## Estrutura definitiva no Firestore

| Caminho                                   | Conteúdo                                                                                                                        | Leitura (cliente)          | Escrita   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------- |
| `clubCatalog/{clubId}`                    | `name, shortName, country, source('sample'\|'imported')`                                                                        | usuário verificado         | só script |
| `universes/{u}`                           | nome, descrição, `mode`, `ownerUid`, `status`, `memberCount`, `clubCount`, `invitesCreated`, `settings`, `schemaVersion`, datas | membro                     | função    |
| `universes/{u}/members/{uid}`             | `role, clubId\|null, displayName` (cópia), `joinedAt`                                                                           | membro                     | função    |
| `universes/{u}/clubs/{catalogClubId}`     | `catalogClubId, name, shortName` (cópia), `managerUid\|null`                                                                    | membro                     | função    |
| `universes/{u}/invites/{sha256(segredo)}` | `role, maxUses, uses, expiresAt, status, createdBy, createdAt`                                                                  | proprietário/administrador | função    |
| `users/{uid}/memberships/{u}`             | `universeId, role, joinedAt` (índice "meus universos")                                                                          | o próprio usuário          | função    |
| `users/{uid}/operations/{requestId}`      | idempotência (expira em 24 h)                                                                                                   | ninguém                    | função    |
| `rateLimits/{uid_ação_janela}`            | contador por hora (expira em 2 h)                                                                                               | ninguém                    | função    |

Decisões para evitar duplicação e preparar crescimento:

- O **ID do clube no universo é o ID do catálogo** (determinístico): o mesmo clube não entra duas
  vezes (`create` falha se existir). Nome e sigla são **cópia intencional** (snapshot), para o
  universo não mudar se o catálogo mudar; todo o resto fica só no catálogo.
- `displayName` em `members` é cópia do nome no momento da entrada (evita ler perfis alheios).
- O papel existe em `members` (fonte) e `memberships` (índice). As duas escritas ocorrem na mesma
  transação; a função é a única que escreve. O índice existe porque o Firestore não consulta "todos
  os `members` onde uid = X" sem índice de grupo de coleção; com ele a lista "meus universos" custa
  1 leitura do índice + 1 por universo.
- Tudo que pertence a um universo fica **embaixo dele**: excluir é limitado e o acesso é isolado por
  caminho. Elencos e jogadores entrarão como `universes/{u}/clubs/{c}/players/...`.
- Datas: `Timestamp` no banco (necessário para TTL); `Date` no domínio; milissegundos nas telas.

### Índices

**Nenhum índice composto é necessário**: todas as consultas usam um filtro de igualdade (ou nenhum)
e `limit`, atendidas pelos índices de campo único automáticos (consultas: `memberships where
role == 'owner'`, `invites where status == 'active'`, listagens de subcoleções). Foram declaradas
duas políticas de TTL em `firestore.indexes.json` (`rateLimits.expiresAt`, `operations.expiresAt`);
a ativação do TTL é feita no deploy dos índices e **depende de você** (ver pendências).

### Custo (fórmulas; não são medições)

N = clubes escolhidos (≤ 40). Cada comando soma +1 leitura e +1 escrita do contador de rate limit.

| Operação               | Leituras                                       | Escritas                                       |
| ---------------------- | ---------------------------------------------- | ---------------------------------------------- |
| Criar universo         | 1 operação + ≤ 5 vínculos de dono + N catálogo | universo, membro, vínculo, operação + N clubes |
| Aceitar convite        | universo, convite, membro (3)                  | membro, vínculo, universo, convite (4)         |
| Atribuir/assumir clube | membro, clube, (membro alvo)                   | clube, membro, (clube anterior)                |
| Abrir tela do universo | 1 + 1 + membros (≤ 32) + clubes (≤ 40)         | 0                                              |
| Excluir universo       | membros + clubes + convites (≤ 172)            | até ≈ 205 exclusões                            |

Com a cota gratuita diária de 50 mil leituras (valor da documentação de 2026-12-09), uma tela
com 8 membros e 20 clubes custa ≈ 30 leituras (as regras acrescentam leituras de `exists`/`get`;
o quanto é cacheado por requisição **não foi confirmado aqui**). Ordem de grandeza: cerca de mil aberturas por dia antes de passar da cota (50.000 ÷ 30 ≈ 1.600, sem contar as escritas nem outros usos). **Medir no projeto real.**
Leituras são pontuais (sem `onSnapshot`) justamente para o custo ser previsível.

## Interface

Rotas estáticas (compatíveis com Netlify): `/universes`, `/universes/new`,
`/universes/view?id=…`, `/universes/join#token`. Todas atrás de `RequireAuth` + `VerifyEmailGate`.
O SDK de Firestore/Functions/App Check só carrega nessas telas (login/cadastro ficam em 215 KB gzip).

## Como adicionar um comando

1. Tipos/limites/permissão em `src/shared`; 2. função em `functions/src/domain/commands`;
2. registre em `dispatch.ts`; 4. teste de permissão **e** de isolamento em
   `universes.test.ts`; 5. atualize a matriz acima e as regras (se houver leitura nova).
