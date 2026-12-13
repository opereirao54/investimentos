# O produto, para quem vende

Ficha de fatos para o marketing. **Tudo aqui tem de bater com o app e com a
landing.** Quando o produto mudar, atualize esta ficha no mesmo PR.

Última revisão: 27/10/2026.

## Em uma frase

A Appliquei junta o seu patrimônio, o seu mês e os seus investimentos numa tela
só, e ajuda você a dar o próximo passo com a conta aberta em vez de um palpite.

Frase de bolso (peças curtas): **"Seu dinheiro inteiro, numa tela só."**

## Oferta vigente

| Item                  | Hoje                                                      | Onde conferir                                                                   |
| --------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Plano                 | **Pro, R$ 15/mês**                                        | `landing.html` (seção Planos), `BILLING.md`, `api/_lib/asaas.js` (`PLAN_VALUE`) |
| Teste grátis          | **7 dias, sem cartão, sem cobrança automática no fim**    | `landing.html` (hero e Planos)                                                  |
| Pagamento             | PIX, boleto ou cartão recorrente (Asaas)                  | `landing.html`                                                                  |
| Cancelamento          | Quando quiser, sem multa                                  | `landing.html`                                                                  |
| Pro + IA              | **Em construção** — só "avise-me quando lançar"           | `landing.html`                                                                  |
| Applicash (indicação) | **Em reformulação — não usar em peças** até nova versão   | decisão do fundador, 16/10/2026                                                 |
| Testadores (beta)     | Grupo de teste; benefício ainda em definição              | `docs/PENDENCIAS-LANCAMENTO.md`                                                 |
| Cupom promocional     | **Estrutura pronta, nenhuma campanha no ar** (15/11/2026) | admin → Cupons; regras em `BILLING.md` → "Cupons promocionais"                  |

