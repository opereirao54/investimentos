# Algoritmo: distribuição do Reel da regra 50-30-20

Feito em seg 30/11/2026, ~10h15 (Brasília). Appliquei Explica · faltam 33 dias ·
19h nas três redes · voz Sulafat · Beto (mau exemplo) e Lia (bom exemplo).
Base: `roteiro-v1.md` (ainda não aprovado). **Só proposta: o fundador decide**
o gancho, a capa e os textos.

De onde vem cada afirmação: **[DADO]** métricas já registradas em
`marketing/metricas/LEIAME.md`; **[BUSCA]** pesquisa na web feita hoje;
**[HIPÓTESE]** ainda não testado.

## 0. O que pesa neste Reel

- [DADO] Os Reels que seguraram têm **algo concreto na 1ª frase** e movimento
  no quadro 0 (gasolina 12,5 s; GTA 8,7 s). Os que abriram com cara de anúncio
  ou com a marca em destaque ficaram em 2,5–3,4 s.
- [DADO] Quase toda view vem de quem não segue. O que decide é o tema ser
  reconhecido no 1º segundo e a busca entender do que se trata.
- [BUSCA] O tema é bem pesquisado e já viralizou no TikTok. Os termos que
  aparecem nos títulos de quem ranqueia (Serasa, InfoMoney, Nubank, PagBank,
  Estado de Minas, Catraca Livre):
  - **"regra 50 30 20"** / "método 50 30 20";
  - **"como dividir o salário"** (o termo mais repetido);
  - "como organizar o salário" / "organização financeira";
  - "sobrar dinheiro no fim do mês" / "o salário durar até o dia 30";
  - "salário líquido" (todos frisam que a conta é sobre o líquido).
- [BUSCA] As mesmas fontes dizem que a regra **não cabe em todo orçamento**
  (Serasa sugere 60-20-20 ou 70-20-10 para renda apertada). Vale uma linha
  honesta na legenda: protege a marca e puxa comentário.
- Contexto do dia: 30/11 é o prazo legal da **1ª parcela do 13º** (Lei
  4.749/1965). Não troca o tema; pode entrar como frase de apoio no comentário
  ou no envio ("vale pro 13º também"). [HIPÓTESE] Se o fundador quiser.

**Onde colocar as palavras:** "50 30 20" e "dividir o salário" na **1ª fala**,
no **texto do quadro 0**, na **capa**, na **1ª linha da legenda** e no
**título do Shorts**. Mesma frase nos cinco lugares.

## 1. Gancho do segundo 0 e capa (escolher uma opção)

A capa usa `capa.js` com `"explica": true` (faixa verde APPLIQUEI EXPLICA em
cima). No recorte 3:4 da grade (1080×1440, ao centro) a frase tem de caber em
3 linhas, sem encostar na faixa nem no selo "Faltam 33 dias". Conferir o
recorte antes de entregar.

### Opção A: palavra de busca primeiro (recomendada)

- **Fala (0 s):** "Regra cinquenta, trinta, vinte: como dividir um salário de
  três mil." (e segue: "Mil e quinhentos, novecentos e seiscentos.")
- **Tela (quadro 0):** `COMO DIVIDIR O SALÁRIO` em cima, `R$ 3.000` já se
  partindo nas 3 barras 50/30/20.
- **Capa:**
  ```json
  { "explica": true,
    "frase": "Como dividir<br>o salário:<br><em>50-30-20</em>",
    "apoio": "R$ 3 mil em 3 potes" }
  ```
- Por quê: os dois termos mais buscados na 1ª frase e na capa, com o número
  logo depois. É o que a busca do TikTok e do YouTube leem.

### Opção B: o número primeiro (é o roteiro v1, com a palavra-chave)

- **Fala (0 s):** "Ganha três mil? Divide em três: mil e quinhentos,
  novecentos e seiscentos. É a regra cinquenta, trinta, vinte."
- **Tela (quadro 0):** `R$ 3.000` se partindo, e `REGRA 50-30-20` escrito em
  cima desde o 1º quadro (no v1 o nome da regra só aparece aos 5 s).
- **Capa:**
  ```json
  { "explica": true,
    "frase": "Ganha <em>R$ 3 mil</em>?<br>Divide em<br>3 potes.",
    "apoio": "A regra 50-30-20" }
  ```
