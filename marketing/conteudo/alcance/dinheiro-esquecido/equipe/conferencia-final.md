# Conferência final: "O novo app da Caixa acha dinheiro esquecido?" (Appliquei News, qua 02/12/2026, Reel às 19h)

Pauteiro, só proposta: nenhum arquivo do vídeo foi alterado. Conferido: `narracao.json` (fala), `video.html` (tela), `pacote.md` (legendas), `equipe/pauteiro.md` e `COMBINADOS.md`.

## Como ler as marcas

- **[abri]**: a página abriu e eu li o texto (o WebFetch devolve um resumo da página; as aspas curtas são do texto).
- **[trecho]**: só o resumo ou trecho que o WebSearch devolveu, com o link do resultado.
- **Não abriu** (DNS bloqueado neste ambiente, `getaddrinfo ENOTFOUND`): tecnoblog.net, exame.com, www.caixa.gov.br, www.gov.br, www.bcb.gov.br, valoresareceber.bcb.gov.br, ncnews.com.br, www.tnh1.com.br. O archive.org também é bloqueado.
- **Abriu**: Agência Brasil (a 1ª tentativa deu HTTP 500, a 2ª e a 3ª abriram) e Metrópoles.

## 1. O que PRECISA mudar antes das 19h

| # | Onde | Hoje | Problema | Proposta exata |
|---|---|---|---|---|
| 1 | **Fala, cena 2** (6,9 a 14,2 s) e legenda sincronizada | "São seis bilhões ainda **sem dono**." | Os R$ 6,03 bi **têm dono**: são valores de 26,84 milhões de CPFs e CNPJs identificados (24,61 mi de pessoas e 2,23 mi de empresas, segundo a Agência Brasil). A Agência Brasil diz "ainda não sacaram R$ 6,03 bilhões em recursos esquecidos". "Sem dono" também alimenta o boato de que o dinheiro "vira do governo". | **"São seis bilhões ainda a receber."** Tem uma sílaba a mais que "sem dono" ("dono" começa em 13,68 s; a cena 2 vai até 14,2 s e a 3 começa em 14,5 s), então confira no corte que não passa de 14,4 s. Casa com o nome "Valores a Receber" e com o cartão da tela ("R$ 6,03 bi a receber"). Mexe em `narracao.json`, no `NAR` e no `PAL` de `video.html`, e em `legenda.json`. Se não houver tempo de regravar o áudio, não é erro de número nem de risco jurídico, mas **não é fiel**: aí fixe no comentário "O dinheiro tem dono: é de quem aparecer no CPF consultado."|
| 2 | **Tela, cena 4** (`.lb`) | "69,5% dos valores: até R$ 10" | O 69,51% é a **fatia dos beneficiários** (quantidade de pessoas e empresas), não a fatia do dinheiro. "Dos valores" pode ser lido como "69,5% do montante é até R$ 10". Isso está errado e **muda o sentido**. A Agência Brasil [abri] diz "69,51% têm valores a receber de até R$ 10". | **"69,5% de quem tem valor: até R$ 10"** (cabe na linha de 38 px, são 33 caracteres contra os 28 de hoje). Alternativa curta: "69,5% dos casos: até R$ 10". |
| 3 | **Legenda Instagram** (pacote.md, linha 31) | "A maioria dos valores é pequena (quase 7 em cada 10 têm até R$ 10)" | Mesmo problema: "7 em cada 10" de quê? | **"A maioria é pouco: quase 7 em cada 10 beneficiários têm até R$ 10 a receber, segundo o BC."** |
| 4 | **Tela, cena 2** (`.peq` do cartão "O caminho oficial") | "R$ 6,03 bi a receber · dados do BC de 10/11/2026" | "Dados de 10/11" soa como data-base. A Agência Brasil não informa data-base; o SBT News e a Tribuna do Sertão dizem que os dados são de **setembro**. O dia 10/11 é o da **divulgação**. | **"R$ 6,03 bi a receber · divulgado pelo BC em 10/11/2026"**. O texto da cena 4 ("divulgados em 10/11/2026") e o aviso final já estão certos. |
| 5 | **Legendas das 3 redes** (linhas 37 e 53 do pacote.md) | "⏳ Faltam 31 dias. Segue pra não perder." | Colada em um texto sobre dinheiro esquecido, parece **prazo para consultar**. O BC não fixou prazo novo. A contagem é do lançamento do app. O formato "⏳ Faltam X dias…" é exigido pelo COMBINADOS. | **"⏳ Faltam 31 dias para o lançamento do Appliquei. Segue pra não perder."** (Instagram e TikTok). O selo do vídeo não muda. |

