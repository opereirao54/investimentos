# Sonoplasta · "O novo app da Caixa acha dinheiro esquecido?" · qua 02/12/2026, 19h

**Aviso: eu não ouço áudio.** Tudo abaixo vem de medições no `.mp4` final e na
reconstrução da mixagem (ffmpeg ebur128/astats/silencedetect, FFT, Praat via
parselmouth, espectrograma). Medição diz se há problema de nível, corte, sincronia
e contorno de tom; não diz se a voz soa natural, se o TTS pronunciou certo nem se a
trilha "incomoda". Isso é com ouvido (lista no fim).

Arquivos de trabalho (não fazem parte do projeto):
`/tmp/claude-0/-home-user-investimentos/51d26e10-b85c-5b2a-9f00-4290f4bc21bb/scratchpad/sonoplasta/`
(`final.wav`, `voz_stem.wav`, `mus_stem.wav`, `espectro_final.png`, `teste-fade2.mp4`).

Como separei voz e trilha: refiz a mixagem de `mixar-narracao.py` com `partes.json`,
`seg*.wav` e `trilha.wav` (+100 ms da capa). Ajustando voz e trilha reconstruídas ao
áudio final por mínimos quadrados, o ganho é o mesmo nas duas (1,17x, o loudnorm) e o
resíduo é 8% (-22 dB, ruído do AAC). Ou seja, as medidas por stem valem para o arquivo
entregue.

## 1. Nível, picos, início e fim

| Item | Medido | Meta | Situação |
| --- | --- | --- | --- |
| Loudness integrada | **-15,2 LUFS** | -14 a -16 | ok |
| True peak | **-2,4 dBTP** (pico de amostra -2,45 dBFS) | < -1 | ok |
| LRA | 1,7 LU (curto: limitador e duck deixam tudo parecido) | sem meta | ok para Reels |
| Short-term | -13,4 (27 s) a -16,4 LUFS | - | sem salto |
| Clipping | nenhuma amostra perto de 0 dBFS, flat factor 0 | - | ok |
| Voz sozinha / trilha sozinha | -15,3 LUFS / -25,1 LUFS (integrados) | - | - |
| Vídeo × áudio | vídeo 41,900 s, áudio 41,899 s (decodificado 41,856 s) | - | ok (< 1 quadro) |

**Início.** Silêncio digital até 0,10 s (a capa), trilha entra em 0,10-0,12 s (nota de
piano a -19 dBFS RMS, sem fade, 0,2 s antes da voz). Voz começa em **0,334 s**
(janela 0,2 s + 15 ms de aparo + 100 ms do adelay). A legenda põe a 1ª palavra em
0,24 s (relógio do render, sem capa) = 0,34 s no arquivo. Diferença de 6 ms: o adelay
de 100 ms e a capa de 0,1 s estão certos (vale o mesmo para o início das 6 frases: a
reconstrução com +100 ms bate com o arquivo, defasagem residual de 5 ms).

**Fim da voz.** "Appliquei." termina em 40,94 s. Nos últimos 100 ms o RMS da voz cai
-15,7 -> -19,9 -> -30,6 -> -53 dB (fade de 50 ms do `narrar-gemini.py` mais o
decaimento natural). Não é corte seco, mas 50 ms é curto: só o ouvido diz se o "-quei"
final saiu inteiro.

**Fim do vídeo (problema pequeno e real).** A trilha tem 42,95 s e um fade de 1,4 s no
fim; o vídeo para em 41,9 s, então o fade foi cortado a ~25%. Resultado: o áudio
**acaba em seco com o acorde ainda a -29 dBFS RMS** (-33 dB nos últimos 10 ms). Em loop
no Instagram, o fim (-29 dB) emenda no início (nota de piano a -19 dB). Correção
testada, só no áudio, sem re-renderizar vídeo, preservando a capa embutida
(`attached_pic`): `afade=t=out:st=41.35:d=0.5`. Resultado do teste: -15,2 LUFS,
-2,5 dBFS, cauda desce a -57 dB. Arquivo de teste (não é o oficial):
`.../scratchpad/sonoplasta/teste-fade2.mp4`. Receita:

```
ffmpeg -i 12-02-12-news-dinheiro-esquecido.mp4 -map 0 -c copy -c:a aac -b:a 192k -ar 48000 \
  -af "afade=t=out:st=41.35:d=0.5" saida.mp4
```

