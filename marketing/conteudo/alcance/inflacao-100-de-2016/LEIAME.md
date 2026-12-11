# "R$ 100 de 2016 hoje valem só R$ 62" (46 s) · Appliquei Explica

Reel de **sex 11/12/2026** (faltam 22), 19h, Instagram, TikTok e YouTube Shorts.
Tema escolhido pelo fundador em 11/12, entre 5 opções (gancho: o IPCA de novembro saiu em 11/12). **Sem Beto e Lia**
(a conta fala sozinha). Voz **Charon**, sem vinheta, legenda sincronizada. Passou pelo pauteiro (`equipe/pauteiro.md`)
e pelo algoritmo (`equipe/algoritmo.md`) antes de ir ao ar.

- `../../publicar/15-11-12-inflacao-100-de-2016.mp4`: **o arquivo para postar** (capa no 1º quadro, selo
  "Faltam 22 dias") e `-capa.png`.
- `pacote.md`: textos das três redes, comentários fixados, filtro de palavras, respostas prontas.
  `video.html` (as barras e o contador seguem os tempos reais de cada palavra; os números da tela saem da
  tabela `ANO`, o IPCA anual do IBGE), `legenda.json`, `narracao.json`, `narracao-charon-leitura.wav` (a leitura
  usada; `LEITURA=` refaz os cortes sem gastar cota), `trilha.wav` (`trilha-alcance.py --sem-moedas --sem-pops`),
  `capa.json`/`capa.png`.

## A conta

| Dado | Valor | Fonte |
| --- | --- | --- |
| IPCA anual | 2017 2,95% · 2018 3,75% · 2019 4,31% · 2020 4,52% · 2021 10,06% · 2022 5,79% · 2023 4,62% · 2024 4,83% · 2025 4,26% · 2026 (jan a nov) 4,47% | Agência Brasil e CNN Brasil citando o IBGE [abri] |
| Acumulado dez/2016 a nov/2026 | 1,0295 × … × 1,0447 = 1,6197 (**61,97%**) | conta do pauteiro |
| R$ 100 de dez/2016 hoje custam | R$ 161,97 ("uns R$ 162") | conta |
| R$ 100 de hoje compram o que compravam em 2016 | R$ 61,74 ("uns R$ 62"). A perda de poder de compra é 38%, não 62% | conta |
| R$ 100 de dez/2016 em dez/2021 | R$ 78,03 ("uns R$ 78"; fator 1,2817 de 2017 a 2021) | conta |
| IPCA de novembro/2026 | 0,36% no mês, 4,47% no ano, **4,82% em 12 meses** (divulgado em 11/12, 9h) | Agência Brasil e CNN Brasil [abri] |
| Regra dos 72 | 72 ÷ 4,8 = 15 anos; exato ≈ 14,7 (aproximação com erro de +2%); só vale se a inflação ficasse em 4,8% ao ano | pauteiro [conta] |

**Não confirmado:** nenhum número veio direto do IBGE (os domínios do IBGE, do BC e do gov.br não abrem nesta rede) nem do
SIDRA/Calculadora do Cidadão. **Conferir em 30 s antes de postar:** Calculadora do Cidadão do Banco Central, índice IPCA, de
12/2016 a 11/2026, R$ 100: o esperado é R$ 161,97. "ipca" estar em alta no Google Trends: não confirmado (a página do Trends
abriu truncada), por isso a fala e a legenda dizem só "o IPCA que saiu hoje". **Só o ouvido confirma:** a leitura de "IPCA" (letra a letra).

## O que a equipe achou e o que mudou

| Achado | O que foi feito |
| --- | --- |
| Algoritmo: "62" duas vezes (62% de alta nos preços e R$ 62 de poder de compra) leva à ideia de que a perda foi de 62% (foi de 38%) | A fala e a tela só dizem o acumulado em preço ("o que custava cem reais custa cento e sessenta e dois", contador de R$ 100 a R$ 162); o "+62%" saiu do vídeo e fica só no aviso |
| Algoritmo: o qualificador "poder de compra" estava num texto cinza de 30 px e a capa não o trazia | Fala: "...valem hoje uns sessenta e dois. Em poder de compra."; quadro 0 com "em poder de compra" em 42 px; apoio da capa "Em poder de compra · IPCA, dez/2016 a nov/2026" |
| Algoritmo: a barra "Hoje" crescia de 0 | Começa em 100 e esvazia até 62 junto com a fala |
| Algoritmo: o rascunho durava 47 s | Roteiro enxuto e pausas internas apertadas (`apertar-pausas.py`): 45,8 s |
| Pauteiro: "10 anos" não é exato (são 10 anos e 11 meses) | Tela e fala dizem "desde dezembro de 2016" |
| Pauteiro: "render ao menos a inflação", "dinheiro parado" e "ganha da inflação" são terreno de CVM | Saíram. O fecho virou "ao planejar uma meta, conte o preço de amanhã, não o de hoje" e "a sua inflação pode ser outra: o IPCA é uma média" |
| Pauteiro: "15 anos" prometeria um prazo | Fala no condicional ("cairia pela metade") e aviso "o prazo, uma hipótese" |
| Pauteiro: a taxa de 5% da média anual não bate com o IPCA de hoje | A regra dos 72 usa o IPCA de 12 meses de hoje (4,8%), o mesmo da cena anterior |
| Pauteiro: não dizer "em alta no Google" sem ver o Trends | A fala usa "o IPCA de hoje" |

**Fatos que a equipe pediu para não usar:** salário mínimo de 2016 contra hoje (leitura política; o mínimo é corrigido pelo INPC), IPCA-15
(só visto em resumo de busca), qualquer comparação de rendimento com produto ou com a Selic.

## Produção (11/12)

- Narração: 4 leituras do roteiro inteiro (cota do Gemini: 10 por dia; houve também um erro 500 e uma leitura de 653 s,
  recusada pelo script). A 1ª saiu com metade do tempo e o corte aceitou pedaços errados: nasceu a trava de "leitura curta
  demais" em `narrar-gemini.py`. Depois do corte, a frase 4 chegou a 1,25x por causa de uma pausa de 1,5 s no meio:
  nasceu o `apertar-pausas.py`.
- Vídeo: 1372 quadros, render com `LEGENDA=legenda.json LEGENDA_Y=1430`; mixagem em −15,2 LUFS, pico −2,5 dBFS.
