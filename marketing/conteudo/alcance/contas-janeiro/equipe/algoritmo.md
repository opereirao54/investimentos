# Algoritmo: distribuição do Reel "As contas de janeiro que você esquece em dezembro" (sex 04/12/2026, 19h)

Feito em sex 04/12, ~17h (Brasília). Só proposta: o fundador decide. Vale o `COMBINADOS.md` (grade seg/qua/sex, 19h nas três redes, só Reels, sem rosto nem voz dos sócios, Beto mau exemplo e Lia bom exemplo, voz Sulafat). Não alterei nenhum arquivo do pacote; abaixo está o texto pronto para colar no `pacote.md`.

Origem de cada afirmação:

- **[DADO]** arquivos do repositório (`marketing/metricas/instagram/2026-12-04.json`, atualizado hoje 16h41 BRT) e Google Trends de hoje (`npm run tendencias`, 04/12 16h54);
- **[VÍDEO]** o que li em `video.html`, `narracao.json` e `legenda.json` e o que vi nas capas que renderizei;
- **[PAUTEIRO]** `equipe/pauteiro.md` (apuração de 04/12; as marcas [abri]/[trecho] de lá valem aqui);
- **[HIPÓTESE]** ainda não foi testado. Quase tudo sobre "como a busca pesa" cai aqui. As regras de plataforma citadas são de conhecimento geral e **não foram reabertas hoje** (a rede da sessão bloqueia os domínios).

## 0. Resumo

1. **Capa:** a frase funciona em miniatura e no recorte 3:4, **com quebra em 3 linhas e tamanho 124** (com 112 e a quebra depois de "com", sobra um "com" sozinho e a frase vira 4 linhas). O apoio "IPVA, IPTU e escola" cabe, mas **não se lê em miniatura**: quem carrega o clique é a frase. Texto final na seção 1.
2. **Legendas:** a 1ª linha é a frase da capa e da 1ª cena; a 2ª linha leva as palavras de busca (IPVA 2027, IPTU 2027, material escolar, 13º salário). "13º" fica **fora do título do YouTube** (o vídeo não responde a quem busca "quando cai o 13º"); aparece na legenda. Prontas na seção 2.
3. **Comentário fixado:** "Qual conta pesa mais no seu janeiro: IPVA, IPTU ou ESCOLA? Responde com uma palavra" + aviso de golpe fixado junto (golpe de "desconto de IPVA/IPTU" é o mais comum nesse assunto).
4. **O que li nos números de hoje muda a expectativa:** o único Explica desde 25/11 (30/11) chegou a 112 pessoas, igual aos anteriores (16/11: 107; 23/11: 130), enquanto os três Reels que **não** eram Explica ficaram em 3 a 15 (25/11: 6; 28/11: 15; 02/12: 3). Hoje é Explica: o esperado é **~100**, não 0 a 15. Amostra pequena; ver seção 6.
5. **Antes de postar, conferir o MP4 final contra a `narracao.json`:** o `video.html` no disco ainda tem a fala do rascunho (446%, "pagou só o mínimo", `DUR` 41,7 s). Ver seção 4 (item "Conferência de sincronia").
6. **Horário: 19h, agendado no app, conferindo o fuso.** Instrução na seção 5.

## 1. Capa (1080×1920, série Explica)

Renderizei três versões com o `capa.js` na pasta temporária da sessão (nada no repositório) e conferi o recorte 3:4 da grade (y 240 a 1680, 1080×1440) e uma miniatura de 130 px de largura (célula da grade num celular de ~390 px).

| Item | Resultado |
| --- | --- |
| **Recorte 3:4** | Cabe tudo. Faixa verde (APPLIQUEI EXPLICA) inteira; a frase ocupa y ~740 a 1100 (centro, longe das bordas); o apoio fica em y ~1195; o logo, abaixo. [VÍDEO] |
| **Miniatura (130 px)** | "Janeiro chega com 3 contas de uma vez" lê inteira; "3 contas" em âmbar é o que salta. "APPLIQUEI EXPLICA" lê. **O apoio não lê** (~5 px) em nenhuma versão: é só apoio. |
| **Ícone de Reel / fixado (canto superior direito)** | Cai na faixa verde, onde não há letra (o "I" de APPLIQUEI termina em x ~840). Mesmo padrão de 05/11. |
| **Selo "Faltam 29 dias"** | Fica em y ~130 a 203, **fora** do recorte 3:4 (aparece só no Reel aberto). A contagem está na legenda. |
| **Contraste** | Branco e âmbar sobre verde escuro, bom. |
| **Versão com 112 px** | Não usar: "Janeiro chega com" não cabe em 920 px, o "com" cai sozinho e a frase vira 4 linhas. |
| **Apoio longo** ("IPVA, IPTU e escola: R$ 5.700 no exemplo") | Cabe em 1 linha, mas em miniatura não lê e põe um número de exemplo na capa sem necessidade (o R$ 5.700 já aparece no 1º quadro do vídeo). Não usar. |

