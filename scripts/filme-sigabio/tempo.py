#!/usr/bin/env python3
"""Tempo do vídeo do Sigabio. Uso: python3 tempo.py <pasta de saída> [completa|curta] [voz.mp3 palavras.json]  → tempo.json e legenda.srt (e voz.wav, já no andamento do filme)
Sem a gravação, estima pelo tamanho da fala. Com ela, acha o silêncio de verdade entre as frases, abre as pausas e devolve o instante de cada palavra.
A versão tem ALVO segundos: a folga vai para as pausas entre frases (até PAUSA) e para o respiro das cenas, que começam na batida da trilha (0,6 s)."""
import json, pathlib, re, subprocess, sys, unicodedata
import numpy as np
BATIDA, RITMO, PAUSA, R = .6, 13.4, .85, 16000
AQUI = pathlib.Path(__file__).parent; T0 = json.load(open(AQUI / 'roteiro.json')); r = lambda v: round(float(v), 3)
def limpa(s): return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode())
def estima(cenas):
    saida, t = [], 0.0
    for q in cenas:
        l = []
        for k, pedaco in enumerate(x.strip() for x in q['fala'].split('|')):
            for w in pedaco.split(): d = (len(w) + 1) / RITMO; l.append([w, t, t + d - .03, k]); t += d + (.34 if w[-1] in '.?!' else .17 if w[-1] in ',:' else 0)
        saida.append(l); t += .4
    return saida
def real(cenas, palavras, voz):  # alinha com o texto, palavra por palavra (para se não bater), e acerta as pontas no silêncio
    fila, dentro = [], False
    for w in palavras:
        x = w['text'].strip(); dentro = dentro or x.startswith('[')
        if not dentro and limpa(x): fila.append((limpa(x), w['start'], w['end']))
        if x.endswith(']'): dentro = False
    i, saida = 0, []
    for q in cenas:
        l = []
        for k, pedaco in enumerate(q['fala'].split('|')):
            for w in pedaco.split():
                alvo, junto, a = limpa(w), '', None
                while junto != alvo:
                    if i >= len(fila) or not alvo.startswith(junto + fila[i][0]): sys.exit(f"a voz não bate com o texto em {q['n']}: {w!r}")
                    a = fila[i][1] if a is None else a; junto += fila[i][0]; b = fila[i][2]; i += 1
                l.append([w, a, b, k])
        saida.append(l)
    x = np.abs(voz); q = R // 100; e = x[:len(x) // q * q].reshape(-1, q).max(1); surdo = e < 10 ** (-36 / 20) * np.percentile(e, 99.5); tudo = [w for l in saida for w in l]
    for a, b in zip(tudo, tudo[1:]):  # a ponta da palavra com pontuação vem da transcrição já com a pausa dentro
        if a[0][-1] not in '.,?!:': continue
        i0, i1 = int((a[1] + min(.12, (a[2] - a[1]) * .4)) * 100), int((b[1] + .16) * 100); s = surdo[i0:i1]; melhor, n = (0, 0), 0
        for k, v in enumerate(list(s) + [False]):
            if v: n += 1
            else:
                if n > melhor[1] - melhor[0]: melhor = (k - n, k)
                n = 0
        if melhor[1] - melhor[0] >= 5: a[2], b[1] = (i0 + melhor[0]) / 100, (i0 + melhor[1]) / 100; b[2] = max(b[2], b[1] + .06)
    tudo[-1][2] = min(tudo[-1][2], np.flatnonzero(~surdo)[-1] / 100 + .02); return saida
