# Algoritmo: distribuição do Reel "IPVA à vista ou em 3 vezes? A diferença é de R$ 72" (seg 07/12/2026, 19h)

Feito em seg 07/12, ~13h20 (Brasília), com pressa de propósito (o Reel sai hoje às 19h). Só proposta: o fundador decide. Vale o `COMBINADOS.md` (19h nas três redes, só Reels, sem rosto nem voz dos sócios, voz Charon). Não alterei nenhum arquivo além deste relatório; o texto abaixo está pronto para colar no `pacote.md`.

Origem de cada afirmação:

- **[DADO]** arquivos do repositório (`marketing/metricas/instagram/2026-12-07.json`, atualizado hoje 12h55 BRT; `CALENDARIO.md`).
- **[VÍDEO]** o que li em `video.html`, `narracao.json`, `capa.json` e vi em `capa.png` (recortei o 3:4 e reduzi para 130 px na pasta temporária da sessão; nada no repositório).
- **[PAUTEIRO]** `equipe/pauteiro.md` de hoje (as marcas [abri]/[trecho] de lá valem aqui).
- **[HIPÓTESE]** ainda não foi testado. Regras de plataforma citadas são de conhecimento geral e **não foram reabertas hoje**.

## 0. Resumo

1. **Capa: manter como está** (`capa.json` sem mudança). Lê em miniatura de 130 px e cabe inteira no recorte 3:4. Uma mudança opcional de cor na seção 1.
2. **Legendas das três redes prontas na seção 2**, com 1ª linha = gancho da fala, "IPVA 2027 à vista ou parcelado" e "cota única" logo na 2ª linha, e todas as ressalvas pedidas (SP, 3 vezes é exemplo, 5 parcelas e ~1,55%, Selic datada, carro novo). Sem "compensa", sem "parcele" como ordem, sem onde guardar dinheiro. **"Desconto IPVA" fica no corpo, não no título nem em hashtag** (vizinhança de golpe, seção 4).
3. **O maior risco do vídeo não é a legenda: é o `video.html` no disco, que ainda tem a fala do rascunho** (diz "a renda fixa paga perto de um" e "se precisar de empréstimo pra pagar à vista, parcele"; tempos diferentes da `narracao.json`). Antes de renderizar: copiar a `NAR` da `narracao.json` e trocar `q('renda fixa')` por `q('Selic')` (seção 4, item 1).
4. **Seis ajustes de TEXTO NA TELA, de uma linha cada, que tiram risco de promessa/recomendação** (seção 4, tabela "Antes de renderizar"): dizer "SP" na 1ª cena, "3 vezes é exemplo", "hipótese" no 1%, data e 13,75% da Selic na cena da Selic (hoje só aparece no aviso final, por ~2 s), trocar "o cálculo favorece o à vista" e subir o aviso.
5. **Comentário fixado:** "À vista ou parcelado? Responde com uma palavra 👇" + aviso de golpe (mais suave que o de 04/12: o pauteiro não confirma golpe específico). Rotina da 1ª hora e 4 respostas prontas (mais 2) na seção 3. A resposta mais provável é "mas em SP dá 5 vezes": já está respondida.
6. **Repetir IPVA em 4 dias:** risco baixo para a distribuição, desde que título e capa tragam o outro ângulo (à vista × parcelado, R$ 72) e a legenda não copie a de 04/12. Atenção a outro ponto: o tema "à vista com desconto" já foi ao ar em 28/10 (292 views, o melhor da época) e os COMBINADOS listam "repetir o tema pagar antes com desconto" como ideia rejeitada; trato como decidido pelo fundador hoje (seção 4).
7. **Horário: 19h, agendado no app, conferindo o fuso.** O de 04/12 saiu às 19h em ponto no Instagram (22h UTC): o combinado funcionou. Instrução na seção 5.
8. **Expectativa honesta:** a minha previsão de 04/12 (~100 de alcance) errou; o Reel de 04/12 fez 68 views e alcance 44. Hoje espere 30 a 110 (seção 6).

## 1. Capa (1080×1920, série Explica)

| Item | Resultado |
| --- | --- |
| **Recorte 3:4 (y 240 a 1680)** | Cabe tudo. A faixa verde (APPLIQUEI EXPLICA) entra inteira; a frase ocupa y ~745 a 990, no meio do recorte, com ~120 px de margem de cada lado na 2ª linha; o apoio fica em y ~1075 e o logo em ~1195 a 1280. A metade de baixo (y 1300 a 1920) está vazia, como nas outras capas. [VÍDEO] |
| **Miniatura (130 px de largura, célula da grade no celular)** | "IPVA à vista ou em 3 vezes?" **lê inteira**; o "3 vezes?" em âmbar é o que salta. "APPLIQUEI EXPLICA" lê. **O apoio ("A diferença no exemplo: R$ 72") não lê** (~5 px): o clique é da frase, e a pergunta é o que a pessoa reconhece. |
| **Ícone de Reel/fixado (canto superior direito)** | Cai na faixa verde, onde não há letra (padrão de 05/11). |
| **Selo "Faltam 26 dias"** | Entra no vídeo (`contagem.js`), fora do recorte 3:4. A contagem vai na legenda. |
| **Contraste** | Branco e âmbar sobre verde escuro: bom. |
| **A frase promete algo?** | Não: é pergunta, "no exemplo" no apoio. Não diz "compensa" nem "pague". |