**Texto final da capa** (`capa.json`):

```json
{
  "frase": "Janeiro chega<br>com <em>3 contas</em><br>de uma vez",
  "apoio": "IPVA, IPTU e escola",
  "tamanho": 124,
  "explica": true
}
```

O `<em>` pinta de âmbar (padrão das capas Explica). O apoio tem as duas palavras que se pesquisam (IPVA, IPTU) para quem abre o Reel; não carrega o clique. Se o fundador quiser as palavras na miniatura, teria de entrar na própria frase (ex.: "IPVA, IPTU e escola: Janeiro chega com 3 contas"), mas a frase já está decidida e a miniatura ficaria mais pesada: manter.

Conferi também que a frase **não afirma vencimento**: "chega" é neutro (o pauteiro proíbe "IPVA/IPTU vencem em janeiro").

Arquivos de teste (só para olhar): `/tmp/claude-0/-home-user-investimentos/51d26e10-b85c-5b2a-9f00-4290f4bc21bb/scratchpad/capas/b.png` (a versão recomendada, 1080×1920) e `.../b-3x4.png` (o recorte da grade).

No Instagram, "Adicionar da galeria" e conferir o recorte da grade na pré-visualização. Se o app cortar diferente do acima, mandar print antes de publicar.

## 2. Legendas prontas para colar

### O que as pessoas pesquisam [HIPÓTESE, sem dado de hoje]

O Trends de hoje (306 tendências, 16h54) **não tem IPVA, IPTU, 13º, escola nem matrícula**: o assunto é sazonal, não é notícia em alta como o do dia 02/12. As palavras abaixo vêm do pedido do fundador e do que costuma se buscar em dezembro; não foram medidas. Entram nas três redes: **IPVA 2027, IPTU 2027, material escolar, contas de janeiro, 13º salário**.

Regras que mantive: sem "grátis", "imperdível", "última chance", "corra", "garanta", "quite", "regularize"; **"calendário", "vencimento", "tabela" e "consulta" ficam fora do título e da 1ª linha** (quem busca isso quer data e o vídeo não dá); sem número de pesquisa; sem onde guardar o pote (CVM); sem "IPVA/IPTU vencem em janeiro" (a legenda diz que data, desconto e alíquota variam); 4% só como "alíquota de carro de passeio em SP"; o rotativo é "média do Banco Central, em taxa anual", nunca "o que o Beto pagou". Sem `#política`, sem `##`.

Única linha que vai **além do vídeo**: "Em SP, o IPVA 2027 tem 3% de desconto na cota única em janeiro (carro usado)". É [abri] no pauteiro (CNN Brasil, 09/11/2026), só SP, e ajuda a busca "IPVA 2027". Se o fundador preferir legenda 100% igual ao vídeo, cortar essa frase (Instagram e YouTube); o resto continua certo.

### INSTAGRAM (colar tudo, Reel 19h)

A 1ª linha é a frase da capa e da 1ª cena (conferência vídeo × legenda). A 2ª leva as palavras de busca e ainda aparece no preview.