def monta(saida, versao='completa', voz=None, palavras=None):
    V = T0['versoes'][versao]; C = T0['cenas']; saida = pathlib.Path(saida); saida.mkdir(parents=True, exist_ok=True); x = None
    if voz:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', voz, '-af', f"rubberband=tempo={V['andamento']}:pitchq=quality" if V['andamento'] != 1 else 'anull', '-ar', '48000', '-ac', '1', str(saida / 'voz.wav')], check=True)
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', str(saida / 'voz.wav'), '-ar', str(R), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32); palavras = [{**w, 'start': w['start'] / V['andamento'], 'end': w['end'] / V['andamento']} for w in palavras]
    falas = dict(zip([q['n'] for q in C], real(C, palavras, x) if voz else estima(C))); usa = V.get('cenas') or [q['n'] for q in C]; C = [next(q for q in C if q['n'] == n) for n in usa]; F = []
    for q in C:  # trechos da fala: um por frase; a pausa entre eles pode crescer
        fora = V.get('fora', {}).get(q['n'], []); l = [w for w in falas[q['n']] if w[3] not in fora]; tr = [[l[0]]]
        for a, b in zip(l, l[1:]): (tr.append([b]) if (a[0][-1] in '.?!:' and b[1] - a[2] > .07) or b[3] - a[3] > 1 else tr[-1].append(b))
        F.append(tr)
    vao = lambda a, b: b[0][1] - a[-1][2] if b[0][3] - a[-1][3] <= 1 else .4
    pede = lambda P: [q['antes'] * V['folga'] + sum(t[-1][2] - t[0][1] for t in tr) + sum(max(vao(a, b), P if a[-1][0][-1] != ':' else min(P, .5)) for a, b in zip(tr, tr[1:])) + q['depois'] * V['folga'] for q, tr in zip(C, F)]; cheio = V['alvo'] - V['marca']
    P = max([p for p in np.arange(.2, PAUSA + .001, .01) if sum(pede(p)) <= cheio] or [0]); L = pede(P); sobra = cheio - sum(L); peso = [q['depois'] for q in C]
    if sobra < 0: print(f'ATENÇÃO: a fala passa do alvo em {-sobra:.1f} s')
    c, cenas, vz, leg = 0.0, [], [], []; exato = 0.0
    for q, tr, p, k in zip(C, F, L, peso):
        exato += p + max(0, sobra) * k / sum(peso); f = round(exato / BATIDA) * BATIDA; t = c + q['antes'] * V['folga'] + (f - c - p) * .3; pal = []
        for i, s in enumerate(tr):
            if i: t += max(vao(tr[i - 1], s), P if tr[i - 1][-1][0][-1] != ':' else min(P, .5))
            d = t - s[0][1]; pal += [[w, r(a + d), r(b + d), n] for w, a, b, n in s]; vz.append([r(s[0][1]), r(s[-1][2]), r(t)]); t += s[-1][2] - s[0][1]
        cenas.append({'n': q['n'], 'titulo': q['titulo'], 'c': r(c), 'f': r(f), 'palavras': pal})
        for n, txt in enumerate(y.strip() for y in q['fala'].split('|')):
            w = [y for y in pal if y[3] == n]
            if w: leg.append([r(w[0][1] - .06), r(w[-1][2] + .3), txt])
        c = f
    for a, b in zip(leg, leg[1:]): a[1] = min(a[1], b[0])
    T = {'versao': versao, 'cenas': cenas, 'voz': vz, 'leg': leg, 'marca': r(c), 'dur': r(c + V['marca']), 'real': bool(voz)}; (saida / 'tempo.json').write_text(json.dumps(T, ensure_ascii=False)); h = lambda s: f'{int(s // 3600):02d}:{int(s % 3600 // 60):02d}:{int(s % 60):02d},{int(round(s % 1 * 1000)) % 1000:03d}'
    (saida / 'legenda.srt').write_text('\n'.join(f'{i}\n{h(a)} --> {h(b)}\n{t}\n' for i, (a, b, t) in enumerate(leg, 1))); print(f'pausa entre frases {P:.2f} s, sobra {sobra:.1f} s'); return T
if __name__ == '__main__':
    A = sys.argv[1:]; v = A[1] if len(A) > 1 else 'completa'; T = monta(A[0], v, A[2] if len(A) > 2 else None, json.load(open(A[3])) if len(A) > 3 else None); m = lambda s: f'{int(s // 60)}:{int(s % 60):02d}'
    for q in T['cenas']: print(f"{q['titulo']:24} {m(q['c'])} a {m(q['f'])}  {q['f'] - q['c']:5.1f} s, fala {q['palavras'][-1][2] - q['palavras'][0][1]:4.1f} s, começa {q['palavras'][0][1] - q['c']:.1f} s depois")
    print('marca', m(T['marca']), 'total', m(T['dur']), T['dur'])
