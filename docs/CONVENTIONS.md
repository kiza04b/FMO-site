# Convenções de código

## Geral

- **TypeScript estrito.** Sem `any`, sem `@ts-ignore`, sem `eslint-disable` (a auditoria encontrou 0
  ocorrências; mantenha assim). Tipos explícitos nas fronteiras (serviços, props).
- **Arquivos em `kebab-case`**; componentes em `PascalCase`; hooks começam com `use`.
- **Imports** pelo alias `@/` para `src/`; relativos só dentro da mesma pasta de feature.
- **Comentários explicam o porquê**, não o quê. Mensagens para o usuário em português do Brasil.
- Formatação por Prettier (`npm run format`); o ESLint não discute estilo (`eslint-config-prettier`).

## Camadas

- Regra de dependência: `app → features → components → lib/config`.
- `features/<a>` não importa de `features/<b>`.
- `firebase/*` só em `lib/firebase` e em `features/*/services`.
- `'use client'` apenas onde há estado, efeito ou evento. Padrão é Server Component.
- Rotas só em `ROUTES`; nunca escreva caminhos soltos.

## Componentes e acessibilidade

- Campo de formulário sempre com `label` associado; erros ligados por `aria-describedby`.
- Mensagem de erro com `role="alert"`; estados de carregamento com `role="status"`.
- Alvo de toque mínimo de ~40 px; foco visível em tudo que é interativo.
- Contraste: texto ≥ 4,5:1 e contornos de controles ≥ 3:1. Use os tokens (`text-muted`,
  `border-border-strong`), não cores soltas. `border-border` é decorativo.
- Sem rolagem horizontal em 375 px (o E2E verifica).

## Firebase e dados

- Leitura de `NEXT_PUBLIC_*` só em `config/firebase.ts`, com acesso literal.
- Toda função callable começa com `requireAuth` e usa o `uid` devolvido, nunca um `userId` do corpo.
- Toda operação que muda estado é **idempotente** (`requestId`).
- Nunca regra permissiva para "resolver um erro". Regra nova vem com teste.

## Testes

- Teste ao lado do código (`*.test.ts(x)`); nome do teste descreve o comportamento.
- Bug corrigido ganha teste que reproduz o bug (foi assim com o nome do treinador no cadastro).
- Um guarda precisa ter falhado ao menos uma vez em teste (controle negativo) antes de ser confiável.
- Não declare teste aprovado sem executá-lo.

## Dependências

- Só o que é usado. Rode `npx knip` de vez em quando para achar exports e pacotes sem uso.
- Atualize patch/minor com `npm audit` e `npm run verify`; versões maiores (TypeScript, ESLint, Next)
  só com teste e leitura das notas de versão.
- `overrides` precisa de um comentário na documentação dizendo por que existe e quando remover.