```
Janeiro chega com 3 contas de uma vez: IPVA, IPTU e escola 💸
IPVA 2027, IPTU 2027, material escolar e o 13º salário: a conta de dezembro para janeiro (exemplo de R$ 5.700).

No exemplo do vídeo (valores de exemplo, os seus são outros):
🚗 IPVA: R$ 2.400 (4% de um carro de R$ 60 mil; 4% é a alíquota de carro de passeio em SP)
🏠 IPTU: R$ 1.800
🎒 Escola, matrícula e material escolar: R$ 1.500
Total: R$ 5.700.

O IPVA é do estado, o IPTU é da prefeitura e a escola cobra matrícula e material. Alíquota, data, desconto e parcelas mudam conforme o estado, a prefeitura e a escola: confira os seus. Em SP, o IPVA 2027 tem 3% de desconto na cota única em janeiro (carro usado); parcelado, sem desconto.

😬 O Beto gastou o 13º e, em janeiro, não pagou a fatura toda: caiu no rotativo do cartão. O juro médio do rotativo foi de 451,7% ao ano em setembro de 2026 (média do Banco Central, em taxa anual; na prática, o rotativo costuma durar dias ou semanas).
✅ A Lia separou o "pote de janeiro" quando o 13º caiu e pagou à vista.
🗓️ Se o 13º já foi: R$ 5.700 ÷ 12 = R$ 475 por mês, a conta do exemplo para juntar o valor até o próximo janeiro. Os valores do ano que vem podem mudar.
A 2ª parcela do 13º (CLT) vem até 20/12; como é domingo, conte com sexta, 18/12.

Manda pra quem sempre leva susto em janeiro. 🔁

⏳ Faltam 29 dias para o lançamento do Appliquei. Segue pra não perder.

Conteúdo educacional, não é recomendação. Personagens fictícios. Fontes: Banco Central (juro do rotativo, setembro/2026); CNN Brasil (regras de IPVA e IPTU, 2026).

#ipva2027 #iptu2027 #contasdejaneiro #educacaofinanceira #financaspessoais
```

Por que cada escolha: "valores de exemplo" e "total" no lugar de "em janeiro" (não dizer que tudo vence em janeiro); "os valores do ano que vem podem mudar" no lugar do "janeiro chega pago" da locução (que, escrito, soa como garantia); "2ª parcela do 13º (CLT)" porque aposentados do INSS têm calendário próprio (pauteiro); a data de 18/12 repete o que a tela do vídeo mostra, com o 20/12 da fonte aberta ao lado.

### TIKTOK (colar tudo, 19h)

No TikTok a legenda e o texto do vídeo são o que a busca lê [HIPÓTESE sobre o peso]. As palavras vêm no começo.

```
Janeiro chega com 3 contas de uma vez: IPVA, IPTU e escola 💸 No exemplo, R$ 5.700. O Beto gastou o 13º e caiu no rotativo (média do Banco Central: 451,7% ao ano em set/2026). Se o 13º já foi, a Lia faz R$ 5.700 ÷ 12 = R$ 475 por mês. Valores de exemplo: alíquota, data e desconto mudam por estado, prefeitura e escola. Manda pra quem sempre leva susto em janeiro. ⏳ Faltam 29 dias para o lançamento do Appliquei. Segue pra não perder. Conteúdo educacional, não é recomendação. Personagens fictícios. Fontes: Banco Central (rotativo, set/2026); CNN Brasil (IPVA e IPTU, 2026).

#ipva2027 #iptu2027 #contasdejaneiro #educacaofinanceira #financaspessoais
```

### YOUTUBE SHORTS (título e descrição, 19h)

Título (71 caracteres, com `#shorts`):

```
IPVA 2027, IPTU e escola: janeiro chega com 3 contas de uma vez #shorts
```

Descrição (a 1ª frase é a que aparece na busca; sem endereço clicável):

```
IPVA 2027, IPTU 2027 e escola: janeiro chega com 3 contas de uma vez. No exemplo, R$ 2.400 de IPVA (4% de um carro de R$ 60 mil, alíquota de carro de passeio em SP), R$ 1.800 de IPTU e R$ 1.500 de matrícula e material escolar: R$ 5.700. O IPVA é do estado, o IPTU é da prefeitura, e alíquota, data e desconto mudam por estado, prefeitura e escola. Em SP, o IPVA 2027 tem 3% de desconto na cota única em janeiro (carro usado). O Beto gastou o 13º e caiu no rotativo do cartão (média do Banco Central: 451,7% ao ano em setembro de 2026, em taxa anual; na prática, o rotativo costuma durar dias ou semanas); a Lia separou o pote de janeiro. Se o 13º já foi: R$ 5.700 ÷ 12 = R$ 475 por mês (valores de exemplo).

⏳ Faltam 29 dias para o lançamento do Appliquei. Inscreva-se para a próxima conta.

Conteúdo educacional, não é recomendação. Personagens fictícios. Fontes: Banco Central (juro do rotativo, setembro/2026); CNN Brasil (regras de IPVA e IPTU, 2026).

#ipva2027 #iptu2027 #contasdejaneiro #educacaofinanceira
```

