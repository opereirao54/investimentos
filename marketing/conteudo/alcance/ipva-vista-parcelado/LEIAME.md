# "IPVA à vista ou em 3 vezes?" (45 s) · Appliquei Explica

Reel de **ter 08/12/2026** (faltam 25), 19h, Instagram, TikTok e YouTube Shorts. **Adiado de 07/12:** a primeira
versão não foi ao ar (o Instagram não mostra Reel de 07/12) e o fundador apontou um problema na fala (ver "O que mudou").
Tema escolhido pelo fundador em 07/12, **sem Beto e Lia** (a conta fala sozinha; sem personagens).
Voz **Charon**, sem vinheta, legenda sincronizada. Passou pelo pauteiro (`equipe/pauteiro.md`)
e pelo algoritmo (`equipe/algoritmo.md`) antes de ir ao ar.

- `../../publicar/14-08-12-ipva-vista-ou-parcelado.mp4`: **o arquivo para postar** (capa no 1º
  quadro, selo "Faltam 25 dias") e `-capa.png`.
- `pacote.md`: textos das três redes, comentários fixados, filtro de palavras, respostas prontas.
  `video.html` (animações presas aos tempos reais de cada palavra, `legenda.json`),
  `narracao.json`, `narracao-charon-leitura.wav` e `narracao-charon-frase2-leitura.wav` (a frase 2 regravada em 08/12, pausas longas encurtadas; as leituras usadas; `LEITURA=` refaz os cortes sem
  gastar cota), `trilha.wav` (`trilha-alcance.py --sem-moedas --sem-pops`), `capa.json`/`capa.png`.

## A conta (valores de exemplo)

| Dado | Valor | Fonte |
| --- | --- | --- |
| IPVA | R$ 60 mil × 4% = R$ 2.400 (4% = carro de passeio em SP em 2026, só exemplo) | CNN Brasil [abri] |
| À vista em janeiro | 3% de desconto = R$ 2.328 (diferença de R$ 72); a 1ª parcela também vence em janeiro | CNN Brasil, 09/11/2026 [abri] |
| 3 × R$ 800 | exemplo; em SP esse IPVA pode ir a 5 × R$ 480 (empate ≈ 1,55% ao mês) | pauteiro [abri/conta] |
| Taxa de empate (3 parcelas) | 3,13% ao mês | conta (valor presente das parcelas) |
| Quem parcela e rende 1% ao mês | ≈ R$ 23 de rendimento; deixa R$ 72; fica ≈ R$ 49 atrás | conta (1% é hipótese dita na tela) |
| Selic | 13,75% ao ano (Copom de 04/11/2026) = 1,08% ao mês, antes do IR; vale em 08/12, o Copom decide em 09/12 | CNN Brasil, Metrópoles [abri] |

**Não confirmado** (só páginas oficiais resolvem; a rede da sessão não abre Sefaz, BC nem Planalto): causa da alta do IPVA no
Google Trends hoje (por isso a legenda não diz "assunto do momento"), alíquota e UFESP de 2027, "mesmo dia" da cota
única e da 1ª parcela (a legenda diz "as duas em janeiro"), se dá para escolher 3 parcelas em SP. Paraná 6% ficou fora
(só trecho de busca). **Só o ouvido confirma:** a leitura de "Selic" e "IPVA" (ver "Antes de postar" em `pacote.md`).

## O que a equipe achou e o que mudou

| Achado | O que foi feito |
| --- | --- |
| **Fundador (08/12): "o IPVA é R$ 2.400" parece valer para todo carro** | Fala regravada: "Num carro de sessenta mil reais, o IPVA a quatro por cento dá dois mil e quatrocentos"; tela com "carro de R$ 60 mil (exemplo)" no 1º quadro e a conta "R$ 60 mil × 4%" antes do R$ 2.400; ⚠️ "R$ 2.400 é só o IPVA deste exemplo" na legenda das três redes |
| Selic "hoje" com data de 07/12 | tela e legendas passam para 08/12 (o valor não muda até o Copom de 09/12) |
| Fala "renda fixa paga perto de um" fere a CVM (compara produto) | "A Selic hoje dá perto de um" + 13,75% ao ano e a data na tela (pauteiro) |
| "Parcele" / "compensa" soam como ordem | "a conta vira" e "o desconto pesa mais" (pauteiro, algoritmo) |
| Em SP o IPVA de R$ 2.400 pode ter 5 parcelas | "3 vezes (exemplo)" na tela; legenda e respostas prontas trazem os 5 × R$ 480 (empate 1,55%, ainda acima da Selic) |
| Selic muda em 09/12 | data na tela e na legenda; comentário de atualização depois do Copom (`pacote.md`) |
| `legenda-tempos.py` casava a vírgula errada (legenda adiantada ~1 s) | alinhamento refeito por programação dinâmica (ritmo de sílabas + pontuação); conferido contra o Reel de 04/12 (diferença média 0,03 s) |
| "− R$ 49" da cena 3 entrava depois do fim da cena; "+ R$ 0" ficava 2 s na tela | corrigidos no `video.html` |

**Atenção do algoritmo:** o tema "pagar à vista com desconto" já foi ao ar em 28/10 ("Parcelado ou à vista?", 292
views) e os COMBINADOS o listam como ideia rejeitada; o de hoje é outro ângulo (taxa de empate + Selic + IPVA em SP),
mas fica perto. E é o **2º IPVA em 4 dias** (04/12 alcançou 44 pessoas): não fazer mais IPVA até janeiro.

**O que medir (48 h):** origem das visualizações (busca × Reels × perfil), tempo médio contra o Explica (meta 10 s),
compartilhamentos ("manda pra quem tem carro"), respostas à pergunta fixada, se alguém comentou "em SP são 5 vezes".
Esperado: alcance de 30 a 110. 80 ou mais = a série continua distribuindo; abaixo de ~30 = olhar o Status da conta.