**Texto final da capa: o mesmo do arquivo** (`capa.json`), sem mudança:

```json
{
  "frase": "IPVA à vista<br>ou em <em>3 vezes?</em>",
  "apoio": "A diferença no exemplo: R$ 72",
  "tamanho": 130,
  "explica": true
}
```

**Outro ângulo em relação a 04/12:** a capa de 04/12 diz "Janeiro chega com **3 contas** de uma vez" (âmbar no "3 contas"); esta diz "à vista ou em **3 vezes?**" (âmbar no "3 vezes?"). Lado a lado na grade, os dois "3" em âmbar na mesma posição parecem o mesmo tema. O que separa os dois é a pergunta ("à vista ou em") e o R$ 72 (só no apoio). **Opcional, só se for regerar a capa por outro motivo:** pintar também o "à vista" (`"frase": "IPVA <em>à vista</em><br>ou em <em>3 vezes?</em>"`), que destaca as duas opções, como a 1ª cena do vídeo faz em verde. Não vale regerar só por isso. Não acrescentar "2027" ao apoio: com 44 px cabem ~42 caracteres e fica no limite; "IPVA 2027" já está escrito na 1ª cena do vídeo.

## 2. Legendas prontas para colar

### O que as pessoas pesquisam [HIPÓTESE, sem dado de hoje]

Não medi volume de busca (o pauteiro não conseguiu abrir o Trends e **a causa do pico de hoje não está confirmada**: a legenda não diz "assunto do momento", "todo mundo procurando" nem "últimas horas"). As palavras abaixo vêm do pedido: **IPVA 2027, IPVA à vista ou parcelado, cota única, desconto** (esta só no corpo).

Regras que mantive: 4% só como "alíquota de passeio em SP em 2026, usada como exemplo" (a de 2027 [não confirmado]); "janeiro" sempre ligado a "SP" e "carro usado"; "as duas vencem em janeiro" (**nunca "no mesmo dia"**); Selic como "taxa básica de juros", **13,75% ao ano em 07/12/2026, antes do IR, Copom de 04/11/2026, de novo em 09/12**; o 1% é "hipótese", não é rendimento de produto nenhum; RJ só como "em 2026" ([abri]); **Paraná 6% fica de fora** (é [trecho], fonte menor; linha opcional abaixo); MS 15% fora; sem `#política`, sem `##`; sem "Personagens fictícios" (não há personagens).

Por que **não** usei `#descontoipva` nem "desconto" no título: "desconto de IPVA" é o vocabulário de quem aplica golpe e de anúncio enganoso; não há documentação de que um classificador penalize post educativo [HIPÓTESE], mas também não há ganho que justifique o risco, já que o título tem "IPVA 2027" e "à vista ou parcelado". "Desconto" aparece na 2ª linha e no corpo, sempre com "3% em SP, muda por estado".

### INSTAGRAM (colar tudo, Reel 19h)

A 1ª linha é a fala de abertura do vídeo (conferência vídeo × legenda). A 2ª leva as palavras de busca e aparece no preview.

```
IPVA à vista ou em 3 vezes? Neste exemplo, a diferença é de R$ 72. 🚗
IPVA 2027 à vista ou parcelado: a conta da cota única com 3% de desconto (exemplo de SP), comparada com a Selic.

A conta do exemplo (valores de exemplo):
🚗 IPVA: R$ 2.400 (4% de um carro de R$ 60 mil; 4% é a alíquota de passeio em SP em 2026, usada como exemplo)
💳 À vista, em janeiro, com 3% de desconto: R$ 2.328
🗓️ Parcelado, sem desconto: 3 × R$ 800 (3 vezes é só um exemplo)
Diferença: R$ 72.

O cálculo mostra: quem parcela e deixa o dinheiro rendendo a 1% ao mês (hipótese) junta cerca de R$ 23 e abre mão dos R$ 72 de desconto, ficando uns R$ 49 atrás de quem pagou à vista. É como se o desconto rendesse cerca de 3,1% ao mês, a taxa de empate.
Regra de bolso: desconto ÷ tempo médio de antecipação. Aqui, 3% ÷ 1 mês.

Para comparar: a Selic é a taxa básica de juros. Em 07/12/2026 ela está em 13,75% ao ano (decisão do Copom de 04/11/2026), perto de 1,08% ao mês, antes do imposto de renda. O Copom volta a decidir em 09/12, então esse número pode mudar.

⚠️ Quando a conta vira ao contrário: se pagar à vista exigir empréstimo, cartão ou cheque especial, ou deixar você sem dinheiro no mês, o desconto deixa de valer.

O que muda por estado: o 3% e as datas do exemplo são de SP, para carro usado (já emplacado): a cota única com desconto e a 1ª parcela vencem as duas em janeiro, por final de placa. Em SP, um IPVA de R$ 2.400 pode ser dividido em até 5 parcelas de R$ 480; com 5 parcelas, a taxa de empate cai para cerca de 1,55% ao mês, ainda acima da Selic. Carro novo em SP tem regra própria (prazos a partir da nota fiscal). Outros estados diferem: no Rio, em 2026, foram 3% à vista ou até 3 parcelas. Confira o seu na Secretaria da Fazenda.

Manda pra quem tem carro. 🔁

⏳ Faltam 26 dias para o lançamento do Appliquei. Segue pra não perder.

Material educacional, não é recomendação financeira nem indicação de onde aplicar. Fontes: CNN Brasil (IPVA 2027 em SP, 09/11/2026; Copom e Selic, 04/11/2026; IPVA 2026 no RJ, 01/12/2025). Contas: Appliquei.

#ipva2027 #ipva #cotaunica #educacaofinanceira #financaspessoais
```