Por que o título não tem "13º": quem busca "13º salário" no YouTube quer "quando cai / quanto recebo"; o vídeo não responde e o resultado seria pulo [HIPÓTESE]. No Instagram e na descrição ele aparece, no contexto certo. Título alternativo, se o fundador quiser a pergunta do gancho: `Janeiro chega com 3 contas de uma vez: IPVA, IPTU e escola. Você já separou? #shorts` (82 caracteres); perde "2027" no começo.

## 3. Comentário fixado e a 1ª hora

### Comentário fixado

Pergunta **fechada, de uma palavra**, sobre o que a pessoa vive (não pede valor nem dado pessoal). Já foi tentado "Comenta SIM ou NÃO" (zero comentários desde 04/11, diagnóstico de 23/11) e com 21 seguidores qualquer pergunta rende pouco [DADO: 13 comentários em 18 Reels]. A diferença hoje: "qual pesa mais" tem três respostas que a pessoa já tem na cabeça (IPVA, IPTU ou escola), e quem não tem carro ou filho ainda responde "nenhuma" [HIPÓTESE]. A meta é ter 2 ou 3 respostas reais para responder, não volume.

**Instagram (dá para fixar até 3; fixar 2). Comentar com a conta e fixar logo após publicar:**

Fixado 1:
```
Qual conta pesa mais no seu janeiro: IPVA, IPTU ou ESCOLA? Responde com uma palavra 👇
```

Fixado 2:
```
⚠️ Aviso: desconto de IPVA e IPTU vem da lei do estado e da prefeitura, não de quem chama no WhatsApp. Se alguém oferecer "desconto", "quitação" ou "regularização" por mensagem, comentário ou link, é golpe. Pague só nos canais oficiais, digitando você mesmo o endereço. Não passe placa, Renavam nem CPF aqui.
```

**TikTok (só 1 fixado):**
```
Qual conta pesa mais no seu janeiro: IPVA, IPTU ou ESCOLA? Responde com uma palavra 👇 (Desconto de IPVA/IPTU por mensagem ou link é golpe: pague só nos canais oficiais.)
```

**YouTube (só 1 fixado; sem endereço, o YouTube transforma em link):**
```
Qual conta pesa mais no seu janeiro: IPVA, IPTU ou ESCOLA? Responde com uma palavra 👇 Desconto de IPVA e IPTU vem da lei, não de mensagem: pague só nos canais oficiais e não clique em links de comentários.
```

### Rotina (quem posta; fundador e sócio onde indicado)

| Hora | O quê |
| --- | --- |
| **18h40** | Conferir vídeo × legenda (a 1ª linha da legenda = a frase da capa). **Conferência de sincronia** (seção 4). Ouvir o vídeo uma vez com som. "Carregar na qualidade mais alta" ligado. Configurar o filtro de palavras (seção 4) nas três redes. |
| **19h** | Publicar nas 3 redes (ou conferir que as agendadas saíram), na ordem IG, TikTok, YouTube, no mesmo minuto possível. |
| **19h02** | Comentar e fixar (texto acima) nas três redes **antes** de qualquer outra pessoa comentar. |
| **19h05** | Fundador e sócio: assistir ao Reel **inteiro**, nas três redes, e **mandar por DM a uma pessoa real** que sempre leva susto em janeiro (pai ou mãe de aluno, quem tem carro financiado). Envio por mensagem é o sinal que o Instagram diz pesar [OFICIAL, Mosseri, via imprensa]. Só quem de fato vai assistir; nada de troca de curtidas. Link em 3 a 5 grupos onde o tema cabe e vocês já participam (grupo de pais da escola, de vizinhos, de família), sem pedir curtida. |
| **19h a 20h** | **Responder todo comentário em até 10 min**, com a conta. Respostas prontas abaixo. |
| **19h30 e 20h** | Rever comentários e a lista de ocultos. Anotar visualizações do momento nas três redes. |
| **Sábado 05/12** | Print das Estatísticas, **incluindo a origem das visualizações** (busca × Reels × perfil; no Instagram, seguidores × não seguidores) e o tempo médio. |

**Respostas prontas** (sempre com a conta; trocar o que for preciso):