Melhorias baixas, só se for re-renderizar de qualquer jeito:

- **Tela, cena 3, passo 3:** trocar "conta gov.br + chave Pix" por "**conta gov.br (prata ou ouro) + chave Pix**". Quem tem conta bronze trava no resgate. Fonte: gov.br [trecho].
- **Tela, cena 5, `g2`:** trocar "o Banco Central não manda link nem liga" por "**o Banco Central não manda link nem entra em contato**". O texto do BC é "NÃO envia links NEM entra em contato"; "liga" é mais estreito (deixa de fora WhatsApp e SMS).
- **Tela, cena 1** (chip "são saldos das suas contas") e **aviso final** ("O app da Caixa mostra saldos das contas na Caixa."): são afirmações sem atribuição, na voz do vídeo. Proposta: "**segundo a Caixa: saldos das suas contas**" e "**Segundo a Caixa, o app mostra saldos das contas na Caixa.**" A fala já atribui ("A Caixa diz").
- **Legenda, 1ª frase da Caixa:** na fala fica como está. Na legenda escrita dá para ser mais completo: "**A Caixa diz que os valores que aparecem são recursos dos próprios clientes, em suas contas, e não uma função de resgate de dinheiro esquecido.**" (nota ao Tecnoblog, [trecho]).

## 2. Afirmação por afirmação

### 2.1 Fala (`narracao.json`), por cena

| Cena | Frase | Veredito | Fonte / observação |
|---|---|---|---|
| 1 | "O novo app da Caixa acha dinheiro esquecido?" | **OK** (pergunta) | É a pergunta que o Tecnoblog, a Exame e o O Tempo respondem de modos diferentes. Não afirma nada. |
| 1 | "A Caixa diz que ele mostra o saldo das suas contas." | **OK, com ressalva** (paráfrase fiel, não é citação) | A nota da Caixa ao **Tecnoblog** (o SBT News relata a mesma posição; a Exame também, segundo o `pauteiro.md` da tarde, que não conferi): os valores vistos "correspondem a recursos dos próprios clientes, disponíveis em suas contas" e "não estão relacionados a uma funcionalidade específica de resgate de 'dinheiro esquecido'". [trecho]: resumos de busca idênticos em 2 consultas independentes (Tecnoblog e SBT News), mais a Exame via pauteiro. Não abri a nota original. A Caixa disse isso sobre **o que os clientes encontraram**, não como slogan do app. "Mostra o saldo das suas contas" é um resumo justo. A metade "não é função de dinheiro esquecido" é o que responde ao gancho; vai na legenda (ver proposta acima). |
| 2 | "Pra procurar em qualquer banco, o caminho é o Valores a Receber, do Banco Central." | **OK** | Agência Brasil 10/11/2026 [abri]: serviço do BC, "instituições financeiras". Mixvale e O Tempo [trecho]: conta encerrada e outras instituições ficam no SVR. "Qualquer banco" cobre bancos, consórcios e cooperativas; vale a nuance de que não cobre FGTS nem PIS/Pasep, que fica fora do vídeo. |
| 2 | "São seis bilhões ainda sem dono." | **AJUSTAR** | Ver item 1 acima. Número: R$ 6,03 bi, "seis bilhões" é arredondamento aceitável; "mais de seis bilhões" seria mais exato. |
| 3 | "É de graça: site do Banco Central, CPF e data de nascimento." | **OK** | "Totalmente gratuitos. NÃO faça qualquer tipo de pagamento." (BC, [trecho]). Agência Brasil [abri]: "a consulta e o pedido de devolução são gratuitos". CPF e data de nascimento: gov.br [trecho]: "Pessoa física, use CPF e data de nascimento"; Caixa FAQ [trecho] idem. **Sobre login:** a primeira consulta é feita **sem login gov.br** e informa se há ou não valor (gov.br e 2ª fonte, [trecho]). Só o detalhe e o pedido exigem gov.br. A frase não promete o contrário. Não abri a página do SVR hoje (DNS); a Agência Brasil [abri] não menciona login. |
| 3 | "Tem valor? Pede a devolução com gov.br e chave Pix." | **OK** (com acréscimo opcional "prata ou ouro") | gov.br [trecho]: "para solicitar a devolução via SVR, será necessário possuir uma chave Pix"; pedido com conta gov.br **nível prata ou ouro** (gov.br e Caixa, [trecho]). Prazo de 12 dias úteis não entra no vídeo (correto, não está confirmado como garantia). |
| 4 | "Desde dois mil e vinte e dois, mais de dezesseis bilhões já voltaram." | **OK** | Agência Brasil 10/11/2026 [abri]: "o Banco Central já devolveu R$ 16,75 bilhões a 44,91 milhões de beneficiários" desde o início de 2022. "Já voltaram" (voz passiva) é neutro. Quem recebeu: pessoas físicas e jurídicas (a matéria diz "beneficiários"). |
| 4 | "A maioria é pouco, mas vale conferir." | **OK** | 69,51% têm até R$ 10 (Agência Brasil [abri]). Não promete valor. |
| 5 | "Cuidado: o Banco Central não manda link, não liga e não cobra taxa." | **OK** (paráfrase; melhor "não entra em contato") | Texto do BC [trecho], na página do gov.br e nas matérias: "O Banco Central NÃO envia links NEM entra em contato com você para tratar sobre valores a receber ou para confirmar seus dados pessoais." e "NÃO faça qualquer tipo de pagamento". Agência Brasil 10/11/2026 [abri]: "não envia links, não entra em contato… e não pede senhas ou dados pessoais". "Não liga" é parte do "não entra em contato"; correto, mas mais estreito. "Não cobra taxa" decorre de "totalmente gratuitos". |
| 5 | "Quem pede pagamento é golpe." | **OK** | Consistente com o BC: quem cobra "taxa" para liberar o valor é golpe (alertas do BC via InfoMoney, Folha PE, O Povo; ver datas na seção 3). |
| 6 | "Manda pra quem nunca conferiu. E segue o Appliquei." | **OK** | CTA, sem afirmação factual. Sem "invista" nem promessa. |

