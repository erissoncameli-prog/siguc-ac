#!/usr/bin/env python3
"""Som do vídeo das unidades: a voz no tempo de tempo.json, a trilha do filme remontada nos compassos e os mesmos efeitos.
Uso: python3 som.py <voz.mp3> <pasta dos sons do filme> <saida.wav> [pagina]   (pagina = acaba antes da assinatura: a página de entrada já mostra as logos)"""
import json, pathlib, re, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
R = 48000; T = json.load(open(pathlib.Path(__file__).parent / 'tempo.json')); PAGINA = sys.argv[4:] == ['pagina']; T['dur'] = T['marca'] if PAGINA else T['dur']; N = int(T['dur'] * R); eixo = np.arange(N) / R; db = lambda v: 10 ** (np.asarray(v, float) / 20)
# começo no vídeo, começo na trilha (100 batidas por minuto: os saltos caem em compasso cheio de 2,4 s): subida, tema, parte calma nas APAs, volta do tema e final
TRILHA = [(0, 14.4), (62.4, 103.2), (88.8, 136.8)]
def le(f, filtro='anull'): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-af', filtro, '-ar', str(R), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
def poe(m, x, t, g=0.0, sobe=.004, some=.05):
    x = x.copy(); a, s = int(sobe * R), int(some * R); x[:a] *= np.linspace(0, 1, a)[:, None]; x[-s:] *= np.linspace(1, 0, s)[:, None]; i = int(t * R); j = max(0, -i); i = max(0, i); n = min(len(x) - j, N - i)
    if n > 0: m[i:i + n] += x[j:j + n] * db(g)
def main(voz, sons, saida):
    sons = pathlib.Path(sons); v = le(voz, 'highpass=f=75,equalizer=f=260:t=q:w=1:g=-1.6,equalizer=f=3400:t=q:w=1.1:g=1.8,deesser=i=.25,acompressor=threshold=-24dB:ratio=2.6:attack=8:release=160:makeup=5dB'); fala = np.zeros((N, 2))
    for a, b, k in T['voz']: poe(fala, v[int(a * R):int(b * R)], a + k, 0, .03, .05)
    e = np.abs(fala[:, 0]); q = 240; on = e[:N // q * q].reshape(-1, q).max(1) > db(-38); s = np.zeros(len(on)); a = 0.0
    for i, o in enumerate(on): a += ((1 if o else 0) - a) * (.045 if o else .0075); s[i] = a
    duck = np.interp(np.arange(N), np.arange(len(s)) * q - 1400, s); tr = le(sons / 'trilha2.mp3'); m = np.zeros((N, 2)); X = .06
    for i, (t, ini) in enumerate(TRILHA): f = TRILHA[i + 1][0] if i + 1 < len(TRILHA) else T['dur']; poe(m, tr[int((ini - (X if i else 0)) * R):int((ini + f - t + X) * R)], t - (X if i else 0), 0, X if i else .4, 2 * X)
    livre = np.interp(eixo, [0, 8.6, 9.6, 14, 62, 63, 78.4, 79.2, 82, 88.6, 88.9, T['dur']], [-3, -3, -4.5, -8, -8, -5, -5, -5, -8.5, -8.5, -4, -4]); m -= sosfiltfilt(butter(1, [700, 3800], btype='band', fs=R, output='sos'), m, axis=0) * (.5 * duck)[:, None]; m *= (db(livre) * db(-10.5 * duck))[:, None]
    fx = np.zeros((N, 2)); S = {n: le(sons / f'{n}.mp3') for n in ('tambor', 'vento', 'impacto', 'toque', 'sino', 'sobe', 'papel')}; pico = {n: int(np.abs(x[:, 0]).argmax()) / R for n, x in S.items()}; no = lambda n, t, g=0: poe(fx, S[n], t - pico[n], g, .004, .12)
    no('tambor', .3, -5); no('sobe', T['u'][0] - .05, -8); no('impacto', T['u'][0], -5); no('sobe', T['fim'] - .1, -9); no('impacto', T['fim'], -5); no('tambor', 88.8, -4)
    if not PAGINA: no('sobe', T['marca'] - .05, -10); no('impacto', T['marca'] + .35, -6)
    for i, t in enumerate(T['u']):
        no('vento', t - .1, -8); no('toque', t + 1.95, -8); no('toque', t + 2.4, -11); f = (T['u'] + [T['fim']])[i + 1]; no('toque', f - .05, -13)
    for i in range(9): no('toque', T['fim'] + .35 + i * .06, -15); no('toque', .1 + i * .22, -17)
    no('sino', T['total'] + 1.1, -7); mix = (fala + m + fx) * np.interp(eixo, [0, T['dur'] - 1.2, T['dur'] - .02], [1, 1, 0])[:, None]
    bruto = pathlib.Path(saida).with_suffix('.f32'); bruto.write_bytes(mix.astype(np.float32).tobytes()); ent = ['ffmpeg', '-y', '-hide_banner', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', str(bruto)]
    d = json.loads(re.search(r'\{[^{}]*\}\s*$', subprocess.run(ent + ['-af', 'loudnorm=I=-15:TP=-1.2:LRA=9:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr)[0]); g = -15 - float(d['input_i'])
    subprocess.run(ent + ['-af', f'volume={g:.2f}dB,alimiter=limit=.84:attack=4:release=80:level=false', '-c:a', 'pcm_s24le', str(saida)], capture_output=True, check=True); bruto.unlink()
    faixa = butter(3, [300, 4000], btype='band', fs=R, output='sos'); vb, rb = (sosfiltfilt(faixa, y.sum(1)) for y in (fala, m + fx)); o = duck > .6
    for i, (a, b, k) in enumerate(T['voz']): w = o & (eixo >= a + k) & (eixo < b + k); print(i, f'voz acima do resto: {20 * np.log10(np.sqrt((vb[w] ** 2).mean()) / np.sqrt((rb[w] ** 2).mean())):.1f} dB')
if __name__ == '__main__': main(*sys.argv[1:4])
