# Pendências para o lançamento

Lista viva do que falta para abrir a Appliquei a mais testadores e depois
divulgar. Ao concluir um item, mova-o para "Feito" com a data e o PR.

Última revisão: 14/12/2026.

## Entrada em produção (cobrança de verdade)

O código está pronto (26/10/2026); o resto é painel. Passo a passo completo em
`BILLING.md` → "Virada do sandbox para a produção".

- [ ] **Conta Asaas de produção aprovada** (documentos da empresa + conta
      bancária para saque).
- [ ] **Chave de produção** (`$aact_prod_...`) em `ASAAS_API_KEY` no lugar
      da do sandbox, na mesma Vercel de hoje (um ambiente só, sem
      homologação). `ASAAS_API_URL=https://api.asaas.com/v3` (ou vazia).
      A partir daí todo teste de pagamento cobra de verdade. Se a chave for
      criada com permissões escolhidas, marcar também a de **estorno**
      (`PAYMENT_REFUND:WRITE`): sem ela o botão de desistência para a
      assinatura mas não devolve o dinheiro (o usuário vê "não conseguimos
      devolver agora" e pode tentar de novo).
- [ ] **`ASAAS_WEBHOOK_TOKEN` novo** + **webhook criado na conta de produção**
      com todos os eventos de Cobrança e Assinatura (inclui os cinco do item
      "Webhook da Asaas" abaixo).
- [ ] **Redeploy** e **teste com cartão real**: assinar → acesso liberado →
      webhook `200` no painel → Minha assinatura → "Desistir e receber de
      volta" → o estorno aparece no painel e o acesso cai.
- [ ] **Domínio próprio** (ex.: appliquei.com.br). Hoje o canônico é
      `investimentos-ebon.vercel.app` (script no `<head>` do app). Ao trocar:
      canônico no app, URL do webhook no Asaas, domínios autorizados no
      Firebase Auth e webhook do Telegram (`npm run telegram:webhook`).
- [ ] **Cadastro aberto**: desligar "cadastro só com convite" no admin no dia
      de abrir para o público.
- [ ] **Sentry do navegador**: `window.__APPLIQUEI_SENTRY_DSN__` está vazio no
      HTML (só o servidor reporta erro hoje).
- [ ] **Termos v2026-12-14**: o arrependimento passou a ser pelo botão
      Desistir do app, com prazo (23h59 de Brasília do 7º dia), como o
      dinheiro volta em cada meio e os dias grátis preservados (a v2026-10-26
      tinha tirado a seção do Applicash). Todos aceitam de novo no próximo
      acesso. Entra na revisão jurídica abaixo.

## Jurídico (antes de divulgar)

- [ ] **Carteira sugerida × CVM.** Consultar advogado de mercado de capitais:
      sugerir ativos e valores por ativo exige credenciamento (Res. CVM 19/20)?
      Pode exigir ajuste no produto ou parceria com analista CNPI.
- [ ] **Aviso de risco da Carteira no celular numa linha** (13/12/2026).
      No celular a tela mostra só "Sugestão informativa, não é recomendação
      de investimento. Investir tem risco de perda." e o link "Aviso de
      risco", que abre o texto inteiro numa folha. No computador o bloco
      inteiro continua visível. Pedir o OK do advogado: até aqui a regra do
      projeto era o aviso inteiro sem clique (`test/carteira-aviso-risco.test.js`).
      Se ele não aprovar, a troca é trocar a linha por uma versão curta com
      as quatro afirmações (educacional, ilustrativo, perda do capital,
      passado não garante futuro), umas três linhas.
- [ ] **Revisão jurídica** dos Termos de Uso (`web/appliquei-termos.js`) e da
      Política de Privacidade (`web/appliquei-privacidade.js`).

## Dependem dos sócios (painéis, cadastros, decisões)

- [ ] **E-mail de contato** → preencher `PRIVACIDADE_CONTROLADOR.email` em
      `web/appliquei-privacidade.js` (os Termos leem dali). Hoje o único canal
      citado é a aba "Enviar sugestão".
- [ ] **Webhook da Asaas**: conferir que `PAYMENT_REFUNDED`,
      `PAYMENT_REFUND_IN_PROGRESS`, `PAYMENT_REFUND_DENIED` (estorno de boleto
      recusado), `PAYMENT_DELETED` e `SUBSCRIPTION_DELETED` estão marcados
      (Asaas → Integrações → Webhooks).
- [ ] **Backup do Firestore**: ativar backup diário e PITR no Google Cloud.
      **Urgente** (21/12/2026): lançamentos de um usuário sumiram por
      sobrescrita do sync (DIAGNOSTICO-SYNC.md) e não havia como recuperar
      do servidor. O PITR guarda 7 dias; sem ele, o único caminho é um
      aparelho que ainda tenha a cópia boa.
- [ ] **Produção só a partir do `main`** (22/12/2026): o deploy de produção
      de 22/12 foi a promoção de um preview da branch
      `claude/pensive-heisenberg-iqk3kp`, 4 commits à frente do `main`.
      Promover depois qualquer preview do `main` (um Dependabot, por exemplo)
      tira do ar as correções do sync, do sonho e do saldo. Antes de promover
      de novo: PR dessa branch no `main` com CI verde, e promover só deploys
      do `main`.
- [ ] **Proteger o `main` no GitHub** (Settings → Branches): exigir PR e os
      checks `lint-and-test` e `e2e` verdes antes do merge. Hoje o `main` não
      tem proteção nenhuma: dá para fazer merge com o CI vermelho.
- [ ] **Preview com dados de produção**: o projeto Firebase é o mesmo
      (`web/appliquei-firebase-init.js`), então testar num preview mexe nos
      dados reais de quem entra nele. Um projeto Firebase só para preview
      evita que um teste estrague a conta de alguém.
- [ ] **Teto de gastos**: orçamento com alertas no Google Cloud (Firebase +
      Gemini) e, se Vercel Pro, Spend Management.
- [ ] **E-mail verificado obrigatório**: rodar
      `scripts/backfill-email-verification.js --dry-run` com a credencial de
      produção; se poucos pendentes, `EMAIL_VERIFY_ENFORCE=true` na Vercel e
      promover `firestore.rules.enforced` (AUDITORIA.md, A2).
- [ ] **Nota fiscal** das assinaturas (Asaas + Contabilizei).
- [ ] **Data oficial de lançamento** no admin (Convites → Data de lançamento):
      conta o ano grátis dos testadores.
- [ ] **Marca** "Appliquei" no INPI.
- [ ] **Canal de suporte** e prazo de resposta.

## Decisões em aberto

- Benefício do testador nos Termos: "50% de desconto, sem prazo final,
  enquanto a conta existir" — confirmar.
- Aviso de 30 dias antes de mudar o preço (nos Termos) — manter ou tirar.
- Cupons promocionais (15/11/2026): os Termos não falam de cupom. Incluir
  na revisão jurídica: cupom não acumula, vale uma vez por conta, o desconto
  dura o número de mensalidades anunciado e depois volta ao preço cheio.
- Plano B se o advogado exigir credenciamento para a carteira sugerida.
- Carteira no celular numa tela (13/12/2026), escolhas feitas na
  implementação que valem confirmar: o `/demo` mostra a carteira com
  **empresas de exemplo** (BEXM4, LEXM11…) em vez de tickers reais com
  números inventados; a projeção desconta **inflação fixa de 4% ao ano**
  para dizer o valor em dinheiro de hoje; mudar uma resposta do perfil
  refaz a sugestão na hora (Aceito acima de 25% só vira Arrojado com o
  objetivo Aumentar patrimônio, a mesma regra do questionário).
- Patrimônio e Controle (07/11/2026), escolhas feitas na implementação que
  valem confirmar: o Patrimônio abre em **Líquido** quando há dívida; dívida =
  financiamentos ativos + faturas aberta/fechada não pagas (parcelas futuras
  ficam de fora); o número grande do Controle é a **sobra do mês** (a
  acumulada virou selo/linha). Proposta completa no canvas "Appliquei —
  Patrimônio e Controle".
- Início do celular como linha do mês (13/12/2026), escolhas feitas na
  implementação que valem confirmar: só no celular (o computador não muda);
  as abas Extrato e Projeção viram páginas "Lançamentos de <mês>" e
  "Próximos meses", e o detalhe das categorias vira "Para onde foi o
  dinheiro"; um aviso por vez na linha ("Mais N avisos" abre os outros);
  "Posso gastar?" compara com a sobra prevista do mês em visão; o lançamento
  escrito sem conta citada sai da conta principal, a mesma regra do bot.
- As três páginas do Início no celular (13/12/2026), escolhas feitas na
  implementação que valem confirmar: "contas fixas" = conta fixa, parcela e
  série (a regra de `lancamentoComprometido`); o "seu normal" é a média dos
  6 meses anteriores que tiveram gasto; o limite sugerido é o fixo do mês
  da categoria + o normal do dia a dia, arredondado para cima de 10 em 10, e
  vale para todo mês (não só o atual). Em Próximos meses, o dia a dia conta
  pelo normal com chave para desligar; a sobra é a de cada mês, sem somar a
  do mês anterior; o "Passado" sai no celular (cada mês passado se vê pelo
  seletor de mês; "4 anos" voltou para não ficar só no computador); mês sem
  nada lançado no fim da janela sai da conta, com aviso e "Lançar entrada
  fixa"; sem nada lançado depois do mês atual, a página diz "Ainda não dá
  para ver" e os sonhos usam a sobra dos últimos meses. Em Lançamentos, os dias depois de hoje somem da lista (estão na
  linha do mês) e voltam durante a busca; fatura com mais de 5 compras
  mostra 4 e "Mais N compras"; "Não uso mais" numa assinatura só a tira do
  aviso (o app não cancela).
