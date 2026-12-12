"""Aperta as pausas internas de cada pedaço da narração (bruto*.wav) e refaz seg*.wav,
partes.json e as janelas do narracao.json (11/12/2026).

O Gemini às vezes deixa 1 a 1,5 s de silêncio entre duas frases da mesma cena; a 1,25x a
cena fica arrastada. Esta etapa encurta toda pausa interna maior que PAUSA_MAX para
PAUSA_NOVA, usa a velocidade 1,0 e só acelera (até 1,25x) o pedaço que passar de JANELA
segundos; as cenas ficam 0,4 s uma da outra. Rode DEPOIS de narrar-gemini.py e ANTES de
legenda-tempos.py:

    python3 marketing/ferramentas/shorts/apertar-pausas.py <pasta voz> <narracao.json> [pausa_max=0.35] [pausa_nova=0.28] [janela=8.6]
"""
import json, subprocess, sys
import numpy as np, soundfile as sf
V = sys.argv[1]; NJ = sys.argv[2]
PMAX = float(sys.argv[3]) if len(sys.argv) > 3 else 0.35
PNOVA = float(sys.argv[4]) if len(sys.argv) > 4 else 0.28
JAN = float(sys.argv[5]) if len(sys.argv) > 5 else 8.6
partes = json.load(open(V + '/partes.json')); nar = json.load(open(NJ))
t = 0.2; novas = []; saida = []
for n, (pp, (_, _, txt)) in enumerate(zip(partes, nar)):
    a, sr = sf.read(f'{V}/bruto{n}.wav', dtype='float32')
    q = int(0.01 * sr); nq = len(a) // q
    rms = np.array([np.sqrt(np.mean(a[i * q:(i + 1) * q] ** 2)) for i in range(nq)])
    fala = rms > 0.015
    cortes = []; i = 0
    while i < nq:
        if not fala[i]:
            j = i
            while j < nq and not fala[j]: j += 1
            if i > 0 and j < nq and (j - i) * 0.01 > PMAX: cortes.append((i * q, j * q))
            i = j
        else: i += 1
    out = []; pos = 0; xf = int(0.01 * sr)
    for (i0, j0) in cortes:
        manter = int(PNOVA * sr); tira = (j0 - i0) - manter
        meio = (i0 + j0) // 2
        a0, a1 = meio - tira // 2, meio + (tira - tira // 2)
        out.append(a[pos:a0]); pos = a1
    out.append(a[pos:])
    b = np.concatenate(out) if cortes else a
    # emendas no meio do silêncio: sem estalo
    sf.write(f'{V}/bruto{n}.wav', b, sr)
    d = len(b) / sr
    vel = 1.0 if d <= JAN else min(1.25, d / JAN)
    tempo = f'atempo={vel:.3f},' if vel > 1 else ''
    dd = d / vel; fd = max(0.0, dd - 0.05)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{V}/bruto{n}.wav', '-af',
                    f'aresample=48000,{tempo}highpass=f=85,lowpass=f=9500,afftdn=nr=5:nf=-50,'
                    f'afade=t=in:st=0:d=0.012,afade=t=out:st={fd:.3f}:d=0.05', '-ar', '48000', f'{V}/seg{n}.wav'], check=True)
    novas.append([round(t, 2), f'{V}/seg{n}.wav', round(dd, 2), round(vel, 2)])
    saida.append([round(t, 2), round(t + dd, 2), txt])
    print(n, 'pausas apertadas:', len(cortes), 'dur', round(dd, 2), 'vel', round(vel, 2), 'início', round(t, 2))
    t = t + dd + 0.4
json.dump(novas, open(V + '/partes.json', 'w')); json.dump(saida, open(NJ, 'w'), ensure_ascii=False, indent=1)