### 2.2 Tela (`video.html`)

| Cena | Texto | Veredito | Observação |
|---|---|---|---|
| 1 | "O novo app da Caixa acha dinheiro esquecido?" | **OK** | Pergunta, igual à fala. |
| 1 | "Saldo · exemplo / R$ 312,40 / conta e poupança na Caixa" | **OK** | Marcado "exemplo": sem dado real (LGPD). O visual é do vídeo, sem logo da Caixa. |
| 1 | Chip "são saldos das suas contas" | **AJUSTAR (baixa)** | Sem atribuição. Proposta: "segundo a Caixa: saldos das suas contas". |
| 2 | Cartão **Tecnoblog**: "Novo app da Caixa revela dinheiro esquecido por clientes" / 01/12/2026 | **Título OK [trecho]; data NÃO CONFIRMADA** | Título idêntico ao do resultado de busca ("Novo app da Caixa revela dinheiro esquecido por clientes • Tecnoblog"; o "• Tecnoblog" é o sufixo do site), aparece em 3 buscas. **Não consegui ver a data na página** (domínio bloqueado). Indícios de 01/12/2026: o Metrópoles [abri] publicou o assunto em 01/12/2026 às 20h34; NC News tem URL de 2026/12/01; Poços Já e Mercado&Consumo, 02/12. Isso é **consistente**, não é prova. **Ação (30 s, quem posta):** abrir o link do Tecnoblog e ler a data. Se não for 01/12, o cartão precisa de nova renderização antes das 19h. |
| 2 | Cartão **Agência Brasil**: "Dinheiro esquecido no sistema financeiro ultrapassa R$ 6 bilhões" / 10/11/2026 | **OK [abri]** | Título exato. Publicada em **10/11/2026 às 14h39 (Brasília)**. Link: https://agenciabrasil.ebc.com.br/economia/noticia/2026-11/dinheiro-esquecido-no-sistema-financeiro-ultrapassa-r-6-bilhoes |
| 2 | "O caminho oficial / Valores a Receber / Banco Central / GRATUITO" | **OK** | "Gratuito" é do BC (Agência Brasil [abri]; BC [trecho]). |
| 2 | "R$ 6,03 bi a receber · dados do BC de 10/11/2026" | **AJUSTAR** | Item 4 acima. |
| 3 | Passo 1: "Site do Banco Central / valoresareceber.bcb.gov.br" | **OK** | Ver seção 2.4. |
| 3 | Passo 2: "CPF e data de nascimento / para consultar" | **OK** | gov.br e Caixa FAQ [trecho]. |
| 3 | Passo 3: "Tem valor? Peça a devolução / conta gov.br + chave Pix" | **OK; AJUSTAR (opcional)** | Acrescentar "(prata ou ouro)". |
| 4 | "Já devolvido desde 2022 / R$ 16,75 bi / a 44,9 milhões de beneficiários" | **OK [abri]** | 16,75 bi e 44,91 mi, Agência Brasil. |
| 4 | "69,5% dos valores: até R$ 10" | **AJUSTAR** | Item 2 acima. |
| 4 | "a maioria é pouco, mas vale conferir" | **OK** | Idem fala. |
| 4 | "Dados do Banco Central, divulgados em 10/11/2026" | **OK** | A data é a da divulgação (Agência Brasil [abri]). |
| 5 | "Só o site oficial do BC / o Banco Central não manda link nem liga" | **OK; AJUSTAR (opcional)** | "nem entra em contato". |
| 5 | "Taxa para liberar o dinheiro / o BC não cobra" + carimbo "golpe" | **OK** | BC [trecho]. |
| 6 | Aviso: "Conteúdo educacional, sem recomendação. Dados do Banco Central divulgados em 10/11/2026 (Agência Brasil): R$ 6,03 bi a receber e R$ 16,75 bi devolvidos desde 2022. Consulta e devolução são gratuitas; o BC não envia links nem cobra taxa. O app da Caixa mostra saldos das contas na Caixa." | **OK** (com atribuição opcional à Caixa) | Cada número bate com a Agência Brasil [abri]. A última frase vale: "Segundo a Caixa, o app mostra saldos das contas na Caixa." |