Linha **opcional** (só se o fundador aceitar fonte menor; o pauteiro diz "dizer só se o fundador aceitar"): depois de "...até 3 parcelas." acrescentar "No Paraná, a imprensa informa 6% à vista." e, nas fontes, "Portal Rondon (PR, dez/2026)". Se não responder até as 18h, sai sem.

Tamanho: 2.103 caracteres, abaixo do limite de 2.200 do Instagram (emojis podem contar mais de 1; sobram ~100). Por que cada escolha: "A conta do exemplo" e "(3 vezes é só um exemplo)" respondem de antemão ao "em SP é 5 vezes"; "O cálculo mostra" no lugar de "compensa"; o 1% está escrito como "hipótese" porque a fala diz "deixa o dinheiro rendendo a um por cento ao mês" sem dizer que é suposição; "Selic" vem com "taxa básica", a data, o "antes do IR" e a decisão de 09/12 (CVM: é comparação de taxa pública, não produto); a frase "não é recomendação financeira nem indicação de onde aplicar" é o aviso do pauteiro com a ressalva de onde guardar; "Contas: Appliquei" porque o 3,1%, o 1,55% e os R$ 23/R$ 49 são cálculo nosso, não da fonte.

### TIKTOK (colar tudo, 19h)

No TikTok a legenda e o texto do vídeo são o que a busca lê [HIPÓTESE sobre o peso]; as palavras vêm no começo.

```
IPVA à vista ou em 3 vezes? Neste exemplo (IPVA 2027 em SP, carro de R$ 60 mil), a diferença é de R$ 72. Regra de bolso: desconto ÷ tempo médio de antecipação, aqui 3% ÷ 1 mês, perto de 3% ao mês, contra a Selic (taxa básica de juros) em 13,75% ao ano em 07/12/2026, antes do IR; o Copom decide de novo em 09/12. A conta vira ao contrário se pagar à vista exigir empréstimo. 3 vezes é só exemplo: em SP, R$ 2.400 pode ir a até 5 parcelas (empate ~1,55% ao mês, ainda acima da Selic). Desconto e regras mudam por estado; carro novo tem regra própria. Manda pra quem tem carro. ⏳ Faltam 26 dias para o lançamento do Appliquei. Segue pra não perder. Material educacional, não é recomendação financeira. Fontes: CNN Brasil (IPVA SP, 09/11/2026; Selic, 04/11/2026).

#ipva2027 #ipva #cotaunica #educacaofinanceira #financaspessoais
```

### YOUTUBE SHORTS (título e descrição, 19h)

Título (74 caracteres, com `#shorts`; "No exemplo" fica no título para não parecer regra geral):

```
IPVA 2027 à vista ou parcelado? No exemplo, a diferença é de R$ 72 #shorts
```

Descrição (a 1ª frase é a que aparece na busca; sem endereço clicável):

```
IPVA 2027 à vista ou parcelado? Neste exemplo de São Paulo, a diferença é de R$ 72. IPVA de R$ 2.400 (4% de um carro de R$ 60 mil, alíquota de passeio em SP em 2026, usada como exemplo): à vista em janeiro, com 3% de desconto na cota única, são R$ 2.328; em 3 parcelas de R$ 800, sem desconto, são R$ 2.400 (3 vezes é só um exemplo). O cálculo mostra que quem parcela e deixa o dinheiro rendendo a 1% ao mês (hipótese) junta cerca de R$ 23 e abre mão de R$ 72: fica uns R$ 49 atrás. O desconto equivale a cerca de 3,1% ao mês. Regra de bolso: desconto ÷ tempo médio de antecipação (3% ÷ 1 mês). Para comparar: a Selic, taxa básica de juros, está em 13,75% ao ano em 07/12/2026 (Copom de 04/11/2026), perto de 1,08% ao mês, antes do imposto de renda; o Copom volta a decidir em 09/12. Se pagar à vista exigir empréstimo ou deixar você sem dinheiro no mês, a conta vira ao contrário. Em SP, um IPVA de R$ 2.400 pode ser dividido em até 5 parcelas de R$ 480 (empate de cerca de 1,55% ao mês, ainda acima da Selic); carro novo tem regra própria; desconto e parcelas mudam por estado.

⏳ Faltam 26 dias para o lançamento do Appliquei. Inscreva-se para a próxima conta.

Material educacional, não é recomendação financeira nem indicação de onde aplicar. Valores de exemplo. Fontes: CNN Brasil (IPVA 2027 em SP, 09/11/2026; Copom e Selic, 04/11/2026). Contas: Appliquei.

#ipva2027 #ipva #cotaunica #educacaofinanceira
```