## 2. Voz × trilha

- Durante a fala: voz -17,5 dBFS RMS, trilha **-31,0 dBFS** (já com o duck): diferença
  **13,5 dB**. Antes do duck a trilha estaria a -20,2 dB.
- Duck do sidechain: redução mediana de **-12,2 dB** (mínimo -13,9) sob a voz e ~0 a -4 dB
  nas pausas (mediana -1,8 dB).
- SNR voz/trilha por banda de oitava, só quadros com voz (dB):

| Frase | 250 | 500 | 1k | 2k | 4k | 1k-4k |
| --- | --- | --- | --- | --- | --- | --- |
| 1 gancho | 16,0 | 13,9 | 17,2 | 14,6 | 17,7 | 16,6 |
| 2 | 16,7 | 17,5 | 20,5 | 21,7 | 11,2 | 19,2 |
| 3 | 15,1 | 17,6 | 19,2 | 20,9 | 12,9 | 18,0 |
| 4 | 18,9 | 17,0 | 17,9 | 20,3 | 20,0 | 18,6 |
| 5 | 12,5 | 20,2 | 15,7 | 16,3 | 41,4 | 16,5 |
| 6 | 15,1 | 15,2 | 15,7 | 14,1 | 40,2 | 15,7 |

  Regra prática: voz 10 dB acima da música na faixa de 1 a 4 kHz já é confortável; aqui a
  mediana é ~18 dB. **A trilha não deve atrapalhar a inteligibilidade em condições
  normais.** Não precisa mexer no ganho. A faixa de 4 kHz nas frases 2 e 3 tem 11 a 13 dB
  (hi-hat e clap da batida), ainda acima de 10.
- Quadros de voz forte com SNR 1-4 kHz < 6 dB: 5,6%; < 3 dB: 3,5%. As janelas de 0,5 s
  mais críticas (p10 do SNR):
  - **0,0-0,5 s** (-12,8 dB): é a nota de piano antes da voz e a entrada da 1ª palavra;
    o duck tem 25 ms de ataque. É o gancho: ouvir.
  - **38,5 s e 39,5 s** (-3 dB): os "plins" do fecho (1319, 1568 e 1760 Hz, na faixa da
    voz) caem em "nunca conferiu" e em "segue o Appliquei". Ouvir.
  - **7,0 s** (-1 dB): o "ding" mais o "pop" de entrada do item 1 coincidem com "Pra
    procurar". Também 1,0 s, 8,0 s, 11,5 s e 27,0 s (2 a 3 dB).
- **Trilha nas pausas:** sobe de ~-31 para ~-20 dBFS RMS (cerca de +10 dB) a cada pausa
  de 0,3 a 0,5 s, com a batida de 120 BPM voltando. É o "respirar" normal do
  sidechain (release 350 ms), igual aos outros Reels da série; não é bug. Quem ouvir a
  batida pulando a cada frase está ouvindo isso.
- **Efeitos "CTA" caindo na frase do golpe (decisão de ouvido):** `trilha-alcance.py`
  trata a 5ª frase como "CTA" e liga as moedas por padrão. Confirmei na trilha crua:
  seis "dings" de moeda em 1,8-2,8 kHz entre 31,1 e 31,6 s e dois "pops" em ~31,6 e
  ~32,2 s, sob "Cuidado: o Banco Central…". Estão ~12 dB abaixo da voz, mas moeda
  tilintando em frase de alerta de golpe pode soar descolado. O flag `--sem-moedas`
  existe para isso. Para corrigir: regerar a trilha com `--sem-moedas`, remixar e
  remuxar só o áudio (a reconstrução acima mostra que a receita é reproduzível). ~5 min.
- Espectrograma (`espectro_final.png`): voz bem definida de 100 a 3500 Hz; o pad da trilha
  forma faixas horizontais contínuas de 300 a 1100 Hz sob toda a fala (zona dos
  formantes graves). É o ponto a confirmar em alto-falante de celular.

## 3. Pausas e ritmo

Velocidades (`partes.json`): **todas 1,0x, nenhum atempo foi aplicado.** As 6 frases
cabem nas janelas de `narracao.json` com 0,02 a 0,08 s de folga.