- "Qual conta pesa mais" → responder à pessoa com a palavra dela: "IPVA, então. Em SP, quem paga de uma vez em janeiro tem 3% de desconto; em outros estados muda. Conta pra gente se o seu estado é outro."
- "No meu estado/cidade é diferente" → "Verdade: IPVA é do estado e IPTU é da prefeitura, então alíquota, data e desconto mudam. Confira no site da Secretaria da Fazenda do seu estado e da sua prefeitura."
- "O 13º cai quando?" → "A 2ª parcela vem até 20/12; como é domingo, conte com sexta, 18/12 (CLT; aposentados do INSS têm calendário próprio)."
- "A escola pode cobrar material?" → "A lei veda cobrar valor extra por material de uso coletivo (o Procon-SP cita giz, caneta para lousa e guardanapo). Confira o contrato e a lista da escola." (Fonte: CNN Brasil, 28/10/2021, [abri] no pauteiro. Não afirmar nada além disso.)
- "Posso parcelar IPVA/IPTU no cartão?" → "Não apuramos as taxas de parcelar imposto no cartão: confira no canal oficial. O rotativo do vídeo é outra coisa (é o que acontece quando não se paga a fatura inteira)."
- "Onde eu guardo o pote?" → "O vídeo só fala de separar o dinheiro, e não recomendamos onde guardar. É conteúdo educacional."
- "451% é o que o Beto pagou?" → "É a média do mercado medida pelo Banco Central em setembro de 2026, em taxa anual. Na prática, o rotativo costuma durar dias ou semanas."

### Moderação de golpe (o que ocultar, o que fixar, o que nunca fazer)

**Ocultar e denunciar (não responder, não curtir):**

- oferta de "desconto", "quitação", "limpar", "zerar" ou "regularizar" IPVA/IPTU/multa por mensagem, link ou Pix;
- comentário com telefone, `wa.me`, "me chama", "chama no zap", "inbox", "direct", "telegram", link encurtado;
- "despachante", "advogado", "consultor" oferecendo serviço; depoimento com valor e contato ("economizei R$ X com fulano");
- boleto, QR Code ou chave Pix colada;
- placa, Renavam ou CPF digitados (da pessoa ou de outra): ocultar e responder "Não passe placa, Renavam nem CPF aqui".

**Filtro de palavras (configurar antes das 19h, 2 minutos por rede):**

```
whatsapp, zap, wa.me, telegram, t.me, bit.ly, chama no, me chama, me chame, inbox, direct,
despachante, advogado, consultor, quito, quitamos, zero seu, limpo seu, regularizo, desconto garantido, pix para pagar
```

- **Instagram:** Configurações > Privacidade > Palavras ocultas (ocultar comentários + lista personalizada).
- **TikTok:** Configurações > Privacidade > Comentários > Filtrar palavras-chave (e "Filtrar spam e comentários ofensivos" ligado).
- **YouTube Studio:** Configurações > Comunidade > Palavras bloqueadas; "reter comentários potencialmente inadequados para revisão" ligado.
- Os menus mudam: se não achar, o fundador manda print e a gente ajusta. Eu não abri os apps. **Rever os ocultos uma vez por dia**: "consultor", "direct" e "advogado" podem esconder gente comum. Não filtrei "boleto", "Detran", "taxa" nem "link" de propósito: quem pergunta "esse boleto é verdadeiro?" é o público certo.
- Se o Reel passar de umas centenas de visualizações: no TikTok, ligar "Filtrar todos os comentários" (aprovação manual) só neste vídeo.

**Nunca:** curtir ou dar "coração" em comentário com valor, depoimento ou oferta (parece endosso do golpe); responder DM com link; aceitar "parceria" de despachante, advogado ou consultor; deixar resposta que prometa desconto, prazo ou valor; digitar placa ou CPF de ninguém.

## 4. Riscos de distribuição e de conteúdo