## 3. Comentário fixado e a 1ª hora

### Comentário fixado

Pergunta **fechada, de uma palavra, sobre o que a pessoa já faz** (não pede valor nem dado pessoal). Não é recomendação: pergunta o hábito. [DADO] 04/12: 0 comentários; 13 comentários em 18 Reels até 04/12. Meta de hoje: 2 ou 3 respostas reais para responder, não volume.

**Instagram (fixar 2, comentando com a conta logo após publicar, antes de qualquer outra pessoa):**

Fixado 1:
```
À vista ou parcelado? Responde com uma palavra 👇
```

Fixado 2 (aviso de golpe; **mais suave que o de 04/12**: o pauteiro de hoje diz que não há fonte oficial sobre "desconto de IPVA por WhatsApp", então escrevi "desconfie" e "confira" em vez de "é golpe"):
```
⚠️ Aviso: desconto de IPVA vem da lei do estado, não de quem chama por mensagem. Desconfie de oferta de "desconto" ou "quitação" por mensagem, comentário ou link: confira se quem recebe o pagamento é a Secretaria da Fazenda do seu estado e pague só nos canais oficiais, digitando você mesmo o endereço. Não passe placa, Renavam nem CPF aqui.
```

**TikTok (só 1 fixado):**
```
À vista ou parcelado? Responde com uma palavra 👇 (Desconto de IPVA por mensagem ou link merece desconfiança: pague só nos canais oficiais e não passe placa, Renavam nem CPF.)
```

**YouTube (só 1 fixado; sem endereço, o YouTube transforma em link):**
```
À vista ou parcelado? Responde com uma palavra 👇 Desconto de IPVA vem da lei do estado, não de mensagem: pague só nos canais oficiais e não clique em links de comentários.
```

### Rotina da 1ª hora (quem posta; fundador e sócio onde indicado)

| Hora | O quê |
| --- | --- |
| **18h40** | Assistir ao **MP4 final inteiro, com som** (3 minutos). Conferir: a voz diz "IPVA", "Selic" (não "Seléque"), "setenta e dois reais", "dois mil trezentos e vinte e oito" e "Appliquei" inteiro no fim; a legenda queimada acompanha a voz; a tela da Selic mostra a data e o 13,75%. 1ª linha da legenda = fala de abertura. "Carregar na qualidade mais alta" ligado. Se algo estiver errado ou fora de sincronia, **não postar e avisar**. |
| **18h45** | Conferir que o filtro de palavras de 04/12 continua ligado nas três redes (lista na seção 3, com 4 palavras a mais). |
| **19h** | Conferir que as 3 agendadas saíram (IG, TikTok, YouTube) com a mesma capa e a mesma legenda do bloco da rede. |
| **19h02** | Comentar e fixar (textos acima) nas três redes. |
| **19h05** | Fundador e sócio: assistir ao Reel **inteiro** e **mandar por mensagem a uma pessoa real que tem carro** (quem está para pagar o IPVA de janeiro). Só quem vai de fato assistir; nada de troca de curtidas. |
| **19h a 20h** | Responder todo comentário em até 10 minutos, com a conta (respostas abaixo). |
| **19h10** | Teste de busca, uma vez por rede: digitar "ipva 2027", "ipva à vista ou parcelado" e "cota única ipva" e anotar se o Reel aparece. Só medir; não repetir a busca nem clicar para "ajudar". |
| **19h30 e 20h** | Rever comentários e a lista de ocultos. Anotar visualizações nas três redes. |
| **Ter 08/12** | Pedir o print das Estatísticas (visualizações, **origem**: busca × Reels × perfil, seguidores × não seguidores, tempo médio, compartilhamentos, respostas à pergunta). |
| **Qua 09/12, depois do Copom (~18h30)** | **Se a Selic mudar**, comentar neste Reel (e fixar no lugar do 2): "Atualização de 09/12: o Copom [manteve/mudou] a Selic para X% ao ano. A conta se refaz com a taxa nova ÷ 12, aproximadamente, ao mês." Se mantiver, não é preciso. A legenda já traz a data de 07/12. |

### Respostas prontas (sempre com a conta do Appliquei)

