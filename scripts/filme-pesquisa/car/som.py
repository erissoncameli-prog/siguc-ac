#!/usr/bin/env python3
"""Som do vídeo do CAR: voz no tempo calculado por tempo.py, trilha do filme remontada em compassos cheios e os mesmos efeitos.
Uso: python3 som.py <completa.json | curta.json> <voz.mp3> <pasta dos sons do filme> <saida.wav>"""
import importlib.util, json, pathlib, random, re, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
_a, sys.argv = sys.argv, sys.argv[:1]; _s = importlib.util.spec_from_file_location('base', pathlib.Path(__file__).parent.parent / 'unidades/som.py'); B = importlib.util.module_from_spec(_s); _s.loader.exec_module(B); sys.argv = _a
R, le, db = B.R, B.le, B.db
def main(tempo, voz, sons, saida):
    T = json.load(open(tempo)); N = B.N = int(T['dur'] * R); eixo = np.arange(N) / R; poe = B.poe; sons = pathlib.Path(sons); C = {q['n']: q for q in T['cenas']}; random.seed(7)
    P = lambda s: min(T['voz'], key=lambda q: max(q[0] - s, s - q[1], 0)); K = lambda s: P(s)[2] + s - P(s)[0] if max(P(s)[0] - s, s - P(s)[1]) < .25 else None
    v = le(voz, 'highpass=f=75,equalizer=f=260:t=q:w=1:g=-1.6,equalizer=f=3400:t=q:w=1.1:g=1.8,deesser=i=.25,acompressor=threshold=-24dB:ratio=2.6:attack=8:release=160:makeup=5dB'); fala = np.zeros((N, 2))
    for a, b, t in T['voz']: poe(fala, v[int(a * R):int(b * R)], t, 0, .012, .03)
    e = np.abs(fala[:, 0]); q = 240; on = e[:N // q * q].reshape(-1, q).max(1) > db(-38); s = np.zeros(len(on)); a = 0.0
    for i, o in enumerate(on): a += ((1 if o else 0) - a) * (.045 if o else .0075); s[i] = a
    duck = np.interp(np.arange(N), np.arange(len(s)) * q - 1400, s); tr = le(sons / 'trilha2.mp3'); m = np.zeros((N, 2)); X = .06
    for i, (t, ini) in enumerate(T['trilha']): f = T['trilha'][i + 1][0] if i + 1 < len(T['trilha']) else T['dur']; poe(m, tr[int((ini - (X if i else 0)) * R):int((ini + f - t + X) * R)], t - (X if i else 0), 0, X if i else .4, 2 * X)
    c2, ult = T['cenas'][1]['c'], T['cenas'][-1]; livre = np.interp(eixo, [0, c2 - 1, c2, c2 + 5, ult['c'] - .5, ult['c'] + 1, ult['f'] - .8, ult['f'] + .2, T['dur']], [-3, -3, -4.5, -7.5, -7.5, -6, -5, -3.5, -3.5]); m -= sosfiltfilt(butter(1, [700, 3800], btype='band', fs=R, output='sos'), m, axis=0) * (.5 * duck)[:, None]; m *= (db(livre) * db(-10.5 * duck))[:, None]
    fx = np.zeros((N, 2)); S = {n: le(sons / f'{n}.mp3') for n in ('tambor', 'vento', 'impacto', 'toque', 'sino', 'sobe', 'papel')}; pico = {n: int(np.abs(x[:, 0]).argmax()) / R for n, x in S.items()}
    def no(n, t, g=0): t is not None and poe(fx, S[n], t - pico[n], g, .004, .12)
    def em(s, d=0): k = K(s); return None if k is None else k + d
    def chuva(n, a, b, k, g):
        if a is not None and b is not None: [no(n, a + (b - a) * (i + random.random() * .7) / k, g - random.random() * 5) for i in range(k)]
    no('tambor', .3, -5); [no('toque', .15 + i * .2, -17) for i in range(9)]; no('toque', em(6.3), -12)
    for q in T['cenas'][1:]: no('vento', q['c'] - .1, -9)
    for n in ('car', 'cruza', 'cancelados', 'validos'): n in C and no('sobe', C[n]['c'] - .1, -11)
    no('impacto', T['cenas'][1]['c'], -7)
    if 'alertas' in C: no('sobe', em(14.3), -11); chuva('toque', em(11.6), em(14.4), 26, -13); [no('toque', em(14.56, i * .1), -14) for i in range(6)]; no('impacto', em(20.96), -6)
    if 'prodes' in C: [no('toque', C['prodes']['c'] + .4 + i * .1, -13) for i in range(8)]; no('impacto', em(28.1), -8); no('toque', em(26.7), -9)
    if 'focos' in C: chuva('toque', em(30.3), em(32.6), 30, -16); no('impacto', em(36.3), -7); no('toque', em(37.5), -9)
    for n in ('car', 'cruza'): n in C and no('papel', C[n]['c'] + 1.6, -13)
    no('toque', em(54.2), -8); no('toque', em(63.7), -8); no('tambor', em(65.5), -10); [no('toque', C['onde']['c'] + .8 + i * .1, -17) for i in range(9)]
    no('papel', em(69.4), -10); no('impacto', em(71.9), -5); no('tambor', em(77.1), -9); chuva('toque', em(78.35), em(80.1), 30, -14); no('impacto', em(80.0), -7); no('toque', em(85.0), -9); no('toque', em(88.45), -9)
    if 'todoDia' in C: no('vento', em(95.0), -10); [no('toque', em(x, .05), -6) for x in (97.8, 98.8, 100.05)]
    if 'perguntas' in C: [(no('toque', em(x), -7), no('vento', em(x, .1), -17)) for x in (103.83, 105.75, 106.8, 109.44, 110.8, 112.45, 113.6)]
    no('vento', em(119.8), -10); no('toque', em(120.55), -6); no('impacto', em(123.9), -6); chuva('toque', em(121.95), em(124.0), 20, -17)
    for x in (127.0, 130.9, 133.35, 135.75): no('toque', em(x), -7)
    no('papel', em(133.6), -13); no('sino', em(138.7), -10); no('impacto', em(140.35), -7); chuva('toque', em(140.4), em(141.3), 14, -17); no('sino', em(142.4), -9)
    if T['marca']: no('sobe', T['marca'] - .05, -10); no('impacto', T['marca'] + .35, -6)
    mix = (fala + m + fx) * np.interp(eixo, [0, T['dur'] - 1.4, T['dur'] - .02], [1, 1, 0])[:, None]
    bruto = pathlib.Path(saida).with_suffix('.f32'); bruto.write_bytes(mix.astype(np.float32).tobytes()); ent = ['ffmpeg', '-y', '-hide_banner', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', str(bruto)]
    d = json.loads(re.search(r'\{[^{}]*\}\s*$', subprocess.run(ent + ['-af', 'loudnorm=I=-15:TP=-1.2:LRA=9:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr)[0]); g = -15 - float(d['input_i'])
    subprocess.run(ent + ['-af', f'volume={g:.2f}dB,alimiter=limit=.84:attack=4:release=80:level=false', '-c:a', 'pcm_s24le', str(saida)], capture_output=True, check=True); bruto.unlink()
    faixa = butter(3, [300, 4000], btype='band', fs=R, output='sos'); vb, rb = (sosfiltfilt(faixa, y.sum(1)) for y in (fala, m + fx)); o = duck > .6
    for q in T['cenas']: w = o & (eixo >= q['c']) & (eixo < q['f']); print(q['n'], f"voz acima do resto: {20 * np.log10(np.sqrt((vb[w] ** 2).mean()) / np.sqrt((rb[w] ** 2).mean())):.1f} dB")
if __name__ == '__main__': main(*sys.argv[1:5])
