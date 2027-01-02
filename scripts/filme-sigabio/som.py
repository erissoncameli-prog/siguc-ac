#!/usr/bin/env python3
"""Som do vídeo do Sigabio: voz no tempo de tempo.json (se houver), trilha dos filmes da pesquisa remontada em compassos cheios e os mesmos efeitos.
Uso: python3 som.py <tempo.json> <pasta dos sons> <saida.wav> [voz.mp3]      sons: trilha, mata, tambor, vento, impacto, papel, toque, sino, sobe (.mp3)"""
import importlib.util, json, pathlib, re, subprocess, sys, unicodedata
import numpy as np
from scipy.signal import butter, sosfiltfilt
_a, sys.argv = sys.argv, sys.argv[:1]; _s = importlib.util.spec_from_file_location('base', pathlib.Path(__file__).parent.parent / 'filme-pesquisa/unidades/som.py'); B = importlib.util.module_from_spec(_s); _s.loader.exec_module(B); sys.argv = _a
R, le, db, poe, COMPASSO = B.R, B.le, B.db, B.poe, 2.4
limpa = lambda s: re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode())
def main(tempo, sons, saida, voz=None):
    T = json.load(open(tempo)); N = B.N = int(T['dur'] * R); eixo = np.arange(N) / R; sons = pathlib.Path(sons); C = {q['n']: q for q in T['cenas']}
    def em(n, txt):
        if n not in C: return 1e6   # cena que esta versão não tem
        w, a = C[n]['palavras'], [limpa(x) for x in txt.split()]
        return next(w[i][1] for i in range(len(w)) if [limpa(x[0]) for x in w[i:i + len(a)]] == a)
    fala = np.zeros((N, 2))
    if voz:
        v = le(voz, 'highpass=f=70,equalizer=f=260:t=q:w=1:g=-1.4,equalizer=f=3400:t=q:w=1.1:g=1.6,deesser=i=.25,acompressor=threshold=-24dB:ratio=2.6:attack=8:release=160:makeup=5dB')
        for a, b, t in T['voz']: poe(fala, v[int(max(0, a - .05) * R):int((b + .12) * R)], t - min(.05, a), 0, .012, .06)
    e = np.abs(fala[:, 0]); q = 240; on = e[:N // q * q].reshape(-1, q).max(1) > db(-38); s = np.zeros(len(on)); a = 0.0
    for i, o in enumerate(on): a += ((1 if o else 0) - a) * (.045 if o else .0075); s[i] = a
    duck = np.interp(np.arange(N), np.arange(len(s)) * q - 1400, s)
    # trilha: (instante do filme, onde a música deve estar). O tema (24 s) chega com a logo; o salto espera o compasso
    logo = em('sigabio', 'O Sigabio') + .3; quer = [(logo, 24), (C['quem']['c'], 26.4), (C['projetos']['c'], 76.8), (C['resposta']['c'], 120), (T['marca'], 151.2)]; tr = le(sons / 'trilha.mp3'); m = np.zeros((N, 2)); X = .06; ini = logo - 24; partes = [(max(0, ini), max(0, -ini))]
    for f, alvo in quer[1:]: p0, m0 = partes[-1]; antes = m0 + f - p0; partes.append((f, alvo + (antes - alvo) % COMPASSO))
    for i, (t, k) in enumerate(partes): f = partes[i + 1][0] if i + 1 < len(partes) else T['dur']; poe(m, tr[int((k - (X if i else 0)) * R):int((k + f - t + X) * R)], t - (X if i else 0), 0, X if i else 1.5, 2 * X)
    c = lambda n: C[n]['c']; livre = np.interp(eixo, [0, c('problema'), logo, logo + 1.4, c('mapa') + 1, T['marca'] - .5, T['marca'] + .6, T['dur']], [-5, -5, -3.5, -5.5, -8, -8, -3.5, -3.5]) if voz else np.interp(eixo, [0, logo, T['dur']], [-4, -3, -3])
    m -= sosfiltfilt(butter(1, [700, 3800], btype='band', fs=R, output='sos'), m, axis=0) * (.5 * duck)[:, None]; m *= (db(livre) * db(-11.5 * duck))[:, None]
    mt = le(sons / 'mata.mp3'); poe(m, np.concatenate([mt, mt])[:int((c('problema') + 2) * R)], 0, -13, 1.2, 3)
    fx = np.zeros((N, 2)); S = {n: le(sons / f'{n}.mp3') for n in ('tambor', 'vento', 'impacto', 'toque', 'sino', 'sobe', 'papel')}; pico = {n: int(np.abs(x[:, 0]).argmax()) / R for n, x in S.items()}; no = lambda n, t, g=0: t < T['dur'] and poe(fx, S[n], t - pico[n], g, .004, .12)
    no('tambor', .5, -6); no('impacto', em('pergunta', 'acaba de') + .15, -4)
    for w in ('É dentro', 'Já tem', 'Alguém'): no('toque', em('pergunta', w), -5)
    for i in range(4): no('papel', em('problema', 'nos sites') - .2 + i * .3, -13); no('toque', em('problema', 'nos sites') + .1 + i * .3, -9)
    no('papel', em('problema', 'na planilha'), -9); no('papel', em('problema', 'no papel'), -7); no('sobe', logo - .1, -5); no('impacto', logo + .1, -2)
    for n in list(C)[3:]: no('vento', c(n) - .05, -8)
    for i in range(4): no('toque', em('mapa', 'Você escolhe') + .2 + i * .5, -6)
    no('toque', em('mapa', 'em um ponto'), -3); no('papel', em('mapa', 'relatório pronto') - .2, -7); no('toque', em('mapa', 'com a fonte'), -6)
    no('sobe', em('vigilancia', 'cadastro rural') + 1, -12); no('toque', em('vigilancia', 'Entrou um') + .8, -4); no('sino', em('vigilancia', 'O gestor') + .5, -4); no('vento', em('vigilancia', 'E o pedido') - .2, -10)
    for w in ('O brigadista', 'o monitor', 'o técnico', 'e o motorista'): no('toque', em('campo', w) - .1, -5)
    for i in range(4): no('toque', em('campo', 'registram') + .1 + i * .22, -8); no('toque', em('campo', 'cada registro') + .6 + i * .14, -7)
    no('sobe', em('campo', 'cada registro') + .5, -10); no('impacto', em('campo', 'cada registro') + .7, -9)
    for w in ('Os ninhos', 'Os filhotes', 'A qualidade'): no('toque', em('vida', w) + .1, -6)
    no('papel', em('vida', 'O que antes'), -10); [no('toque', em('vida', 'e vira') + i * .1, -15) for i in range(13)]
    [no('toque', em('familias', 'As respostas') + i * .13, -14) for i in range(14)]; no('toque', em('familias', 'sem expor'), -6)
    no('toque', em('ciencia', 'e acompanha') + .6, -7); no('vento', em('ciencia', 'E qualquer') - .1, -11); no('toque', em('ciencia', 'e os estudos') + .6, -6)
    [no('toque', c('quem') + .3 + i * .16, -14) for i in range(12)]; [no('toque', em('quem', w), -5) for w in ('quem aprova', 'quem acompanha')]; no('sino', em('quem', 'e quem recebe') + .3, -8); no('papel', em('quem', 'Muda uma'), -9)
    no('papel', c('equipe') + 1.9, -10); no('vento', em('equipe', 'Cada reunião') - .3, -11); no('sino', em('equipe', 'e assina') + .2, -7); no('vento', em('equipe', 'E no Pulso') - .3, -11); no('toque', em('equipe', 'sem se'), -6)
    for w in ('A viagem', 'o equipamento', 'o chamado'): no('papel', em('casa', w) - .2, -11); no('toque', em('casa', w), -6)
    for w in ('Fundo Amazônia', 'ASL', 'REM', 'Progestão', 'Fundo Clima', 'e os que', 'com seus'): no('toque', em('projetos', w), -6)
    for w in ('Da água', 'à grande'): no('papel', em('contratos', w) - .1, -11)
    for w in ('quanto já', 'quanto resta', 'e quando'): no('toque', em('contratos', w), -6)
    for w in ('Está dentro', 'Tem embargo', 'E não há'): no('toque', em('resposta', w), -3)
    no('impacto', c('resposta') + .6, -5); no('vento', em('resposta', 'Três respostas') - .3, -9); [no('toque', em('fecho', w), -6) for w in ('A informação', 'O registro', 'E a memória')]; no('impacto', em('fecho', 'da floresta'), -6); no('sobe', T['marca'] + .1, -9); no('impacto', T['marca'] + .4, -3)
    mix = (fala + m + fx) * np.interp(eixo, [0, .05, T['dur'] - 2.2, T['dur'] - .05], [0, 1, 1, 0])[:, None]; bruto = pathlib.Path(saida).with_suffix('.f32'); bruto.write_bytes(mix.astype(np.float32).tobytes()); ent = ['ffmpeg', '-y', '-hide_banner', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', str(bruto)]; alvo = -15 if voz else -18
    d = json.loads(re.search(r'\{[^{}]*\}\s*$', subprocess.run(ent + ['-af', 'loudnorm=I=-15:TP=-1.2:LRA=9:print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr)[0]); ganho = alvo - float(d['input_i'])
    subprocess.run(ent + ['-af', f'volume={ganho:.2f}dB,alimiter=limit=.84:attack=4:release=80:level=false', '-c:a', 'pcm_s24le', str(saida)], capture_output=True, check=True); bruto.unlink(); print('trilha', [(round(a, 1), round(b, 1)) for a, b in partes])
    if voz:
        faixa = butter(3, [300, 4000], btype='band', fs=R, output='sos'); vb, rb = (sosfiltfilt(faixa, y.sum(1)) for y in (fala, m + fx)); o = duck > .6
        for q in T['cenas']: w = o & (eixo >= q['c']) & (eixo < q['f']); print(q['n'], f"voz acima do resto: {20 * np.log10(np.sqrt((vb[w] ** 2).mean()) / np.sqrt((rb[w] ** 2).mean())):.1f} dB")
if __name__ == '__main__': main(*sys.argv[1:])