Peça com cupom: diga o benefício **e** o fim dos dois prazos — até quando dá
para usar o código e por quantas mensalidades o desconto vale ("50% nas 3
primeiras mensalidades, use até 31/12") — e que depois volta a R$ 15/mês. Não
anuncie cupom que não esteja criado e ativo no admin.

Para o grupo de teste, **não** use "7 dias grátis": o convite é "use no dia a
dia e me conte o que achou".

## O que o app faz (pode divulgar)

| Funcionalidade             | Como vender                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Onde conferir                                              |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Controle do mês            | Ao abrir: quanto sobra no mês (entrou, contas fixas, gastos variáveis, cartão) e se o plano está em dia; "Precisa de você" com as contas a vencer e os avisos; categorias com quem passou do limite primeiro; ao criar uma categoria que já existe com outro nome ("Farmácia" × Saúde), o app aponta a existente e oferece juntar                                                                                                                                                           | aba Controle (`web/appliquei-aba-controle-financeiro.js`)  |
| Início no celular          | O mês numa linha, de cima para baixo: o que já passou, "Você está aqui" no dia de hoje, as contas que vêm por semana com Pagar (ou "Pagar as 3" de uma vez), a fatura no dia em que fecha e a sobra prevista no dia 31. No fim, "Como o mês deve fechar": a sobra contra a sua média, as categorias que mudaram e o que os sonhos pedem                                                                                                                                                     | `web/appliquei-inicio-linha.js`                            |
| Posso gastar?              | Digita o valor antes de comprar e o app diz se cabe na sobra do mês, até quanto cabe, ou como fica se for no cartão. **Conta sobre o que está lançado, não é recomendação**                                                                                                                                                                                                                                                                                                                 | `web/appliquei-inicio-linha.js` (`linPossoGastar`)         |
| Para onde foi o dinheiro   | "De cada R$ 100 que entraram": quanto foi para contas fixas, dia a dia, guardar e quanto sobrou. O dia a dia por categoria contra o **seu normal** (média dos meses anteriores), com o limite a um toque e quanto o mês que vem fecha com ele; onde mais gastou pelo nome; a assinatura que se repete e não está como fixa                                                                                                                                                                  | `web/appliquei-inicio-paginas.js` (`pgFoiModelo`)          |
| Vai faltar dinheiro?       | Próximos meses responde em uma frase se algum mês fecha no vermelho e por quê, contando o dia a dia pelo seu normal (dá para desligar); a sobra de cada mês num gráfico com o que muda marcado; "E se…?" simula uma compra ou entrada num mês sem gravar nada. **Projeção sobre o que está lançado, não é promessa**                                                                                                                                                                        | `web/appliquei-inicio-paginas.js` (`pgProxSerie`)          |
| Quando dá?                 | Digita quanto custa o que quer e o app diz o mês em que dá juntando as sobras, ou a partir de quando cabe em 10x, e mostra no gráfico. **Conta sobre o que está lançado, não é recomendação de compra nem de crédito**                                                                                                                                                                                                                                                                      | `web/appliquei-inicio-paginas.js` (`pgQuandoDa`)           |
| Buscar ou lançar           | Em Lançamentos, a mesma caixa busca ("mercado": quanto foi este mês, no anterior e em todos) e lança ("mercado 52,90"); "Para arrumar" junta o que está sem categoria, já com a sugestão, e o que parece repetido                                                                                                                                                                                                                                                                           | `web/appliquei-inicio-paginas.js` (`pgArrumar`)            |
| Lançar escrevendo no app   | Na barra do Início, "ifood 45 ontem" vira o lançamento, igual ao Telegram; mostra o que muda (categoria contra a média, sobra do mês) antes de confirmar, e tem Desfazer                                                                                                                                                                                                                                                                                                                    | `web/appliquei-parser-lancamento.js`                       |
| Lançar rápido no app       | "+ → Despesa", valor, nome, Salvar: a conta e a categoria de um gasto repetido já vêm preenchidas; parcelado em um toque (3x, 10x, 12x); excluir com "Desfazer"                                                                                                                                                                                                                                                                                                                             | `web/appliquei-lancamento-ui.js`                           |
| Patrimônio somado          | Contas, investimentos e bens num lugar só; o número principal é o **líquido** (já desconta financiamentos e faturas em aberto), com a evolução mês a mês e o "por que mudou". No celular cabe numa tela, com três perguntas: "O que você deve?" (e quanto o financiamento encurta se adiantar), "Aguenta um imprevisto?" (quantos meses a reserva cobre; você escolhe o que conta como reserva) e "E daqui a um ano?" (sobra, guardado e a dívida que cai, **sem rendimento nem promessa**) | `web/appliquei-patrimonio.js`, `web/appliquei-mobile.js`   |
| Conferir saldo             | Compara o saldo de cada conta com o do banco, mostra o que explica a diferença e lança ou acerta com um toque (desfazível)                                                                                                                                                                                                                                                                                                                                                                  | `web/appliquei-conferir-saldo.js`                          |
| Salário em dia útil        | Entrada que repete todo mês pode cair no "5º dia útil" ou ser antecipada/adiada quando o dia for fim de semana ou feriado nacional; o saldo soma no dia em que o banco mostra o dinheiro. Feriado estadual/municipal não entra                                                                                                                                                                                                                                                              | `web/appliquei-utils.js` (appliqueiDataPelaRegra)          |
| Modo demonstração          | `/demo` (ou ⚙ Configurações › Modo demonstração) abre o app com dados fictícios para mostrar a alguém; nada é lido nem gravado da conta real, nada sobe para a nuvem. Fechou a aba, some                                                                                                                                                                                                                                                                                                    | `web/appliquei-demo.js`                                    |
| Financiamento do bem       | Quanto do bem já é seu, juros até quitar, quitação e quanto economiza antecipando (estimativa)                                                                                                                                                                                                                                                                                                                                                                                              | `web/appliquei-bens.js`                                    |
| Metas do mês               | Você escolhe quanto quer gastar e investir (% do que entra); vira a régua da Saúde do mês                                                                                                                                                                                                                                                                                                                                                                                                   | `web/appliquei-app.js`                                     |
| Limite por categoria       | Montar o plano numa tela só: todas as categorias com o limite e a soma ao vivo (planejado, % da renda, sobra prevista); avisa quando passa da renda e aponta onde cortar; sugere um plano pronto (contas fixas do mês + média do dia a dia). No Resumo, "Seu plano do mês" e cada categoria com barra até o limite, ✓ / ! / ✕ e quanto ainda cabe por semana                                                                                                                                | `web/appliquei-aba-controle-financeiro.js`                 |
| Projeção do caixa          | Quanto você deve ter no fim do período, o mês que fica negativo com o motivo e quanto guardar, o que muda (conta do ano, parcela que acaba) e o "E se…?" para testar uma compra antes de fazer                                                                                                                                                                                                                                                                                              | `web/appliquei-projecao-caixa.js`                          |
| Aviso de caixa apertado    | Avisa o dia em que o saldo fura, dias antes, com o valor                                                                                                                                                                                                                                                                                                                                                                                                                                    | `web/appliquei-insights.js` (`insightsAperto`)             |
| Sistema inteligente        | Gasto fora da curva, cobrança repetida, reajuste, despesa fixa não marcada. **É estatística, não IA**                                                                                                                                                                                                                                                                                                                                                                                       | `web/appliquei-insights.js`                                |
| Assinaturas e contas fixas | O que se repete todo mês, somado por mês e por ano, em dois blocos (assinaturas × contas fixas). Acha a assinatura não marcada como fixa ("esquecida") e aponta reajuste e cobrança em dobro. Parcelas ficam de fora. **Estatística sobre os lançamentos, não IA, sem Open Finance**                                                                                                                                                                                                        | `web/appliquei-insights.js` (`insightsAssinaturas`)        |
| Lançar pelo Telegram       | "mercado 52,90" vira despesa lançada; parcelado no cartão; receitas e fixas (inclusive salário recorrente)                                                                                                                                                                                                                                                                                                                                                                                  | `api/_lib/telegram-*.js`                                   |
| Lembretes de contas        | Antes do vencimento e enquanto a conta estiver vencida; também cobrança em dobro, conta que subiu de preço e limite por categoria perto/estourado (Telegram, o usuário liga e desliga cada um)                                                                                                                                                                                                                                                                                              | `api/_lib/telegram-alertas.js`                             |
| Carteira sugerida          | O próximo aporte com o cálculo à vista, ativo por ativo. **Sugestão informativa**                                                                                                                                                                                                                                                                                                                                                                                                           | `web/appliquei-motor-carteira.js`                          |
| Previsão de proventos      | Quanto os seus ativos devem pagar nos próximos 12 meses, mês a mês. **Estimativa, não garantia**                                                                                                                                                                                                                                                                                                                                                                                            | `web/appliquei-aba-dividendos.js` (`projecaoProventos12m`) |
| Sonhos e metas             | Prazo e parcela calculados a partir da sua sobra real                                                                                                                                                                                                                                                                                                                                                                                                                                       | `web/appliquei-sonhos.js`                                  |
| Simule sua liberdade       | Quanto juntar para viver de renda; comparação com o INSS                                                                                                                                                                                                                                                                                                                                                                                                                                    | `web/appliquei-aba-simulador.js`                           |
| Relatório mensal           | Termômetro com quatro critérios; PDF de duas páginas: patrimônio por instituição (saldo, ganho do mês, participação, evolução) e fluxo do mês                                                                                                                                                                                                                                                                                                                                               | `web/appliquei-relatorio-mensal.js`                        |
| Faturas do cartão          | Cada fatura com status (aberta, fechada, paga), conta que paga, quanto do limite está em uso, compras com a parcela ("2 de 5") e o que já está comprometido nas próximas faturas                                                                                                                                                                                                                                                                                                            | `web/appliquei-faturas.js`                                 |
| Importar fatura            | Fatura do Nubank (OFX/CSV) vira lançamentos de uma vez, com revisão antes; não duplica o que já foi lançado; no Android, direto do e-mail (Compartilhar → Appliquei)                                                                                                                                                                                                                                                                                                                        | `web/appliquei-importar-fatura.js`                         |
| Jornada Financeira         | Oito módulos de estudo liberados em ordem                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `web/appliquei-jornada*.js`                                |
| Info Mercado               | Indicadores e notícias                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `web/appliquei-aba-info-mercado.js`                        |
| Celular                    | Funciona como app e instala na tela de início                                                                                                                                                                                                                                                                                                                                                                                                                                               | `web/appliquei-mobile.js`                                  |

**Não divulgar como pronto:** IA/chat/diagnóstico automático (Pro + IA),
Open Finance/sincronização automática com banco, saque de Applicash, app em
loja (App Store/Google Play).

## Personas

1. **"Já tentei planilha"** (principal) — 25 a 40 anos, CLT ou autônomo,
   ganha bem mas não sabe pra onde vai o dinheiro; abandonou planilha e apps
   que exigiam disciplina. Dor: fim do mês no aperto sem entender por quê.
   Gatilho: lançar pelo Telegram, aviso antes de apertar.
2. **"Comecei a investir e me perdi"** — já tem conta em corretora e Tesouro,
   investe um pouco por mês, não sabe se está indo bem nem onde aplicar o
   próximo aporte. Gatilho: patrimônio somado, carteira sugerida com o cálculo
   aberto, simulador.
3. **"Quero um sonho com data"** — tem um objetivo (viagem, carro, reserva,
   casamento) e não sabe quanto separar. Gatilho: Sonhos com prazo e parcela.

## Diferenciais (o porquê de pagar)

- **Tudo junto:** controle do mês + investimentos + patrimônio + metas no mesmo
  lugar (os concorrentes costumam fazer só um lado).
- **Avisa antes:** projeção de caixa e aviso de aperto, não só histórico.
- **Lançar sem abrir o app:** Telegram.
- **Conta aberta:** a sugestão de carteira mostra o cálculo; nada de caixa-preta.

## Concorrência (para posicionar, nunca para atacar pelo nome em anúncio)

- **Mobills** — controle financeiro, ~10 milhões de usuários, Premium
  R$ 99,90/ano (~R$ 8,40/mês). Forte em gastos, fraco em investimentos.
- **Organizze** — controle de gastos simples.
- **Kinvo / Investidor10 / Status Invest** — acompanhamento de investimentos,
  não cuidam do mês.
- **Apps de banco e corretora** — gratuitos, mas cada um vê só o próprio
  dinheiro.

Posicionamento: "o único lugar que olha o seu mês **e** os seus investimentos
juntos". Preço acima do Mobills — justifique com o que só a Appliquei faz.

## Números de mercado (para peças e pitch)

- 5,7 milhões de pessoas físicas na bolsa (B3, 2º tri/2026).
- 3,8 milhões de investidores ativos no Tesouro Direto (ago/2026), +22% em 12 meses.
- 19% dos brasileiros usam app de gestão financeira; 48% ainda usam planilha
  ou papel (Lina/MindMiners, 2026).
- Só 39% dizem sentir controle das próprias finanças (Creditas/Opinion Box, 2026).

Cite a fonte na legenda quando usar um número de pesquisa.

## Economia do cliente (para decidir quanto pagar por um cliente)

Do estudo de custos (out/2026, sem Applicash):

- Receita por cliente: R$ 15/mês.
- Sobra por cliente depois de Asaas e imposto: **~R$ 11,43/mês** (sem
  pró-labore) e ~R$ 12,85 (com pró-labore, a partir de ~126 clientes).
- Ponto de equilíbrio com o contador: ~8 clientes.
  Use isso para o CAC máximo em `calendario-e-metricas.md`.
