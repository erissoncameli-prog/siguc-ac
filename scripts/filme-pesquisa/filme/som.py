#!/usr/bin/env python3
"""Som do filme: voz cortada nos silêncios entre as cenas, trilha que abaixa sob a voz, mata e efeitos nos cortes.
Uso: python3 som.py <pasta com os .mp3> <saida.wav> [saida vertical.wav]"""
import sys, re, json, subprocess, pathlib
CENAS = [  # começo na gravação, fim na gravação, começo no filme menos começo na gravação
    ('a', 0.0, 11.35, 1.70), ('b', 11.35, 24.85, 1.92), ('c', 24.85, 38.45, 3.74), ('d', 38.45, 52.2, 4.18), ('e', 52.2, 73.72, 4.52),
    ('f', 73.72, 91.3, 5.02), ('g', 91.3, 112.6, 5.91), ('h', 112.6, 135.5, 7.36), ('i', 135.5, 144.4, 8.0), ('j', 144.4, 146.37, 8.4)]
def desloca(t): return next((k for _, a, b, k in CENAS if a <= t < b), CENAS[-1][3])
def tempos():
    t = (pathlib.Path(__file__).parent / 'src/tempo.js').read_text()
    return {k: float(v) for k, v in re.findall(r'(\w+): ([\d.]+)', t.split('export const T')[1])}, float(re.search(r'DUR = ([\d.]+)', t)[1])
