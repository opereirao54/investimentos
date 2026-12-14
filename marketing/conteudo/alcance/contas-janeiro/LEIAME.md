# "Janeiro chega com 3 contas de uma vez" (43,9 s) · Appliquei Explica

Reel de **sex 04/12/2026** (faltam 29), 19h, Instagram, TikTok e YouTube Shorts.
Tema escolhido pelo fundador em 04/12 entre quatro opções (as outras: carro de R$ 80 mil
financiado, que foi para 11/12; FGC; Natal sem fatura). Beto (mau exemplo) e Lia (bom), voz
**Sulafat**, sem vinheta, legenda sincronizada. Passou pelo pauteiro (`equipe/pauteiro.md`) e
pelo algoritmo (`equipe/algoritmo.md`) antes de ir ao ar.

- `../../publicar/13-04-12-contas-de-janeiro.mp4`: **o arquivo para postar** (capa no 1º
  quadro, selo "Faltam 29 dias") e `-capa.png`.
- `pacote.md`: textos das três redes, comentários fixados, filtro de palavras e instrução de
  agendamento. `video.html` (animações presas aos tempos reais de cada palavra,
  `legenda.json`), `narracao.json`, `narracao-sulafat-leitura.wav` (a leitura usada; `LEITURA=`
  refaz os cortes sem gastar cota), `trilha.wav` (`trilha-alcance.py --sem-moedas --sem-pops`),
  `capa.json`/`capa.png`.

## Os números (valores de exemplo)

| Dado | Valor | Fonte |
| --- | --- | --- |
| IPVA | R$ 60 mil × 4% = R$ 2.400 (4% = carro de passeio em SP; PR 1,9%, AM 1,5%, MS 4,5%) | CNN Brasil, 16/01/2026 [abri] |
| IPVA 2027 em SP | 3% de desconto na cota única em janeiro; parcelado, sem desconto | CNN Brasil, 09/11/2026 [abri] |
| IPTU | R$ 1.800 (exemplo); em SP capital 2026: 3% à vista, até 10x, vencimento em fevereiro | CNN Brasil, 06/01/2026 [abri] |
| Escola | R$ 1.500 (exemplo); a escola não pode pôr material de uso coletivo na lista; a matrícula não soma além da anuidade | Procon-SP via CNN, 2021 [abri]; Serasa e Band [trecho] |
| Total | R$ 5.700; ÷ 12 = R$ 475 por mês | conta |
| 13º | 2ª parcela até 20/12 (domingo, então sexta 18/12 para CLT) | CNN Brasil, 20/11/2026 [abri]; 18/12 [trecho] |
| Rotativo | 451,7% ao ano, média de set/2026 (taxa anualizada; dura dias ou semanas) | BC via O Povo e Jornal do Comércio [trecho], BC não aberto |

**Não confirmado:** alíquota do IPVA 2027 em SP (só 2026 aberto), IPTU 2027, rotativo de
outubro, texto das leis 9.870 e 12.886 (Planalto bloqueado), qualquer página oficial (Sefaz,
Prefeitura, BC). Não usado de propósito: 446% (é de nov/2024), isenção de IR no 13º até R$ 5 mil,
pesquisas de gasto de janeiro (só por trecho, anos diferentes).

## O que mudou durante a produção

- A fala do rascunho dizia "pagou só o mínimo da fatura" e "446%". O pauteiro mostrou que o
  446% é de novembro de 2024 e que "parcelar" não é rotativo: ficou "não pagou a fatura toda" e
  "mais de 450% ao ano (set/2026)".
- A leitura da Sulafat saiu mais lenta que a janela de 41 s; os cortes foram refeitos na mesma
  leitura (sem gastar cota), com velocidade de 1,24x nas frases 1 a 5 (a última, 1,0x).
- Capa em 3 linhas, tamanho 124 (a de 2 linhas lia pior em miniatura).
- `legenda-tempos.py` (corrigido em 02/12) acertou as pausas desta vez.

**O que medir (48 h):** origem das visualizações (busca × Reels × perfil), tempo médio contra o
Explica (6,5 s; meta 10 s), compartilhamentos ("manda pra quem leva susto em janeiro") e as
respostas à pergunta fixada. Esperado: alcance perto de ~100, como os últimos Explica (107, 130,
112). Abaixo de ~30, o texto não explica: olhar o Status da conta do Instagram.