- **"E em 5 vezes?"** → "Em SP, pela regra divulgada em 09/11/2026, um IPVA de R$ 2.400 pode ser dividido em até 5 parcelas de R$ 480. Com 5 parcelas, o desconto de 3% equivale a cerca de 1,5% ao mês, ainda acima da Selic (cerca de 1,08% ao mês, antes do IR). O 3 vezes do vídeo é só um exemplo de conta: o número de parcelas muda o resultado."
- **"No meu estado é diferente"** → "Verdade: desconto, datas e parcelas mudam por estado (no Rio, em 2026, foram 3% à vista ou até 3 parcelas). O exemplo é de SP. Confira no site da Secretaria da Fazenda do seu estado; a regra de bolso (desconto ÷ tempo médio de antecipação) serve para refazer a conta."
- **"Carro novo?"** → "Carro novo tem regra própria em SP: o desconto de 3% vale se pagar até o 5º dia útil da emissão da nota fiscal, e a 1ª parcela pode vir até 30 dias depois. Por isso a conta do vídeo (carro usado) não vale igual. Veja os prazos na nota fiscal e na Secretaria da Fazenda."
- **"Onde eu guardo o dinheiro?"** → "O vídeo só compara taxas (o desconto e a Selic, que é a taxa básica de juros) e não indica onde guardar ou aplicar. É conteúdo educacional, não é recomendação financeira. Se tiver dúvida sobre o seu caso, procure um profissional habilitado."
- *(extra)* **"Então pago à vista?"** → "Não dizemos o que fazer: o cálculo mostra que, neste exemplo, o desconto pesa mais que 1% ao mês. Mas se pagar à vista exigir empréstimo ou deixar você sem dinheiro no mês, a conta vira ao contrário."
- *(extra, depois de 09/12)* **"A Selic mudou?"** → "Em 07/12/2026 estava em 13,75% ao ano. O Copom decide em 09/12: veja a taxa atual no site do Banco Central e refaça a conta com a taxa nova ÷ 12, aproximadamente."

### Moderação de golpe

O tema "desconto de IPVA" atrai oferta de golpe mais do que o de 04/12. **Ocultar e denunciar (não responder, não curtir):**

- oferta de "desconto", "quitação", "limpar", "zerar", "reduzir" ou "regularizar" IPVA/multa por mensagem, link ou Pix;
- telefone, `wa.me`, "me chama", "chama no zap", "inbox", "direct", "telegram", link encurtado;
- "despachante", "advogado", "consultor" oferecendo serviço; depoimento com valor e contato ("paguei R$ X com fulano");
- boleto, QR Code ou chave Pix colada;
- placa, Renavam ou CPF digitados: ocultar e responder "Não passe placa, Renavam nem CPF aqui".

**Filtro de palavras** (o de 04/12 mais 4 palavras; 2 minutos por rede, se já estiver ligado só acrescentar):

```
whatsapp, zap, wa.me, telegram, t.me, bit.ly, chama no, me chama, me chame, inbox, direct,
despachante, advogado, consultor, quito, quitamos, zero seu, limpo seu, regularizo, desconto garantido, pix para pagar,
ipva barato, reduzo, baixo seu, renegocio
```

Menus: Instagram, Configurações > Privacidade > Palavras ocultas; TikTok, Configurações > Privacidade > Comentários > Filtrar palavras-chave; YouTube Studio, Configurações > Comunidade > Palavras bloqueadas. Os menus mudam: se não achar, mandar print. Rever os ocultos uma vez por dia. **Nunca:** curtir ou dar coração em comentário com valor ou oferta; responder DM com link; aceitar "parceria" de despachante ou consultor; prometer desconto, prazo ou valor; digitar placa ou CPF de ninguém.

## 4. Riscos de distribuição e de conteúdo

**1. O `video.html` no disco não é a fala final [VÍDEO].** A constante `NAR` tem o texto do rascunho e outros tempos (cenas em 0,2 / 6,2 / 15,2 / 23,7 / 31,6 / 39,5 s, `DUR` 44,8 s). A `narracao.json` (a que vale) tem cenas em 0,2 / 5,8 / 15,0 / 23,1 / 32,4 / 40,3 s. Diferenças que importam: (a) o rascunho diz "**a renda fixa paga perto de um**" (frase com problema de CVM, o pauteiro mandou trocar) e a final diz "**a Selic hoje dá perto de um**"; (b) o rascunho diz "Se precisar de empréstimo pra pagar à vista, **parcele**" (ordem) e a final diz "a conta vira". Se o MP4 for renderizado deste arquivo, as cenas 4 a 6 trocam ~0,6 a 1,0 s antes da voz. **Ação (3 linhas, antes de renderizar):** copiar a `NAR` da `narracao.json`; trocar `q('renda fixa')` por `q('Selic')` na cena 4 (hoje, sem "renda fixa" na fala, o `q` cai no fallback e a barra azul da Selic subiria no começo da cena, antes da voz falar dela); gerar a `legenda.json` (a pasta ainda não tem). Não há áudio nem `legenda.json` na pasta: **se o áudio já foi gerado fora do repositório, conferir que a fala dele é a da `narracao.json`.**

**2. Antes de renderizar: texto na tela que pode ser lido como promessa ou recomendação.** Cada linha é uma troca de texto, sem mudar o layout (conferi as larguras de linha a olho: cabem).