| Risco | O que sei | O que é hipótese | Ação |
| --- | --- | --- | --- |
| **"13º", "IPVA" e "IPTU" no título** | Não conheço regra de nenhuma das três redes que penalize citar imposto ou 13º em texto; qualquer veículo de notícia faz isso todo dia. [DADO] O Reel do 13º de 18/11 teve alcance 74 e o de 28/11 ("Seu 13º contra um juro de 446%"), 15: a diferença é a data (queda desde 25/11), não a palavra. | **O risco é de intenção de busca, não de punição.** Quem busca "IPVA 2027" ou "IPTU 2027" quer calendário, tabela, consulta; quem busca "13º salário" quer "quando cai". O vídeo não responde e vira pulo, o que derruba o tempo médio (já baixo: 6,5 s no Explica, [DADO] meta 10 s). | IPVA e IPTU ficam no título e na 1ª linha (são o tema do vídeo). **"13º" fica fora do título** e entra no corpo. Sem "calendário", "vencimento" nem "tabela" no título. |
| **Vizinhança de golpe** | "Desconto de IPVA/IPTU", "quitar", "regularizar" é vocabulário de golpe e de anúncio enganoso. | Que um classificador leia "desconto" + "IPVA" como isca. Para post orgânico educativo, **não há documentação**. | "Desconto" só aparece no corpo, sempre como "varia conforme o estado e a prefeitura". Nunca no título nem na capa. Aviso de golpe fixado (seção 3). |
| **"Janeiro chega pago" lido como promessa** (voz de 36 a 38 s e tela "e o próximo janeiro chega pago") | A conta R$ 5.700 ÷ 12 = R$ 475 está certa para o exemplo. Mas IPVA (valor venal), IPTU e escola (**sem teto de reajuste**, [PAUTEIRO]) mudam de um ano para o outro. | Que alguém comente "no meu caso não deu" como se fosse garantia quebrada. Risco baixo. | A legenda diz "a conta do exemplo" e "os valores do ano que vem podem mudar". Não dá para trocar a locução hoje. |
| **"À vista, costuma ter desconto" + Lia "pagou à vista" lido como recomendação** | O vídeo diz "costuma" e a tela diz "datas e descontos variam". Conteúdo educacional. | Que se leia "faça igual à Lia" (tirar R$ 5.700 de uma vez pode não caber em todo orçamento). | Legenda: "desconto, parcelas e datas variam; confira os seus". Responder a quem perguntar "e se eu não tiver tudo?" com a conta por mês (R$ 475 no exemplo). |
| **Rotativo de 451,7% lido como "o que o Beto pagou"** | Narração: "o rotativo cobra mais de 450% ao ano"; tela: "Juro médio do rotativo · média do Banco Central, set/2026". Está certo no vídeo. [PAUTEIRO] O número só foi visto por trecho (O Povo, 30/10/2026; BC não aberto) e é taxa anualizada: o BC extrapola o juro mensal e o rotativo costuma durar dias ou semanas ([abri] CNN, 27/12/2024). | Que a cena do Beto (13º zerando, "não pagou a fatura toda", 451,7% subindo) seja lida como a conta dele. | A legenda diz "média do Banco Central, em taxa anual; na prática costuma durar dias ou semanas". "Setembro de 2026", nunca outubro. Não usar 446% (é novembro de 2024). |
| **Data do 13º em tela** ("2ª parcela do 13º: até sexta, 18/12") | [PAUTEIRO] A página aberta (CNN, 20/11/2026) diz "até 20 de dezembro"; a regra do dia útil anterior (20/12 é domingo) está só em trechos de busca; o `CALENDARIO.md` do projeto já usa 18/12. Vale para CLT; aposentado do INSS tem calendário próprio. | Que alguém conteste a data. | A legenda põe os dois: "até 20/12; como é domingo, conte com sexta, 18/12 (CLT)". |
| **"Total em janeiro" (tela da 1ª cena) e "Janeiro chega com 3 contas"** | A tela chama "Total em janeiro · exemplo". [PAUTEIRO] IPTU de SP capital não venceu em janeiro em 2026 (consulta em 15/01, vencimento em fevereiro) e IPVA de MG vence em fevereiro. "Chega" não afirma vencimento; "Total em janeiro" sugere pagar tudo em janeiro. | Que alguém comente "meu IPTU vence em fevereiro". Risco baixo, e a tela traz "datas e descontos variam" na 2ª cena. | A legenda não diz "vence em janeiro" em lugar nenhum e traz "data varia". Se perguntarem: "Chega o carnê/consulta no começo do ano; a data de vencimento depende da prefeitura." |
| **Fatos que a legenda traz além do vídeo** | Só um: IPVA 2027 em SP com 3% na cota única em janeiro (CNN Brasil, 09/11/2026, [abri]). | Que a Sefaz-SP mude algo (a página oficial não foi aberta). | Fundador pode cortar a frase (seção 2). |
| **Parecer "conteúdo político"** | O Instagram não recomenda política a quem não segue a conta (combinados). O vídeo não tem político, partido nem opinião sobre "imposto alto" (conferi a fala e as telas). | Que "imposto" + "governo" empurre o Reel para essa classificação. | Nenhuma tag de política; não opinar sobre carga tributária nas respostas. |
| **Conferência de sincronia (importante)** | [VÍDEO] O `video.html` que está no disco ainda tem, na constante `NAR`, a fala do rascunho: "pagou só o mínimo da fatura", "quatrocentos e quarenta e seis por cento", "Aí, janeiro já chega pago", cenas começando em 6,6 / 14,3 / 22,9 / 29,3 / 36,5 s e `DUR` de 41,7 s. A fala final (`narracao.json`/`legenda.json`) tem "não pagou a fatura toda", "mais de quatrocentos e cinquenta por cento", "No ano que vem, janeiro chega pago", cenas em 8,4 / 16,3 / 24,4 / 30,75 / 38,7 s e fim em 42,9 s (~44 s). | Se o MP4 de 44 s foi renderizado de outra cópia do `video.html`, não há problema. Se saiu deste arquivo, as cenas trocam ~1,8 s antes da voz e o fim da locução ("segue o Appliquei") é cortado. | Quem posta ou o fundador assiste ao MP4 **final** uma vez: a cena do IPVA/IPTU/escola entra com "O IPVA vem do estado" (~8,4 s), a do Beto com "O Beto gastou o 13º" (~16,3 s), a voz diz "mais de quatrocentos e cinquenta", e o vídeo só acaba depois de "Appliquei". Se estiver fora de sincronia, **não postar** e avisar. |
| **Pronúncia (voz Sulafat)** | [VÍDEO] Siglas e "13º" no meio da fala. | Que a voz leia "IPVA" ou "IPTU" como palavra, ou o "13º" estranho. | Ouvir uma vez com som: "IPVA", "IPTU", "13º" (décimo terceiro), "quatrocentos e setenta e cinco", "Appliquei" inteiro no fim. A legenda queimada tem que acompanhar a voz. Se algo sair errado, não postar. |
| **Conta fora das recomendações** | [DADO] O único Explica desde 25/11 (30/11) chegou a 112 pessoas; os três que não eram Explica caíram a 3 a 15 (seção 6). | Que a causa seja o formato/tema, e não só a conta. | Ver regra de decisão na seção 6. |