- Meu patrimônio no celular numa tela só (13/12/2026), escolhas feitas na
  implementação que valem confirmar: a reserva conta, por padrão, o saldo em
  conta e a classe Reserva de Emergência; Renda Fixa, Ações e FIIs e
  Previdência entram se o usuário marcar (a escolha fica no aparelho e vale
  também no computador, em "O que conta como reserva?"). Sem o seletor
  Líquido/Bruto no celular: a frase mostra os dois. "Lançar como conta fixa"
  cria uma despesa fixa por parcela que falta, do mês que vem até a última,
  no dia e na conta escolhidos, com Desfazer. "E daqui a um ano?" mostra só
  sobra, guardado e dívida, sem rendimento nem patrimônio futuro. A queda de
  dezembro no gráfico (−R$ 5.759 no demo) não é erro: o último ponto é hoje,
  dia 13, com aluguel, mercado e fatura pagos e o salário (dias 15 e 30) por
  entrar; a folha "Por que mudou?" agora diz isso.
- Vercel: fica no Hobby, um ambiente só, por enquanto (26/10/2026). Revisitar
  quando a receita justificar: os termos do Hobby são para uso não comercial,
  e o Pro tira o teto de 12 funções e dá o Spend Management.

## Código ainda não feito

- [ ] **Prova real do conserto do sync** (21/12/2026, DIAGNOSTICO-SYNC.md):
      depois do deploy, lançar no PC, abrir o celular que ficou no bolso,
      pagar uma conta antes de a tela atualizar e conferir no Firestore que
      os dois ficaram.