| Cena | Hoje | Proposto | Por quê |
| --- | --- | --- | --- |
| 1 (tag no topo) | `IPVA 2027 · exemplo` | `IPVA 2027 · exemplo de SP` | A fala e a tela dizem "3% em janeiro" sem dizer o estado; **"SP" só aparece no aviso final**. Quem é do RJ ou de MG lê como regra do seu estado. |
| 2 (`t2`) | `IPVA do exemplo · R$ 60 mil a 4%` | `SP · exemplo · R$ 60 mil a 4%` | Idem; o 4% é alíquota de SP. |
| 2 (`t3`) | `em 3 vezes · total R$ 2.400` | `3 vezes é exemplo · total R$ 2.400` | Em SP esse IPVA pode ir a 5 parcelas; a fala não diz que 3 vezes é exemplo. |
| 3 (`r1`, rótulo) | `Rendimento a 1% ao mês` | `Se render 1% ao mês (hipótese)` | Sem "hipótese", "rendimento a 1% ao mês" parece taxa de algum produto (CVM). |
| 4 (`g49`, apoio) | `na frente, mesmo contando o rendimento` | `na frente, neste exemplo` | O R$ 49 depende do 1% hipotético; "neste exemplo" evita regra geral. (1 linha, 30 px.) |
| 4 (`r4`, rótulo da Selic) | `A Selic hoje ≈ 1% ao mês` | `A Selic ≈ 1% ao mês` e, **numa linha abaixo (30 px)**, `taxa básica · 13,75% ao ano em 07/12/2026 · antes do IR`; descer o quadro `rg` de `top:1060` para `top:1100` (termina ~1315, abaixo da faixa livre da legenda em 1340) | **Hoje a data e o 13,75% só aparecem no aviso final, por ~2 s, em letra de 26 px.** A voz diz "hoje" sem data; o Copom decide em 09/12. |
| 5 (`y1`) | `Dinheiro de sobra` / `o cálculo favorece o à vista` | `Dinheiro já na mão` / `neste exemplo, o desconto pesa mais` | "Favorece o à vista" é a conclusão em tom de recomendação; a fala final nem diz isso. O pauteiro (frase 8) usa "pesa mais". |
| 6 (aviso) | 26 px, aparece em `E segue` + 0,6 s (~2 s no ar) | 30 px, entra em `lt 0,3`, texto: `Educacional, não é recomendação financeira. Exemplo de SP: IPVA de R$ 2.400 (4% de R$ 60 mil), 3% de desconto à vista ou parcelas sem desconto. Selic: 13,75% ao ano em 07/12/2026, antes do IR; o Copom decide em 09/12. Desconto e parcelas variam por estado.` (subir o `top` para 1040) | Aviso ilegível em 2 s não protege; a legenda carrega o texto completo, mas a tela tem de aguentar o print. |

Faixa da legenda sincronizada (y 1340 a 1520): conferi pelo CSS que nada passa de ~1335 (o "R$ 72" da cena 1 termina em ~1335 e pulsa a 1,1×: baixar o `dl` de `top:1140` para `top:1120` por segurança). Depois do ajuste da Selic, o `rg` termina em ~1315.

**3. Tabela de risco (legenda e vídeo):**

| Risco | O que sei | Hipótese / limite | Ação |
| --- | --- | --- | --- |
| **"Neste exemplo" lido como regra geral** | A legenda diz "valores de exemplo", "3 vezes é só um exemplo" e "exemplo de SP" em 4 pontos; a fala diz "neste exemplo" duas vezes. | Que o print da tela (sem legenda) circule sem o aviso. | Ajustes 1 a 3 da tabela acima. |
| **"3 vezes" × "até 5 parcelas em SP"** | [PAUTEIRO] R$ 2.400 tem 10 UFESPs ou mais e cabe em até 5 × R$ 480; **não confirmado** que dê para escolher 3 (Sefaz-SP bloqueada). | É o comentário mais provável ("em SP é 5 vezes"). A conclusão não muda: 1,55% ao mês continua acima da Selic (~1,08%). | Já na legenda das três redes, no `t3` da tela e na resposta pronta. Opcional, **só se a fala ainda não foi gravada**: "Em três vezes, **por exemplo**, oitocentos por mês." (+2 palavras, ~0,4 s; regravar o roteiro inteiro num pedido só). Se já gravada, não regravar: as três camadas escritas bastam. |
| **Compara taxa de produto?** | Fala e tela comparam o desconto com a **Selic** (taxa básica pública), não com "renda fixa", CDB ou poupança. A pergunta "onde guardar" tem resposta pronta. | A frase "deixa o dinheiro rendendo" sugere que existe onde render; o "1% ao mês (hipótese)" desarma. | Ajuste 4 da tabela; resposta "Onde eu guardo". |
| **Selic "hoje" vira desatualizada** | 13,75% em 04/11/2026 [CNN, abri]; Copom em **08 e 09/12**; Focus espera manutenção [trecho]. | A decisão sai em 09/12 por volta das 18h30; pode mudar. | Data na tela e na legenda; comentário de atualização na qua 09/12 (seção 3). Não escrever "a Selic segue em 13,75%". |
| **Termo "desconto IPVA" na vizinhança de golpe** | Pedido do fundador para a busca. | Classificador lendo "desconto" + "IPVA" como isca [HIPÓTESE, sem documentação para post orgânico]. | "Desconto" só no corpo; nada de `#descontoipva`; aviso de golpe fixado. |
| **Carro novo** | [PAUTEIRO, abri] regra própria em SP (3% até o 5º dia útil da nota; 1ª parcela até 30 dias). | Alguém aplicar a conta do vídeo ao carro zero. | Legenda ("carro novo tem regra própria"), resposta pronta. A fala não cita; a tela diz "exemplo de SP" e a legenda diz "carro usado". |
| **Prazo: "as duas em janeiro"** | [CNN, abri] só o mês; o "mesmo dia" é [trecho]. | Se a 1ª parcela vencesse depois da cota única, a taxa cairia. | A legenda diz "as duas vencem em janeiro, por final de placa", nunca "no mesmo dia". |
| **Causa do IPVA no Trends hoje** | [PAUTEIRO] **não confirmada**; nenhuma notícia datada de 07/12. | Fundador pode abrir o Trends (consultas relacionadas) em 10 segundos. | Nada de "assunto do momento" nem "todo mundo procurando". Se o Trends mostrar uma causa real, só então citar manchete **com data como publicada**. |
| **Apartidário** | Sem político, partido, opinião sobre imposto nem PEC 3/2026 na fala, na tela ou na legenda. | O Instagram não recomenda política a quem não segue a conta. | Sem `#política`, sem opinar sobre carga tributária nas respostas. |
| **Urgência inventada (CONAR)** | "Faltam 26 dias" é contagem de lançamento; sem "última chance", "corra", "garanta". | | Nenhuma ação. |
| **Pronúncia** | [VÍDEO] "IPVA", "Selic", "R$ 72", "Appliquei". | Que a voz leia "Selic" estranho. | Ouvir uma vez com som às 18h40; se errar, não postar. |