def main(pasta, saida, vertical=None):
    import numpy as np
    from scipy.signal import butter, sosfiltfilt, lfilter
    R = 48000; T, DUR = tempos(); N = int(DUR * R)
    def le(n, filtro='anull'):
        d = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{pasta}/{n}.mp3', '-af', filtro, '-ar', str(R), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        return np.frombuffer(d, np.float32).reshape(-1, 2).astype(np.float64)
    db = lambda v: 10 ** (np.asarray(v) / 20); eixo = np.arange(N) / R
    def curva(p): return db(np.interp(eixo, [a for a, _ in p], [b for _, b in p]))
    def poe(m, x, t, g=0.0, pan=0.0, sobe=.004, some=.05):
        x = x.copy(); a, s = int(sobe * R), int(some * R); x[:a] *= np.linspace(0, 1, a)[:, None]; x[-s:] *= np.linspace(1, 0, s)[:, None]
        x *= db(g) * np.array([min(1, 1 - pan), min(1, 1 + pan)]); i = int(t * R); j = max(0, -i); i = max(0, i); n = min(len(x) - j, N - i)
        if n > 0: m[i:i + n] += x[j:j + n]
    # voz: corta graves, tira um pouco do abafado, abre a clareza e segura os picos
    v = le('voz', 'highpass=f=75,equalizer=f=260:t=q:w=1:g=-1.6,equalizer=f=3400:t=q:w=1.1:g=1.8,deesser=i=.25,acompressor=threshold=-24dB:ratio=2.6:attack=8:release=160:makeup=5dB')
    voz = np.zeros((N, 2))
    for _, a, b, k in CENAS: poe(voz, v[int(a * R):int(b * R)], a + k, 0, 0, .03, .05)
    # envelope da voz: sobe rápido e solta devagar, para a trilha respirar nas pausas
    e = np.abs(voz[:, 0]); passo = 240; e = e[:N // passo * passo].reshape(-1, passo).max(1) > db(-38); s = np.zeros(len(e)); a = 0.0
    for i, on in enumerate(e): a += ((1 if on else 0) - a) * (.045 if on else .0075); s[i] = a
    fala = np.interp(np.arange(N), np.arange(len(s)) * passo - 1400, s)
    # trilha: entra em 3,6 s, abafa quando o celular fica sem sinal e volta inteira quando a internet volta
    tr = le('trilha2'); m = np.zeros((N, 2)); poe(m, tr, 3.6, 0, 0, 1.6, .5)
    grave = sosfiltfilt(butter(3, 420, fs=R, output='sos'), m, axis=0) * db(3)
    ab = np.interp(eixo, [T['semSinal'] + .3, T['semSinal'] + 1.3, T['volta'] + .3, T['voltou'] + .1], [0, 1, 1, 0])[:, None]; m = m * (1 - ab) + grave * ab
    livre = curva([(0, -9), (26.8, -8), (27.55, -4.5), (34.5, -6), (42, -8), (57, -9), (119, -9), (123.5, -5.5), (127, -8), (143, -8), (151, -9), (153, -11), (155, -10), (156.6, -4.5), (DUR, -4)])
    m -= sosfiltfilt(butter(1, [700, 3800], btype='band', fs=R, output='sos'), m, axis=0) * (.5 * fala)[:, None]  # abre espaço na faixa da voz
    m *= (livre * db(-10.5 * fala))[:, None]
    # mata: abre o filme, volta na cena de campo e na pergunta final
    mt = le('mata'); c = int(1.5 * R); laco = mt[c:].copy(); laco[-c:] = laco[-c:] * np.linspace(1, 0, c)[:, None] + mt[:c] * np.linspace(0, 1, c)[:, None]
    mata = np.tile(laco, (N // len(laco) + 2, 1))[:N] * curva([(0, -60), (.9, 8), (11, 7), (14.5, -4), (19, -60), (T['f'] - 1.4, -60), (T['f'] + .6, 6), (T['f2'], 9), (T['f3'] + 2, 5), (T['g'] - .2, -60), (T['i2'] - 2.2, -60), (T['i2'] - .8, 6), (T['i2'], 1), (T['logo'], 3), (T['logo'] + 3, -60)])[:, None]
    fx = np.zeros((N, 2)); s = {n: le(n) for n in ('tambor', 'vento', 'impacto', 'papel', 'toque', 'teclas', 'sino', 'sobe')}
    pico = {n: int(np.abs(x[:, 0]).argmax()) / R for n, x in s.items()}
    p = lambda n, t, g=0, pan=0, d=None, ini=0: poe(fx, s[n][int(ini * R):int((ini + d) * R) if d else None], t, g, pan, .004, .12)
    no = lambda n, t, g=0, pan=0: poe(fx, s[n], t - pico[n], g, pan)  # o pico do som cai no instante t
    p('tambor', .45, -5); no('sobe', T['virada'] - .05, -5); no('impacto', T['virada'], -1); no('sobe', T['n195'] - .3, -11); no('impacto', T['n195'], -4); no('tambor', T['logo'], -4)
    for t, g, pan in [(T['a1'], -9, .3), (T['a2'], -9, -.3), (T['a3'], -9, .2), (T['b0'] + .6, -9, 0), (T['b1'] + .1, -10, 0), (T['b2'] + 1.2, -9, 0), (T['c2'] + .2, -10, -.4), (T['cuida'], -11, 0), (T['saber'], -11, .4), (T['d1'] - .7, -11, 0), (T['e1'] - .2, -9, .5), (T['e3'], -12, 0), (T['f'] - .5, -9, 0), (T['f3'], -12, .4), (T['g'] - .7, -11, 0), (T['g4'], -13, 0), (T['h1'] + .1, -8, 0), (T['busca'] + .5, -12, .3), (T['n117'] + .2, -12, .3), (T['autorizada'] - .9, -13, .4), (T['i1'] - .3, -13, 0), (T['i2'] - 1, -10, 0)]: no('vento', t, g, pan)
    for t, g, pan in [(T['pedidos'] - .1, 6, .3), (T['pareceres'], 5, -.1), (T['resultados'], 5, .4), (T['d2'], 4, 0), (T['g'] - .1, 3, .3)]: no('papel', t, g, pan)
    for t, g, d in [(T['conta'] + .1, 9, .75), (T['projeto'] + .05, 8, 1.3), (T['busca'] + .3, 10, .85)]: p('teclas', t, g, .1, d, .3)
    for t in (T['unidade'] + .62, T['equipe'] + .3, T['documentos'] + .4, T['documentos'] + .75, T['documentos'] + 1.1, T['conferencia'], T['dois'] + .1, T['dois'] + .4, T['registra'] + .5, T['coleta'] - .1, T['g2'] + .3, T['tel'] + .3, T['email'] + .3, T['estuda'], T['qual'], T['inst']): no('toque', t, -9)
    for t, g in [(T['rascunho'], -5), (T['decisao'] + .1, -6), (T['voltou'], -4), (T['valida'], -3), (T['codigo'] + 1, -7), (T['busca'] + 1.3, -7), (T['logo'] + 1.3, -8)]: p('sino', t, g)
    for k in range(9): no('toque', T['nove'] - .1 + k * .26, -15, (k - 4) / 9)
    def grava(x, saida):
        bruto = pathlib.Path(saida).with_suffix('.f32'); bruto.write_bytes(x.astype(np.float32).tobytes())
        ent = ['ffmpeg', '-y', '-hide_banner', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', str(bruto)]
        d = json.loads(re.search(r'\{[^{}]*\}\s*$', subprocess.run(ent + ['-af', 'loudnorm=I=-15:TP=-1.2:LRA=9:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr)[0])
        g = -15 - float(d['input_i']); subprocess.run(ent + ['-af', f'volume={g:.2f}dB,alimiter=limit=.84:attack=4:release=80:level=false', '-ar', str(R), '-c:a', 'pcm_s24le', str(saida)], capture_output=True, check=True); bruto.unlink(); return g
        L = lambda y, a, b: 20 * np.log10(np.sqrt((y[int(a * R):int(b * R)] ** 2).mean()) + 1e-9) + g
    g = grava((voz + m + mata + fx) * curva([(0, 0), (DUR - 1.6, 0), (DUR - .02, -60)])[:, None], saida)
    # quanto a voz fica acima do resto na faixa da fala (300 a 4000 Hz), só enquanto alguém fala; abaixo de 9 dB atrapalha
    faixa = butter(3, [300, 4000], btype='band', fs=R, output='sos'); vb, rb = (sosfiltfilt(faixa, y[:, 0] + y[:, 1]) for y in (voz, m + mata + fx)); on = fala > .6
    for _, a, b, k in CENAS: i = slice(int((a + k) * R), int((b + k) * R)); q = on[i]; print(_, 'voz acima do resto:', round(float(10 * np.log10((vb[i][q] ** 2).mean() / (rb[i][q] ** 2).mean())), 1), 'dB')
    L = lambda y, a, b: 20 * np.log10(np.sqrt((y[int(a * R):int(b * R)] ** 2).mean()) + 1e-9) + g
    print('ganho', round(g, 1), {n: [round(float(L(y, a, b)), 1) for a, b in ((4, 13), (16, 24), (28, 35), (45, 56), (58, 78), (85, 91), (98, 118), (124, 142), (144, 155))] for n, y in (('voz', voz), ('trilha', m), ('mata', mata), ('efeitos', fx))})
    if vertical: # os mesmos trechos da imagem; a trilha é posta de novo, inteira, com a emenda no começo de um compasso
        cs = json.load(open(pathlib.Path(__file__).parent / 'vertical.json'))['cortes']; tot = sum(b - a for a, b in cs); n = int(tot * R); base, fv, s = np.zeros((n, 2)), np.zeros(n), 0.0; virada = None
        for a, b in cs:
            i, k = int(s * R), int((b - a) * R); k = min(k, n - i); o = int(a * R); rampa = np.minimum(1, np.minimum(np.arange(k), np.arange(k)[::-1]) / (.02 * R))[:, None]; base[i:i + k] += (voz + mata + fx)[o:o + k] * rampa; fv[i:i + k] = fala[o:o + k]
            if a <= T['virada'] < b: virada = s + T['virada'] - a
            if s: poe(base, le('vento'), s - pico['vento'], -12)
            s += b - a
        compasso, ini, volta = 2.4, 24.0 - virada, tot - (cs[-1][1] - T['logo']); t1 = np.arange(n) / R; troca = virada + compasso * np.floor((volta - 2.4 - virada) / compasso); salto = compasso * np.round((153 - volta - ini) / compasso)
        pega = lambda d: tr[np.clip(((t1 + d) * R).astype(int), 0, len(tr) - 1)]; q = np.clip((t1 - troca + .06) / .12, 0, 1)[:, None]; mv = pega(ini) * np.sqrt(1 - q) + pega(ini + salto) * np.sqrt(q)
        mv -= sosfiltfilt(butter(1, [700, 3800], btype='band', fs=R, output='sos'), mv, axis=0) * (.5 * fv)[:, None]; gm = np.interp(t1, [0, virada - .5, virada, virada + 6, volta - 3, volta - .3, volta, tot], [-9, -8, -5, -7.5, -8, -8, -4.5, -4]); mv *= db(gm - 10 * fv)[:, None]
        fim = np.interp(t1, [0, .15, tot - 1.2, tot - .02], [0, 1, 1, 0])[:, None]; print('vertical', round(tot, 2), 's; virada', round(virada, 2), 'troca', round(troca, 2), 'salto', salto, 'ganho', round(grava((base + mv) * fim, vertical), 1))
if __name__ == '__main__': main(*sys.argv[1:])