- [ ] **Backup que a pessoa baixa**: os Termos e as Dúvidas prometem um botão
      de backup que não existe na tela (só aparece dentro de "Recomeçar do
      zero" e "Excluir conta"), e `exportarDados()` não leva
      `appliquei_sonhos`.
- [ ] **`renderHistoricoAportesSonho` grava durante o render** (aportes
      antigos sem id ganham id e `salvarSonhos()` roda ao desenhar). Uma vez
      por aparelho; mover para a migração de boot.

- [ ] **Estorno feito à mão no painel da Asaas não revoga a janela paga**
      (achado em 14/12/2026, já era assim antes do botão). O acesso cai
      porque o último pagamento fica `REFUNDED`, mas `paidUntil` continua
      inteiro: se depois chegar outro aviso (fatura projetada apagada ou
      criada), o status muda e a janela libera a conta de novo. O estorno
      pelo botão do app já revoga a janela. Corrigir no webhook
      `PAYMENT_REFUNDED` (encolher `paidUntil` quando o estorno não veio do
      app) ou orientar o suporte a só devolver pelo app.
- [ ] **Limite de requisições em `/api/market`** (opcional, risco baixo:
      exige login e usa cache).
- [ ] **Patrimônio e Controle — o que o canvas propõe e ainda não entrou**
      (07/11/2026): liquidez da renda fixa (falta o campo de prazo de
      resgate); "por que mudou" separando proventos e amortização; gráfico do
      líquido no passado (reconstruir o saldo devedor pelo contrato).
- [ ] **Controle financeiro — o que sobrou da avaliação de UX** (11/11/2026):
      o "Cartão principal" ainda é criado sozinho no primeiro acesso (só
      deixou de ser anunciado no Falta pagar e no "Pagou com" enquanto não é
      usado — tirar de vez mexe no guia de primeiros passos e na aba Cartão);
      na fatura, "falta a conta que paga" aparece em dois lugares em vez de
      um aviso único com botão; data já preenchida só vale para saída
      variável no mês corrente (nos outros casos a data muda o vencimento ou
      o mês do lançamento: decidir a regra antes de ampliar).
- [ ] **Meu patrimônio — o que sobrou da avaliação de UX** (11/11/2026): a
      variação ao lado do patrimônio líquido ainda é a do bruto ("no que você
      tem"), porque não há histórico do saldo devedor; o eixo do gráfico não
      começa em zero.

## Feito

- 22/12/2026 · branch `claude/pensive-heisenberg-iqk3kp` — **Sync deixa de
  apagar o que outro aparelho lançou.** O celular com a cópia de horas antes
  (volta do segundo plano, rede lenta, aparelho novo, caixa do Telegram)
  gravava a lista velha por cima da nuvem, e sumiam lançamentos de cartão,
  entrada e saída, o "pago" de contas e parcelas de sonho. Agora o servidor
  recusa gravação feita sobre versão que ele já passou, e o aparelho mescla
  item a item e campo a campo antes de reenviar; o envio direto pelo SDK saiu;
  o app não grava na janela do reload; a caixa do Telegram espera a versão
  atual. Sem endpoint novo. INV-29 no mapa de integrações. Junto: parcela de
  sonho cujo sonho sumiu pode ser excluída do Controle (antes mandava para
  "Meus sonhos", vazio), e quitar conta sem banco pergunta "Sai de" (já na
  principal) em vez de jogar o dinheiro em "A reconciliar".

- 14/12/2026 · branch `claude/inspiring-cannon-d5f4fm` — **Desistência em 7
  dias pelo app** (CDC art. 49), no lugar do reembolso manual. Em Minha
  assinatura aparece "Desistir e receber de volta" até as 23:59 (Brasília)
  do 7º dia depois do primeiro pagamento, com o valor e como o dinheiro
  volta (cartão: estorno na fatura; Pix: na conta; boleto: link da Asaas
  para informar a conta). Ao confirmar: a assinatura para na Asaas, cada
  pagamento é estornado pelo valor integral (inclusive a renovação
  antecipada), a janela paga é revogada, o cashback que o pagamento gerou
  para quem indicou cai na hora e o Applicash que o usuário tinha usado
  volta ao saldo. Quem pagou durante a avaliação grátis volta a ela pelos
  dias que faltavam. Se a Asaas recusar o estorno, nada se perde: o pedido
  fica registrado e "Tentar de novo" vale mesmo depois do prazo. Avisos
  atrasados de um pagamento já devolvido não liberam mais a conta. Um toque
  duplo devolve uma vez só. Sem endpoint novo (`/api/billing/cancel` com
  `op: 'arrependimento'`). Corrigido junto: depois de cancelar, Minha
  assinatura ainda mostrava "Renovação automática" e a próxima cobrança.
  Termos de Uso v2026-12-14 apontam para o botão (todos aceitam de novo).

- 13/12/2026 · branch `claude/inspiring-cannon-d5f4fm` — Carteira sugerida
  no celular numa tela só, sem rolar: "Onde colocar os R$ X de dezembro?"
  respondido em uma frase (o dinheiro retido por falta de indicadores fica
  fora dela e aparece num aviso com "Tentar de novo"), Hoje × Alvo em duas
  barras, as classes com o que recebem, quanto já foi registrado no mês e
  três perguntas: **Por que esses ativos?** (lentes e pesos dos pilares),
  **Como teria ido?** (a simulação do computador, inteira) e **De onde vêm
  os dados?** (cobertura por classe e a procedência). Cada classe e cada
  ativo abrem numa folha (o que é a classe, os ativos com nota, Registrar
  compra, Trocar e Desfazer a troca, o cartão do ranking aberto). O chip
  do perfil abre "Seu perfil e o aporte": cada resposta muda sozinha, o
  aporte em valores prontos ou Outro, a divisão e Personalizar com − e +.
  Projeção longa também em dinheiro de hoje. `/demo` com carteira de
  exemplo. A paridade (`e2e/_paridade.js`) agora responde o questionário e
  compara a carteira pronta, não só o questionário.

- 13/12/2026 · branch `claude/inspiring-cannon-d5f4fm` — Meu patrimônio no
  celular numa tela só, sem rolar: "Seu patrimônio é de R$ X. São R$ bruto
  menos R$ dívidas", a variação com "Por que mudou?", o gráfico pequeno, a
  barra e os quadrinhos Em conta / Investido / Bens (cada um abre o detalhe
  numa folha, com Transferir, nova conta, novo bem, carteiras e proventos), e
  três perguntas: **O que você deve?** (dívidas, "E se eu adiantar?" com
  Registrar e aviso quando a parcela do financiamento não está nos
  lançamentos, com "Lançar como conta fixa"), **Aguenta um imprevisto?**
  (meses de reserva, o que conta como reserva e "Guardar como sonho") e
  **E daqui a um ano?** (sobra, guardado e a dívida que cai). Em
  Lançamentos, "A conta do mês" (o que entrou menos contas fixas, dia a
  dia, cartão, investimentos e sonhos, com fixo/variável como filtro) e o
  link Lançamentos no topo do Início. Corrigido: o cadastro e o aporte de
  sonho abertos fora de Meus sonhos (do Início ou do Patrimônio) ficavam
  invisíveis.

- 13/12/2026 · branch `claude/inspiring-cannon-d5f4fm` — As três páginas do
  Início no celular (`web/appliquei-inicio-paginas.js`), cada uma respondendo
  uma pergunta. **Para onde foi o dinheiro**: "de cada R$ 100 que entraram"
  em contas fixas, dia a dia, guardou e sobrou; o dia a dia por categoria
  contra o seu normal, com "Usar o normal como limite" (todas de uma vez,
  mostrando como fecha o mês que vem e onde cortar); a folha de cada
  categoria com 7 meses, o que pesou e o limite; onde mais gastou pelo nome;
  e "Todo mês, antes de gastar" com a assinatura que não está como fixa
  (Virar conta fixa / Não uso mais). **Próximos meses**: "Vai faltar
  dinheiro?", a sobra de cada mês num gráfico só com o que muda numerado,
  a conta de cada mês num toque, "Quando dá?" para uma compra (juntando ou
  em 10x, com simulação no gráfico e "Criar como sonho") e os sonhos nesse
  ritmo. **Lançamentos**: Entra / Sai / Guarda como filtros, "Para arrumar"
  (sem categoria com sugestão, possível repetido) e "Buscar ou lançar" na
  barra de baixo ("mercado" busca; "mercado 52,90" mostra o que vai lançar e
  quanto foi nos outros meses). Paridade com o computador (trava
  `e2e/paridade-mobile.spec.js`): "E se…?" (simular compra ou entrada) na
  conta de cada mês, "Lançar entrada fixa" quando a renda para, "Ver todos
  os limites e a soma" (montar o plano), o saldo trazido com "Ajustar" em
  Como o mês deve fechar, e a gaveta Filtros com os seis tipos do extrato
  (Cartão, Investimentos e Sonhos sozinhos viram etiqueta removível).

- 13/12/2026 · branch `claude/inspiring-cannon-d5f4fm` — Início do celular
  numa linha do mês (`web/appliquei-inicio-linha.js`): o que já passou
  recolhido, "Você está aqui" no dia de hoje com o saldo das contas e o
  Conferir, as contas dia a dia agrupadas por semana com Pagar e "Pagar as N"
  na semana atual, a fatura do cartão no dia em que fecha, "onde aplicar" no
  aporte e o fim do mês com a sobra prevista. No topo, "Posso gastar?" (cabe,
  quanto cabe, ou passar para o cartão). Embaixo, lançar escrevendo como no
  Telegram ("ifood 45 ontem"), com o que muda antes de confirmar e Desfazer
  (o intérprete do bot passou para `web/appliquei-parser-lancamento.js` e o
  servidor usa o mesmo arquivo). Os avisos do "O que notamos" viram placas
  com o botão que resolve (limite sugerido, virar conta fixa, foi exceção).
  "Como o mês deve fechar" junta a sobra contra a média, as categorias que
  mudaram, o que os sonhos pedem e o que fazer com a sobra no dia 31.

- 15/11/2026 · branch `claude/youthful-planck-30bkak` — Cupons promocionais
  com e sem prazo (admin → Cupons): desconto por N mensalidades ou para
  sempre, ou dias grátis; janela de resgate, limite de usos, público
  (novos/todos), pausar. Não acumula com convite/indicação. Falta: decidir a
  primeira campanha e citar cupons nos Termos (ver "Decisões em aberto").

- 11/11/2026 · branch `claude/quirky-knuth-dsn1kf` — Meu patrimônio com menos
  informação de uma vez (computador): de sete cartões para o topo (número,
  gráfico, Por que mudou e Fôlego) mais o balanço, que abre um detalhe por vez
  ao lado — bancos, classes ou bens; "Por que mudou" segue o período do
  gráfico e não lista parcela zerada; no celular, "Você tem" saiu do vermelho.
  No celular: as linhas do balanço abrem o detalhe no lugar (bancos, classes,
  bens) e os três blocos repetidos abaixo saíram; "Por que mudou" também
  segue o período do gráfico.

- 11/11/2026 · branch `claude/quirky-knuth-dsn1kf` — Avaliação de UX do
  Controle financeiro, 1ª leva: o "Pagar" do painel Falta pagar não fazia
  nada no computador (agora abre valor e dia na própria linha); selo
  "ATRASOU" legível no celular; extrato sem rolagem interna e com as ações à
  vista; erro de validação no próprio campo do lançamento; alerta de conta
  vencida com nome, valor, data e atalho; "Adiar" com Desfazer; extrato vazio
  por filtro com o caminho de volta; botões de excluir em vermelho; números
  da Saúde do mês em formato brasileiro e texto quando não há dados; títulos
  da projeção no passado; "Transferir" na cor primária; rótulos por extenso
  no cartão e texto das Metas sem contradição.
  2ª leva: data de hoje já preenchida na saída variável do mês corrente;
  janela própria para "Ajustar" o saldo anterior (era o `prompt()` do
  navegador); "Pagar" também no celular (era "Baixar") e "Saída/Entrada" no
  menu do "+"; conta vazia no computador com "Comece por aqui" no lugar dos
  blocos zerados; cartão da sobra com Entrou, Já pago e Falta pagar; "Pagar"
  escrito na linha do extrato; ano no eixo da projeção acima de 12 meses.

- 07/11/2026 · branch `claude/intelligent-ritchie-6o5r6m` (2ª leva) — Faturas
  do cartão no layout novo (limite, parcela, comprometido); folha do
  lançamento no celular (pagar, outro valor, adiar, só este mês); limite por
  categoria e Metas do mês em % (réguas da Saúde do mês); nova conta em grade
  de instituições, editar conta com arquivar; conferir saldo com "lançar a
  diferença"; novo bem em passos com busca FIPE única; painel do bem com
  "quanto já é seu", financiamento e registro de antecipação — que também
  corrige as parcelas do Controle (prazo menor tira as do fim, parcela menor
  muda o valor), com Desfazer.
- 08/11/2026 · mesma branch — Projeção nova: resumo (quanto terá, menor
  ponto, sobra média), linha da sobra acumulada, alerta do mês negativo com
  o motivo, aviso de receita não lançada, entra × sai, "o que muda", mês a
  mês com o comprometido e o "E se…?" para testar uma compra ou entrada.
- 07/11/2026 · branch `claude/intelligent-ritchie-6o5r6m` — Patrimônio: web com
  líquido/bruto, linha do tempo, balanço tem/deve, "por que mudou", fôlego,
  classes em lista, contas sem lista duplicada; celular com lista de
  instituições, 1M, dívidas e "gerenciar contas". Controle: sobra do mês em
  destaque nos dois, "Saúde do mês" com os critérios do termômetro, gastos por
  categoria × média, projeção em barras no web, sem os valores repetidos.

- 26/10/2026 · produção — Applicash desligado (tela: `APPLICASH_ATIVO` no
  `<head>` do app; servidor: `APPLICASH_ENABLED`); "Pro + IA" fora da landing e
  do app (um plano só); Asaas: ambiente pela chave, erro claro com chave e URL
  trocadas, troca automática do cliente do sandbox no `/subscribe`.
- 11/10/2026 · #153 — Termos de Uso + aceite registrado no servidor; Política
  com Telegram/Gemini/GitHub; termo do testador; Sentry sem dados pessoais;
  "sugestão" no lugar de "recomendação"; selo Beta; razão social e CNPJ.
- 11/10/2026 · #154 — Excluir a própria conta (testado em produção); limite de
  tentativas de pagamento (teste de cartão).
- 12/10/2026 · caça de furos em pagamentos e cupons (`npm run cacar:pagamentos`,
  semanal no GitHub) — 8 defeitos de dinheiro/fraude corrigidos.
- 13/10/2026 · tela de Faturas do cartão (fatura paga não some mais) e
  extrato por data, agrupado por dia, com o cartão numa linha por fatura.
- Já existia — antifraude do Applicash (aparelho, CPF, limite de cadastro por IP).