- Por quê: concreto e pessoal, como a gasolina. Ponto fraco: "50-30-20" só no
  apoio, em letra menor, e quem não ganha R$ 3 mil pode se sentir de fora.

### Opção C: a dor do fim do mês

- **Fala (0 s):** "Seu salário acaba antes do dia trinta? Divide em três:
  cinquenta, trinta, vinte."
- **Tela (quadro 0):** calendário no dia 20 com o saldo zerando, e `REGRA
  50-30-20` aparecendo.
- **Capa:**
  ```json
  { "explica": true,
    "frase": "O salário<br>acaba no <em>dia 20</em>?",
    "apoio": "A regra 50-30-20 em 30 segundos" }
  ```
- Por quê: dor que a pessoa reconhece e termo buscado ("salário durar até o
  dia 30"). Ponto fraco: já usamos "dia 20" no Reel do salário de 06/11, e o
  número da conta só chega depois.

**Recomendação: A.** Junta a palavra que se pesquisa com o número no 1º
segundo e não repete o gancho de 06/11. Dois ajustes no roteiro, valem para
qualquer opção (o roteirista decide):

1. Dizer "**salário líquido**" uma vez (todas as fontes frisam; evita
   comentário corrigindo).
2. Fechar com o CTA combinado, "**Salva pra fazer a conta com o seu salário. E
   segue pra não perder.**", no lugar de "segue o Appliquei".

## 2. Textos das três redes

Os textos abaixo seguem a **opção A**. Se o fundador escolher B ou C, trocar
só a 1ª linha (IG e TikTok) e o título do Shorts pela frase da opção.
Números conferidos com o roteiro: 50% de 3.000 = 1.500; 30% = 900; 20% = 600;
600 × 12 = 7.200.

### Instagram (Reel, 19h)

1. Novo Reel › o vídeo do salário de R$ 3.000 se partindo em 3 potes.
2. Capa: Editar capa › Adicionar da galeria › a imagem verde "Como dividir o
   salário: 50-30-20". Conferir o recorte 3:4 da grade.
3. "Carregar na qualidade mais alta" ligado.
4. Colar a legenda, publicar às 19h (ou agendar) e fixar o comentário (seção 3).

```
Como dividir o salário: a regra 50-30-20. 🫙
Recebe R$ 3.000 líquidos? Divide em três potes:
• 50% (R$ 1.500) pras contas da casa: aluguel, mercado, luz, transporte;
• 30% (R$ 900) pro que você gosta: o lanche, a série, a saída de sexta;
• 20% (R$ 600) pro futuro: reserva, dívida, objetivo.
O Beto chama tudo de necessidade, até o delivery de todo dia. No fim do mês, o pote do futuro tá vazio.
A Lia separa os R$ 600 primeiro, no dia que o salário cai. Em um ano, são R$ 7.200 guardados, sem contar rendimento.
📌 Regra de bolso: na dúvida se é necessidade, pergunta se dá pra viver um mês sem. Dá? É desejo.
A regra é um ponto de partida: se as contas da casa passam de 50%, começa com 10% pro futuro e vai subindo.
Salva pra fazer a conta com o seu salário e manda pra quem diz que nunca sobra. 🔖
💡 Appliquei Explica: a conta do dia a dia, toda segunda e sexta.
⏳ Faltam 33 dias. Segue pra não perder.
Conteúdo educacional, não é recomendação. Valores de exemplo. Personagens fictícios.

#regra503020 #organizacaofinanceira #salario #educacaofinanceira #financaspessoais
```

### TikTok (19h)

1. Enviar o vídeo original; capa = primeiro quadro (já é a capa).
2. "Permitir upload em alta qualidade" ligado.
3. Colar a legenda, publicar e fixar o comentário.

```
Como dividir o salário: regra 50-30-20. 🫙 De R$ 3.000 líquidos: R$ 1.500 pras contas, R$ 900 pro que você gosta e R$ 600 pro futuro, separados primeiro. Segue pra não perder. ⏳ Faltam 33 dias. Conteúdo educacional, valores de exemplo.

#regra503020 #comodividirosalario #organizacaofinanceira #educacaofinanceira #financaspessoais
```

### YouTube Shorts (19h)

1. Enviar o vídeo original; no app do YouTube, escolher o primeiro quadro
   como capa.
2. Título e descrição abaixo; publicar.

Título (60 caracteres):

```
Como dividir o salário? A regra 50-30-20 em 30 segundos #shorts
```

Descrição:

```
De R$ 3.000 líquidos: 50% pras contas da casa, 30% pro que você gosta e 20% pro futuro, separados no dia que o salário cai. Regra de bolso: dá pra viver um mês sem? Então é desejo. Inscreva-se para a próxima conta.

Conteúdo educacional, não é recomendação. Valores de exemplo. Personagens fictícios.

#regra503020 #organizacaofinanceira #educacaofinanceira
```

Notas sobre as hashtags:

- [HIPÓTESE] `#regra503020` e `#comodividirosalario` são a escrita em
  português do que se pesquisa; não consegui medir o volume de cada tag
  (TikTok sem API aberta). Quem posta pode digitar "50 30 20" e "como dividir
  o salário" na busca do TikTok e mandar o print das sugestões: se aparecer
  outra grafia mais usada, troca.
- Nada de `#503020rule` (inglês), tag em espanhol, `#política`,
  `#appliquei`, nome de outro criador ou de banco, e nada de "##".

## 3. Comentário fixado (1ª hora)

Recomendado (opinião rápida, fácil de responder, e puxa discordância boa):

```
Delivery é necessidade ou desejo? 🍔 Responde aqui 👇
```

Alternativa (resposta com número):

```
Quanto do seu salário vai pro pote do futuro hoje: 0%, 10% ou 20%? 👇
```

Responder todos na 1ª hora, de preferência com uma pergunta de volta ("e o
mercado do mês, cabe nos 50%?"), para a conversa render mais de um comentário
por pessoa. [DADO] Zero comentários desde 09/11: pergunta de uma palavra é o
teste mais barato.

## 4. Checagem (CVM, CDC, CONAR)

- Sem "recomendação", "garantido", "renda passiva" ou promessa de ganho; os
  R$ 7.200 são soma simples, "sem contar rendimento". ✔
- O app não aparece nem é citado como pronto; só a contagem "Faltam 33 dias".
  Nada de urgência inventada. ✔
- Aviso educacional, "valores de exemplo" e "personagens fictícios" nas três
  redes. ✔
- A ressalva "a regra é um ponto de partida" evita vender a divisão como
  fórmula que serve para todos. ✔
- Fonte da regra no roteiro (Warren e Tyagi, *All Your Worth*, 2005). Não
  precisa ir na legenda.

## 5. O que medir (24 h, com o analista)

- Tempo médio, pulados e envios contra o News de 25/11 e a gasolina.
- Salvamentos: tema "salva pra fazer a conta" é o melhor candidato até agora
  a quebrar o 1 salvo da vida da conta.
- TikTok e YouTube: quanto veio da **Busca** (print da origem do tráfego).
  É o teste de que as palavras do gancho funcionam.

## Fontes [BUSCA, 30/11]

- [Serasa: método 50-30-20](https://serasa.com.br/score/blog/metodo-50-30-20-como-utilizar) ·
  [Serasa: como dividir o salário](https://www.serasa.com.br/minhas-contas/blog/como-dividir-o-salario/)
- [InfoMoney: regra 50-30-20](https://www.infomoney.com.br/?p=235855) ·
  [Nubank](https://blog.nubank.com.br/regra-50-30-20/) ·
  [PagBank](https://blog.pagbank.com.br/regra-50-30-20)
- [Gazeta SP: como dividir seu salário para sobrar dinheiro](https://www.gazetasp.com.br/gazeta-mais/adeus-aperto-como-dividir-seu-salario-para-sobrar-dinheiro-no-fim-do/)
- [Catraca Livre: a regra que viralizou](https://catracalivre.com.br/noticias/a-regra-que-viralizou-porque-divide-seu-salario-de-um-jeito-que-sempre-sobra-dinheiro/) ·
  [Catraca Livre: salário durar até o dia 30](https://catracalivre.com.br/noticias/a-regra-dos-50-30-20-que-faz-o-salario-durar-ate-o-dia-30-sem-desespero/)
- [Estado de Minas: como organizar o salário](https://www.em.com.br/economia/2026/08/7473027-quinto-dia-util-de-agosto-como-organizar-o-salario-para-nao-passar-aperto.html)