| Frase | Duração | Sílabas/s* | Car/s |
| --- | --- | --- | --- |
| 1 | 6,37 s | 5,0 | 15,1 |
| 2 | 7,28 s | 4,9 | 15,8 |
| 3 | 9,04 s | 3,9 | 12,4 |
| 4 | 6,40 s | 5,0 | 16,7 |
| 5 | 6,92 s | 4,5 | 13,9 |
| 6 | 2,89 s | 5,5 | 17,6 |

\* Contagem de grupos de vogais no texto escrito, incluindo as pausas internas.

- **Frase 6** ("Manda pra quem nunca conferiu. E segue o Appliquei.") é a mais rápida
  (5,5 sil/s, ~10% acima das frases 1, 2 e 4), mas é leitura natural do Gemini sem
  aceleração e ainda tem uma pausa de 0,4 s no meio (39,56-39,96 s). **Não está
  apressada** nas medidas. Só o ouvido diz se "segue o Appliquei" ficou corrido.
- **Frase 3** é a mais lenta: 9,04 s, cinco pausas internas (0,30; 0,14; 0,54; 0,52;
  0,14 s, somando ~1,6 s). A fala em si está em ritmo normal; o "arrastado" vem das
  pausas ("nascimento. | Tem valor? | Pede a devolução…"). Para o passo a passo está
  adequado, mas é o trecho de maior risco de queda de atenção (14,5-23,6 s).
- Pausas medidas por energia da voz (limiar -40 dB do pico), em s do arquivo:
  - fim de frase: 6,64-7,04 (0,40), 14,26-14,64 (0,38), 23,62-24,04 (0,42),
    30,38-30,78 (0,40), 37,64-38,08 (0,44);
  - após ponto no meio da frase: 11,68-12,10 (0,42), 27,80-28,28 (0,48),
    39,56-39,96 (0,40);
  - após a pergunta do gancho: 3,24-3,98 (**0,74**, boa batida para a pergunta);
  - nas vírgulas: 0,12 a 0,30.
  Tudo coerente com a pontuação. Nenhuma pausa excessiva ou colada.
- Cauda só de trilha depois da última fala: 0,96 s (40,94 a 41,9 s).

## 4. Entonação e pronúncia

**As duas perguntas estão no meio de frases que terminam em ponto. O
`narrar-gemini.py` só mede/corrige a subida quando a frase TERMINA em "?"
(`txt.endswith('?')`), então nenhuma das duas passou pela checagem nem pelo PSOLA.**
Medi no `bruto*.wav`, com o mesmo método (pico de f0 nos ~0,35 s finais do trecho sobre a
mediana da frase, Praat, piso 75 Hz, teto 320 Hz):

- **"…acha dinheiro esquecido?"** (frase 1, 0,1 a ~3,2 s): pico de 155 Hz na sílaba
  tônica "-ci-" = **1,21x** a mediana da frase (129 Hz). Passa de 1,15, mas por pouco.
  Depois do pico o tom cai a ~93 Hz (-7 st do pico; -4 st nos últimos 0,3 s).
- **"Tem valor?"** (frase 3, 19,3-19,8 s): sobe de ~85 Hz ("tem va-") para 116-121 Hz
  em "-lor" (+5 a +6 st) e volta a 85 Hz. Sobre a mediana da frase (112 Hz) dá 1,08x
  (1,15x com teto 320 Hz): **no limite, e é uma fala de 0,42 s**.
