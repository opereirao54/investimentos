"""Tempos de cada palavra da narração, para a legenda sincronizada.

    python3 marketing/ferramentas/shorts/legenda-tempos.py <pasta-voz> <narracao.json> <legenda.json>

<pasta-voz> é a saída do narrar-gemini.py (partes.json + seg*.wav, já no tempo
do vídeo). Para cada frase, acha no áudio os trechos com voz (as pausas mais
longas que 0,12 s ou 0,08 s separam um trecho do outro), reparte as palavras
pelos trechos de modo que as sílabas por segundo fiquem parecidas (de
preferência cortando na pontuação) e distribui as palavras de cada trecho
pelo número de sílabas (grupos de vogais). Não é alinhamento fonético, mas
erra pouco: cada pausa da fala vira um ponto de acerto.

Saída: [{"i": frase, "t0": s, "t1": s, "w": "palavra"}, ...] em segundos do
vídeo (sem a capa de 0,1 s, que o render não vê).
"""
import itertools
import json
import math
import os
import re
import sys

import numpy as np
import soundfile as sf

VOZ, ROTEIRO, SAIDA = sys.argv[1:4]
partes = json.load(open(os.path.join(VOZ, 'partes.json')))
frases = [f[2] for f in json.load(open(ROTEIRO))]
VOGAIS = re.compile(r'[aeiouáéíóúâêôãõày]+', re.I)


def silabas(p):
    return max(1, len(VOGAIS.findall(p)))


def trechos(arq, pausa=0.12):
    """Trechos com voz [(ini, fim)] em segundos dentro do arquivo."""
    a, sr = sf.read(arq, dtype='float32')
    if a.ndim > 1:
        a = a.mean(axis=1)
    jan = int(sr * 0.02)
    n = len(a) // jan
    rms = np.sqrt((a[: n * jan].reshape(n, jan) ** 2).mean(axis=1) + 1e-12)
    limiar = max(rms.max() * 0.06, 1e-4)
    voz = rms > limiar
    out, ini, sil = [], None, 0
    for k, v in enumerate(voz):
        if v:
            if ini is None:
                ini = k
            sil = 0
        elif ini is not None:
            sil += 1
            if sil * 0.02 >= pausa - 1e-9:
                out.append((ini * 0.02, (k - sil + 1) * 0.02))
                ini, sil = None, 0
    if ini is not None:
        out.append((ini * 0.02, n * 0.02))
    return out


def alinhar(palavras, tr):
    """Reparte as palavras pelos trechos com voz (um corte por pausa).

    Programação dinâmica: cada trecho recebe um grupo contíguo de palavras. O
    custo é o quanto as sílabas por segundo de cada trecho se afastam da média
    da frase (um trecho com 12 sílabas em 0,9 s não pode ser real) mais uma
    multa por cortar fora da pontuação, maior quando a pausa é longa. Assim a
    vírgula que a voz não pausou não vira ponto de acerto no lugar errado.
    Devolve (custo por sílaba, [(primeira palavra, última palavra + 1)]).
    """
    n, m = len(palavras), len(tr)
    sil = [silabas(p) for p in palavras]
    pref = [0]
    for x in sil:
        pref.append(pref[-1] + x)
    durs = [max(b - a, 0.05) for a, b in tr]
    media = pref[-1] / sum(durs)
    pont = [bool(re.search(r'[,.:;!?…]$', p)) for p in palavras]
    fim = [bool(re.search(r'[.!?…]$', p)) for p in palavras]  # fim de frase: pausa esperada
    pausas = [tr[k + 1][0] - tr[k][1] for k in range(m - 1)]
    INF = 1e18
    dp = [[INF] * (n + 1) for _ in range(m + 1)]
    ant = [[0] * (n + 1) for _ in range(m + 1)]
    dp[0][0] = 0.0
    for k in range(1, m + 1):
        for j in range(k, n - (m - k) + 1):
            for i in range(k - 1, j):
                if dp[k - 1][i] >= INF:
                    continue
                s = pref[j] - pref[i]
                c = s * math.log((s / durs[k - 1]) / media) ** 2
                c += 3 * sum(fim[i : j - 1])  # fim de frase sem pausa dentro do trecho
                if k > 1:
                    longa = pausas[k - 2] >= 0.25
                    if not pont[i - 1]:
                        c += 2 + (6 if longa else 0)
                    elif longa and not fim[i - 1]:
                        c += 4  # pausa longa na vírgula, e não no ponto
                if dp[k - 1][i] + c < dp[k][j]:
                    dp[k][j] = dp[k - 1][i] + c
                    ant[k][j] = i
    cortes, j = [], n
    for k in range(m, 0, -1):
        i = ant[k][j]
        cortes.append((i, j))
        j = i
    return dp[m][n] / max(pref[-1], 1), cortes[::-1]


saida = []
for i, (txt, (t0, arq, dur, _vel)) in enumerate(zip(frases, partes)):
    palavras = txt.replace('...', '…').split()
    melhor = None
    for pausa in (0.12, 0.08):
        tr = trechos(arq, pausa)
        # mais trechos que palavras: junta as pausas mais curtas
        while len(tr) > len(palavras):
            k = min(range(len(tr) - 1), key=lambda j: tr[j + 1][0] - tr[j][1])
            tr[k : k + 2] = [(tr[k][0], tr[k + 1][1])]
        if not tr:
            tr = [(0, dur)]
        custo, grupos = alinhar(palavras, tr)
        if melhor is None or custo < melhor[0] - 1e-9:
            melhor = (custo, tr, grupos)
    _custo, tr, grupos = melhor
    for (a, b), (g0, g1) in zip(tr, grupos):
        bloco = palavras[g0:g1]
        s = [silabas(p) for p in bloco]
        tot, acc = sum(s), 0
        for p, n in zip(bloco, s):
            w0 = a + (b - a) * acc / tot
            acc += n
            w1 = a + (b - a) * acc / tot
            saida.append({'i': i, 't0': round(t0 + w0, 3), 't1': round(t0 + w1, 3), 'w': p})

json.dump(saida, open(SAIDA, 'w'), ensure_ascii=False, indent=0)
print(f'gerado: {SAIDA} ({len(saida)} palavras)')
