# Shorts / Reels / TikTok — vídeo vertical a partir de cenas HTML

O primeiro vídeo de venda (30 s, 1080×1920) saiu daqui. Para fazer outro,
copie `video.html`, troque textos e telas e rode os passos abaixo.

## Passo a passo

```bash
# 0. Uma vez: fontes da marca
./marketing/fontes.sh

# 1. Telas reais do app, com dados de demonstração
npm run build
BROWSER=none npx vite preview --port 4173 --strictPort &
node marketing/ferramentas/telas-app.js /tmp/shorts

# 2. (Opcional) narração rascunho, offline, no tempo das cenas
pip install piper-tts
python3 marketing/ferramentas/shorts/narrar.py /tmp/shorts marketing/ferramentas/shorts/roteiro.json --trilha

# 3. Render: quadros → MP4 (e junta a narração se /tmp/shorts/narracao.wav existir)
node marketing/ferramentas/shorts/render.js /tmp/shorts marketing/ferramentas/shorts/video.html
```

Saída: `video-sem-audio.mp4` e, com narração, `video-narrado.mp4`.

## Narração padrão da marca: Gemini, voz Charon

A voz oficial dos vídeos é a **Charon** do TTS do Gemini (escolhida pelo
fundador no teaser de lançamento). Precisa de `GEMINI_API_KEY`.

```bash
pip install soundfile numpy praat-parselmouth
python3 marketing/ferramentas/shorts/narrar-gemini.py /tmp/voz            # Charon
python3 marketing/ferramentas/shorts/mixar-narracao.py /tmp/voz trilha.wav video-sem-audio.mp4 final.mp4
```

- Roteiro e tempos: `CENAS` no topo de `narrar-gemini.py` (o teaser); para um
  vídeo novo, um JSON `[[início, fim, "texto"], ...]` em `ROTEIRO=` (exemplo:
  `marketing/carteira-sugerida/narracao.json`). Gere a fala primeiro e acerte
  os tempos das cenas pela duração real de cada frase.
- As perguntas sobem o tom no fim (medido no áudio; se o Gemini ler com o tom
  caindo, a subida é feita por PSOLA). Frase que não cabe na cena é acelerada
  até 1,25x.
- O plano gratuito dá 10 pedidos por dia por modelo; o roteiro inteiro sai num
  pedido. Guarde o `leitura*.wav` da tomada aprovada (a do teaser é
  `marketing/lancamento-janeiro/narracao-charon-leitura.wav`): com
  `LEITURA=<arquivo>` o script refaz cortes e entonação sem gastar cota.
- A mixagem abaixa a trilha sob a voz e sai em ~-15 LUFS, pico abaixo de -2 dBFS.

- **Duas travas da leitura (11/12/2026).** (1) `cortar` agora recusa leitura curta demais
  (menos de 1 s para cada 22 caracteres): o Gemini leu o roteiro em metade do tempo e o corte por
  proporção aceitou pedaços de 2 s para frases de 14 palavras; a leitura é pedida de novo.
  (2) `apertar-pausas.py <pasta voz> <narracao.json>` encurta as pausas internas de 1 s ou mais
  que o Gemini deixa entre frases da mesma cena (a 1,25x a cena ficava arrastada), usa velocidade
  1,0 e refaz `partes.json` e as janelas do `narracao.json`. Rode depois de `narrar-gemini.py` e
  antes de `legenda-tempos.py`.

## Legenda sincronizada (teste desde 18/11)

A fala aparece no vídeo, 2 a 4 palavras por vez, com a palavra dita em verde.
Os tempos saem do próprio áudio da narração (as pausas da fala acertam o
relógio; dentro de cada trecho, as palavras se dividem pelas sílabas).
O script reparte as palavras pelos trechos com voz por programação dinâmica: as
sílabas por segundo têm de ficar parecidas entre os trechos, de preferência
cortando na pontuação, e o fim de frase pede pausa (07/12: uma vírgula que a
voz não pausou antes virava ponto de acerto no lugar errado, com a legenda ~1 s
adiantada). Confira a saída (`palavra@tempo`) quando a frase tiver vírgula sem pausa.

```bash
# depois do narrar-gemini.py (pasta /tmp/voz com partes.json e seg*.wav)
python3 marketing/ferramentas/shorts/legenda-tempos.py /tmp/voz $D/narracao.json $D/legenda.json
LEGENDA=$D/legenda.json LEGENDA_Y=1430 node marketing/ferramentas/shorts/render.js /tmp/r $D/video.html
```

- `LEGENDA_Y` é o centro da faixa (padrão 1430). Abaixo de ~1540 o Instagram
  cobre com nome, legenda e botões: deixe a faixa de 1340 a 1520 sem
  elementos nas cenas.
- Linhas quebram na pontuação, entre frases e em até 4 palavras / ~20 letras;
  uma palavra curta sem pontuação ("de", "São") não fecha a linha.
- Se mudar o tempo de uma frase, gere de novo o `legenda.json` (os tempos
  vêm do `partes.json` da última narração).

## Como o modelo funciona

- Cada cena é um `<div class="cena">`. Os tempos ficam em `CENAS` (id, início,
  fim) e a duração total em `DUR`.
- Elementos com `class="linha"` e `data-in="0.3"` entram sozinhos 0,3 s depois
  do início da cena (sobem e aparecem).
- Movimentos específicos (celular subindo, chat do Telegram, gráfico) ficam em
  `cenaExtra(id, tempoNaCena)`.
- `render(t)` desenha o quadro do segundo `t`; o render tira 30 por segundo,
  então o vídeo é idêntico toda vez.

## Regras de roteiro

Seguir `.claude/skills/marketing-saas/referencias/formatos.md` (estrutura de
30 s, áreas seguras) e o checklist de `voz-e-compliance.md` antes de publicar.

## Limites do ambiente de nuvem

- O TTS do Gemini funciona na nuvem com `GEMINI_API_KEY` (é a voz padrão,
  acima). Hugging Face e as vozes online da Microsoft ficam bloqueados; o Piper
  de `narrar.py` é robótico e serve só de rascunho.
- Sem acesso ao CDN do Chart.js, os gráficos das telas capturadas saem vazios;
  prefira telas sem gráfico grande ou capture fora da nuvem.

## Qualidade (29/10)

- `render.js`: quadros em **PNG** (sem perda) e vídeo intermediário em
  **crf 10** (quase sem perda). `vinheta.sh` também sai em crf 10.
- `contagem.js` faz a **única compressão final**: crf 16, `preset slow`,
  `tune film`, teto de 12 Mbps e um **granulado quase invisível**
  (`noise=alls=2`) que segura o degradê do fundo quando o Instagram
  recomprime. A capa com o selo sai da capa embutida (PNG), não de um quadro
  comprimido.
- `capa.js` desenha em **2x** e reduz com lanczos (letras mais nítidas).
- No celular de quem posta: Instagram › Configurações › Uso de dados e
  qualidade de mídia › **Carregar na qualidade mais alta**.