**4. A repetição do tema IPVA em quatro dias prejudica?** Meu julgamento, em duas partes.

- **Para a distribuição: risco baixo** [HIPÓTESE; regra geral, não reaberta hoje]. Não conheço regra das três redes que penalize repetir assunto em vídeos diferentes; o que se penaliza é reenviar o mesmo vídeo ou legendas idênticas (por isso esta legenda **não copia a de 04/12**: outro 1º parágrafo, outra pergunta, outro título). [DADO] O Reel de 04/12 teve 68 views e alcance 44, ou seja, quase só estranhos: para eles o 2º IPVA não é repetição. Os 22 seguidores que viram o 1º já são poucos. Tem um ganho possível: dois vídeos seguidos de "IPVA 2027" reforçam a associação do perfil com o tema na busca (não medido).
- **Para o público e o plano de conteúdo: o risco real é o tema "à vista × desconto", não o IPVA.** [DADO, `CALENDARIO.md`] "Parcelado sem juros ou à vista com desconto?" foi ao ar em **28/10** (292 views, retenção 15%, 0,5% de compartilhamento) e os COMBINADOS listam "repetir o tema pagar antes com desconto" como **ideia rejeitada**. O de hoje é outro ângulo (taxa de empate + Selic + IPVA em SP), mas o fundador deve saber que está perto do rejeitado; trato como decidido hoje. Também: o `CALENDARIO.md` ainda marca seg 07/12 como "R$ 30 por mês ou R$ 300 no anual?" (✅); atualizar para este Reel. E **não mais um IPVA** até janeiro: qua 09/12 é o News do Copom e sex 11/12 é o do financiamento.
- **Como o título e a capa mostram que é outro Reel:** a capa pergunta "à vista ou em 3 vezes?" (04/12: "Janeiro chega com 3 contas de uma vez"); o título do YouTube e a 1ª linha da legenda trazem "à vista ou parcelado" e "R$ 72", que não existem no de 04/12.

## 5. Horário e agendamento

- **Confirmo 19h (Brasília, segunda 07/12), nas três redes.** Combinado de 26/10. [DADO] A API do Instagram mostra que o Reel de 04/12 saiu às **22h UTC = 19h BRT, em ponto**; os de 30/11 e 02/12 saíram às 18h30. O combinado funciona quando se agenda e se confere. Agora são 13h12 em Brasília: há tempo de sobra para renderizar e conferir.
- [HIPÓTESE] Com 22 seguidores, quase toda visualização vem de quem não segue e o horário pesa pouco. **O que pesa é não adiantar nem atrasar sem combinar** (o News de 06/11 saiu às 6h e alcançou 5 pessoas).
- **Instrução para quem posta (colar no pacote, no lugar do horário):**