### 2.3 Legendas (`pacote.md`)

| Trecho | Veredito | Observação |
|---|---|---|
| Instagram: "A Caixa diz que ele mostra o saldo das suas contas." | **OK** | Mesma ressalva da fala; pode usar a frase completa da seção 1. |
| "o caminho oficial é o Valores a Receber, do Banco Central. É gratuito:" | **OK** | "É gratuito, segundo o BC" é mais seguro, mas não é obrigatório. |
| "1️⃣ Site do Banco Central: valoresareceber.bcb.gov.br / 2️⃣ CPF e data de nascimento / 3️⃣ Tem valor? Peça a devolução com a conta gov.br e uma chave Pix." | **OK** | Acréscimo opcional: "(nível prata ou ouro)". |
| "Segundo o BC (dados divulgados em 10/11/2026): R$ 6,03 bilhões ainda a receber, e R$ 16,75 bilhões já devolvidos desde 2022." | **OK [abri]** | Números e data conferem. |
| "A maioria dos valores é pequena (quase 7 em cada 10 têm até R$ 10)" | **AJUSTAR** | Item 3 acima. |
| "⚠️ O Banco Central não manda link, não liga e não cobra taxa. Quem pede pagamento pra liberar dinheiro é golpe." | **OK** | Ver cena 5. |
| "⏳ Faltam 31 dias. Segue pra não perder." (IG e TikTok) | **AJUSTAR** | Item 5 acima. |
| "Fonte: Banco Central, via Agência Brasil (10/11/2026)." | **OK [abri]** | |
| TikTok: "gratuito, com CPF e data de nascimento. O BC não cobra taxa: quem pede é golpe." | **OK** | |
| Shorts (título e descrição): "O caminho oficial", "O BC não cobra taxa nem manda link: quem pede pagamento é golpe." | **OK** | |
| Aviso "ANTES DE POSTAR" (linhas 6 a 8) | **Manter** | Continua válido: a página do SVR não abriu de nenhum lugar daqui. |

### 2.4 Endereço valoresareceber.bcb.gov.br

- **É o endereço oficial.** A Agência Brasil 10/11/2026 [abri] dá o endereço do portal como valoresareceber.bcb.gov.br. O BC [trecho], nas matérias sobre golpe: "O único site para saber informações sobre valores a receber é https://valoresareceber.bcb.gov.br". A página do gov.br e o FAQ do BC (PDF) também usam o mesmo endereço [trecho].
- **Não abri a página do SVR** (DNS bloqueado), então "pede CPF e data de nascimento hoje" vem das fontes acima e não da própria tela.
- A tela do vídeo escreve o endereço em texto da marca (sem print e sem imitar o site do BC), como o pauteiro recomendou.

