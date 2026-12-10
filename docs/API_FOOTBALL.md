# Integração API-Football (preparação)

Estado: **adaptador pronto e testado sem rede; nenhuma chamada real foi feita** (não há chave, e o
sandbox não deve receber chaves).

## Termos e limites consultados em 2026-12-10

Fontes: https://www.api-football.com/terms e https://www.api-football.com/pricing

- Plano gratuito: 100 requisições/dia, limitado em temporadas disponíveis. Pagos: US$16 (7.500/dia), US$26, US$36.
  **Nenhum plano pago foi contratado nem deve ser sem sua autorização.**
- Revenda de dados é proibida; os termos **não concedem licença para publicar os dados** em produto:
  é preciso verificar direitos com ligas/federações. Logos e imagens podem exigir autorização.
- Contas são individuais; exceder limites por minuto ou criar contas para driblar cota pode causar bloqueio.
- Os termos não dizem nada sobre cache. Isto NÃO é parecer jurídico: **confirme com o fornecedor antes de
  exibir dados reais a outros usuários.**

## Código

`functions/src/integrations/api-football/`: `client.ts` (chave por parâmetro, orçamento por execução,
cache injetável, tratamento de 429/HTTP/erros no corpo/rede, mensagens sem a chave), `mapper.ts`
(sementes com `source: 'api-football'`, separadas de `simulated`). A API não fornece atributos de jogo:
atributos derivados serão sempre **estimativas** (`attributesAreEstimated: true`).

## Configurar a chave com segurança (quando você tiver uma)

1. `firebase functions:secrets:set API_FOOTBALL_KEY` (o terminal pede o valor; não cole no chat, no código nem no GitHub).
2. Declarar o segredo na função que sincroniza (`defineSecret('API_FOOTBALL_KEY')`) — **ainda não ligado a nenhuma função**.
3. Rodar sincronização apenas manual/controlada, respeitando 100 req/dia no plano gratuito.