```
AGENDAR para as 19h de HOJE (segunda 07/12), horário de Brasília, nas três redes.
Antes de confirmar, olhar na tela do app a data, a hora e o fuso (tem que aparecer 19:00, Brasília / GMT-3).
Depois de agendar, abrir a lista de agendados e conferir que o Reel está lá com 19:00:
- Instagram: na tela final do Reel, "Opções avançadas" > "Agendar este Reel". Perfil > Menu > "Conteúdo agendado" para conferir.
- TikTok: se o app mostrar "Agendar" nas opções (às vezes só no site, TikTok Studio, no computador), usar; senão, publicar às 19h em ponto.
- YouTube: Studio > Upload > "Visibilidade" > "Programar" (data e hora).
Se não achar a opção de agendar em alguma rede: despertador às 18h50 e publicar às 19h em ponto.
Não publicar antes das 19h. Não mudar de dia: é hoje.
Antes das 18h40, assistir ao vídeo final inteiro com som (voz, legenda, tela da Selic com a data). Se algo estiver errado, não postar e avisar.
```

Os caminhos de menu são de memória e podem ter mudado; por isso a instrução manda conferir na lista de agendados e dá o plano B.

## 6. O que esperar e o que medir

[DADO] Instagram, `marketing/metricas/instagram/2026-12-07.json` (12h55 BRT):

| Reel | Data | Views | Alcance | Compart. | Coment. |
| --- | --- | --- | --- | --- | --- |
| Tarifas (Explica) | 23/11 | 150 | 130 | 2 | 0 |
| Black Friday: Pix (News) | 25/11 | 13 | 6 | 0 | 0 |
| 13º contra juro de 446% | 28/11 | 21 | 15 | 0 | 0 |
| Regra 50-30-20 (Explica) | 30/11 | 131 | 113 | 0 | 0 |
| Dinheiro esquecido | 02/12 | 19 | 5 | 0 | 0 |
| **Janeiro chega com 3 contas (04/12)** | 04/12 | **68** | **44** | 0 | 0 |

- **Correção da minha previsão de 04/12:** esperei ~100 de alcance e saíram 44. Ficou entre os Explica de ~110 a 130 e os Reels abaixo de 20. Não prova nada sozinho (um Reel, 3 dias de idade quando conferi), mas a faixa de 04/12 não é mais "~100".
- **Hoje, esperado: 30 a 110 de alcance.** Regra de decisão para amanhã: **80 ou mais** = a distribuição da série continua; **30 a 80** = parecido com 04/12, o tema de época com palavras de busca não puxou além do normal, e a causa fica por medir (origem das views); **abaixo de ~30** = o tema, o título e a legenda não explicam; parar de mexer no texto e olhar o Status da conta (a verificar pelo sócio, já apontado antes).
- **O que medir amanhã:** origem das visualizações (busca × Reels × perfil; seguidores × não seguidores); tempo médio (meta 10 s) e % assistido (meta 30%); compartilhamentos (o CTA é "manda pra quem tem carro"); respostas à pergunta fixada; quantos comentários foram ocultados; o resultado do teste de busca das 19h10; se alguém comentou "em SP é 5 vezes" (confirma o risco do item 3).
- **Comparação útil:** o Reel de 28/10 ("à vista com desconto", 292 views) é o ponto de partida para ver se o ângulo "IPVA + Selic" puxa mais ou menos que o genérico.

**Lembrar o fundador (Pendentes do `COMBINADOS.md`):** bio com palavras que se pesquisam (cartão, Pix, juros, IPVA), igual nas três redes; editar legendas antigas (tirar #política do Reel do dólar, as tags erradas e o `##`); fixar no TikTok e no YouTube os 3 Reels com mais tempo médio; mandar print da barra de busca do TikTok e das Estatísticas do 13º e do GTA. E abrir o Trends hoje (consultas relacionadas de "IPVA"): se a causa do pico for real, entra na resposta aos comentários, não no vídeo.

## 7. Fontes e limites

- Arquivos lidos: `pauteiro.md` (inteiro), `narracao.json`, `video.html`, `capa.json`, `capa.png`, `COMBINADOS.md`, `formatos.md`, `contas-janeiro/pacote.md`, `contas-janeiro/equipe/algoritmo.md`, `capa.js` (só o trecho do `<em>` e do `apoio`), `metricas/instagram/2026-12-07.json`, `CALENDARIO.md` (linhas de 28/10 e 07 a 11/12).
- Não rodei `npm run tendencias` (a rede da sessão bloqueia as fontes e o tempo era curto): **a lista de palavras de busca não foi medida**.
- Rede da sessão: sem acesso a páginas oficiais; a legenda só afirma o que o pauteiro marcou [abri] (CNN Brasil: SP 09/11/2026, Selic 04/11/2026, RJ 2026 de 01/12/2025) ou o que é conta nossa (3,1%, 1,55%, R$ 23, R$ 49, 1,08% ao mês: conferidos no pauteiro e refeitos aqui: 3,13% e 1,55% batem com o valor presente das parcelas; o R$ 23 é 1% sobre os R$ 1.528 por um mês e sobre o saldo de R$ 743 por mais um).
- Pontos **não confirmados** que a legenda deliberadamente não afirma: alíquota de 4% em 2027, valor da UFESP 2027, "mesmo dia" da cota única e da 1ª parcela, se dá para escolher 3 parcelas quando o máximo é 5, Paraná 6% (só na linha opcional), golpe específico de IPVA 2027 por WhatsApp.
- Instagram: números só desta rede; TikTok e YouTube por print.