- **Ressalva importante:** o critério ≥ 1,15 não separa pergunta de afirmação neste
  take. Os finais declarativos das próprias frases dão 0,93x ("contas."), 1,19x ("sem
  dono."), 1,02x, 1,39x e 1,36x, porque a sílaba tônica final sobe antes de cair. O que
  muda numa pergunta do português brasileiro é a subida na última tônica e um final
  que não desce tanto; aqui as duas perguntas terminam descendo ao piso (~85-95 Hz, voz
  rangida), como as afirmações. Conclusão: **pelo contorno, existe uma subida na última
  tônica, mas pode soar como afirmação enfática. Só o ouvido decide.** Se soar como
  afirmação, o texto "?" na tela do gancho e a pausa de 0,74 s seguram o sentido.

Palavras com risco de leitura errada (e como confirmar sem ouvir). Observação: **os
tempos de `legenda.json` NÃO são alinhamento de palavras**: o `legenda-tempos.py`
divide cada trecho com voz pelo número de sílabas escritas. Para palavras como
"gov.br" e "CPF", que se leem com mais sílabas do que têm vogais, ele subestima.
Use a duração dos trechos de voz (abaixo, em s do arquivo de áudio das frases;
somar o início da frase em `partes.json`, +0,1 da capa).

| Palavra | Risco | O que medi | Como confirmar |
| --- | --- | --- | --- |
| **gov.br** (22,3 s) | **alto**: "gov ponto bê erre", "gov ponto br", "gôv", "góvi" | trecho "Pede a devolução com gov.br" = 2,28 s e ~13 núcleos de sílaba (5,7/s, mesmo ritmo do resto). Com "gov" lido como palavra curta daria ~1,7 s. Compatível com a leitura soletrada ("gov ponto bê erre"). A legenda dá 0,25 s a "gov.br"; o real deve ser 0,6-0,8 s, então o verde adianta ~0,3-0,5 s nesse trecho. | Ouvir 21,5-22,7 s. Sem ouvir: não dá para saber a vogal de "gov". |
| **Pix** (23,3 s) | médio: "píks" ou "pí-quis" | "e chave Pix." = 0,83 s; só 2 núcleos detectados (esperado 4-5; o detector junta vogais). Não confirma. | Ouvir. |
| **CPF** (16,9 s) | médio: soletrar "cê-pê-éfe" ou ler como sigla | trecho de voz de 0,63 s (16,97-17,60) = ~4 sílabas a 6,3/s: compatível com letra por letra. A legenda dá 0,20 s a "CPF". | Ouvir 16,9-17,6 s. |
| **Valores a Receber** (9,4-10,4 s) | baixo (crase some na fala) | "o caminho é o Valores a Receber," 1,86 s, ritmo normal (5,4/s) | Ouvir. |
| **dois mil e vinte e dois** (24-25,3 s) | baixo: já está por extenso | 1,39 s para 9 sílabas, 6,5/s, sem pausa interna | Conferir que o "e" entre "mil", "vinte" e "dois" não sumiu. |
| **dezesseis bilhões** (25,9-26,9 s) | baixo; "seis" (frases 2 e 4) pode confundir com "três/dez" em fone ruim | 2,2 s para "mais de dezesseis bilhões já voltaram.", 5,9/s | O número também aparece na tela (conferir). |
| **Appliquei** (40,4-40,9 s) | médio (nome próprio, "Ap-pli-quei") | o mesmo nome foi lido pela Charon no teaser aprovado, mas o Gemini não repete leituras | Ouvir o final; comparar com o teaser. |
| app / link | baixo ("épi/ap", "linque/link"); aceitável | - | - |

## 5. O que o fundador/quem posta deve OUVIR antes de publicar

Ouvir o arquivo final inteiro, com fone e também no alto-falante do celular (o pad de
300-1100 Hz é o que mais compete ali). Por ordem de prioridade:

1. **30,7-37,7 s, com som e olhando a legenda (problema real de sincronia, não de
   áudio).** O `legenda-tempos.py` achou 6 trechos de voz para 4 blocos de pontuação e
   juntou os errados. A legenda dessa frase fica assim (s do arquivo de vídeo sem
   capa; +0,1 no arquivo):

   | Legenda mostra | Na legenda | Trecho de voz real (estimado pelas pausas) |
   | --- | --- | --- |
   | "o Banco Central não manda link," | 31,53-35,35 (3,8 s, "Banco" 0,85 s) | termina em ~33,5; o resto até 35,3 já é "não liga e não cobra taxa" |
   | "não liga e não cobra taxa." | 35,81-36,87 | a voz já está em "Quem pede pagamento" (35,79-36,85) |
   | "Quem pede pagamento é golpe." | 37,03-37,57 (0,54 s para 9 sílabas, palavras de 0,05 s piscando) | "é golpe." (37,00-37,57); "Quem pede pagamento" já foi dita |

   Ou seja, a tela fica ~1,5 s atrás da voz e a frase do golpe, a mais importante do
   vídeo, pisca em 0,5 s. Se na hora de assistir isso incomodar, a correção é gerar de
   novo `legenda.json` com os tempos dos trechos reais e renderizar o vídeo de novo
   (`render.js` + `contagem.js`, não é só áudio; ~10-15 min). Para ajustar a mão: blocos
   31,50-33,9 / 33,9-35,32 / 35,79-37,57 (a divisão 33,9 é palpite: confirmar de ouvido).
   Ferramenta: `legenda-tempos.py` junta pelo menor intervalo e não confere se o ritmo
   resultante é humano (>8 sílabas/s ou <2,5); vale um aviso nele depois do lançamento.
2. **0-3,3 s (gancho):** a pergunta "…esquecido?" soa como pergunta ou afirmação? Piano
   (0,15 s, 0,9 s, 1,7 s) mais os "tics" da lupa a cada 0,25 s competem com "O novo app
   da Caixa"? É a janela de pior SNR (-12,8 dB na 1ª 0,5 s).
3. **16,9-23,6 s:** "CPF", "Tem valor?" (soa pergunta?), "gov.br", "Pix", e se "nascimento"
   (fala rápida, ~7-8 sílabas/s) ficou claro.
4. **24-27,7 s:** "dois mil e vinte e dois" e "dezesseis bilhões" corretos.
5. **30,7-33 s:** as moedas e os dois "pops" sob "Cuidado: o Banco Central…" combinam com
   alerta de golpe?
6. **38-41 s:** os "plins" (38,8; 39,25; 39,7 s) cobrem "nunca conferiu"? "Appliquei" sai
   inteiro (fade de 50 ms)? O corte seco da música no fim (e o loop do Reel).
7. Em qualquer ponto: voz com "aquoso"/chiado (a cadeia aplica redução de ruído
   `afftdn nr=5`; nenhum PSOLA foi usado neste take) e respiração indevida.

## 6. O que dá para corrigir a baixo custo, e o que não vale

Sem regravar nada (áudio em cima do mesmo vídeo, mixagem reproduzível, ~3-5 min cada,
sem re-renderizar o vídeo, remuxando com `-map 0 -c copy` e trocando só o áudio):

- **Fade de 0,5 s no fim:** recomendado, já testado (acima). Risco nulo para o loudness.
- **Moedas (`--sem-moedas`) e "plins" mais baixos** (ganho de 0,10 para ~0,05 em
  `trilha-alcance.py`, linha dos "plins" do fecho): só se o ouvido achar que atrapalha.
- **Ganho geral da trilha:** não mexer. Voz 13,5 dB acima, SNR mediano 18 dB, I -15,2
  LUFS, pico -2,4 dBTP, todos dentro do esperado.
- **Legenda da frase 5:** exige regerar `legenda.json` e renderizar o vídeo de novo
  (10-15 min). Fazer se, assistindo com som, o descompasso for evidente. Há tempo até as
  19h.

**Não vale regravar** (1 pedido por dia gasta quota e troca TODAS as frases: muda
duração, cortes, `partes.json`, `legenda.json`, trilha e render) a menos que o ouvido
ache uma palavra grave: "gov.br" lido de forma que confunda (por exemplo "gôvi") ou um
número errado. Nesse caso a troca é no texto de `narracao.json` ("gov.br" por "gov ponto
B R" ou "pelo portal gov ponto B R" — compensar o tempo a mais na janela da frase 3) e
repetir o fluxo inteiro (narrar -> legenda -> render -> mixar -> remuxar). Qualquer
número ou nome errado na voz é grave (CVM/CDC: dinheiro e golpe); estilo de entonação
não é.

## 7. Resumo

- **Ok:** -15,2 LUFS, -2,4 dBTP, sem clipping, sincronia áudio × vídeo × legenda no início
  (6 ms), nenhuma frase acelerada (todas 1,0x), pausas coerentes, voz 13,5 dB acima da trilha.
- **Problemas reais:** (1) legenda da frase do golpe ~1,5 s defasada (31,5-37,6 s);
  (2) áudio termina em seco com música a -29 dBFS (fade de 0,5 s resolve, testado).
- **Só ouvindo:** pergunta do gancho e "Tem valor?" (subida 1,21x e 1,08x, ambas caem ao
  final), "gov.br", "Pix", "CPF", "Appliquei", moedas na frase do golpe, "plins" sobre
  "nunca conferiu", entrada de piano no gancho.