## 5. Horário e agendamento

- **Confirmo 19h (Brasília, sexta 04/12), nas três redes.** Combinado de 26/10. O relógio da sessão marcava 16h53 quando conferi com `TZ=America/Sao_Paulo`.
- [DADO] A API do Instagram mostra que **16/11, 23/11, 30/11 e 02/12 saíram às 18h30 BRT (21h30 UTC)** e só 18/11 e 25/11 às 19h (22h UTC). Não é grave (30 min) e não há dado de que o horário pese com 21 seguidores, mas o combinado é 19h: por isso a instrução manda agendar e conferir.
- Para este tema não há razão para mudar: [HIPÓTESE] com 21 seguidores, quase toda visualização vem de quem não segue e o horário pesa pouco. **O que pesa é não atrasar nem adiantar sem combinar** (o News de 06/11 saiu às 6h, com alcance de 5).
- **Instrução para quem posta (colar no pacote, no lugar de "19h em ponto (agende no app)")**:

```
AGENDAR para as 19h de HOJE (sexta 04/12), horário de Brasília, nas três redes.
Antes de confirmar, olhar na tela do app a data, a hora e o fuso (tem que aparecer 19:00, Brasília / GMT-3).
Depois de agendar, abrir a lista de agendados e conferir que o Reel está lá com 19:00:
- Instagram: na tela final do Reel, "Opções avançadas" > "Agendar este Reel". Perfil > Menu > "Conteúdo agendado" para conferir.
- TikTok: se o app mostrar "Agendar" nas opções (às vezes só no site, TikTok Studio, no computador), usar; senão, publicar às 19h em ponto.
- YouTube: Studio > Upload > "Visibilidade" > "Programar" (data e hora).
Se não achar a opção de agendar em alguma rede: despertador às 18h50 e publicar às 19h em ponto.
Não publicar antes das 19h. Não mudar de dia: é hoje.
```

Os caminhos de menu são de memória e podem ter mudado; por isso a instrução manda conferir na lista de agendados e dá o plano B.