## 3. Quem disse o quê, e quando (itens que você pediu)

- **Caixa, o que disse e a quem:** nota enviada ao **Tecnoblog** (o SBT News relata a mesma posição [trecho]; a Exame também, segundo o `pauteiro.md`, que não conferi): os valores que clientes viram "correspondem a recursos dos próprios clientes, disponíveis em suas contas, e não estão relacionados a uma funcionalidade específica de resgate de 'dinheiro esquecido'" [trecho; paráfrase de resumo, não a nota original]. A Caixa também diz que o uso do app é **opcional**, que o app antigo e o Caixa Tem seguem funcionando, e que cadastro no app não abre conta para quem não é correntista (resumo de busca). Data da nota: não vi; as matérias que a citam são de 01 e 02/12/2026. Não abri a nota nem a página da Caixa.
- **R$ 6,03 bi e "sem dono":** ver item 1. A Agência Brasil [abri] subiu de cerca de R$ 5,8 bi no levantamento anterior para R$ 6,03 bi. O que há é "a receber" ou "esquecido", não "sem dono".
- **R$ 16,75 bi, 44,91 milhões e 69,51%** [abri]: R$ 16,75 bi devolvidos desde o início de 2022 a **44,91 milhões de beneficiários**. Faixas (de beneficiários): até R$ 10, 69,51%; de R$ 10,01 a R$ 100, 18,84%; de R$ 100,01 a R$ 1 mil, 9,40%; acima de R$ 1 mil, 2,25%. A soma de 6,03 bi: R$ 4,41 bi de pessoas físicas e R$ 1,62 bi de empresas (resumo de busca).
- **Alerta do BC, texto exato** [trecho; BC via gov.br e imprensa]: "O Banco Central NÃO envia links NEM entra em contato com você para tratar sobre valores a receber ou para confirmar seus dados pessoais." / "Não faça qualquer tipo de pagamento para ter acesso aos valores." / "O único site para saber informações sobre valores a receber é https://valoresareceber.bcb.gov.br." **Data:** a maior parte das matérias com o alerta é de 2023 e 2024 (Folha PE, InfoMoney, O Povo 17/10/2024). A Agência Brasil de **10/11/2026 [abri]** repete o conteúdo, então segue valendo hoje.
- **Manchetes:**
  - Tecnoblog: "Novo app da Caixa revela dinheiro esquecido por clientes". Data 01/12/2026 não confirmada por mim (ver 2.2). https://tecnoblog.net/noticias/novo-app-da-caixa-revela-dinheiro-esquecido-por-clientes/
  - Agência Brasil: "Dinheiro esquecido no sistema financeiro ultrapassa R$ 6 bilhões", 10/11/2026, 14h39 [abri].
- **Consulta com login gov.br?** Consulta inicial: **não**. CPF e data de nascimento no site do BC dizem se há valor (gov.br e outra fonte, [trecho]). Pedido de devolução: sim, conta gov.br nível prata ou ouro (algumas fontes dizem "com verificação em duas etapas") e chave Pix [trecho]. Não abri a página do SVR.

## 4. Não confirmado (nada disso está na fala, na tela ou na legenda, exceto onde indicado)

1. **Data do Tecnoblog (01/12/2026)**, que está no cartão da tela. Falta ver a data na página.
2. **Palavras exatas da nota da Caixa:** só tenho o resumo da busca (2 consultas independentes + SBT News), não a nota nem o texto do Tecnoblog.
3. **Página do SVR e do gov.br hoje** (CPF + data de nascimento sem login): confirmado só por resumos e pela Agência Brasil. Fica no "ANTES DE POSTAR".
4. **Data-base dos R$ 6,03 bi:** Agência Brasil não informa; Tribuna do Sertão e SBT News dizem setembro. Por isso a redação "divulgado em 10/11".
5. **Prazo de 12 dias úteis, herdeiros, resgate automático:** fora do vídeo; mantido assim.
6. **Exame** (data) e **O Tempo (24/11)**: não usados na tela. Não mexer.
7. **Se o Metrópoles repete a nota da Caixa:** o que li do Metrópoles [abri] **não** traz nota oficial da Caixa nem cita o Tecnoblog; então a nota só vem do Tecnoblog (e do SBT News/Exame, por resumo). Cuidado para não citar o Metrópoles como fonte da nota.