## 6. O que esperar e o que medir no sábado

**O que os números de hoje dizem** [DADO: `marketing/metricas/instagram/2026-12-04.json`, atualizado 16h41 BRT; Instagram apenas]:

| Reel | Série | Data | Visualizações | Alcance | Tempo médio |
| --- | --- | --- | --- | --- | --- |
| Tarifas | Explica | seg 23/11 | 150 | 130 | 3,3 s |
| Black Friday: Pix | News | qua 25/11 | 13 | 6 | 5,0 s |
| 13º contra juro de 446% | outros | sáb 28/11 | 21 | 15 | 6,2 s |
| Regra 50-30-20 | Explica | seg 30/11 | 130 | 112 | 6,4 s |
| Dinheiro esquecido | outros | qua 02/12 | 12 | 3 | 239 s (sem sentido com 12 visualizações) |

Leitura: o Explica fica em ~105 a 130 de alcance (16/11: 107; 23/11: 130; 30/11: 112), com 1,15 visualização por pessoa, e a queda desde 25/11 atingiu os três Reels **que não eram Explica**. Isso **não prova** que o problema é só de formato: só um Explica saiu depois de 25/11, as idades dos Reels são diferentes e o alcance pode ser sempre as mesmas ~100 pessoas. Mas muda a regra de decisão de 02/12 ("se ficar em ~10, olhe o Status da conta"):

- **Hoje, esperado: ~100 de alcance.** Se chegar a 80 ou mais, a distribuição da série continua como estava.
- **Se ficar abaixo de ~30, o tema, o título e a legenda não explicam** (o Explica normalmente passa disso): parar de mexer no texto e olhar o Status da conta (a verificar pelo sócio, já apontado pelo analista).
- **Se passar de ~150**, [HIPÓTESE] a combinação "tema de época + palavras de busca + pergunta de uma palavra" merece repetição; mas mudam juntos o tema, o texto de busca e a pergunta, então não dá para dizer qual pesou.

**O que medir:** origem das visualizações (busca × Reels × perfil; seguidores × não seguidores); tempo médio contra o Explica (6,5 s; meta 10 s) e % assistido (17,3% de média; meta 30%); compartilhamentos (o CTA é "manda pra quem leva susto em janeiro": média do Explica 0,9%); respostas à pergunta fixada e quantos comentários foram ocultados.

**Teste de busca, uma vez por rede, às 19h10:** digitar "ipva 2027", "iptu 2027" e "contas de janeiro" na busca do TikTok, do Instagram e do YouTube e anotar se o Reel aparece (e em que posição). Esperado que ainda não apareça na 1ª hora [HIPÓTESE]. Só medir; não repetir a busca nem clicar para "ajudar".

**Lembrar o fundador (Pendentes do `COMBINADOS.md`):** bio com palavras que se pesquisam (cartão, Pix, juros, IPVA), igual nas três redes; editar legendas antigas (tirar #política do Reel do dólar, as tags erradas e o `##`); fixar no TikTok e no YouTube os 3 Reels com mais tempo médio; mandar print da barra de busca do TikTok e das Estatísticas.

## 7. Fontes e limites

- Arquivos lidos: `COMBINADOS.md`, `formatos.md`, `dinheiro-esquecido/pacote.md` e `equipe/algoritmo.md` (modelo de 02/12), `contas-janeiro/equipe/pauteiro.md` (inteiro), `narracao.json`, `legenda.json`, `video.html`, `capa.js`, `metricas/instagram/2026-12-04.json`.
- `npm run tendencias` rodou às 16h54: nenhuma tendência com IPVA, IPTU, 13º, escola ou matrícula nas 306 do dia. Lista de busca do tema **não medida**: as palavras vêm do pedido do fundador.
- Capas renderizadas com `capa.js` fora do repositório (pasta temporária da sessão); **o arquivo da capa final ainda precisa ser gerado** a partir do `capa.json` da seção 1.
- Rede da sessão: sem acesso aos sites das plataformas nem a fontes oficiais; os dados do rotativo (451,7%), da lei do material escolar e da regra do dia útil do 13º seguem **por trecho** (ver `pauteiro.md`, "Não confirmado"). A legenda só afirma o que o pauteiro marcou [abri] ou o que o vídeo já diz, e atribui o rotativo ao Banco Central (setembro/2026), como o vídeo.
- Instagram: números só desta rede; TikTok e YouTube por print.
